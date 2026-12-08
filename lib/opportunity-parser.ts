import { FundingCoverage, Opportunity, OpportunityKind } from './types';
import { stripHtmlToText } from './job-parser';

const FIELD_TERMS = [
  'business administration','business','management','marketing','finance','economics','accounting','statistics','data science','computer science','engineering','public policy','development studies','law','education','health','medicine','social sciences','international relations','environment','agriculture','arts','humanities'
];

function clean(value: string): string {
  return value.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
}
function unique(items: string[]): string[] {
  const seen = new Set<string>();
  return items.map(clean).filter(Boolean).filter(item => {
    const key = item.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true;
  }).slice(0, 250);
}
function linesInSection(text: string, headings: string[]): string[] {
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean);
  const headingPattern = new RegExp(`^(?:${headings.join('|')})\\s*(?:[:：-]\\s*(.*))?$`, 'i');
  const stopPattern = /^(?:eligibility|who can apply|requirements?|how to apply|application process|application requirements|benefits|award|funding|deadline|what you get|selection criteria|application checklist|provider|offered by|duration|country|location|delivery mode|program length|programme length)\b/i;
  const out: string[] = [];
  let collecting = false;
  for (const line of lines) {
    const match = line.match(headingPattern);
    if (match) {
      collecting = true;
      const inline = clean(match[1] || '');
      if (inline.length > 12) out.push(inline.replace(/^[-*•\d.)\s]+/, ''));
      continue;
    }
    if (stopPattern.test(line)) { if (collecting) collecting = false; continue; }
    if (!collecting) continue;
    const item = line.replace(/^[-*•▪◦\d.)\s]+/, '').trim();
    if (item.length > 12) out.push(item);
  }
  return unique(out).slice(0, 250);
}

