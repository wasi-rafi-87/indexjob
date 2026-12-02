import type { Job } from './types';
import { normalizeExternalUrl } from './job-links';
import { parseJobFromText, stripHtmlToText } from './job-parser';

export type JobSourceProvider = 'Greenhouse' | 'Lever' | 'Ashby' | 'SmartRecruiters' | 'Workable' | 'Recruitee' | 'Workday' | 'Generic page';

export interface JobSourcePlan {
  provider: JobSourceProvider;
  endpoint: string;
  companyEndpoint?: string;
  matchKey?: string;
  board?: string;
}

function safeEndpoint(value: string): string {
  const safe = normalizeExternalUrl(value);
  if (!safe) throw new Error('The detected job-board endpoint is invalid.');
  return safe;
}

function pathParts(url: URL): string[] {
  return url.pathname.split('/').filter(Boolean).map(part => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
}

/** Detect public, unauthenticated ATS endpoints where a stable posting API exists. */
export function detectJobSource(input: string | URL): JobSourcePlan | null {
  let url: URL;
  try { url = input instanceof URL ? input : new URL(input); } catch { return null; }
  const host = url.hostname.toLowerCase();
  const parts = pathParts(url);

  if (host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io') {
    const board = parts[0];
    const id = parts.find((part, index) => parts[index - 1] === 'jobs') || url.searchParams.get('gh_jid') || '';
    if (board && id && /^\d+$/.test(id)) {
      return { provider: 'Greenhouse', board, matchKey: id, endpoint: safeEndpoint(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${encodeURIComponent(id)}?content=true`), companyEndpoint: safeEndpoint(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}`) };
    }
  }

  if (host === 'jobs.lever.co' || host === 'jobs.eu.lever.co') {
    const company = parts[0];
    const id = parts[1];
    if (company && id) {
      const apiHost = host === 'jobs.eu.lever.co' ? 'api.eu.lever.co' : 'api.lever.co';
      return { provider: 'Lever', board: company, matchKey: id, endpoint: safeEndpoint(`https://${apiHost}/v0/postings/${encodeURIComponent(company)}?mode=json`) };
    }
  }

  if (host === 'jobs.ashbyhq.com') {
    const board = parts[0];
    const id = parts[1];
    if (board) {
      return { provider: 'Ashby', board, matchKey: id, endpoint: safeEndpoint(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`) };
    }
  }

  if (host === 'jobs.smartrecruiters.com' || host === 'careers.smartrecruiters.com') {
    const company = parts[0];
    const rawId = parts[1];
    const id = rawId?.match(/^(\d{6,})/)?.[1] || rawId;
    if (company && id) {
      return { provider: 'SmartRecruiters', board: company, matchKey: id, endpoint: safeEndpoint(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(company)}/postings/${encodeURIComponent(id)}`) };
    }
  }

  if (host === 'apply.workable.com') {
    const account = parts[0]?.toLowerCase() === 'j' ? undefined : parts[0];
    const jIndex = parts.findIndex(part => part.toLowerCase() === 'j');
    const shortcode = jIndex >= 0 ? parts[jIndex + 1] : parts[1];
    if (account) {
      return { provider: 'Workable', board: account, matchKey: shortcode, endpoint: safeEndpoint(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(account)}?details=true`) };
    }
  }

  if (host.endsWith('.recruitee.com') && parts[0]?.toLowerCase() === 'o') {
    const account = host.slice(0, -'.recruitee.com'.length);
    const slug = parts[1];
    if (account && slug) return { provider: 'Recruitee', board: account, matchKey: slug, endpoint: safeEndpoint(`https://${host}/api/offers/`) };
  }

  const workdayHost = host.match(/^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com$/i);
  if (workdayHost) {
    const localeIndex = /^[a-z]{2}-[A-Z]{2}$/i.test(parts[0] || '') ? 1 : 0;
    const site = parts[localeIndex];
    const jobIndex = parts.findIndex((part, index) => index >= localeIndex + 1 && part.toLowerCase() === 'job');
    if (site && jobIndex >= 0) {
      const externalPath = `/${parts.slice(jobIndex).map(encodeURIComponent).join('/')}`;
      const endpoint = safeEndpoint(`${url.origin}/wday/cxs/${encodeURIComponent(workdayHost[1])}/${encodeURIComponent(site)}${externalPath}`);
      return { provider: 'Workday', board: `${workdayHost[1]}/${site}`, matchKey: externalPath, endpoint };
    }
  }

  return null;
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function arrayOfStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(item => typeof item === 'string' ? item.trim() : '').filter(Boolean))];
}

function htmlToPlain(value: unknown): string {
  return typeof value === 'string' ? stripHtmlToText(value) : '';
}

function sourceDate(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function sourceCount(...values: unknown[]): number | undefined {
  const value = values.find(candidate => candidate !== null && candidate !== undefined && candidate !== '');
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function normalizeEmployment(value: unknown): Job['type'] {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>).label || (value as Record<string, unknown>).name || (value as Record<string, unknown>).value : value;
  const text = textValue(raw).toLowerCase();
  if (/intern|apprentice|trainee/.test(text)) return 'Internship';
  if (/part[ -]?time/.test(text)) return 'Part-time';
  if (/contract|freelance|fixed[ -]?term|temporary/.test(text)) return /temporary/.test(text) ? 'Temporary' : 'Contract';
  if (/full[ -]?time|permanent/.test(text)) return 'Full-time';
  return 'Not stated';
}

function normalizePayPeriod(value: unknown): NonNullable<Job['salaryPayPeriod']> {
  const text = textValue(value).toLowerCase();
  if (/hour/.test(text)) return 'Hourly';
  if (/week/.test(text)) return 'Weekly';
  if (/month/.test(text)) return 'Monthly';
  if (/year|annual/.test(text)) return 'Annual';
  return 'Not stated';
}

function salaryFromLever(value: unknown): Pick<Job, 'salaryRange' | 'salaryCurrency' | 'salaryPayPeriod'> | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  const currency = textValue(record.currency);
  const min = Number(record.min);
  const max = Number(record.max);
  if (!currency || !Number.isFinite(min) || !Number.isFinite(max)) return undefined;
  const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  return {
    salaryRange: `${currency.toUpperCase()} ${formatter.format(min)}${max !== min ? ` - ${formatter.format(max)}` : ''}`,
    salaryCurrency: currency.toUpperCase(),
    salaryPayPeriod: normalizePayPeriod(record.interval)
  };
}

function salaryFromAshby(value: unknown): Pick<Job, 'salaryRange' | 'salaryCurrency' | 'salaryPayPeriod'> | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  const entries = Array.isArray(record) ? record : [record];
  const line = entries.map(item => {
    if (!item || typeof item !== 'object') return '';
    const obj = item as Record<string, unknown>;
    return textValue(obj.compensationTierSummary) || textValue(obj.summary) || textValue(obj.formattedCompensation);
  }).filter(Boolean)[0];
  if (!line) return undefined;
  const parsed = parseJobFromText(`Compensation: ${line}`);
  return parsed.salaryRange && parsed.salaryRange !== 'N/A'
    ? { salaryRange: parsed.salaryRange, salaryCurrency: parsed.salaryCurrency, salaryPayPeriod: parsed.salaryPayPeriod }
    : { salaryRange: line, salaryPayPeriod: 'Not stated' };
}

