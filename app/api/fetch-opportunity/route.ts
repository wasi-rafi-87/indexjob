import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { NextResponse } from 'next/server';
import { parseOpportunityFromHtml, parseOpportunityFromText } from '@/lib/opportunity-parser';
import { isBlockedHostname, isPrivateOrReservedAddress } from '@/lib/opportunity-network';

export const runtime = 'nodejs';
export const maxDuration = 15;

const MAX_RESPONSE_BYTES = 2_000_000;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (isBlockedHostname(host)) throw new Error('Only public opportunity websites can be fetched.');
  if (isIP(host)) return;

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error('The opportunity website could not be resolved. Check the URL or paste its details instead.');
  }
  if (!addresses.length || addresses.some(entry => isPrivateOrReservedAddress(entry.address))) {
    throw new Error('This website resolves to a private or reserved network address and cannot be fetched.');
  }
}

async function safeFetch(startUrl: URL, signal: AbortSignal) {
  let current = new URL(startUrl);
  for (let hop = 0; hop <= 4; hop++) {
    if (!['http:', 'https:'].includes(current.protocol) || current.username || current.password) {
      throw new Error('Only public HTTP/HTTPS opportunity URLs without embedded credentials can be fetched.');
    }
    await assertPublicHost(current.hostname);
    const response = await fetch(current.toString(), {
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; OpportunityIntake/1.0)',
        Accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.8'
      }
    });
    if (!REDIRECT_STATUSES.has(response.status)) return { response, url: current };
    const location = response.headers.get('location');
    if (!location) return { response, url: current };
    if (hop === 4) throw new Error('The source redirected too many times.');
    current = new URL(location, current);
  }
  throw new Error('Could not safely follow this opportunity URL.');
}

async function readLimitedText(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let output = '';
  let bytesRead = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('The page is too large for automatic extraction. Paste the relevant opportunity details instead.');
      }
      output += decoder.decode(value, { stream: true });
    }
    output += decoder.decode();
    return output;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
    const rawText = typeof body?.text === 'string' ? body.text : '';
    if (rawText.trim() && !rawUrl) {
      return NextResponse.json({ status: 'parsed_text', opportunity: parseOpportunityFromText(rawText, { source: 'Pasted text' }) });
    }
    if (!rawUrl) return NextResponse.json({ error: 'Provide an opportunity URL or source text.' }, { status: 400 });

    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    } catch {
      return NextResponse.json({ error: 'Invalid opportunity URL.' }, { status: 400 });
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || isBlockedHostname(url.hostname)) {
      return NextResponse.json({ error: 'Only public HTTP/HTTPS opportunity websites can be fetched.' }, { status: 400 });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9_000);
    try {
      const { response, url: finalUrl } = await safeFetch(url, controller.signal);
      if (!response.ok) {
        return NextResponse.json({
          status: 'fallback_needed',
          warning: `The source returned HTTP ${response.status}. Add the source URL, then paste or upload its details for a reliable assessment.`,
          opportunity: parseOpportunityFromText('', { sourceUrl: finalUrl.toString(), source: 'URL' })
        });
      }
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const supportedType = !contentType || contentType.includes('text/html') || contentType.includes('application/xhtml+xml') || contentType.includes('text/plain') || contentType.includes('text/markdown') || contentType.includes('application/json');
      if (!supportedType) {
        return NextResponse.json({
          status: 'fallback_needed',
          warning: `This URL returned ${contentType || 'an unsupported file type'}. Upload the document or paste its text instead.`,
          opportunity: parseOpportunityFromText('', { sourceUrl: finalUrl.toString(), source: 'URL' })
        });
      }
      const contentLength = Number(response.headers.get('content-length') || 0);
      if (contentLength > MAX_RESPONSE_BYTES) {
        return NextResponse.json({
          status: 'fallback_needed',
          warning: 'The page is too large for automatic extraction. Paste the relevant opportunity details instead.',
          opportunity: parseOpportunityFromText('', { sourceUrl: finalUrl.toString(), source: 'URL' })
        });
      }
      const text = await readLimitedText(response);
      const opportunity = contentType.includes('html')
        ? parseOpportunityFromHtml(text, finalUrl.toString())
        : parseOpportunityFromText(text, { sourceUrl: finalUrl.toString(), source: 'URL' });
      return NextResponse.json({ status: 'fetched_url', opportunity });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not fetch this opportunity source.';
    const aborted = error instanceof Error && error.name === 'AbortError';
    return NextResponse.json({ error: aborted ? 'The opportunity website took too long to respond. Paste its details or try again.' : message }, { status: 422 });
  }
}
