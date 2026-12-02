import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 12;

const LINKEDIN_HOST = /(^|\.)linkedin\.com$/i;
const decodeEntities = (value: string) => value
  .replace(/&amp;/g, '&')
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCharCode(Number(decimal)));

function metaContent(html: string, key: string): string {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  const expected = key.toLowerCase();
  for (const tag of tags) {
    const property = tag.match(/\b(?:property|name)\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase();
    if (property !== expected) continue;
    const content = tag.match(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i)?.[2];
    if (content) return decodeEntities(content).trim();
  }
  return '';
}

function personFromJsonLd(html: string): { name?: string; role?: string; company?: string } {
  const scripts = html.match(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const script of scripts) {
    const raw = script.replace(/^[\s\S]*?>/, '').replace(/<\/script>\s*$/i, '').trim();
    try {
      const parsed = JSON.parse(raw);
      const queue = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        if (Array.isArray(node['@graph'])) queue.push(...node['@graph']);
        const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
        if (types.some((type: unknown) => String(type).toLowerCase() === 'person')) {
          const worksFor = Array.isArray(node.worksFor) ? node.worksFor[0] : node.worksFor;
          return {
            ...(typeof node.name === 'string' ? { name: decodeEntities(node.name).trim() } : {}),
            ...(typeof node.jobTitle === 'string' ? { role: decodeEntities(node.jobTitle).trim() } : {}),
            ...(typeof worksFor?.name === 'string' ? { company: decodeEntities(worksFor.name).trim() } : {})
          };
        }
      }
    } catch { /* Ignore malformed JSON-LD and continue to Open Graph metadata. */ }
  }
  return {};
}

async function readTextLimited(response: Response, maximumBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maximumBytes) {
        await reader.cancel();
        throw new Error('LinkedIn public profile response exceeded the 2.5 MB processing limit.');
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text;
  } finally {
    reader.releaseLock();
  }
}

function isLinkedInProfileUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && LINKEDIN_HOST.test(url.hostname) && /^\/(?:in|pub)\/[^/]+(?:\/[^/]+){0,3}\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawUrl = String(body?.url || '');
    const parsed = new URL(rawUrl);
    if (!isLinkedInProfileUrl(parsed.toString())) {
      return NextResponse.json({ error: 'Use a valid HTTPS LinkedIn public person profile URL (for example /in/ or legacy /pub/).' }, { status: 400 });
    }

    let current = new URL(parsed.toString());
    let response: Response | undefined;
    for (let hop = 0; hop <= 3; hop += 1) {
      if (!isLinkedInProfileUrl(current.toString())) {
        return NextResponse.json({ error: 'The profile URL redirected outside a LinkedIn public person profile.' }, { status: 422 });
      }
      response = await fetch(current.toString(), {
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; LetsJobProfilePreview/1.0)',
          accept: 'text/html,application/xhtml+xml'
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(8500)
      });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get('location');
      if (!location || hop === 3) break;
      current = new URL(location, current);
    }

    if (!response?.ok) {
      return NextResponse.json({ error: `LinkedIn returned ${response?.status || 'an unavailable response'}. You can still save the profile URL and add verified details manually.` }, { status: 422 });
    }
    const contentType = response.headers.get('content-type') || '';
    if (contentType && !/text\/(?:html|plain)|application\/(?:xhtml\+xml|ld\+json)/i.test(contentType)) {
      return NextResponse.json({ error: 'LinkedIn returned a non-HTML response; add profile details manually.' }, { status: 415 });
    }
    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > 2_500_000) {
      return NextResponse.json({ error: 'The public profile response was too large to process safely.' }, { status: 413 });
    }

    const html = await readTextLimited(response, 2_500_000);
    const jsonLd = personFromJsonLd(html);
    const title = metaContent(html, 'og:title') || decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
    const headline = metaContent(html, 'og:description') || metaContent(html, 'description');
    const rawImage = metaContent(html, 'og:image') || metaContent(html, 'twitter:image');
    let profileImageUrl = '';
    try { if (rawImage) { const imageUrl = new URL(rawImage, current); if (imageUrl.protocol === 'https:' && /(^|\.)licdn\.com$/i.test(imageUrl.hostname) && !/(?:default|generic|company-logo|logo)/i.test(imageUrl.pathname)) profileImageUrl = imageUrl.toString(); } } catch { /* Ignore malformed image metadata. */ }
    const cleanTitle = title
      .replace(/\s*[|·]\s*LinkedIn.*$/i, '')
      .replace(/\s+-\s+LinkedIn.*$/i, '')
      .trim();
    const titleParts = cleanTitle.split(/\s+-\s+|\s*\|\s*/).map(part => part.trim()).filter(Boolean);
    const genericGate = /^(linkedin|sign in|log in|join linkedin|welcome to linkedin|linkedin login)$/i.test(cleanTitle);
    const name = jsonLd.name || (genericGate ? '' : titleParts[0] || '');
    const role = jsonLd.role || (titleParts.length > 1 ? titleParts[1] : headline.split(/\s+at\s+|[|•]/i)[0]?.trim() || '');
    const company = jsonLd.company || headline.match(/\bat\s+([^|•,\n]+)/i)?.[1]?.trim() || titleParts[2] || '';

    if (!name && !headline) {
      return NextResponse.json({ error: 'LinkedIn returned a sign-in or restricted page rather than public profile details. Save the URL and add the visible details manually.' }, { status: 422 });
    }

    return NextResponse.json({
      name,
      role,
      company,
      headline,
      profileImageUrl: profileImageUrl || undefined,
      linkedinUrl: parsed.toString(),
      profileUrl: parsed.toString(),
      source: 'Public LinkedIn page metadata',
      fetchedAt: new Date().toISOString(),
      fieldsFound: [name && 'name', role && 'role', company && 'company', headline && 'headline', profileImageUrl && 'profile image'].filter(Boolean)
    });
  } catch {
    return NextResponse.json({ error: 'LinkedIn could not expose public profile details. It often restricts automated access; paste visible profile text or add the details manually.' }, { status: 422 });
  }
}