function parseLever(record: Record<string, unknown>, sourceUrl: string): Partial<Job> {
  const categories = (record.categories && typeof record.categories === 'object' ? record.categories : {}) as Record<string, unknown>;
  const lists = Array.isArray(record.lists) ? record.lists as Array<Record<string, unknown>> : [];
  const listText = lists.map(list => `${textValue(list.text)}\n${htmlToPlain(list.content)}`).filter(Boolean);
  const description = [textValue(record.descriptionPlain) || htmlToPlain(record.description), ...listText].filter(Boolean).join('\n\n');
  const location = textValue(categories.location) || (record.workplaceType === 'remote' ? 'Remote' : 'Not stated');
  const type = normalizeEmployment(categories.commitment);
  const base = parseJobFromText(`${textValue(record.text)}\n${textValue(categories.team)}\n${textValue(categories.department)}\n${location}\n${description}`, { sourceUrl });
  const skills = arrayOfStrings(record.skills);
  const salary = salaryFromLever(record.salaryRange);
  const requirements = lists.filter(list => /require|qualif|what you|must have|need/i.test(textValue(list.text))).flatMap(list => htmlToPlain(list.content).split(/\n|•|;/).map(x => x.trim()).filter(Boolean));
  const responsibilities = lists.filter(list => /responsib|what you.?ll do|role|day.to.day/i.test(textValue(list.text))).flatMap(list => htmlToPlain(list.content).split(/\n|•|;/).map(x => x.trim()).filter(Boolean));
  return {
    ...base,
    title: textValue(record.text) || base.title,
    postedAt: sourceDate(record.createdAt) || base.postedAt,
    company: textValue(record.company) || textValue(record.companyName) || base.company,
    location,
    type: type !== 'Not stated' ? type : base.type,
    workStyle: /remote|anywhere|distributed/i.test(location) ? 'Remote' : base.workStyle,
    salaryRange: salary?.salaryRange || base.salaryRange,
    salaryCurrency: salary?.salaryCurrency || base.salaryCurrency,
    salaryPayPeriod: salary?.salaryPayPeriod || base.salaryPayPeriod,
    description: description || base.description,
    requiredSkills: [...new Set([...(base.requiredSkills || []), ...skills])].slice(0, 250),
    requirements: [...new Set([...(base.requirements || []), ...requirements])].slice(0, 250),
    responsibilities: [...new Set([...(base.responsibilities || []), ...responsibilities])].slice(0, 250),
    applyUrl: textValue(record.applyUrl) || textValue(record.hostedUrl) || undefined,
    sourceUrl,
    fetchMethod: 'fetched_url'
  };
}

