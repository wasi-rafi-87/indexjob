import type { Job, JobExtractionAudit, JobExtractionField, JobExtractionFieldStatus } from './types';

const FIELD_DEFINITIONS: Array<{
  key: string;
  label: string;
  value: (job: Partial<Job>) => string | undefined;
  cue: RegExp;
  evidence?: (job: Partial<Job>) => string | undefined;
}> = [
  { key: 'company', label: 'Company / hiring organization', value: j => j.company && j.company !== 'Company not identified' ? j.company : undefined, cue: /\b(company|employer|organization|about us|our team|who we are|hiring organization)\b/i, evidence: j => j.metadataEvidence?.company === 'Inferred' ? 'Inferred from the job-board tenant or posting domain. Confirm the employer’s display name.' : undefined },
  { key: 'title', label: 'Job title', value: j => j.title && j.title !== 'Untitled role' ? j.title : undefined, cue: /\b(job title|position|role|we are hiring|job opening|career opportunity|vacancy)\b/i },
  { key: 'industry', label: 'Industry', value: j => j.industry && j.industry !== 'Unclassified' ? j.industry : undefined, cue: /\b(industry|sector|business|bank|finance|consulting|software|healthcare|retail|manufacturing)\b/i, evidence: j => j.industryEvidence === 'Inferred' ? 'Inferred from employer or posting language' : undefined },
  { key: 'department', label: 'Department / team', value: j => j.department && j.department !== 'Not stated' && j.department !== 'Unclassified' && j.department !== j.industry ? j.department : undefined, cue: /\b(department|team|function|business unit|reports to|division)\b/i },
  { key: 'location', label: 'Location', value: j => j.location && j.location !== 'Not stated' ? j.location : undefined, cue: /\b(location|based in|office|city|country|remote|hybrid|onsite|on-site|workplace)\b/i },
  { key: 'employmentType', label: 'Employment type', value: j => j.type && j.type !== 'Not stated' ? j.type : undefined, cue: /\b(full[ -]?time|part[ -]?time|contract(?:or)?|temporary|internship|apprentice|freelance|permanent|employment type|commitment)\b/i },
  { key: 'workStyle', label: 'Work arrangement', value: j => j.workStyle && j.workStyle !== 'Not stated' ? j.workStyle : undefined, cue: /\b(remote|hybrid|on[ -]?site|in[ -]office|distributed|work from home|work arrangement|telecommut)\b/i },
  { key: 'seniority', label: 'Seniority level', value: j => j.experienceLevel && j.experienceLevel !== 'Not stated' ? j.experienceLevel : undefined, cue: /\b(intern|entry[ -]?level|junior|mid[ -]?level|senior|staff|lead|principal|director|years? of experience|experience level)\b/i, evidence: j => j.metadataEvidence?.seniority === 'Inferred' ? 'Inferred from role title or experience threshold' : undefined },
  { key: 'salary', label: 'Salary / compensation', value: j => j.salaryRange && j.salaryRange !== 'N/A' ? j.salaryRange : undefined, cue: /\b(salary|compensation|remuneration|pay range|base pay|stipend|salary range|negotiable|competitive pay|market[- ]based)\b/i },
  { key: 'salaryPeriod', label: 'Salary pay period', value: j => j.salaryPayPeriod && j.salaryPayPeriod !== 'Not stated' ? j.salaryPayPeriod : undefined, cue: /\b(per hour|hourly|per week|weekly|per month|monthly|per year|annually|annual salary|yearly)\b/i },
  { key: 'equity', label: 'Equity / stock compensation', value: j => j.equity && !['N/A', 'Not stated'].includes(j.equity) ? j.equity : undefined, cue: /\b(equity|stock options?|shares?|esop|rsu|restricted stock)\b/i },
  { key: 'minimumExperience', label: 'Minimum experience', value: j => typeof j.minimumYearsExperience === 'number' ? `${j.minimumYearsExperience} years` : undefined, cue: /\b(years? of (?:relevant |professional )?experience|minimum experience|experience required|experience in)\b/i },
  { key: 'education', label: 'Education requirement', value: j => j.requiredEducation?.length ? j.requiredEducation.join('; ') : undefined, cue: /\b(degree|bachelor|master|phd|doctorate|diploma|education|academic qualification|graduation|graduate)\b/i },
  { key: 'requiredSkills', label: 'Required skills', value: j => j.requiredSkills?.length ? j.requiredSkills.join(', ') : undefined, cue: /\b(required skills|technical skills|key skills|proficient|experience with|knowledge of|must have|you have)\b/i },
  { key: 'preferredSkills', label: 'Preferred skills', value: j => j.preferredSkills?.length ? j.preferredSkills.join(', ') : undefined, cue: /\b(preferred|nice to have|bonus|good to have|desirable)\b/i },
  { key: 'requirements', label: 'Requirements / qualifications', value: j => j.requirements?.length ? j.requirements.join('; ') : undefined, cue: /\b(requirements?|qualifications?|what you(?:'|’)ll need|must have|minimum qualifications)\b/i },
  { key: 'responsibilities', label: 'Responsibilities / duties', value: j => j.responsibilities?.length ? j.responsibilities.join('; ') : undefined, cue: /\b(responsibilities|what you(?:'|’)ll do|your role|duties|key accountabilities)\b/i },
  { key: 'perks', label: 'Benefits / perks', value: j => j.perks?.length ? j.perks.join('; ') : undefined, cue: /\b(benefits|perks|what we offer|employee benefits|health insurance|paid leave|wellness allowance)\b/i },
  { key: 'visaSponsorship', label: 'Visa sponsorship / work authorization', value: j => j.visaSponsorship && j.visaSponsorship !== 'Not stated' ? j.visaSponsorship : undefined, cue: /\b(visa|sponsorship|work authorization|right to work|work permit|immigration)\b/i },
  { key: 'companyWebsite', label: 'Company website', value: j => j.companyUrl || undefined, cue: /\b(company website|official website|employer website|visit us|company url)\b/i },
  { key: 'applicationUrl', label: 'Application link', value: j => j.applyUrl || undefined, cue: /\b(apply now|apply here|application|submit your application|apply at|apply link|apply online)\b/i },
  { key: 'applicationEmail', label: 'Application email', value: j => j.applicationEmail || undefined, cue: /\b(email|send your (?:cv|resume|application)|mailto:|e-mail)\b/i },
  { key: 'deadline', label: 'Application deadline', value: j => j.deadline || undefined, cue: /\b(deadline|apply by|applications close|closing date|last date|due date)\b/i },
  { key: 'postedDate', label: 'Posting date / age', value: j => j.postedAt || (typeof j.postedDaysAgo === 'number' ? `${j.postedDaysAgo} days ago` : undefined), cue: /\b(posted|published|date posted|date published|days ago|weeks ago)\b/i },
  { key: 'applicants', label: 'Applicant count', value: j => typeof j.applicantsCount === 'number' ? String(j.applicantsCount) : undefined, cue: /\b(applicants?|applications received|people applied)\b/i }
];

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function isReadableJobPostingPage(args: { pageText: string; job: Partial<Job> }): boolean {
  const text = normalize(args.pageText || '');
  if (text.length < 90) return false;
  const opening = text.slice(0, 12_000).toLowerCase();
  if (/\b(access denied|verify you are human|checking your browser|enable javascript and cookies|captcha|security challenge|sign in to continue|log in to continue|request blocked|temporarily unavailable)\b/i.test(opening)) return false;
  const hasPostingSignals = /\b(job description|responsibilities|qualifications|requirements|apply now|apply for this job|employment type|salary range|what you will do|what you’ll do|what we are looking for|job overview)\b/i.test(opening);
  const hasIdentity = Boolean(args.job.title && args.job.title !== 'Untitled role' && !/^(sign in|login|register|access denied|careers?|jobs?|job search|home)$/i.test(args.job.title.trim()) && args.job.company && args.job.company !== 'Company not identified');
  return hasPostingSignals || hasIdentity;
}

/**
 * Evidence ledger: only calls a field "Not Mentioned" when the accessible source was
 * actually read and the source contains no cue for that field. Otherwise it stays
 * "Needs Review" or "Unable to Verify", never silently fabricated.
 */
export function buildJobExtractionAudit(args: {
  job: Partial<Job>;
  sourceText: string;
  provider: string;
  method: JobExtractionAudit['method'];
  sourceReadable: boolean;
  warnings?: string[];
  now?: Date;
}): JobExtractionAudit {
  const sourceText = normalize(args.sourceText || '');
  const fields: JobExtractionField[] = FIELD_DEFINITIONS.map(definition => {
    const value = definition.value(args.job);
    const evidence = definition.evidence?.(args.job);
    if (value) return { key: definition.key, label: definition.label, status: evidence ? 'Inferred' : 'Found', value, evidence };
    if (!args.sourceReadable) return { key: definition.key, label: definition.label, status: 'Unable to Verify' };
    if (!definition.cue.test(sourceText)) return { key: definition.key, label: definition.label, status: 'Not Mentioned' };
    return { key: definition.key, label: definition.label, status: 'Needs Review', evidence: 'Related wording exists in the source, but a reliable value was not isolated.' };
  });
  const warnings = [...new Set((args.warnings || []).map(x => x.trim()).filter(Boolean))];
  const found = fields.filter(f => f.status === 'Found' || f.status === 'Inferred').length;
  const needsReview = fields.filter(f => f.status === 'Needs Review').length;
  const unable = fields.filter(f => f.status === 'Unable to Verify').length;
  const notMentioned = fields.filter(f => f.status === 'Not Mentioned').length;
  const outcome = !args.sourceReadable || found < 5
    ? 'Limited extraction'
    : (needsReview > 0 || found < 12)
      ? 'Partial extraction'
      : 'Strong extraction';
  return {
    provider: args.provider,
    method: args.method,
    outcome,
    fetchedAt: (args.now || new Date()).toISOString(),
    fieldsFound: found,
    fieldsNotMentioned: notMentioned,
    fieldsNeedReview: needsReview,
    fieldsUnableToVerify: unable,
    fields,
    warnings
  };
}
