/** LinkedIn profile and Sales Navigator lead URL helpers, including rich clipboard payloads. */

export interface LinkedInPastedProfile {
  profileUrl: string | null;
  name: string;
  role: string;
  company: string;
  headline: string;
  profileImageUrl: string | null;
  rawText: string;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCharCode(Number(decimal)));
}

function htmlToText(html: string): string {
  return decodeEntities(html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(?:p|div|li|h[1-6]|section|article|br|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[\t\u00a0 ]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Extract a canonical LinkedIn person or Sales Navigator lead URL from text/HTML. */
export function extractLinkedInProfileUrl(input: string): string | null {
  if (!input || input.length > 2_000_000) return null;
  const decoded = decodeEntities(input)
    .replace(/\\\//g, '/')
    .replace(/\\u003a/gi, ':')
    .replace(/\\u002f/gi, '/')
    .replace(/%3A/gi, ':')
    .replace(/%2F/gi, '/');

  // Public profiles use /in/<slug>; saved Sales Navigator leads commonly use /sales/lead/<id>.
  const pattern = /(?:(?:https?:)?\/\/)?(?:[a-z0-9-]+\.)*linkedin\.com\/(?:(?:in\/[a-z0-9_%.-]+)|(?:sales\/lead\/[a-z0-9_%.,-]+)|(?:pub\/[a-z0-9_%.-]+(?:\/[a-z0-9_%.-]+){0,3})|(?:profile\/view\?[^\s"'<>]*))\/?(?:\?[^\s"'<>]*)?/gi;
  for (const match of decoded.matchAll(pattern)) {
    let candidate = match[0].replace(/[),.;]+$/g, '');
    if (/^http:\/\//i.test(candidate)) continue;
    if (!/^https:\/\//i.test(candidate)) candidate = `https://${candidate.replace(/^\/\//, '')}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' || !/(^|\.)linkedin\.com$/i.test(parsed.hostname)) continue;
      const publicProfile = /^\/(?:in|pub)\/[a-z0-9_%.-]+(?:\/[a-z0-9_%.-]+){0,3}\/?$/i.test(parsed.pathname);
      const salesLead = /^\/sales\/lead\/[a-z0-9_%.,-]+\/?$/i.test(parsed.pathname);
      const legacyProfile = /^\/profile\/view\/?$/i.test(parsed.pathname) && Boolean(parsed.searchParams.get('id'));
      if (!publicProfile && !salesLead && !legacyProfile) continue;
      const slug = parsed.pathname.split('/').filter(Boolean).slice(-1)[0];
      if (!legacyProfile && (!slug || slug.length < 2 || /^(login|signup|checkpoint|feed|jobs)$/i.test(slug))) continue;
      const path = legacyProfile ? `/profile/view?id=${encodeURIComponent(parsed.searchParams.get('id') || '')}` : parsed.pathname.replace(/\/$/, '');
      return `https://www.linkedin.com${path}`;
    } catch { /* Ignore malformed link candidates. */ }
  }
  return null;
}

export function isPublicLinkedInProfileUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && /(^|\.)linkedin\.com$/i.test(url.hostname) && /^\/(?:in|pub)\/[^/]+(?:\/[^/]+){0,3}\/?$/i.test(url.pathname);
  } catch {
    return false;
  }
}

function isUiNoise(line: string): boolean {
  return /^(?:\d+(?:st|nd|rd|th)? degree connection|connect|message|follow|more|open lead|contact info|see all|show more|view profile|linkedin|premium|mutual connections?|\d[\d,.]*\+? connections?|\d[\d,.]* followers?)$/i.test(line.trim())
    || /^(?:home|my network|jobs|messaging|notifications|search)$/i.test(line.trim());
}

function cleanLine(line: string): string {
  return line
    .replace(/\s*[|·]\s*LinkedIn\s*$/i, '')
    .replace(/^\s*(?:open lead|view profile|view on linkedin)\s+/i, '')
    .replace(/^\s*[-•·|]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikePersonName(line: string): boolean {
  if (!line || line.length > 70 || /https?:\/\/|linkedin\.com|@|\d/.test(line)) return false;
  const words = line.split(/\s+/);
  return words.length >= 2 && words.length <= 5 && words.every(word => /^[\p{L}][\p{L}'’.-]*$/u.test(word));
}

/** Derive a provisional display name from a public LinkedIn profile slug only. Never infer role or employer from the URL. */
export function nameFromLinkedInProfileUrl(value: string): string {
  try {
    const url = new URL(value);
    if (!/(^|\\.)linkedin\\.com$/i.test(url.hostname)) return '';
    const segments = url.pathname.split('/').filter(Boolean);
    if (!['in', 'pub'].includes((segments[0] || '').toLowerCase())) return '';
    let slug = decodeURIComponent(segments[1] || '');
    slug = slug
      .replace(/-[a-f0-9]{7,}$/i, '')
      .replace(/-\\d{6,}$/, '')
      .replace(/\\d{2,}$/, '')
      .replace(/[._]+/g, '-');
    const words = slug.split('-').filter(Boolean);
    if (!words.length || words.length > 5 || words.some(word => /^\\d+$/.test(word))) return '';
    return words.map(word => word.charAt(0).toLocaleUpperCase() + word.slice(1)).join(' ');
  } catch {
    return '';
  }
}

/** Parse pasted LinkedIn page, profile card, or Sales Navigator collection text into editable fields. */
export function parseLinkedInProfileContent(text: string, html = ''): LinkedInPastedProfile {
  const raw = [text, html].filter(Boolean).join('\n');
  const profileUrl = extractLinkedInProfileUrl(raw);
  const visibleText = [text, html ? htmlToText(html) : '']
    .filter(Boolean)
    .join('\n')
    .replace(/https?:\/\/\S+/gi, ' ');
  const lines = visibleText
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(line => line && !isUiNoise(line));

  let name = '';
  const nameIndex = lines.findIndex(looksLikePersonName);
  if (nameIndex >= 0) name = lines[nameIndex];\n  else if (profileUrl) name = nameFromLinkedInProfileUrl(profileUrl);

  const candidates = lines.filter((line, index) => index !== nameIndex && line.length <= 180);
  const headline = candidates.find(line => /\b(?:at|@)\s+[\p{L}\d]/iu.test(line) || /[|•·]/.test(line))
    || candidates.find(line => /\b(?:chief|officer|founder|co-founder|director|manager|analyst|consultant|specialist|engineer|recruiter|partner|president|head of|lead)\b/i.test(line))
    || '';

  let role = '';
  let company = '';
  const atMatch = headline.match(/^(.+?)\s+(?:at|@)\s+(.+?)(?:\s*[|•·].*)?$/i);
  if (atMatch) {
    role = atMatch[1].trim();
    company = atMatch[2].trim().replace(/[.,;]+$/, '');
  } else if (headline) {
    const parts = headline.split(/\s*[|•·]\s*/).map(part => part.trim()).filter(Boolean);
    role = parts[0] || '';
    company = parts.length > 1 ? parts[1] : '';
  }

  if (!company && headline) {
    const headlineIndex = lines.indexOf(headline);
    const adjacent = lines.slice(headlineIndex + 1, headlineIndex + 4);
    // LinkedIn clipboard exports sometimes put role and employer on separate
    // lines instead of the usual 'Role at Company' headline. Use only a short,
    // adjacent organization-like line; never derive an employer from a URL slug.
    const possibleCompany = adjacent.find(line =>
      line.length >= 2 && line.length <= 100 &&
      !isUiNoise(line) &&
      !/^(?:current position|experience|education|contact info|see more|about)$/i.test(line) &&
      !/\b(?:19|20)\d{2}\b|https?:\/\/|@/.test(line) &&
      !/\b(?:responsible for|specializing in|focused on|passionate about|experienced in)\b/i.test(line)
    );
    if (possibleCompany && /\b(?:chief|officer|founder|co-founder|director|manager|analyst|consultant|specialist|engineer|recruiter|partner|president|head of|lead|intern|executive)\b/i.test(headline)) {
      role = role || headline;
      company = possibleCompany;
    }
  }

  if (!company && nameIndex >= 0) {
    const following = lines.slice(nameIndex + 1, nameIndex + 7);
    const experienceLabelIndex = following.findIndex(line => /^current position|^experience$/i.test(line));
    if (experienceLabelIndex >= 0) {
      const possible = following.slice(experienceLabelIndex + 1).find(line => line.length <= 100 && !isUiNoise(line));
      if (possible && !role) role = possible;
    }
  }

  let profileImageUrl: string | null = null;
  const imageTags = html.match(/<img\b[^>]*>/gi) || [];
  for (const tag of imageTags) {
    const candidate = tag.match(/\b(?:src|data-delayed-url|data-src)\s*=\s*([\"'])(.*?)\1/i)?.[2];
    if (!candidate) continue;
    try { const image = new URL(decodeEntities(candidate)); if (image.protocol === 'https:' && /(^|\.)licdn\.com$/i.test(image.hostname)) { profileImageUrl = image.toString(); break; } } catch { /* Skip non-URL and embedded image data. */ }
  }

  return {
    profileUrl,
    profileImageUrl,
    name,
    role,
    company,
    headline: headline || (name ? candidates[0] || '' : ''),
    rawText: visibleText.trim()
  };
}

/** Read text, URI-list, and HTML representations supplied by browsers for copied links/cards. */
export function extractLinkedInProfileUrlFromClipboard(data: {
  text?: string;
  uriList?: string;
  html?: string;
}): string | null {
  return extractLinkedInProfileUrl([data.uriList, data.text, data.html].filter(Boolean).join('\n'));
}