function parseGreenhouse(record: Record<string, unknown>, sourceUrl: string): Partial<Job> {
  const description = htmlToPlain(record.content);
  const locationRecord = record.location && typeof record.location === 'object' ? record.location as Record<string, unknown> : {};
  const departments = Array.isArray(record.departments) ? (record.departments as Array<Record<string, unknown>>).map(x => textValue(x.name)).filter(Boolean) : [];
  const offices = Array.isArray(record.offices) ? (record.offices as Array<Record<string, unknown>>).map(x => textValue(x.name)).filter(Boolean) : [];
  const fullText = [description, departments.join(', '), offices.join(', ')].filter(Boolean).join('\n');
  const base = parseJobFromText(`${textValue(record.title)}\n${textValue(locationRecord.name)}\n${fullText}`, { sourceUrl });
  return {
    ...base,
    title: textValue(record.title) || base.title,
    location: textValue(locationRecord.name) || offices.join(', ') || base.location,
    description: fullText || base.description,
    department: departments.join(', ') || base.department,
    applyUrl: textValue(record.absolute_url) || sourceUrl,
    sourceUrl,
    fetchMethod: 'fetched_url'
  };
}

function parseAshby(record: Record<string, unknown>, sourceUrl: string): Partial<Job> {
  const description = textValue(record.descriptionPlain) || htmlToPlain(record.descriptionHtml);
  const location = textValue(record.location) || textValue(record.locationName) || 'Not stated';
  const employment = normalizeEmployment(record.employmentType);
  const base = parseJobFromText(`${textValue(record.title)}\n${location}\n${textValue(record.department)}\n${textValue(record.team)}\n${description}`, { sourceUrl });
  const workplace = textValue(record.workplaceType).toLowerCase();
  const salary = salaryFromAshby(record.compensation);
  return {
    ...base,
    title: textValue(record.title) || base.title,
    postedAt: sourceDate(record.publishedAt) || base.postedAt,
    company: textValue(record.companyName) || textValue(record.organizationName) || base.company,
    location,
    type: employment !== 'Not stated' ? employment : base.type,
    workStyle: record.isRemote === true || workplace.includes('remote') ? 'Remote' : /hybrid/.test(workplace) ? 'Hybrid' : workplace.includes('onsite') || workplace.includes('on-site') ? 'On-site' : base.workStyle,
    salaryRange: salary?.salaryRange || base.salaryRange,
    salaryCurrency: salary?.salaryCurrency || base.salaryCurrency,
    salaryPayPeriod: salary?.salaryPayPeriod || base.salaryPayPeriod,
    department: [textValue(record.department), textValue(record.team)].filter(Boolean).join(' / ') || base.department,
    description: description || base.description,
    applyUrl: textValue(record.applyUrl) || textValue(record.jobUrl) || sourceUrl,
    sourceUrl,
    fetchMethod: 'fetched_url'
  };
}