function safeHttpUrl(raw: string | undefined, base?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw.trim(), base);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch { return undefined; }
}
function labelledUrl(text: string, pattern: RegExp): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    if (!pattern.test(line)) continue;
    const raw = line.match(/https?:\/\/[^\s<>\"']+/i)?.[0];
    const safe = safeHttpUrl(raw?.replace(/[),.;]+$/g, ''));
    if (safe) return safe;
  }
  return undefined;
}
function firstHttpUrl(text: string): string | undefined {
  const raw = text.match(/https?:\/\/[^\s<>\"']+/i)?.[0];
  return safeHttpUrl(raw?.replace(/[),.;]+$/g, ''));
}

function getKind(text: string): OpportunityKind {
  const t = text.toLowerCase();
  if (/startup funding|seed funding|venture funding|investment opportunity|equity investment/.test(t)) return 'Startup Funding';
  if (/research grant|research funding|research fellowship|doctoral research/.test(t)) return 'Research Funding';
  if (/scholarship|tuition award|student award|fully funded study/.test(t)) return 'Scholarship';
  if (/fellowship|fellow program|fellows programme/.test(t)) return 'Fellowship';
  if (/accelerator|incubator|cohort program|startup program/.test(t)) return 'Accelerator';
  if (/competition|challenge|contest|pitch prize|hackathon/.test(t)) return 'Competition';
  if (/grant|non[- ]dilutive funding|funding call/.test(t)) return 'Grant';
  return 'Other';
}
function getCoverage(text: string): FundingCoverage {
  const t = text.toLowerCase();
  if (/fully funded|full funding|tuition.{0,30}living|full scholarship/.test(t)) return 'Fully funded';
  if (/tuition (?:fee )?only|covers? tuition|tuition waiver/.test(t)) return 'Tuition only';
  if (/living stipend|monthly stipend|maintenance allowance/.test(t)) return 'Living stipend';
  if (/partial(?:ly)? funded|partial scholarship|up to \d+%|percentage of tuition/.test(t)) return 'Partial funding';
  if (/equity[- ]based|for equity|takes? equity|investment for shares/.test(t)) return 'Equity investment';
  if (/in[- ]kind|mentorship|cloud credits|workspace|technical assistance/.test(t)) return 'In-kind support';
  if (/award of|prize of|grant of|funding up to|up to\s*(?:usd|eur|gbp|bdt|\$|€|£|৳)/.test(t)) return 'Fixed award';
  return 'Not stated';
}
function award(text: string): { min?: number; max?: number; currency?: string; raw?: string } {
  const patterns = [
    /(USD|US\$|BDT|EUR|GBP|INR|CAD|AUD|৳|Tk\.?|\$|€|£|₹)\s*([\d,.]+\s*(?:k|thousand|lakh|lac|million|m|crore)?)(?:\s*(?:-|–|—|to)\s*(?:USD|US\$|BDT|EUR|GBP|INR|CAD|AUD|৳|Tk\.?|\$|€|£|₹)?\s*([\d,.]+\s*(?:k|thousand|lakh|lac|million|m|crore)?))?/i,
    /([\d,.]+\s*(?:k|thousand|lakh|lac|million|m|crore)?)\s*(USD|BDT|EUR|GBP|INR|CAD|AUD|৳|Tk\.?|\$|€|£|₹)/i
  ];
  for (const p of patterns) {
    const m = p.exec(text); if (!m) continue;
    const currency = (m[1] && /^(?:USD|US\$|BDT|EUR|GBP|INR|CAD|AUD|৳|Tk\.?|\$|€|£|₹)$/i.test(m[1])) ? m[1] : m[2];
    const first = currency === m[1] ? m[2] : m[1];
    const second = currency === m[1] ? m[3] : undefined;
    const parse = (v?: string) => {
      if (!v) return undefined;
      const n = Number((v.match(/[\d,.]+/)?.[0] || '').replace(/,/g, ''));
      if (!Number.isFinite(n)) return undefined;
      const suffix = v.toLowerCase();
      return n * (/(?:lakh|lac)/.test(suffix) ? 100000 : /crore/.test(suffix) ? 10000000 : /million|\bm\b/.test(suffix) ? 1000000 : /thousand|\bk\b/.test(suffix) ? 1000 : 1);
    };
    return { min: parse(first), max: parse(second) ?? parse(first), currency, raw: m[0] };
  }
  return {};
}
function extractDeadline(text: string): string | undefined {
  const months = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
  const re = new RegExp(`(?:deadline|apply by|applications? close(?:s)?|closing date|last date)\\s*[:：-]?\\s*((?:\\d{1,2}[\\s/-]+(?:${months})[a-z]*[\\s,/-]+\\d{4})|(?:${months}[a-z]*\\s+\\d{1,2},?\\s+\\d{4})|(?:\\d{4}-\\d{2}-\\d{2}))`, 'i');
  const match = re.exec(text);
  if (!match) return undefined;
  const raw = match[1].trim();
  const parsed = new Date(raw);
  if (!Number.isFinite(parsed.getTime())) return undefined;
  const y = parsed.getFullYear(), m = String(parsed.getMonth()+1).padStart(2,'0'), d = String(parsed.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}
function getProvider(lines: string[], _title: string): string {
  const labelled = lines.find(line => /^(?:company|employer|provider|offered by|host institution|sponsor|organization|organisation)\s*[:：-]/i.test(line));
  if (!labelled) return 'Provider not identified';
  const value = clean(labelled.split(/[:：-]/).slice(1).join(':'));
  return value || 'Provider not identified';
}

export function parseOpportunityFromText(rawText: string, options: { sourceUrl?: string; source?: 'URL' | 'Pasted text' | 'File' | 'Manual'; fileName?: string } = {}): Partial<Opportunity> {
  const text = clean(rawText).length ? rawText.replace(/\r/g,'') : '';
  const lines = text.split(/\n+/).map(clean).filter(Boolean);
  const labelledTitle = lines.find(line => /^(?:job title|position|role|opportunity title)\s*[:：-]/i.test(line));
  const titleCandidate = (labelledTitle ? clean(labelledTitle.split(/[:：-]/).slice(1).join(':')) : '') || lines.find(line => line.length > 8 && line.length < 150 && line.split(/\s+/).length <= 18 && !/[.!?]$/.test(line) && !/^(deadline|eligibility|requirements|apply by|provider|offered by|company|employer|home|menu|sign in|log in|careers|jobs|search|about us|contact|privacy|terms)\b/i.test(line) && !/\s[|›>·]\s/.test(line)) || '';
  const kind = getKind(text);
  const amount = award(text);
  const awardPeriod = /per month|monthly stipend|monthly allowance/i.test(text) ? 'Monthly' : /per year|annually|annual stipend|annual allowance/i.test(text) ? 'Annual' : /one[- ]time|single payment|lump sum/i.test(text) ? 'One-time' : undefined;
  const deadline = extractDeadline(text);
  const countryPhrases = [...text.matchAll(/(?:citizens|nationals|residents) of ([A-Z][A-Za-z ,&-]+)/g)].map(match => match[1]);
  const eligibleCountries = unique(countryPhrases.flatMap(phrase => {
    const bounded = phrase.replace(/\b(?:and\s+)?(?:meet|satisfy|fulfil|fulfill|must|should|are eligible|be enrolled|be aged|be under|be over|who|with|currently)\b.*$/i, '');
    return bounded.split(/\s*,\s*|\s+and\s+/i).map(country => country.replace(/^the\s+/i, '').trim()).filter(Boolean);
  }));
  const eligibleCountriesBasis: Opportunity['eligibleCountriesBasis'] = /citizens|nationals|passport holders/i.test(text) && /residents of/i.test(text)
    ? 'Unclear'
    : /residents of/i.test(text) ? 'Residency'
      : /citizens|nationals|passport holders/i.test(text) ? 'Citizenship' : 'Unclear';
  const targetFields = unique(FIELD_TERMS.filter(term => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\$&')}\\b`, 'i').test(text)));
  const criteria = linesInSection(text, ['eligibility','who can apply','eligible applicants','selection criteria','eligibility criteria','who is eligible']);
  const requirements = unique([
    ...linesInSection(text, ['application requirements','how to apply','required documents','application materials','application checklist']),
    ...['CV / Resume','Academic transcript','Statement of purpose / essay','Research or project proposal','Recommendation letter','Portfolio','Budget / financial plan'].filter(term => {
      const regex = term.startsWith('CV') ? /\b(cv|resume)\b/i : term.startsWith('Academic') ? /transcript|academic record/i : term.startsWith('Statement') ? /statement of purpose|personal statement|essay/i : term.startsWith('Research') ? /research proposal|project proposal/i : term.startsWith('Recommendation') ? /recommendation letter|reference letter/i : term.startsWith('Portfolio') ? /portfolio/i : /budget|financial plan/i;
      return regex.test(text);
    })
  ]);
  const benefits = linesInSection(text, ['benefits','what you get','award benefits','funding','financial support']);
  const countryLine = lines.find(line => /^(?:location|country|host country)\s*[:：-]/i.test(line));
  const country = countryLine ? clean(countryLine.split(/[:：-]/).slice(1).join(':')) : (/(global|worldwide|international applicants)/i.test(text) ? 'Global / international' : 'Not stated');
  const mode = /fully online|remote program|online programme|virtual cohort/i.test(text) ? 'Online' : /hybrid/i.test(text) ? 'Hybrid' : /in[- ]person|on[- ]campus|residential|on[- ]site/i.test(text) ? 'On-site' : 'Not stated';
  const duration = (/(?:duration|program length|programme length|length of program)\s*[:：-]?\s*([^\n.]{2,80})/i.exec(text)?.[1] || '').trim() || undefined;
  const employmentType = lines.find(line => /^(?:employment type|job type|work type)\s*[:：-]/i.test(line))?.split(/[:：-]/).slice(1).join(':').trim() || undefined;
  const experienceRequirement = lines.find(line => /^(?:experience required|experience requirement|years of experience)\s*[:：-]/i.test(line))?.split(/[:：-]/).slice(1).join(':').trim() || undefined;
  const salaryRange = lines.find(line => /salary|compensation|remuneration|pay range/i.test(line)) || undefined;
  const description = text.slice(0, 100000);
  return {
    title: titleCandidate || (options.fileName ? options.fileName.replace(/\.[^.]+$/,'') : 'Untitled opportunity'),
    provider: getProvider(lines, titleCandidate),
    employmentType,
    experienceRequirement,
    salaryRange,
    kind,
    country,
    deliveryMode: mode,
    eligibleCountries,
    eligibleCountriesBasis,
    targetFields,
    targetLevels: unique((text.match(/\b(?:undergraduate|bachelor'?s?|master'?s?|postgraduate|doctoral|PhD|early[- ]career|founder|startup|researcher|women|youth|students)\b/gi) || [])),
    eligibilityCriteria: criteria,
    applicationRequirements: requirements,
    benefits,
    awardAmountMin: amount.min,
    awardAmountMax: amount.max,
    awardCurrency: amount.currency,
    awardAmountRaw: amount.raw,
    awardPeriod,
    fundingCoverage: getCoverage(text),
    deadline,
    duration,
    applicationUrl: labelledUrl(text, /\b(apply|application|submit|apply here|application portal)\b.*\b(url|link|https?:)/i),
    sourceUrl: safeHttpUrl(options.sourceUrl) || labelledUrl(text, /\b(source|official website|opportunity page|programme page|program page)\b.*\b(url|link|https?:)/i) || firstHttpUrl(text),
    description,
    stage: 'discovered',
    addedAt: new Date().toISOString().slice(0,10),
    evidence: {
      provider: getProvider(lines, titleCandidate) === 'Provider not identified' ? 'Not stated' : 'Stated',
      deadline: deadline ? 'Stated' : 'Not stated',
      award: amount.raw ? 'Stated' : 'Not stated',
      eligibility: criteria.length ? 'Stated' : 'Not stated',
      source: options.source || (options.sourceUrl ? 'URL' : 'Pasted text')
    }
  };
}
function readMeta(html: string, key: string, attribute: 'name' | 'property' = 'name'): string | undefined {
  const patterns = [
    new RegExp("<meta\\b[^>]*" + attribute + "=[\\\"']" + key + "[\\\"'][^>]*content=[\\\"']([^\\\"']+)[\\\"']", 'i'),
    new RegExp("<meta\\b[^>]*content=[\\\"']([^\\\"']+)[\\\"'][^>]*" + attribute + "=[\\\"']" + key + "[\\\"']", 'i')
  ];
  for (const pattern of patterns) {
    const value = html.match(pattern)?.[1];
    if (value) return clean(value.replace(/&amp;/g, '&').replace(/&quot;/g, '"'));
  }
  return undefined;
}
function readJsonLd(html: string): Record<string, unknown>[] {
  const records: Record<string, unknown>[] = [];
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed: unknown = JSON.parse((match[1] || '').trim());
      const visit = (value: unknown) => {
        if (Array.isArray(value)) { value.forEach(visit); return; }
        if (!value || typeof value !== 'object') return;
        const item = value as Record<string, unknown>;
        records.push(item);
        if (item['@graph']) visit(item['@graph']);
        if (item.itemListElement) visit(item.itemListElement);
      };
      visit(parsed);
    } catch { /* Continue with other structured data and page metadata. */ }
  }
  return records;
}
function structuredName(value: unknown): string | undefined {
  if (typeof value === 'string') return clean(value);
  if (value && typeof value === 'object' && 'name' in value && typeof (value as { name?: unknown }).name === 'string') return clean((value as { name: string }).name);
  return undefined;
}
export function parseOpportunityFromHtml(html: string, sourceUrl?: string): Partial<Opportunity> {
  const records = readJsonLd(html);
  const job = records.find(item => {
    const type = item['@type'];
    return (Array.isArray(type) ? type : [type]).some(value => typeof value === 'string' && /JobPosting/i.test(value));
  });
  const structuredTitle = structuredName(job?.title);
  const structuredCompany = structuredName(job?.hiringOrganization);
  const canonical = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1]
    || readMeta(html, 'og:url', 'property');
  const resolvedSource = safeHttpUrl(sourceUrl) || safeHttpUrl(canonical);
  const text = stripHtmlToText(html);
  const parsed = parseOpportunityFromText(text, { sourceUrl: resolvedSource, source: 'URL' });
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const title = structuredTitle
    || readMeta(html, 'og:title', 'property')
    || readMeta(html, 'twitter:title')
    || (h1 ? stripHtmlToText(h1) : undefined)
    || (html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ? stripHtmlToText(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '') : undefined);
  if (title && title.length > 2 && title.length < 180) parsed.title = title.replace(/\s+[|·•]\s+[^|·•]{2,80}$/, '').trim();
  const explicitCompany = structuredCompany || readMeta(html, 'company') || readMeta(html, 'employer');
  if (explicitCompany) parsed.provider = explicitCompany;
  const description = readMeta(html, 'description') || readMeta(html, 'og:description', 'property');
  if (description && description.length > 30) parsed.description = [description, parsed.description].filter(Boolean).join('\n\n').slice(0, 100000);
  if (job) {
    const jobDescription = typeof job.description === 'string' ? stripHtmlToText(job.description) : '';
    if (jobDescription.length > 30) parsed.description = jobDescription.slice(0, 100000);
    const location = job.jobLocation;
    const locations = Array.isArray(location) ? location : location ? [location] : [];
    const placeNames = locations.map(item => {
      if (!item || typeof item !== 'object') return '';
      const address = (item as Record<string, unknown>).address;
      if (!address || typeof address !== 'object') return '';
      const a = address as Record<string, unknown>;
      return [a.addressLocality, a.addressRegion, a.addressCountry].filter(Boolean).join(', ');
    }).filter(Boolean);
    if (placeNames.length) parsed.country = placeNames.join(' / ');
    const employment = Array.isArray(job.employmentType) ? job.employmentType.join(', ') : job.employmentType;
    if (typeof employment === 'string') parsed.employmentType = employment;
    const experience = job.experienceRequirements;
    if (typeof experience === 'string') parsed.experienceRequirement = experience;
    else if (experience && typeof experience === 'object') parsed.experienceRequirement = JSON.stringify(experience).slice(0, 240);
    const salary = job.baseSalary;
    if (typeof salary === 'string') parsed.salaryRange = salary;
    else if (salary && typeof salary === 'object') {
      const salaryRecord = salary as Record<string, unknown>;
      const value = salaryRecord.value && typeof salaryRecord.value === 'object' ? salaryRecord.value as Record<string, unknown> : null;
      const amountText = value ? [value.minValue, value.maxValue || value.value].filter(Boolean).join('–') : '';
      const currency = typeof salaryRecord.currency === 'string' ? salaryRecord.currency : '';
      if (amountText) parsed.salaryRange = [currency, amountText].filter(Boolean).join(' ');
    }
    const validThrough = typeof job.validThrough === 'string' ? job.validThrough : '';
    if (/^\d{4}-\d{2}-\d{2}/.test(validThrough)) parsed.deadline = validThrough.slice(0, 10);
  }
  const anchors = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  const applyAnchor = anchors.find(match => /apply|application portal|submit application|apply now/i.test(stripHtmlToText(match[2] || '')));
  if (applyAnchor) {
    const safe = safeHttpUrl(applyAnchor[1], resolvedSource);
    if (safe) parsed.applicationUrl = safe;
  }
  return parsed;
}
