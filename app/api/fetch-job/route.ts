import { NextRequest, NextResponse } from 'next/server';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { parseJobFromHtml, parseJobFromText, mergeParsedJobFacts, stripHtmlToText, isGenericPageTitle } from '@/lib/job-parser';
import { buildJobExtractionAudit, isReadableJobPostingPage } from '@/lib/job-extraction';
import { detectJobSource, parseJobFromSourceApi, companyNameFromBoardPayload, companyLabelFromBoardSlug, type JobSourceProvider } from '@/lib/job-source-adapters';

export const runtime = 'nodejs';
export const maxDuration = 26;

const ATS_TIMEOUT_MS = 2_200;
const PAGE_TIMEOUT_MS = 3_700;
const DNS_TIMEOUT_MS = 750;
const JOB_FETCH_CACHE_TTL_MS = 180_000;
const MAX_JOB_FETCH_CACHE_ENTRIES = 60;
const MAX_PAGE_BYTES = 3_000_000;
const MAX_API_BYTES = 2_000_000;

const jobFetchCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();

function readJobFetchCache(key: string): Record<string, unknown> | null {
  const entry = jobFetchCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) { jobFetchCache.delete(key); return null; }
  jobFetchCache.delete(key);
  jobFetchCache.set(key, entry);
  return JSON.parse(JSON.stringify(entry.payload)) as Record<string, unknown>;
}

function writeJobFetchCache(key: string, payload: Record<string, unknown>): void {
  jobFetchCache.delete(key);
  jobFetchCache.set(key, { expiresAt: Date.now() + JOB_FETCH_CACHE_TTL_MS, payload });
  while (jobFetchCache.size > MAX_JOB_FETCH_CACHE_ENTRIES) {
    const oldestKey = jobFetchCache.keys().next().value;
    if (oldestKey === undefined) break;
    jobFetchCache.delete(oldestKey);
  }
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  const host = lower.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '0.0.0.0' || host === '::' || host === '::1' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.test')) return true;
  if (host.includes(':')) {
    if (host === '::' || host === '::1' || /^fe[89ab][0-9a-f]:/i.test(host) || /^(fc|fd)/i.test(host)) return true;
    if (/^::ffff:(?:127\.|10\.|192\.168\.|169\.254\.)/i.test(host)) return true;
  }
  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = ipv4.slice(1).map(Number);
    if (a === 10 || a === 127 || a === 0 || a >= 224) return true;
    if ((a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return true;
  }
  return false;
}

function isPrivateIp(address: string): boolean {
  const lower = address.toLowerCase().split('%')[0];
  if (isIP(lower) === 4) {
    const [a, b, c] = lower.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0) || (a === 192 && b === 88 && c === 99);
  }
  if (isIP(lower) === 6) {
    if (lower === '::' || lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || /^fe[89ab]/.test(lower)) return true;
    const mapped = lower.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
  }
  return false;
}

async function assertPublicHost(hostname: string): Promise<void> {
  if (isBlockedHostname(hostname)) throw new Error('Private or local network URLs cannot be fetched.');
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('Private or local network URLs cannot be fetched.');
    return;
  }
  let dnsTimer: ReturnType<typeof setTimeout> | undefined;
  const addresses = await Promise.race([
    lookup(hostname, { all: true, verbatim: true }),
    new Promise<never>((_, reject) => {
      dnsTimer = setTimeout(() => reject(new Error('DNS verification timed out; the host could not be verified safely.')), DNS_TIMEOUT_MS);
    })
  ]).finally(() => {
    if (dnsTimer) clearTimeout(dnsTimer);
  });
  if (!addresses.length || addresses.some(item => isPrivateIp(item.address))) throw new Error('The host resolves to a private or reserved network address.');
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
        throw new Error('The source page exceeded the processing size limit.');
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