function parseSmartRecruiters(record: Record<string, unknown>, sourceUrl: string): Partial<Job> {
  const company = record.company && typeof record.company === 'object' ? record.company as Record<string, unknown> : {};
  const location = record.location && typeof record.location === 'object' ? record.location as Record<string, unknown> : {};
  const jobAd = record.jobAd && typeof record.jobAd === 'object' ? record.jobAd as Record<string, unknown> : {};
  const sections = Array.isArray(jobAd.sections) ? jobAd.sections as Array<Record<string, unknown>> : [];
  const sectionLines = sections.map(section => `${textValue(section.title)}\n${htmlToPlain(section.text)}`).filter(Boolean);
  const description = sectionLines.join('\n\n');
  const address = [textValue(location.city), textValue(location.region), textValue(location.country)].filter(Boolean).join(', ');
  const employment = normalizeEmployment(record.typeOfEmployment || record.employmentType);
  const base = parseJobFromText(`${textValue(record.name)}\n${address}\n${description}`, { sourceUrl });
  return {
    ...base,
    title: textValue(record.name) || base.title,
    postedAt: sourceDate(record.releasedDate) || base.postedAt,
    company: textValue(company.name) || base.company,
    location: address || base.location,
    type: employment !== 'Not stated' ? employment : base.type,
    description: description || base.description,
    requirements: [...new Set([...(base.requirements || []), ...sections.filter(x => /require|qualif/i.test(textValue(x.title))).flatMap(x => htmlToPlain(x.text).split(/\n|•/).map(y => y.trim()).filter(Boolean))])].slice(0, 250),
    applyUrl: textValue(record.applyUrl) || textValue(record.ref) || sourceUrl,
    companyUrl: textValue(company.url) || undefined,
    sourceUrl,
    fetchMethod: 'fetched_url'
  };
}

