import type { Job } from './types';

/** Accept only ordinary web destinations. Never allow javascript:, data:, file:, or credential-bearing URLs. */
export function normalizeExternalUrl(value?: string | null): string | undefined {
  const raw = String(value || '').trim();
  if (!raw) return undefined;
  try {
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    if (!parsed.hostname || parsed.username || parsed.password) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/** Prefer the dedicated application URL, then the original job posting as a reliable fallback. */
export function resolveJobApplicationUrl(job: Pick<Job, 'applyUrl' | 'sourceUrl'>): string | undefined {
  return normalizeExternalUrl(job.applyUrl) || normalizeExternalUrl(job.sourceUrl);
}

function attributeValue(attributes: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = attributes.match(new RegExp(`\\b${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  const raw = match?.[1] || match?.[2] || match?.[3];
  return raw?.replace(/&amp;/gi, '&').replace(/&quot;/gi, String.fromCharCode(34)).replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');
}

/** Find a real application CTA in the supplied posting HTML; relative hrefs are resolved against the posting URL. */
export function extractApplicationUrlFromHtml(html: string, sourceUrl?: string): string | undefined {
  const base = normalizeExternalUrl(sourceUrl);
  if (!base) return undefined;

  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const attributes = match[1] || '';
    const label = [attributeValue(attributes, 'aria-label'), attributeValue(attributes, 'title'), (match[2] || '').replace(/<[^>]*>/g, ' ')]
      .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!/\b(apply(?:\s+now|\s+for\s+this\s+(?:job|role|position))?|submit\s+application|continue\s+to\s+application|start\s+application)\b/i.test(label)) continue;

    const rawHref = attributeValue(attributes, 'href');
    if (!rawHref) continue;
    try {
      const resolved = new URL(rawHref, base);
      const safe = normalizeExternalUrl(resolved.toString());
      if (safe) return safe;
    } catch {
      // Ignore malformed or non-web links and keep looking for a valid application CTA.
    }
  }
  return undefined;
}

/** Return the employer's declared website/profile URL from JobPosting structured data. */
export function extractCompanyUrlFromOrganization(organization: unknown): string | undefined {
  if (!organization || typeof organization !== 'object') return undefined;
  const record = organization as Record<string, unknown>;
  const candidates = [record.url, record.sameAs, record['@id']].flatMap(value => Array.isArray(value) ? value : [value]);
  for (const candidate of candidates) {
    const raw = typeof candidate === 'string'
      ? candidate
      : candidate && typeof candidate === 'object' && typeof (candidate as Record<string, unknown>)['@id'] === 'string'
        ? String((candidate as Record<string, unknown>)['@id'])
        : '';
    const safe = normalizeExternalUrl(raw);
    if (safe) return safe;
  }
  return undefined;
}