async function fetchWithSafeRedirects(start: URL, signal: AbortSignal): Promise<{ response: Response; finalUrl: URL }> {
  let current = new URL(start.toString());
  for (let hop = 0; hop <= 4; hop++) {
    if (current.protocol !== 'http:' && current.protocol !== 'https:') throw new Error('Unsupported redirect protocol.');
    if (current.username || current.password) throw new Error('URLs containing credentials cannot be fetched.');
    await assertPublicHost(current.hostname);
    const response = await fetch(current.toString(), {
      signal,
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; LetsJob/1.1; +https://indexjob.netlify.app)',
        Accept: 'application/json,text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return { response, finalUrl: current };
    const location = response.headers.get('location');
    if (!location) return { response, finalUrl: current };
    if (hop === 4) throw new Error('The source redirected too many times.');
    current = new URL(location, current);
  }
  throw new Error('Could not safely follow the job posting URL.');
}

async function fetchHtmlPage(url: URL, signal: AbortSignal): Promise<{ html: string; finalUrl: string; warning?: string }> {
  try {
    const { response, finalUrl } = await fetchWithSafeRedirects(url, signal);
    if (!response.ok) return { html: '', finalUrl: finalUrl.toString(), warning: `The posting page returned HTTP ${response.status}; its public page content was not readable.` };
    const contentType = response.headers.get('content-type') || '';
    if (contentType && !/(?:text\/html|application\/xhtml\+xml|text\/plain)/i.test(contentType)) {
      return { html: '', finalUrl: finalUrl.toString(), warning: `The URL returned ${contentType.split(';')[0]}, not a readable job page.` };
    }
    const html = await readTextLimited(response, MAX_PAGE_BYTES);
    if (!html.trim()) return { html: '', finalUrl: finalUrl.toString(), warning: 'The source returned an empty page.' };
    return { html, finalUrl: finalUrl.toString() };
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    return {
      html: '',
      finalUrl: url.toString(),
      warning: timedOut
        ? 'The job page did not respond within the automatic-fetch time budget. Paste the job description to continue without waiting.'
        : error instanceof Error ? error.message : 'The job page could not be reached.'
    };
  }
}

async function fetchAtsData(endpoint: string, signal: AbortSignal): Promise<{ payload?: unknown; warning?: string }> {
  try {
    const endpointUrl = new URL(endpoint);
    const { response } = await fetchWithSafeRedirects(endpointUrl, signal);
    if (!response.ok) return { warning: `The ${endpointUrl.hostname} public job feed returned HTTP ${response.status}.` };
    const contentType = response.headers.get('content-type') || '';
    if (contentType && !/(?:application\/json|text\/json|\+json)/i.test(contentType)) return { warning: 'The detected public job feed did not return JSON.' };
    const raw = await readTextLimited(response, MAX_API_BYTES);
    try { return { payload: JSON.parse(raw) }; }
    catch { return { warning: 'The detected public job feed returned invalid JSON.' }; }
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
    const exceededLimit = error instanceof Error && /exceeded the processing size limit/.test(error.message);
    return {
      warning: exceededLimit
        ? 'The structured job-board feed exceeded its 2 MB response limit; the public job page will be tried instead.'
        : timedOut
          ? 'The structured job-board feed did not respond within its time budget; the public job page will be tried instead.'
          : error instanceof Error ? error.message : 'The public ATS job feed could not be reached.'
    };
  }
}

function inferTitleAndCompanyFromPage(parsed: Partial<import('@/lib/types').Job>, sourceUrl: URL): Partial<import('@/lib/types').Job> {
  const rawTitle = parsed.title && parsed.title !== 'Untitled role' ? parsed.title.trim() : '';
  const usableTitle = rawTitle && !isGenericPageTitle(rawTitle) ? rawTitle : 'Untitled role';
  if (usableTitle !== 'Untitled role' && parsed.company && parsed.company !== 'Company not identified') {
    return { ...parsed, title: usableTitle };
  }

  const split = usableTitle.match(/^(.{3,100}?)\s+(?:\||\u2013|\u2014|-)\s+(.{2,80})$/);
  if (split) {
    const left = split[1].trim();
    const right = split[2].trim();
    const companyFirst = /careers|jobs|work at|join/i.test(left);
    return {
      ...parsed,
      title: companyFirst ? right : left,
      company: parsed.company && parsed.company !== 'Company not identified' ? parsed.company : (companyFirst ? left.replace(/careers|jobs/ig, '').trim() : right),
      metadataEvidence: { ...parsed.metadataEvidence, company: parsed.metadataEvidence?.company || 'Stated' }
    };
  }

  const labels = sourceUrl.hostname.toLowerCase().replace(/^www\./, '').split('.');
  const ignoredSubdomains = new Set(['careers', 'career', 'jobs', 'job', 'apply', 'talent', 'recruitment', 'hr', 'work', 'boards', 'board']);
  const domainLabel = ignoredSubdomains.has(labels[0]) ? labels[1] : labels[0];
  const domainCompany = domainLabel && !['greenhouse', 'lever', 'ashbyhq', 'smartrecruiters', 'workable', 'recruitee', 'myworkdayjobs'].includes(domainLabel) ? domainLabel.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase()) : undefined;
  return {
    ...parsed,
    title: usableTitle,
    company: parsed.company && parsed.company !== 'Company not identified' ? parsed.company : domainCompany || 'Company not identified',
    metadataEvidence: { ...parsed.metadataEvidence, company: parsed.company && parsed.company !== 'Company not identified' ? parsed.metadataEvidence?.company || 'Stated' : domainCompany ? 'Inferred' : 'Not stated' }
  };
}

export async function POST(req: NextRequest) {
  const warnings: string[] = [];
  try {
    const body = await req.json();
    const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
    const rawText = typeof body?.rawText === 'string' ? body.rawText.trim() : '';

    if (rawText && !rawUrl) {
      const parsed = parseJobFromText(rawText);
      const audit = buildJobExtractionAudit({ job: parsed, sourceText: rawText, provider: 'Pasted job description', method: 'Pasted text', sourceReadable: true });
      return NextResponse.json({ status: 'parsed_text', job: { ...parsed, extraction: audit }, extraction: audit });
    }
    if (!rawUrl) return NextResponse.json({ status: 'error', error: 'Provide a public job URL or job description text.' }, { status: 400 });

    let targetUrl: URL;
    try { targetUrl = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`); }
    catch { return NextResponse.json({ status: 'error', error: 'Invalid URL. Enter a complete public http:// or https:// job-posting URL.' }, { status: 400 }); }
    if (!['http:', 'https:'].includes(targetUrl.protocol) || targetUrl.username || targetUrl.password || isBlockedHostname(targetUrl.hostname)) {
      return NextResponse.json({ status: 'error', error: 'Only public HTTP/HTTPS job-posting URLs are supported. Private, local and credential-bearing URLs are blocked.' }, { status: 400 });
    }

    targetUrl.hash = '';
    const cacheKey = targetUrl.toString();
    const cachedPayload = readJobFetchCache(cacheKey);
    if (cachedPayload) {
      const cachedSummary = cachedPayload.summary && typeof cachedPayload.summary === 'object'
        ? cachedPayload.summary as Record<string, unknown>
        : {};
      const cachedResponse = NextResponse.json({
        ...cachedPayload,
        summary: { ...cachedSummary, cacheHit: true, durationMs: 0 }
      });
      cachedResponse.headers.set('X-IndexJob-Cache', 'HIT');
      cachedResponse.headers.set('Server-Timing', 'job-fetch;dur=0');
      return cachedResponse;
    }

    const startedAt = Date.now();
    const sourcePlan = detectJobSource(targetUrl);
    let pageResult: { html: string; finalUrl: string; warning?: string } = {
      html: '',
      finalUrl: targetUrl.toString()
    };
    let apiResult: { payload?: unknown; warning?: string } = {};
    let apiParsed: Partial<import('@/lib/types').Job> = {};
    let apiUsed = false;

    // Prefer a structured ATS record. The slower display page is a fallback, not a dependency.
    if (sourcePlan) {
      apiResult = await fetchAtsData(sourcePlan.endpoint, AbortSignal.timeout(ATS_TIMEOUT_MS));
      if (apiResult.warning) warnings.push(apiResult.warning);
      if (apiResult.payload !== undefined) {
        const normalized = parseJobFromSourceApi(sourcePlan.provider, apiResult.payload, targetUrl.toString(), sourcePlan.matchKey);
        if (normalized) {
          apiParsed = normalized;
          apiUsed = Boolean((normalized.description || '').trim().length >= 30 || (normalized.title && normalized.title !== 'Untitled role' && ((normalized.company && normalized.company !== 'Company not identified') || (normalized.location && normalized.location !== 'Not stated'))));
        } else {
          warnings.push(`The ${sourcePlan.provider} feed did not contain a matching live posting. The original job page was used instead.`);
        }
      }
    }

    if (!apiUsed) {
      const pageBudget = sourcePlan ? PAGE_TIMEOUT_MS : PAGE_TIMEOUT_MS + 500;
      pageResult = await fetchHtmlPage(targetUrl, AbortSignal.timeout(pageBudget));
    }
    if (pageResult.warning) warnings.push(pageResult.warning);

    const finalSourceUrl = pageResult.finalUrl || targetUrl.toString();
    const htmlParsed = pageResult.html ? inferTitleAndCompanyFromPage(parseJobFromHtml(pageResult.html, finalSourceUrl), new URL(finalSourceUrl)) : {};
    let parsed = apiUsed
      ? (pageResult.html ? mergeParsedJobFacts(apiParsed, htmlParsed) : apiParsed)
      : htmlParsed;
    const boardCompany = companyNameFromBoardPayload(apiResult.payload);
    const inferredBoardCompany = sourcePlan?.board ? companyLabelFromBoardSlug(sourcePlan.board.split('/')[0]) : undefined;
      if (!parsed.company || parsed.company === 'Company not identified') {
        const company = boardCompany || inferredBoardCompany;
        if (company) parsed = { ...parsed, company, metadataEvidence: { ...parsed.metadataEvidence, company: boardCompany ? 'Stated' : 'Inferred' } };
      }
      if (!apiUsed && !pageResult.html) {
        parsed = parseJobFromText('', { sourceUrl: targetUrl.toString() });
        warnings.push('No readable posting content was returned. The extracted field checklist is marked Unable to Verify, not Not Mentioned.');
      }
      parsed = {
        ...parsed,
        sourceUrl: targetUrl.toString(),
        fetchMethod: 'fetched_url'
      };
      const pageText = pageResult.html ? stripHtmlToText(pageResult.html) : '';
      const apiEvidenceText = apiUsed && apiResult.payload !== undefined ? JSON.stringify(apiResult.payload).slice(0, 60_000) : '';
      const accessibleText = [pageText, String(parsed.description || ''), apiEvidenceText].filter(Boolean).join('\n');
      const pageReadable = Boolean(pageResult.html && isReadableJobPostingPage({ pageText, job: parsed }));
      const apiReadable = Boolean(apiUsed && String(parsed.description || '').trim().length >= 30);
      const sourceReadable = pageReadable || apiReadable;
      if (pageResult.html && !pageReadable && !apiReadable) warnings.push('The URL returned a page, but it did not contain enough reliable job-posting content. This may be a sign-in, anti-bot or generic careers page. Missing fields are marked Unable to Verify.');
      const provider: JobSourceProvider | string = sourcePlan?.provider || 'Generic web page';
      if (!sourcePlan) warnings.push('No dedicated public ATS adapter matched this URL. The system used structured page data, metadata and readable HTML instead.');
      if (pageResult.html && accessibleText.length < 300) warnings.push('The page was reachable but exposed very little readable text. Some details may require manual review.');
      if (sourcePlan && apiUsed && !pageResult.html) warnings.push('Job fields were obtained from the ATS public data feed; the public display page itself was not readable.');

      const audit = buildJobExtractionAudit({
        job: parsed,
        sourceText: accessibleText,
        provider,
        method: apiUsed ? 'ATS public API' : 'HTML page',
        sourceReadable,
        warnings
      });
      parsed.extraction = audit;
      const foundCore = Boolean(parsed.title && parsed.title !== 'Untitled role') && Boolean(parsed.company && parsed.company !== 'Company not identified');
      const durationMs = Date.now() - startedAt;
      const responsePayload: Record<string, unknown> = {
        status: sourceReadable ? 'fetched_url' : 'fallback_needed',
        job: parsed,
        extraction: audit,
        warning: warnings.join(' '),
        summary: {
          provider,
          apiUsed,
          pageReadable,
          coreIdentityFound: foundCore,
          outcome: audit.outcome,
          cacheHit: false,
          durationMs
        }
      };
      if (sourceReadable) writeJobFetchCache(cacheKey, responsePayload);
      const response = NextResponse.json(responsePayload);
      response.headers.set('X-IndexJob-Cache', 'MISS');
      response.headers.set('Server-Timing', `job-fetch;dur=${durationMs}`);
      return response;
  } catch {
    return NextResponse.json({ status: 'error', error: 'The job URL could not be processed. Check that the link is public and try pasting the job description or uploading the original post image.' }, { status: 500 });
  }
}