function parseWorkable(record: Record<string, unknown>, sourceUrl: string): Partial<Job> {
  const description = textValue(record.description) || htmlToPlain(record.descriptionHtml);
  const locationRecord = record.location && typeof record.location === 'object' ? record.location as Record<string, unknown> : {};
  const location = (typeof record.location === 'string' ? textValue(record.location) : '') || [textValue(locationRecord.city) || textValue(record.city), textValue(locationRecord.region) || textValue(record.state), textValue(locationRecord.country) || textValue(record.country)].filter(Boolean).join(', ') || textValue(locationRecord.location_str) || 'Not stated';
  const base = parseJobFromText(`${textValue(record.title)}\n${location}\n${description}`, { sourceUrl });
  const type = normalizeEmployment(record.employment_type || record.employmentType);
  return {
    ...base,
    title: textValue(record.title) || base.title,
    postedAt: sourceDate(record.published_on) || base.postedAt,
    applicantsCount: sourceCount(record.applicantsCount, record.applicantCount, record.applicationsCount) ?? base.applicantsCount,
    company: textValue(record.account_name) || base.company,
    location,
    department: textValue(record.department) || base.department,
    type: type !== 'Not stated' ? type : base.type,
    workStyle: record.telecommuting === true || textValue(record.workplace_type).toLowerCase() === 'remote' ? 'Remote' : textValue(record.workplace_type).toLowerCase() === 'hybrid' ? 'Hybrid' : textValue(record.workplace_type).toLowerCase().replace('_', '-') === 'on-site' ? 'On-site' : base.workStyle,
    description: description || base.description,
    applyUrl: textValue(record.url) || textValue(record.application_url) || sourceUrl,
    sourceUrl,
    fetchMethod: 'fetched_url'
  };
}

function parseRecruitee(record: Record<string, unknown>, sourceUrl: string): Partial<Job> {
  const description = textValue(record.description) || htmlToPlain(record.descriptionHtml);
  const locationRecord = record.location && typeof record.location === 'object' ? record.location as Record<string, unknown> : {};
  const locations = Array.isArray(record.locations) ? (record.locations as Array<Record<string, unknown>>).map(location => [textValue(location.city), textValue(location.country)].filter(Boolean).join(', ')).filter(Boolean) : [];
  const location = [textValue(locationRecord.city), textValue(locationRecord.country)].filter(Boolean).join(', ') || textValue(record.location) || locations.join(' / ') || 'Not stated';
  const base = parseJobFromText(`${textValue(record.title)}\n${location}\n${description}\n${textValue(record.requirements)}`, { sourceUrl });
  const applyUrl = textValue(record.careers_apply_url) || textValue(record.apply_url) || textValue(record.careers_url) || sourceUrl;
  return { ...base, title: textValue(record.title) || base.title, location, description: description || base.description, requirements: Array.isArray(record.requirements) ? arrayOfStrings(record.requirements) : base.requirements, applyUrl, sourceUrl, fetchMethod: 'fetched_url' };
}

function parseWorkday(record: Record<string, unknown>, sourceUrl: string): Partial<Job> {
  const info = record.jobPostingInfo && typeof record.jobPostingInfo === 'object' ? record.jobPostingInfo as Record<string, unknown> : record;
  const description = htmlToPlain(info.jobDescription) || htmlToPlain(info.jobPostingDescription) || htmlToPlain(info.description) || '';
  const locations = [textValue(info.location), ...(Array.isArray(info.additionalLocations) ? info.additionalLocations.map(textValue) : [])].filter(Boolean);
  const location = [...new Set(locations)].join(' / ') || 'Not stated';
  const timeType = textValue(info.timeType) || textValue(info.employmentType);
  const employment = normalizeEmployment(timeType);
  const base = parseJobFromText(`${textValue(info.title)}\n${location}\n${description}\n${textValue(info.jobFamily)}\n${textValue(info.jobProfile)}`, { sourceUrl });
  const remoteType = textValue(info.remoteType).toLowerCase();
  return {
    ...base,
    title: textValue(info.title) || textValue(info.jobTitle) || base.title,
    company: textValue(info.companyName) || textValue(info.company) || base.company,
    location,
    type: employment !== 'Not stated' ? employment : base.type,
    workStyle: /remote|virtual/.test(remoteType) ? 'Remote' : /hybrid/.test(remoteType) ? 'Hybrid' : base.workStyle,
    description: description || base.description,
    department: textValue(info.jobFamilyGroup) || textValue(info.jobFamily) || base.department,
    requiredEducation: info.education ? [textValue(info.education)] : base.requiredEducation,
    minimumYearsExperience: Number(info.yearsOfExperience) > 0 ? Number(info.yearsOfExperience) : base.minimumYearsExperience,
    applyUrl: textValue(info.externalUrl) || sourceUrl,
    sourceUrl,
    fetchMethod: 'fetched_url'
  };
}

/** Convert an ATS's public response to the same normalized Job shape as ordinary pages. */
export function parseJobFromSourceApi(provider: JobSourceProvider, payload: unknown, sourceUrl: string, matchKey?: string): Partial<Job> | null {
  if (!payload || typeof payload !== 'object') return null;
  if (provider === 'Greenhouse') return parseGreenhouse(payload as Record<string, unknown>, sourceUrl);
  if (provider === 'Lever') {
    const postings = Array.isArray(payload) ? payload as Array<Record<string, unknown>> : [payload as Record<string, unknown>];
    const match = postings.find(posting => {
      const hosted = textValue(posting.hostedUrl);
      const id = textValue(posting.id);
      return !matchKey || id === matchKey || hosted.endsWith(`/${matchKey}`) || hosted.includes(`/${matchKey}/`);
    });
    return match ? parseLever(match, sourceUrl) : null;
  }
  if (provider === 'SmartRecruiters') return parseSmartRecruiters(payload as Record<string, unknown>, sourceUrl);
  if (provider === 'Ashby') {
    const root = payload as Record<string, unknown>;
    const jobs = Array.isArray(root.jobs) ? root.jobs as Array<Record<string, unknown>> : Array.isArray(payload) ? payload as Array<Record<string, unknown>> : [];
    const match = jobs.find(job => {
      const ids = [textValue(job.id), textValue(job.jobId), textValue(job.jobUrl), textValue(job.applyUrl)];
      return !matchKey || ids.some(value => value === matchKey || value.endsWith(`/${matchKey}`));
    }) || (textValue(root.title) ? root : null);
    return match ? parseAshby(match, sourceUrl) : null;
  }
  if (provider === 'Workable') {
    const root = payload as Record<string, unknown>;
    const jobs = Array.isArray(root.jobs) ? root.jobs as Array<Record<string, unknown>> : [];
    const match = jobs.find(job => !matchKey || textValue(job.shortcode) === matchKey || textValue(job.code) === matchKey || textValue(job.id) === matchKey);
    if (!match) return null;
    const parsed = parseWorkable(match, sourceUrl);
    return { ...parsed, company: textValue(root.name) || textValue(root.account_name) || parsed.company };
  }
  if (provider === 'Recruitee') {
    const root = payload as Record<string, unknown>;
    const offers = Array.isArray(payload) ? payload as Array<Record<string, unknown>> : Array.isArray(root.offers) ? root.offers as Array<Record<string, unknown>> : [];
    const match = offers.find(offer => !matchKey || textValue(offer.slug) === matchKey || textValue(offer.careers_url).endsWith(`/${matchKey}`) || textValue(offer.id) === matchKey);
    return match ? parseRecruitee(match, sourceUrl) : null;
  }
  if (provider === 'Workday') return parseWorkday(payload as Record<string, unknown>, sourceUrl);
  return null;
}

/** Extracts an employer name from common public ATS board metadata shapes. */
export function companyNameFromBoardPayload(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const root = payload as Record<string, unknown>;
  const candidates = [root.name, root.companyName, root.company_name, root.organizationName, root.account_name];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    if (candidate && typeof candidate === 'object') {
      const nested = candidate as Record<string, unknown>;
      const name = textValue(nested.name) || textValue(nested.displayName);
      if (name) return name;
    }
  }
  return undefined;
}

/** Converts an ATS board/tenant slug to a reviewable label, never a verified legal name. */
export function companyLabelFromBoardSlug(slug: string): string | undefined {
  const cleaned = slug.trim().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');
  if (!cleaned || /^(careers|jobs|apply|workday|boards|company)$/i.test(cleaned)) return undefined;
  return cleaned.replace(/\b[a-z]/g, letter => letter.toUpperCase());
}
