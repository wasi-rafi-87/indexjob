import {
  Opportunity,
  Job,
  UserProfileAssessment,
  ScoreBreakdown,
  JobAssessmentResult,
  PrepChecklist,
  StatusAssurance,
  WorkProgressSummary,
  LinkedInConnection,
  AssessmentFactorId,
  JobClarificationCategory,
  JobClarificationAnswer,
  JobFitFactor,
  JobFitFactorAssessment,
  JobEligibilityAssessment,
  JobApplicationPathway
} from './types';

export const DEFAULT_ASSESSMENT_WEIGHTS: Record<AssessmentFactorId, number> = {
  responsibilities: 5,
  skills: 5,
  experience: 4,
  education: 3,
  industry: 3,
  seniority: 3,
  transferability: 3,
  careerAlignment: 3
};

/** Normalize legacy 0–30 weights once; current 1–5 values remain exact and distinct. */
export function normalizeAssessmentWeights(
  saved?: Partial<Record<AssessmentFactorId, number>> | null
): Record<AssessmentFactorId, number> {
  const normalized = {} as Record<AssessmentFactorId, number>;
  (Object.keys(DEFAULT_ASSESSMENT_WEIGHTS) as AssessmentFactorId[]).forEach(id => {
    const value = Number(saved?.[id]);
    if (!Number.isFinite(value)) normalized[id] = DEFAULT_ASSESSMENT_WEIGHTS[id];
    else if (Number.isInteger(value) && value >= 1 && value <= 5) normalized[id] = value;
    else normalized[id] = Math.max(1, Math.min(5, 1 + Math.round(Math.max(0, Math.min(30, value)) * 4 / 30)));
  });
  return normalized;
}

export const ASSESSMENT_FACTOR_DEFINITIONS: Array<{ id: AssessmentFactorId; label: string; definition: string }> = [
  { id: 'responsibilities', label: 'Responsibility match', definition: 'How closely documented work and project responsibilities match the actual duties in this posting.' },
  { id: 'skills', label: 'Skills alignment', definition: 'Direct evidence for the role’s required and preferred capabilities. Required skills carry the greatest influence.' },
  { id: 'experience', label: 'Relevant experience', definition: 'Whether relevant work scope and recorded experience meet the employer’s stated expectations.' },
  { id: 'education', label: 'Education alignment', definition: 'Whether the recorded degree, discipline or accepted equivalent meets the education requirement actually stated for this role.' },
  { id: 'industry', label: 'Industry knowledge', definition: 'Evidence of familiarity with the employer’s industry, customers, products or operating environment.' },
  { id: 'seniority', label: 'Seniority alignment', definition: 'Fit between the candidate’s recorded career level and the role’s responsibility scope.' },
  { id: 'transferability', label: 'Transferable capabilities', definition: 'Whether adjacent capabilities can credibly transfer. Transfer is never presented as direct experience.' },
  { id: 'careerAlignment', label: 'Career & preference alignment', definition: 'Fit with target direction, preferred sectors, role type, work preferences and comparable compensation.' }
];

export const DEFAULT_USER_PROFILE: UserProfileAssessment = {
  fullName: '', targetRole: '', educationBackground: [], yearsOfExperience: 0,
  experienceEvidence: 'Not stated', currentSeniority: 'Not specified', primarySkills: [], secondarySkills: [],
  shippedProjectsCount: 0, notableProjects: [], visaStatus: 'Not specified',
  preferredWorkType: 'Not specified', riskTolerance: 'Not specified',
  // Initial decision settings reflect the user's stated search constraints.
  // They remain editable and do not fabricate skills, work history or authorization.
  minSalaryExpectation: 40000, weeklyPreparationHours: 0, salaryCurrency: 'BDT', salaryPayPeriod: 'Monthly',
  workExperience: '', cvSummary: '',
  profileLocation: 'Dhaka, Bangladesh',
  preferredLocations: ['Dhaka, Bangladesh'],
  preferredWorkStyles: ['Remote', 'Hybrid', 'On-site'],
  personalWorkPriorities: ['Quick hiring / immediate start', 'Meaningful impact', 'Compensation growth', 'Work-life boundaries', 'Autonomy'],
  excludedRoleKeywords: ['commission-only', 'performance-only', 'cold calling', 'outbound sales', 'aggressive targets'],
  pressurePreference: 'Predictable',
  shiftPreference: ['Standard business hours', 'Flexible hours', 'Evening shift', 'Night shift'],
  relocationPreference: 'Conditional'
};

export function createDefaultChecklist(job: Partial<Job>): PrepChecklist {
  const isAppliedOrFurther =
    job.stage === 'applied' || job.stage === 'interview' || job.stage === 'offer';
  const hasSchedule = !!job.scheduledData;
  return {
    jdReviewed: Boolean(job.checklist?.jdReviewed ?? false),
    dnaMatched: Boolean(job.checklist?.dnaMatched ?? false),
    scheduleLocked: Boolean(job.checklist?.scheduleLocked ?? hasSchedule),
    networkMapped: Boolean(job.checklist?.networkMapped ?? false),
    artifactTailored: Boolean(job.checklist?.artifactTailored ?? isAppliedOrFurther),
    submitted: Boolean(job.checklist?.submitted ?? isAppliedOrFurther)
  };
}

export function deriveStatusAssurance(job: Job): StatusAssurance {
  if (job.stage === 'offer') return 'offer_received';
  if (job.stage === 'interview') return 'interviewing';
  if (job.stage === 'applied' || job.checklist?.submitted) return 'applied';
  if (job.scheduledData || job.status === 'scheduled') return 'scheduled';
  return 'unscheduled';
}

export function syncJobLifecycle(job: Job): Job {
  const checklist = createDefaultChecklist(job);
  if (job.scheduledData) checklist.scheduleLocked = true;
  if (job.stage === 'applied' || job.stage === 'interview' || job.stage === 'offer') {
    checklist.submitted = true;
  }
  const statusAssurance = deriveStatusAssurance({ ...job, checklist });
  const status: Job['status'] =
    statusAssurance === 'applied' || statusAssurance === 'interviewing' || statusAssurance === 'offer_received'
      ? 'applied'
      : statusAssurance === 'scheduled'
      ? 'scheduled'
      : 'canvas';

  return {
    ...job,
    checklist,
    statusAssurance,
    status
  };
}

export function applyStageTransition(job: Job, targetStage: Job['stage']): Job {
  const checklist = createDefaultChecklist(job);
  if (targetStage === 'applied' || targetStage === 'interview' || targetStage === 'offer') {
    checklist.submitted = true;
  } else if (targetStage === 'shortlist') {
    checklist.submitted = false;
  }
  return syncJobLifecycle({
    ...job,
    stage: targetStage,
    checklist
  });
}

export function applyScheduleUpdate(
  job: Job,
  scheduleData: NonNullable<Job['scheduledData']>
): Job {
  const checklist = createDefaultChecklist(job);
  checklist.scheduleLocked = true;
  return syncJobLifecycle({
    ...job,
    scheduledData: { appointedDate: scheduleData.appointedDate, action: scheduleData.action },
    checklist,
    status: 'scheduled'
  });
}

export function toggleChecklistStep(
  job: Job,
  step: keyof PrepChecklist
): Job {
  const current = createDefaultChecklist(job);
  const nextChecklist: PrepChecklist = {
    ...current,
    [step]: !current[step]
  };
  let nextStage = job.stage;
  if (step === 'submitted' && nextChecklist.submitted && job.stage === 'shortlist') {
    nextStage = 'applied';
  }
  return syncJobLifecycle({
    ...job,
    stage: nextStage,
    checklist: nextChecklist
  });
}

export function computeWorkProgress(
  job: Job,
  matchingConnectionsCount = 0
): WorkProgressSummary {
  const cl = createDefaultChecklist(job);
  const effectiveNetworkMapped = cl.networkMapped || matchingConnectionsCount > 0;
  const steps = [
    cl.jdReviewed,
    cl.dnaMatched,
    cl.scheduleLocked || Boolean(job.scheduledData),
    effectiveNetworkMapped,
    cl.artifactTailored,
    cl.submitted || job.stage !== 'shortlist'
  ];
  const completedSteps = steps.filter(Boolean).length;
  const totalSteps = steps.length;
  const percent = Math.round((completedSteps / totalSteps) * 100);

  let tierLabel: WorkProgressSummary['tierLabel'] = 'Untouched';
  if (percent >= 83) tierLabel = 'Execution Ready';
  else if (effectiveNetworkMapped) tierLabel = 'Warm Path';
  else if (cl.scheduleLocked || Boolean(job.scheduledData)) tierLabel = 'Scheduled';
  else if (completedSteps >= 2) tierLabel = 'Calibrated';

  return {
    completedSteps,
    totalSteps,
    percent,
    tierLabel
  };
}

const COMPANY_LEGAL_SUFFIXES = new Set([
  'inc', 'incorporated', 'llc', 'ltd', 'limited', 'plc', 'corp', 'corporation',
  'company', 'co'
]);

function companyTokens(value: string | null | undefined): string[] {
  const normalized = String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  if (!normalized) return [];
  const tokens = normalized.split(' ');
  if (tokens[0] === 'the' && tokens.length > 1) tokens.shift();
  while (tokens.length > 1 && COMPANY_LEGAL_SUFFIXES.has(tokens[tokens.length - 1])) tokens.pop();
  return tokens;
}

function containsTokenSequence(container: string[], candidate: string[]): boolean {
  if (!candidate.length || candidate.length > container.length) return false;
  for (let start = 0; start <= container.length - candidate.length; start += 1) {
    if (candidate.every((token, index) => container[start + index] === token)) return true;
  }
  return false;
}

/** Employer matching shared by job and Network views; avoids empty-name and mid-word false matches. */
export function companiesMatch(left: string | null | undefined, right: string | null | undefined): boolean {
  const leftTokens = companyTokens(left);
  const rightTokens = companyTokens(right);
  if (!leftTokens.length || !rightTokens.length) return false;
  if (leftTokens.join(' ') === rightTokens.join(' ')) return true;

  const shorter = leftTokens.length <= rightTokens.length ? leftTokens : rightTokens;
  const longer = leftTokens.length <= rightTokens.length ? rightTokens : leftTokens;
  // Very short acronyms (e.g. "AI") must match as the whole employer name, not
  // merely appear inside unrelated names such as "Mailroom".
  if (shorter.length === 1 && shorter[0].length <= 2) return false;
  return containsTokenSequence(longer, shorter);
}

export function findMatchingConnections(
  job: Job,
  connections: LinkedInConnection[]
): LinkedInConnection[] {
  return connections.filter((connection) => companiesMatch(job.company, connection.company));
}

export function findJobsForConnection(
  connection: LinkedInConnection,
  jobs: Job[]
): Job[] {
  return jobs.filter((job) => companiesMatch(connection.company, job.company));
}

export function buildConnectionsByJobMap(
  jobs: Job[],
  connections: LinkedInConnection[]
): Record<string, LinkedInConnection[]> {
  const map: Record<string, LinkedInConnection[]> = {};
  for (const job of jobs) {
    map[job.id] = findMatchingConnections(job, connections);
  }
  return map;
}

export function sortScheduledJobs(jobs: Job[]): Job[] {
  return [...jobs].sort((a, b) => {
    const da = a.scheduledData?.appointedDate || a.deadline || '9999-12-31';
    const db = b.scheduledData?.appointedDate || b.deadline || '9999-12-31';
    return da.localeCompare(db);
  });
}

const ORDERED_CONNECTION_STATUSES: LinkedInConnection['actionStatus'][] = [
  'To Investigate',
  'Make Project Proposal',
  'Invite for Warm Session',
  'Warm Intro Active',
  'Connected / Engaged'
];

export function nextConnectionStatus(
  current: LinkedInConnection['actionStatus']
): LinkedInConnection['actionStatus'] {
  const idx = ORDERED_CONNECTION_STATUSES.indexOf(current);
  if (idx === -1 || idx >= ORDERED_CONNECTION_STATUSES.length - 1) {
    return 'Connected / Engaged';
  }
  return ORDERED_CONNECTION_STATUSES[idx + 1];
}

export function clearJobSchedule(job: Job): Job {
  const checklist = createDefaultChecklist(job);
  checklist.scheduleLocked = false;
  return syncJobLifecycle({
    ...job,
    scheduledData: undefined,
    status: job.stage === 'shortlist' ? 'canvas' : job.status,
    checklist
  });
}

export function parseSalaryBounds(salaryRange: string): { min: number; max: number } | null {
  const text = (salaryRange || '').replace(/,/g, '').trim();
  if (!/(?:USD|US\$|BDT|৳|Tk\.?|EUR|€|GBP|£|INR|₹|CAD|C\$|AUD|A\$|SGD|S\$|AED|CHF|JPY|¥|\$)/i.test(text)) return null;
  const amount = '(?:\\d+(?:\\.\\d+)?\\s*(?:k|thousand|lakh|lac|crore)?)';
  const currency = '(?:USD|US\\$|BDT|৳|Tk\\.?|EUR|€|GBP|£|INR|₹|CAD|C\\$|AUD|A\\$|SGD|S\\$|AED|CHF|JPY|¥|\\$)';
  const rangeBefore = new RegExp(`${currency}\\s*(${amount})\\s*(?:-|–|—|to|through)\\s*(?:${currency}\\s*)?(${amount})`, 'i').exec(text);
  const rangeAfter = new RegExp(`(${amount})\\s*(?:-|–|—|to|through)\\s*(${amount})\\s*${currency}`, 'i').exec(text);
  const parse = (raw: string) => {
    const match = raw.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(k|thousand|lakh|lac|crore)?/);
    if (!match) return null;
    const value = Number(match[1]);
    const unit = match[2] || '';
    const multiplier = unit === 'k' || unit === 'thousand' ? 1_000 : unit === 'lakh' || unit === 'lac' ? 100_000 : unit === 'crore' ? 10_000_000 : 1;
    return Number.isFinite(value) ? value * multiplier : null;
  };
  const found = rangeBefore || rangeAfter;
  if (found) {
    const first = parse(found[1]);
    const second = parse(found[2]);
    if (first !== null && second !== null) return { min: Math.min(first, second), max: Math.max(first, second) };
  }
  const singleBefore = new RegExp(`${currency}\\s*(${amount})`, 'i').exec(text);
  const singleAfter = new RegExp(`(${amount})\\s*${currency}`, 'i').exec(text);
  const value = parse(singleBefore?.[1] || singleAfter?.[1] || '');
  return value === null ? null : { min: value, max: value };
}

export interface VaultBackupPayload {
  jobs: Job[];
  connections: LinkedInConnection[];
  profile: UserProfileAssessment;
  opportunities?: Opportunity[];
}

export function validateVaultBackup(raw: unknown): VaultBackupPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<VaultBackupPayload>;
  if (!Array.isArray(candidate.jobs) || !Array.isArray(candidate.connections)) return null;
  if (!candidate.profile || typeof candidate.profile.fullName !== 'string') return null;

  const syncedJobs = candidate.jobs
    .filter((j) => j && typeof j.id === 'string' && typeof j.title === 'string' && typeof j.company === 'string')
    .map((j) => syncJobLifecycle(j));

  const validConnections = candidate.connections.filter(
    (c) => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.company === 'string'
  );

  return {
    jobs: syncedJobs,
    connections: validConnections,
    profile: { ...DEFAULT_USER_PROFILE, ...candidate.profile },
    opportunities: Array.isArray(candidate.opportunities) ? candidate.opportunities.filter((o) => o && typeof o.id === 'string' && typeof o.title === 'string' && typeof o.provider === 'string') : []
  };
}

const normalizeSignal = (value: string) => value.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

/** A remote label is not proof of worldwide eligibility. */
function hasWorldwideRemoteScope(job: Job): boolean {
  const source = normalizeSignal([
    job.location || '', job.description || '',
    ...(job.requirements || []), ...(job.responsibilities || []), ...(job.perks || [])
  ].join(' '));
  return /\b(remote worldwide|worldwide remote|global remote|remote globally|work from anywhere|anywhere in the world|remote from any country|open to candidates from any country|open to applicants from any country|open to international applicants)\b/.test(source);
}

export function jobClarificationKey(category: JobClarificationCategory, value: string): string {
  return `${category.toLowerCase()}:${normalizeSignal(value)}`;
}

function clarificationFor(profile: UserProfileAssessment, jobId: string, key: string): JobClarificationAnswer | null {
  return profile.jobClarifications?.find(item => item.jobId === jobId && item.key === key)?.answer || null;
}

export interface JobClarificationQuestion {
  key: string;
  category: JobClarificationCategory;
  label: string;
  prompt: string;
  required: boolean;
}

/** Lists missing, answerable facts for one role. Job-specific answers never silently become universal profile claims. */
/** Non-employment experience is visible to matching, but never added to paid-work tenure. */
function getSupplementalExperienceEntries(profile: UserProfileAssessment): Array<{ category: string; text: string }> {
  const entries: Array<{ category: string; text: string }> = [
    ...(profile.volunteering || []).map(text => ({ category: 'Volunteering', text })),
    ...(profile.awards || []).map(text => ({ category: 'Awards', text })),
    ...(profile.publications || []).map(text => ({ category: 'Publications', text })),
    ...(profile.additionalInformation || []).map(text => ({ category: 'Additional experience', text })),
    ...(profile.cvAdditionalSections || []).filter(section => !/certification|credential|training|course|workshop|achievement|outcome/i.test(section.heading || '')).flatMap(section => [
      ...(section.content?.trim() ? [{ category: section.heading || 'Additional CV section', text: section.content }] : []),
      ...(section.entries || []).map(text => ({ category: section.heading || 'Additional CV section', text }))
    ])
  ];
  return entries.filter(item => item.text.trim().length >= 8);
}

export function getJobClarificationQuestions(job: Job, profile: UserProfileAssessment): JobClarificationQuestion[] {
  const questions: JobClarificationQuestion[] = [];
  const seen = new Set<string>();
  const add = (question: JobClarificationQuestion) => {
    if (seen.has(question.key) || clarificationFor(profile, job.id, question.key)) return;
    seen.add(question.key); questions.push(question);
  };
  const skillSignals = unique([...(job.requiredSkills || []), ...(job.preferredSkills || [])]);
  const workLines = [...(profile.workExperience || '').split(/\r?\n/).filter(Boolean), ...(profile.workHistory || []).flatMap(entry => [entry.role, entry.description])];
  const projectLines = [...(profile.notableProjects || [])];
  skillSignals.forEach(skill => {
    const workEvidence = lineEvidence(workLines, skill, 'Work history');
    const projectEvidence = lineEvidence(projectLines, skill, 'Project evidence');
    const languageEvidence = (profile.languageProficiency || []).some(item => signalMatches(item.language, skill) && item.level !== 'Not assessed');
    const record = (profile.skillRecords || []).find(item => signalMatches(item.name, skill));
    const calibratedSelfReport = Boolean(record);
    const legacyListed = !(profile.skillRecords || []).length && ([...(profile.primarySkills || []), ...(profile.secondarySkills || [])].some(item => signalMatches(item, skill)));
    const directlyDemonstrated = Boolean(workEvidence || projectEvidence || calibratedSelfReport || languageEvidence);
    // A bare CV/profile keyword is not enough to suppress a clarification. Ask the user
    // whether they can actually perform the requirement at the level this posting needs.
    if (directlyDemonstrated) return;
    const transferableContext = getSupplementalExperienceEntries(profile).filter(item => containsEvidencePhrase(item.text, skill));
    const hasBareListing = Boolean(record) || legacyListed || transferableContext.length > 0 || Boolean(evidenceStrength(skill, profile, job.id));
    const required = (job.requiredSkills || []).some(item => signalMatches(item, skill));
    const prompt = transferableContext.length
      ? `Your ${unique(transferableContext.map(item => item.category)).join(' / ')} record includes “${skill}”. That is relevant context, but it is not counted as paid-work tenure or a direct professional example. Can you also demonstrate this requirement through work or a project, or confirm your practical ability at the level this job requires?`
      : hasBareListing
        ? `Your profile mentions “${skill}”, but does not yet show a specific work example or confirmed proficiency. Can you perform it at the level this job requires?`
        : `Can you perform “${skill}” at the level this job requires, even though it is not documented in your profile?`;
    add({ key: jobClarificationKey('Skill', skill), category: 'Skill', label: skill, prompt, required });
  });
  if (job.minimumYearsExperience && (profile.yearsOfExperience < job.minimumYearsExperience || !profile.experienceEvidence || profile.experienceEvidence === 'Not stated')) {
    add({ key: jobClarificationKey('Experience', 'minimum-years'), category: 'Experience', label: `${job.minimumYearsExperience}+ years of relevant experience`, prompt: `Your profile records ${profile.yearsOfExperience || 0} years. Do you have at least ${job.minimumYearsExperience} years of relevant experience that is not yet recorded here?`, required: true });
  }
  if ((job.requiredEducation || []).length) {
    (job.requiredEducation || []).forEach(item => {
      const hasRecordedEducation = (profile.educationBackground || []).some(value => containsEvidencePhrase(value, item));
      if (!hasRecordedEducation) add({ key: jobClarificationKey('Education', item), category: 'Education', label: item, prompt: `Do you hold this qualification or an accepted equivalent: ${item}?`, required: true });
    });
  }
  const country = countryFromLocation(job.location || '');
  const profileCountry = countryFromLocation(profile.profileLocation || '') || 'your current country';
  if (country && job.workStyle === 'Remote' && !hasWorldwideRemoteScope(job) && profileCountry !== country) {
    add({
      key: jobClarificationKey('Eligibility', `remote work from ${profileCountry}`),
      category: 'Eligibility',
      label: `Remote-country eligibility · ${profileCountry}`,
      prompt: `The posting is marked remote but is associated with ${country}. Does the employer explicitly accept employees or contractors working remotely from ${profileCountry}? Check the posting or ask the recruiter; “remote” alone does not mean worldwide.`,
      required: true
    });
  } else if (country && !(profile.workAuthorizationCountries || []).some(value => normalizeSignal(value) === normalizeSignal(country))) {
    add({ key: jobClarificationKey('Eligibility', `authorization ${country}`), category: 'Eligibility', label: `Work authorization · ${country}`, prompt: `Are you currently legally authorized to work in ${country} for this role, without assuming sponsorship?`, required: true });
  }
  if (job.workStyle !== 'Not stated' && profile.preferredWorkType === 'Not specified' && !(profile.preferredWorkStyles || []).includes(job.workStyle)) {
    add({ key: jobClarificationKey('Work preference', 'work-style'), category: 'Work preference', label: `${job.workStyle} arrangement`, prompt: `Would you accept a ${job.workStyle.toLowerCase()} arrangement for this specific role?`, required: false });
  }
  if (job.salaryRange && job.salaryRange !== 'N/A' && profile.minSalaryExpectation <= 0) {
    add({ key: jobClarificationKey('Compensation', 'posted-range'), category: 'Compensation', label: 'Posted compensation', prompt: `Is the salary range shown in this job posting acceptable to you?`, required: false });
  }
  const profileContext = [profile.cvSummary, profile.workExperience, profile.cvRawText, ...(profile.educationBackground || []), ...(profile.notableProjects || []), ...getSupplementalExperienceEntries(profile).map(item => item.text)].filter(Boolean).join(' ');
  const alreadyStructured = (line: string) => /\b(?:years? of experience|\d+\+? years?|bachelor|master|phd|degree|diploma|visa|work authorization|salary|compensation|remote|hybrid|on.?site)\b/i.test(line)
    || skillSignals.some(skill => containsEvidencePhrase(line, skill))
    || (job.requiredEducation || []).some(item => containsEvidencePhrase(line, item));
  (job.requirements || []).forEach((requirement, index) => {
    const cleanRequirement = requirement.trim().replace(/^[-*•▪◦]\s*/, '');
    if (cleanRequirement.length < 12 || alreadyStructured(cleanRequirement) || containsEvidencePhrase(profileContext, cleanRequirement)) return;
    const key = jobClarificationKey('Other', cleanRequirement);
    add({ key, category: 'Other', label: cleanRequirement.length > 92 ? `${cleanRequirement.slice(0, 89)}…` : cleanRequirement, prompt: `Does this requirement apply to you, and can you meet it as written: “${cleanRequirement}”?`, required: true });
  });
  return questions;
}
const SKILL_ALIASES: Record<string, string[]> = {
  'power bi': ['powerbi', 'microsoft power bi'],
  'powerpoint': ['ms powerpoint', 'microsoft powerpoint'],
  'excel': ['microsoft excel', 'ms excel', 'spreadsheets'],
  'market research': ['market intelligence', 'industry research', 'market mapping', 'consumer research'],
  'business development': ['bd', 'partnership development', 'commercial development'],
  'financial modeling': ['financial modelling', 'financial models'],
  'human resources': ['hr', 'people operations', 'people and culture', 'hrm'],
  'talent acquisition': ['recruiting', 'recruitment', 'hiring'],
  'digital marketing': ['online marketing', 'growth marketing'],
  'data analysis': ['data analytics', 'data interpretation'],
  'project management': ['project delivery', 'project coordination'],
  'client relationship management': ['client relations', 'customer relationship management', 'crm'],
  'stakeholder management': ['stakeholder engagement', 'stakeholder relations'],
  'business analysis': ['business analyst', 'process analysis', 'requirements analysis'],
  'financial analysis': ['finance analysis', 'financial research'],
  'presentation': ['presentations', 'slide development', 'powerpoint presentations'],
  'communication': ['written communication', 'verbal communication', 'business communication'],
  'financial statement analysis': ['financial statements', 'financial reporting analysis'],
  'corporate finance': ['project finance', 'capital budgeting'],
  'valuation': ['business valuation', 'company valuation', 'equity valuation'],
  'due diligence': ['commercial due diligence', 'financial due diligence'],
  'investment research': ['equity research', 'securities research'],
  'portfolio analysis': ['portfolio review', 'portfolio monitoring'],
  'market sizing': ['tam sam som', 'market size estimation'],
  'competitive analysis': ['competitor analysis', 'competitive intelligence'],
  'pricing strategy': ['pricing analysis', 'price optimization', 'price optimisation'],
  'customer segmentation': ['market segmentation', 'consumer segmentation'],
  'go-to-market strategy': ['go to market strategy', 'gtm strategy', 'market entry strategy'],
  'growth strategy': ['revenue growth strategy', 'business growth strategy'],
  'commercial strategy': ['commercial advisory', 'commercial planning'],
  'workforce planning': ['headcount planning', 'workforce strategy'],
  'organizational design': ['organization design', 'org design'],
  'employee experience': ['employee engagement', 'employee journey'],
  'process mapping': ['workflow mapping', 'process flow mapping'],
  'real estate research': ['property market research', 'property market trends', 'property market analysis', 'real estate market analysis'],
  'feasibility analysis': ['feasibility study', 'feasibility studies', 'project feasibility'],
  'property valuation': ['real estate valuation', 'property appraisal', 'asset valuation'],
  'risk analysis': ['risk assessment', 'operational risk analysis']
};

const TRANSFERABLE_SKILL_GROUPS: string[][] = [
  ['Excel', 'Power BI', 'Tableau', 'Data Visualization', 'Google Sheets'],
  ['Data Analysis', 'Business Analysis', 'Market Research', 'Financial Analysis'],
  ['Financial Analysis', 'Financial Modeling', 'Investment Analysis', 'Portfolio Management', 'Accounting'],
  ['Project Management', 'Program Management', 'Agile', 'Scrum', 'Project Coordination'],
  ['Human Resources', 'Recruitment', 'Talent Acquisition', 'People Operations', 'Training'],
  ['Business Development', 'Partnership Management', 'Client Relationship Management', 'Negotiation'],
  ['Digital Marketing', 'Performance Marketing', 'SEO', 'Google Analytics', 'Content Marketing'],
  ['Stakeholder Management', 'Client Relationship Management', 'Negotiation', 'Presentation'],
  ['Market Research', 'Business Analysis', 'Competitive Analysis', 'Consumer Insights'],
  ['Operations Management', 'Project Management', 'Process Improvement', 'Business Analysis'],
  ['Financial Analysis', 'Financial Statement Analysis', 'Corporate Finance', 'Valuation', 'Due Diligence'],
  ['Investment Research', 'Market Research', 'Competitive Analysis', 'Market Sizing', 'Due Diligence'],
  ['Commercial Strategy', 'Business Development', 'Partnership Management', 'Stakeholder Management', 'Negotiation'],
  ['Workforce Planning', 'Organizational Design', 'Talent Management', 'Human Resources', 'HR Analytics'],
  ['Real Estate Research', 'Market Research', 'Feasibility Analysis', 'Property Valuation', 'Project Finance']
];

const STOP_WORDS = new Set('and the for with from into across through this that your you are was were have has had our their role job work team business company ability strong excellent good great will can may must should preferred required experience years year degree bachelor masters master in of on to a an as by or is be at we they them it its using use used including such'.split(' '));

function canonicalSignal(value: string): string {
  const normalized = normalizeSignal(value);
  const alias = Object.entries(SKILL_ALIASES).find(([key, aliases]) => normalizeSignal(key) === normalized || aliases.some(item => normalizeSignal(item) === normalized));
  return normalizeSignal(alias?.[0] || value);
}

function signalMatches(profileSignal: string, jobSignal: string): boolean {
  const a = canonicalSignal(profileSignal);
  const b = canonicalSignal(jobSignal);
  return Boolean(a && b && a === b);
}

function phraseCandidates(phrase: string): string[] {
  const normalized = normalizeSignal(phrase);
  const aliases = Object.entries(SKILL_ALIASES).find(([key, values]) => normalizeSignal(key) === normalized || values.some(value => normalizeSignal(value) === normalized));
  return aliases ? [aliases[0], ...aliases[1]] : [phrase];
}

function containsEvidencePhrase(source: string, phrase: string): boolean {
  const haystack = ` ${normalizeSignal(source)} `;
  return phraseCandidates(phrase).some(candidate => {
    const needle = normalizeSignal(candidate);
    return Boolean(needle && haystack.includes(` ${needle} `));
  });
}

/** Detects an active occurrence of a user's exclusion term, ignoring clear negations in the posting. */
function containsActivePreferencePhrase(source: string, phrase: string): boolean {
  const haystack = ` ${normalizeSignal(source)} `;
  return phraseCandidates(phrase).some(candidate => {
    const needle = normalizeSignal(candidate);
    if (!needle) return false;
    const token = ` ${needle} `;
    let from = 0;
    while (true) {
      const index = haystack.indexOf(token, from);
      if (index < 0) return false;
      const before = haystack.slice(Math.max(0, index - 90), index).trim();
      const after = haystack.slice(index + token.length, index + token.length + 90).trim();
      const negatedBefore = /\b(?:no|not|never|without|avoid|avoids|avoiding|does not|doesnt|is not|isnt|not required|not expected|not part of|not involve|not include|not a)\b(?:\s+\w+){0,5}$/.test(before);
      const negatedAfter = /^(?:(?:\w+\s+){0,4})(?:is not|are not|was not|were not|isnt|arent|not required|not expected|not offered|not included|not part of|does not|doesnt|will not|wont)\b/.test(after);
      if (!negatedBefore && !negatedAfter) return true;
      from = index + token.length;
    }
  });
}

interface SignalEvidence { score: number; label: string; source: string; }
function lineEvidence(lines: string[], signal: string, source: 'Work history' | 'Project evidence'): SignalEvidence | null {
  const matches = lines.filter(line => containsEvidencePhrase(line, signal));
  if (!matches.length) return null;
  const text = matches.join(' ');
  const hasAction = /\b(led|built|managed|analysed|analyzed|delivered|increased|reduced|improved|launched|created|supported|coordinated|negotiated|implemented|prepared|designed|executed|owned|automated|developed|researched|evaluated|presented|advised|generated|optimized|optimised|streamlined|trained|mentored|maintained|monitored|forecasted|modeled|modelled)\b/i.test(text);
  const hasMetric = /(?:\b\d+(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?\s*(?:k|m|million|thousand|hours?|days?|weeks?|months?|years?|clients?|users?|projects?|accounts?)\b|[$৳€£]\s*\d)/i.test(text);
  const hasOwnership = /\b(owned|led|managed|headed|spearheaded|independently|end-to-end|cross-functional)\b/i.test(text);
  const repeat = Math.min(3, matches.length - 1) * 3;
  const score = Math.min(97, (source === 'Work history' ? 61 : 57) + (hasAction ? 10 : 0) + (hasMetric ? 11 : 0) + (hasOwnership ? 6 : 0) + repeat);
  const quality = hasAction && hasMetric ? 'action and measurable outcome' : hasAction ? 'action evidence without a quantified outcome' : 'contextual mention without a clear outcome';
  return { score, source, label: `${matches.length} ${source.toLowerCase()} reference${matches.length > 1 ? 's' : ''}; ${quality}. Validate ownership and depth.` };
}

const EDUCATION_DOMAINS: Record<string, RegExp> = {
  business: /business|management|commerce|bba|bcom|mba|administration/,
  finance: /finance|accounting|acca|cfa|cima|chartered accountant|financial|banking/,
  economics: /economics|econometric|development economics/,
  technology: /computer science|computer engineering|software|information systems|information technology|cse|ict|data science/,
  engineering: /engineering|mechanical|electrical|civil|chemical/,
  law: /law|llb|llm|legal studies/,
  health: /health|medical|clinical|pharmacy|life sciences|biomedical/,
  education: /education|teaching|pedagogy/,
  socialScience: /social science|sociology|psychology|political science|public administration|development studies/,
  marketing: /marketing|brand management|advertising|communications management/
,
  humanResources: /human resource|hrm|talent management|organizational psychology/,
  mathematics: /mathematics|statistics|quantitative methods|applied mathematics/
};
function educationDomainForSignal(signal: string): string | null {
  const text = normalizeSignal(signal);
  const mapping: Record<string, string> = {
    'business analysis': 'business', 'business development': 'business', 'market research': 'business', 'marketing': 'marketing',
    'human resources': 'humanResources', 'financial analysis': 'finance', 'financial modeling': 'finance', 'accounting': 'finance',
    'investment analysis': 'finance', 'data analysis': 'technology', 'software development': 'technology', 'programming': 'technology',
    'project management': 'business', 'operations management': 'business', 'legal compliance': 'law', 'clinical research': 'health'
  };
  if (mapping[text]) return mapping[text];
  if (/\b(marketing|brand|advertising|campaigns?)\b/.test(text)) return 'marketing';
  if (/\b(human resources|hr|recruitment|talent acquisition|people operations)\b/.test(text)) return 'humanResources';
  if (/\b(finance|financial|investment|accounting|treasury)\b/.test(text)) return 'finance';
  if (/\b(statistics|mathematics|quantitative|data science|analytics)\b/.test(text)) return 'mathematics';
  return null;
}
function educationEvidence(signal: string, education: string[]): SignalEvidence | null {
  if (!education.length) return null;
  const text = normalizeSignal(education.join(' '));
  if (containsEvidencePhrase(education.join(' '), signal)) return { score: 69, source: 'Education', label: 'Explicitly referenced in an education record; practical application still needs work or project evidence.' };
  const domain = educationDomainForSignal(signal);
  if (domain && EDUCATION_DOMAINS[domain]?.test(text)) {
    return { score: 55, source: 'Education', label: `Related academic foundation (${domain}); this supports domain familiarity, not professional proficiency.` };
  }
  return null;
}

function transferableEvidence(signal: string, profile: UserProfileAssessment): SignalEvidence | null {
  const profileSkills = [...(profile.primarySkills || []), ...(profile.secondarySkills || []), ...(profile.tools || [])];
  for (const candidate of profileSkills) {
    const group = TRANSFERABLE_SKILL_GROUPS.find(items => items.some(item => signalMatches(item, signal)) && items.some(item => signalMatches(item, candidate)));
    if (group) return { score: 36, source: 'Adjacent skill', label: `Adjacent evidence from “${candidate}”. Transfer is plausible but the role-specific capability is not demonstrated.` };
  }
  return null;
}

function evidenceStrength(signal: string, profile: UserProfileAssessment, jobId?: string): SignalEvidence | null {
  const workLines = [...(profile.workExperience || '').split(/\r?\n/).filter(Boolean), ...(profile.workHistory || []).flatMap(entry => [entry.role, entry.description])];
  const work = lineEvidence(workLines, signal, 'Work history');
  const projectLines = [...(profile.notableProjects || [])];
  const projects = lineEvidence(projectLines, signal, 'Project evidence');
  const supplementalMatches = getSupplementalExperienceEntries(profile).filter(item => containsEvidencePhrase(item.text, signal));
  const supplementalExperience: SignalEvidence | null = supplementalMatches.length ? (() => {
    const combined = supplementalMatches.map(item => item.text).join(' ');
    const hasAction = /\b(led|built|managed|analysed|analyzed|delivered|increased|reduced|improved|launched|created|supported|coordinated|implemented|prepared|designed|executed|researched|evaluated|presented|trained|mentored|published|won|awarded|volunteered|organized|organised)\b/i.test(combined);
    const hasMetric = /(?:\b\d+(?:\.\d+)?\s*(?:%|k|m|million|thousand|hours?|days?|weeks?|months?|years?|clients?|users?|projects?|accounts?|people)\b|[$৳€£]\s*\d)/i.test(combined);
    const categories = unique(supplementalMatches.map(item => item.category));
    return { score: Math.min(64, 43 + (hasAction ? 7 : 0) + (hasMetric ? 8 : 0) + Math.min(2, supplementalMatches.length - 1) * 2), source: 'Transferable experience', label: `Related evidence in ${categories.join(', ')}. This can support capability context, but does not establish equivalent paid-work scope or employment tenure.` };
  })() : null;
  const summary = profile.cvSummary && containsEvidencePhrase(profile.cvSummary, signal)
    ? { score: 43, source: 'CV summary', label: 'Mentioned in the CV summary; detailed responsibility or outcome evidence is not yet linked.' }
    : null;
  const legacySkillLists = !(profile.skillRecords || []).length;
  const core = legacySkillLists && (profile.primarySkills || []).some(item => signalMatches(item, signal))
    ? { score: 57, source: 'Legacy skill list', label: 'Skill appeared in a previous profile list. Its depth was not calibrated in the three-level skill selector.' }
    : null;
  const supporting = legacySkillLists && (profile.secondarySkills || []).some(item => signalMatches(item, signal))
    ? { score: 45, source: 'Legacy skill list', label: 'Skill appeared in a previous profile list. Its depth was not calibrated in the three-level skill selector.' }
    : null;
  const tools = (profile.tools || []).some(item => signalMatches(item, signal))
    ? { score: 49, source: 'Tools & systems', label: 'Tool or system recorded in the profile; confirm practical depth and recent use.' }
    : null;
  const languageRecord = (profile.languageProficiency || []).find(item => signalMatches(item.language, signal) && item.level !== 'Not assessed');
  const languageScore = languageRecord ? (() => {
    const levelPoints: Record<string, number> = { Native: 88, Fluent: 82, Professional: 75, Conversational: 55, Basic: 35, Learning: 25, 'Not assessed': 38 };
    const evidenceBonus = languageRecord.evidence === 'Tested' ? 8 : languageRecord.evidence === 'Self-reported' ? 2 : 0;
    return { score: Math.min(96, (levelPoints[languageRecord.level] ?? 38) + evidenceBonus), source: 'Language profile', label: `${languageRecord.language}: ${languageRecord.level.toLowerCase()} language proficiency (${languageRecord.evidence.toLowerCase()}${languageRecord.cefrLevel && languageRecord.cefrLevel !== 'Not assessed' ? `, CEFR ${languageRecord.cefrLevel}` : ''}).` };
  })() : (profile.languages || []).some(item => signalMatches(item, signal))
    ? { score: 38, source: 'Language list', label: 'Language is listed in the profile, but proficiency is not rated.' }
    : null;
  const structuredSkill = (profile.skillRecords || []).find(item => signalMatches(item.name, signal));
  const structured = structuredSkill ? (() => {
    const proficiencyPoints: Record<string, number> = { Efficient: 82, Basic: 43, Learning: 24 };
    const points = proficiencyPoints[structuredSkill.proficiency] ?? 24;
    return { score: points, source: 'Self-rated skill', label: `${structuredSkill.proficiency} proficiency · self-reported in Profile. This is a capability claim, not independently verified work evidence.` };
  })() : null;
  const jobAnswer = jobId ? clarificationFor(profile, jobId, jobClarificationKey('Skill', signal)) : null;
  const jobConfirmed = jobAnswer === 'Yes'
    ? { score: 52, source: 'Job-specific self-confirmation', label: 'You confirmed this capability for this posting. It is self-reported and not yet supported by a work example; add evidence to increase confidence.' }
    : jobAnswer === 'No'
      ? { score: 0, source: 'Job-specific negative response', label: 'You confirmed that you do not currently have this capability. It remains a role-specific gap, not a permanent judgement.' }
      : null;
  if (jobAnswer === 'No') return jobConfirmed!;
  if (jobAnswer === 'Not sure') return null;
  if (jobAnswer === 'Yes') return jobConfirmed!;
  const custom = (profile.customFields || []).some(field => field.enabled !== false && containsEvidencePhrase(`${field.label} ${field.value}`, signal))
    ? { score: 44, source: 'Custom profile evidence', label: 'A custom profile field contains a related signal. Review its wording and source before relying on it.' }
    : null;
  const adjacent = transferableEvidence(signal, profile);
  const hasDirectJobEvidence = Boolean(work || projects || languageScore || custom);
  const hasCalibratedSkillRecord = Boolean(structuredSkill);
  // A required skill with no evidence remains unknown until the job-specific prompt is answered.
  // A defensible adjacent-skill signal may be displayed as transferable, but never as direct proof.
  if (jobId && !hasDirectJobEvidence && !hasCalibratedSkillRecord && !adjacent && !supplementalExperience) return null;
  const education = educationEvidence(signal, profile.educationBackground || []);
  const candidates = [work, projects, structured, core, supporting, tools, languageScore, custom, summary, education, jobConfirmed, adjacent, supplementalExperience].filter((item): item is SignalEvidence => Boolean(item));
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  const distinctSources = new Set(candidates.map(item => item.source)).size;
  const corroboration = Math.min(7, Math.max(0, distinctSources - 1) * 3);
  const strongest = candidates[0];
  const selfReportedCeiling: Record<string, number> = { Efficient: 88, Basic: 55, Learning: 32 };
  const levelCeiling = structuredSkill ? (selfReportedCeiling[structuredSkill.proficiency] ?? 32) : 99;
  const corroboratedScore = Math.min(99, strongest.score + corroboration);
  const score = Math.min(corroboratedScore, levelCeiling);
  const levelNote = structuredSkill && score < corroboratedScore
    ? ` Your selected ${structuredSkill.proficiency} level limits this signal score to ${levelCeiling}/100.`
    : '';
  return { ...strongest, score, label: `${strongest.label}${distinctSources > 1 ? ` Corroborated by ${distinctSources} profile sources.` : ''}${levelNote}` };
}

function scoreTier(score: number): ScoreBreakdown['ratingTier'] {
  return score >= 88 ? 'Exceptional' : score >= 75 ? 'Strong' : score >= 60 ? 'Viable' : score >= 40 ? 'Marginal' : 'Critical Risk';
}

function unscored(verdict: string, risk: string[]): ScoreBreakdown {
  return { score: 0, ratingTier: 'Not scored', notScored: true, convictionLevel: 'Not scored', components: [], verdict, keyStrengths: [], riskFactors: risk, evidenceCoverage: 0, dataQuality: 0 };
}

function unique(values: string[]): string[] { return [...new Set(values.map(value => value.trim()).filter(Boolean))]; }

/** Scores capabilities against work, project, education and self-reported evidence with graded, source-aware strength. */
export function calculateSkillFit(job: Job, profile: UserProfileAssessment): ScoreBreakdown {
  const tags = unique(job.tags || []);
  const required = unique(job.requiredSkills || []);
  const preferred = unique(job.preferredSkills || []).filter(value => !required.some(item => signalMatches(item, value)));
  const additional = tags.filter(value => !required.some(item => signalMatches(item, value)) && !preferred.some(item => signalMatches(item, value)));
  // A tag only becomes required when it is explicitly present in a requirements sentence.
  const inferredRequired = !required.length
    ? additional.filter(tag => (job.requirements || []).some(line => containsEvidencePhrase(line, tag)))
    : [];
  const requiredSignals = unique([...required, ...inferredRequired]);
  const additionalSignals = additional.filter(item => !inferredRequired.some(req => signalMatches(req, item)));
  const signalRows = [
    ...requiredSignals.map(signal => ({ signal, priority: 'Required' as const, weight: 4 })),
    ...preferred.map(signal => ({ signal, priority: 'Preferred' as const, weight: 1.7 })),
    ...additionalSignals.map(signal => ({ signal, priority: 'Additional' as const, weight: 0.7 }))
  ];
  const hasProfileEvidence = Boolean(profile.jobClarifications?.some(item => item.jobId === job.id) || profile.skillRecords?.length || profile.primarySkills?.length || profile.secondarySkills?.length || profile.tools?.length || profile.workExperience || profile.workHistory?.length || profile.cvSummary || profile.notableProjects?.length || profile.volunteering?.length || profile.awards?.length || profile.publications?.length || profile.additionalInformation?.length || profile.cvAdditionalSections?.length || profile.customFields?.some(field => field.enabled !== false && field.value.trim()) || profile.educationBackground?.length);
  if (!signalRows.length || !hasProfileEvidence) return unscored(
    'A defensible skill-fit score needs identifiable role capabilities and usable candidate evidence. Missing profile facts are not interpreted as lack of ability.',
    [!signalRows.length ? 'The posting did not yield usable skills or capability signals.' : 'Add CV work history, project examples, education and confirmed skills.']
  );
  const results = signalRows.map(row => ({ ...row, evidence: evidenceStrength(row.signal, profile, job.id) }));
  const totalWeight = results.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) return unscored('There is not enough job-specific capability evidence to produce a defensible skill rating.', ['Confirm missing skills or add work and project examples.']);
  const score = Math.round(results.reduce((sum, item) => sum + (item.evidence?.score ?? 0) * item.weight, 0) / totalWeight);
  const requiredRows = results.filter(item => item.priority === 'Required');
  const preferredRows = results.filter(item => item.priority === 'Preferred');
  const additionalRows = results.filter(item => item.priority === 'Additional');
  const mean = (rows: typeof results) => rows.length ? Math.round(rows.reduce((sum, item) => sum + (item.evidence?.score ?? 0), 0) / rows.length) : null;
  const matched = results.filter(item => item.evidence && item.evidence.score > 0);
  const isTransferableSource = (source?: string) => source === 'Adjacent skill' || source === 'Transferable experience';
  const direct = matched.filter(item => !isTransferableSource(item.evidence?.source));
  const transferable = matched.filter(item => isTransferableSource(item.evidence?.source));
  const evidenceCoverage = Math.round(results.filter(item => item.evidence).length / results.length * 100);
  const jobQuality = postingCompleteness(job);
  const profileQuality = profileCompleteness(profile);
  const convictionLevel: ScoreBreakdown['convictionLevel'] = jobQuality >= 65 && profileQuality >= 65 && evidenceCoverage >= 65 ? 'High' : jobQuality >= 40 && profileQuality >= 40 && evidenceCoverage >= 50 ? 'Moderate' : 'Guarded';
  const components = [
    ...(requiredRows.length ? [{ name: 'Required capabilities', weight: 70, pointsScored: mean(requiredRows)!, maxPoints: 100, feedback: `${requiredRows.filter(item => item.evidence).length}/${requiredRows.length} required signals are evidenced or explicitly answered. Missing required signals count as gaps; self-reported and academic evidence are graded below demonstrated outcomes.` }] : []),
    ...(preferredRows.length ? [{ name: 'Preferred capabilities', weight: 20, pointsScored: mean(preferredRows)!, maxPoints: 100, feedback: `${preferredRows.filter(item => item.evidence).length}/${preferredRows.length} preferred signals have profile support.` }] : []),
    ...(additionalRows.length ? [{ name: 'Additional role signals', weight: 10, pointsScored: mean(additionalRows)!, maxPoints: 100, feedback: `${additionalRows.filter(item => item.evidence).length}/${additionalRows.length} additional posting signals have profile support.` }] : [])
  ];
  const evidenceDetails: NonNullable<ScoreBreakdown['evidenceDetails']> = results.map(item => ({
    signal: item.signal,
    score: item.evidence?.score ?? null,
    basis: item.evidence?.label || 'No evidence found in the current CV summary, skills, education, work-history lines or project records. Confirm whether this capability exists but is missing from the profile.',
    priority: item.priority,
    match: !item.evidence || item.evidence.score <= 0 ? 'No evidence' : isTransferableSource(item.evidence.source) ? 'Transferable' : 'Direct',
    source: item.evidence?.source || 'No matching source'
  }));
  const missingRequired = requiredRows.filter(item => !item.evidence || item.evidence.score <= 0).map(item => item.signal);
  const strengths = direct.sort((a, b) => (b.evidence?.score || 0) - (a.evidence?.score || 0)).slice(0, 8).map(item => `${item.signal} (${item.evidence?.source})`);
  const risks = [
    ...(missingRequired.length ? [`Required capability gaps: ${missingRequired.slice(0, 6).join(', ')}`] : []),
    ...(transferable.length ? [`Adjacent, not equivalent: ${transferable.slice(0, 5).map(item => item.signal).join(', ')}`] : []),
    ...(evidenceCoverage < 50 ? ['Less than half of the extracted role signals have a profile evidence source.'] : [])
  ];
  return {
    score, ratingTier: scoreTier(score), convictionLevel, evidenceDetails, evidenceCoverage, dataQuality: Math.round((jobQuality + profileQuality) / 2), components,
    verdict: `${score}/100 evidence-weighted capability alignment. ${direct.length} direct-evidence signals, ${transferable.length} adjacent-only signals, and ${results.length - matched.length} without profile evidence. This is not a proficiency test or hiring probability.`,
    keyStrengths: strengths,
    riskFactors: risks
  };
}

function degreeLevel(text: string): number {
  const value = normalizeSignal(text);
  if (/\b(phd|doctorate|doctoral)\b/.test(value)) return 4;
  if (/\b(master|mba|msc|ms|ma|postgraduate|llm|mtech|mcom|mca)\b/.test(value)) return 3;
  if (/\b(bachelor|bba|bcom|bsc|ba|undergraduate|llb|beng|btech|bs|bca|bpharm)\b/.test(value)) return 2;
  if (/\b(diploma|certificate|professional qualification|acca|cfa|cima|ca|cpa)\b/.test(value)) return 1;
  return 0;
}
function disciplineKeys(text: string): string[] {
  const normalized = normalizeSignal(text);
  return Object.entries(EDUCATION_DOMAINS).filter(([, pattern]) => pattern.test(normalized)).map(([key]) => key);
}
function academicRoleFit(job: Job, candidate: string[]): { score: number; feedback: string } | null {
  if (!candidate.length) return null;
  const role = normalizeSignal(`${job.title} ${job.department} ${job.industry}`);
  const family = ROLE_FAMILIES.find(item => item.pattern.test(role))?.family;
  let candidateDomains = disciplineKeys(candidate.join(' '));
  // A stated specialization is more informative than the broad business-degree umbrella.
  if (candidateDomains.some(domain => ['marketing', 'humanResources', 'finance', 'economics'].includes(domain))) {
    candidateDomains = candidateDomains.filter(domain => domain !== 'business');
  }
  if (!family) return null;
  const expected: Record<string, Array<[string, number]>> = {
    'Strategy & Advisory': [['business', 100], ['finance', 92], ['economics', 90], ['marketing', 84], ['humanResources', 72], ['socialScience', 76], ['technology', 62]],
    'Real Estate & Property': [['business', 94], ['finance', 92], ['economics', 88], ['engineering', 86], ['mathematics', 62]],
    'Business Development & Partnerships': [['business', 100], ['marketing', 94], ['finance', 82], ['socialScience', 72]],
    'Business Analysis & Operations': [['business', 100], ['finance', 92], ['economics', 90], ['marketing', 82], ['humanResources', 74], ['technology', 82]],
    'Finance & Investment': [['finance', 100], ['economics', 92], ['business', 78], ['technology', 55]],
    'Marketing & Growth': [['marketing', 100], ['business', 92], ['socialScience', 78], ['technology', 66]],
    'People & HR': [['humanResources', 100], ['business', 92], ['socialScience', 90], ['education', 78]],
    'Product Management': [['technology', 92], ['business', 92], ['engineering', 86], ['marketing', 78]],
    'Technology & Data': [['technology', 100], ['engineering', 92], ['mathematics', 85], ['business', 42]],
    'Project & Program Management': [['business', 96], ['engineering', 88], ['technology', 84], ['socialScience', 68]]
  };
  const matches = expected[family] || [];
  const scores = candidateDomains.map(domain => matches.find(([expectedDomain]) => expectedDomain === domain)?.[1] ?? 42);
  const score = scores.length ? Math.max(...scores) : 58;
  return { score, feedback: `Academic discipline-to-role relevance is estimated at ${score}/100 for ${family}, based on the education wording saved in your profile. This is directional relevance, not a qualification equivalency decision.` };
}

function educationFit(required: string[], candidate: string[]): { score: number; feedback: string } | null {
  if (!required.length || !candidate.length) return null;
  const candidateText = candidate.join(' ');
  const candidateLevel = degreeLevel(candidateText);
  const scores = required.map(requirement => {
    const req = normalizeSignal(requirement);
    const reqLevel = degreeLevel(req);
    const levelScore = reqLevel === 0 || candidateLevel === 0 ? 70 : candidateLevel >= reqLevel ? 100 : Math.max(25, 100 - (reqLevel - candidateLevel) * 38);
    const reqDisciplines = disciplineKeys(req);
    const candidateDisciplines = disciplineKeys(candidateText);
    const disciplineScore = !reqDisciplines.length ? 100
      : reqDisciplines.some(key => candidateDisciplines.includes(key)) ? 100
      : reqDisciplines.some(key => (key === 'business' && candidateDisciplines.includes('finance')) || (key === 'finance' && candidateDisciplines.includes('business')) || (key === 'socialScience' && candidateDisciplines.includes('business'))) ? 72
      : 32;
    return Math.round(levelScore * 0.45 + disciplineScore * 0.55);
  });
  const score = Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length);
  return { score, feedback: `${scores.filter(value => value >= 85).length}/${scores.length} stated education criteria align strongly; partial or weaker matches reflect degree-level and discipline differences. Confirm whether the employer accepts equivalent disciplines.` };
}

// Specific functional families come before broad consultant/strategy language so a
// Marketing Consultant is not misclassified as a generic Strategy role.
const ROLE_FAMILIES: Array<{ family: string; pattern: RegExp }> = [
  { family: 'Finance & Investment', pattern: /asset management|investment|portfolio|financial analyst|finance|accounting|treasury|audit|actuarial/ },
  { family: 'Real Estate & Property', pattern: /real estate|property|leasing|property development|real estate development/ },
  { family: 'Marketing & Growth', pattern: /marketing|growth|brand management|seo|performance marketing|communications specialist/ },
  { family: 'People & HR', pattern: /human resources|\bhr\b|recruitment|talent acquisition|people operations|people partner/ },
  { family: 'Business Development & Partnerships', pattern: /business development|partnerships?|alliances?|account management|commercial development/ },
  { family: 'Business Analysis & Operations', pattern: /business analyst|business analysis|operations|process improvement|commercial analyst|transformation/ },
  { family: 'Product Management', pattern: /product management|product manager/ },
  { family: 'Technology & Data', pattern: /software|developer|engineering|data science|machine learning|artificial intelligence|\bai\b/ },
  { family: 'Project & Program Management', pattern: /project management|program management|project manager|program manager/ },
  { family: 'Strategy & Advisory', pattern: /management consult(?:ant|ing)|consult(?:ant|ing)|advisory|strategy|strategic planning|corporate strategy/ }
];
const RELATED_ROLE_FAMILIES: Record<string, string[]> = {
  'Strategy & Advisory': ['Business Analysis & Operations', 'Business Development & Partnerships', 'Finance & Investment'],
  'Business Development & Partnerships': ['Strategy & Advisory', 'Business Analysis & Operations', 'Marketing & Growth'],
  'Business Analysis & Operations': ['Strategy & Advisory', 'Finance & Investment', 'Project & Program Management'],
  'Finance & Investment': ['Business Analysis & Operations', 'Strategy & Advisory', 'Real Estate & Property'],
  'Real Estate & Property': ['Finance & Investment', 'Business Analysis & Operations', 'Strategy & Advisory', 'Project & Program Management'],
  'Marketing & Growth': ['Business Development & Partnerships', 'Product Management'],
  'People & HR': ['Business Analysis & Operations', 'Project & Program Management'],
  'Project & Program Management': ['Business Analysis & Operations', 'Strategy & Advisory', 'Technology & Data'],
  'Product Management': ['Business Analysis & Operations', 'Technology & Data', 'Marketing & Growth']
};

/** Directional career alignment. Unrelated target/job families return null instead of falsely scoring a preference as a hard requirement. */
export function calculateTargetRoleAlignment(targetRole: string, jobTitle: string): number | null {
  const target = normalizeSignal(targetRole || '');
  const title = normalizeSignal(jobTitle || '');
  if (!target || !title) return null;
  if (target === title) return 100;
  const targetFamily = ROLE_FAMILIES.find(item => item.pattern.test(target))?.family;
  const jobFamily = ROLE_FAMILIES.find(item => item.pattern.test(title))?.family;
  const generic = new Set(['senior','junior','lead','staff','manager','management','analyst','associate','executive','officer','specialist','coordinator','director','consultant','consulting','the','and','of','for','in','to']);
  const targetTokens = new Set(target.split(' ').filter(token => token.length > 2 && !generic.has(token)));
  const titleTokens = new Set(title.split(' ').filter(token => token.length > 2 && !generic.has(token)));
  const overlap = [...targetTokens].filter(token => titleTokens.has(token)).length;
  const tokenCoverage = overlap / Math.max(1, Math.min(targetTokens.size, titleTokens.size));
  if (targetFamily && jobFamily && targetFamily === jobFamily) return Math.min(98, Math.round(80 + tokenCoverage * 18));
  if (targetFamily && jobFamily && (RELATED_ROLE_FAMILIES[targetFamily] || []).includes(jobFamily)) return Math.min(82, Math.round(62 + tokenCoverage * 20));
  // When both ends map to known but unrelated families, make the stated career-direction conflict visible.
  if (targetFamily && jobFamily) return 26;
  if (overlap > 0) return Math.min(78, Math.round(52 + tokenCoverage * 26));
  return null;
}

function meaningfulTokens(text: string): Set<string> {
  const tokens = new Set(normalizeSignal(text).split(' ').filter(token => token.length > 3 && !STOP_WORDS.has(token) && !/^\d+$/.test(token)));
  // Normalize known synonyms to one capability token so equivalent wording across CVs and JDs can align.
  for (const canonical of Object.keys(SKILL_ALIASES)) {
    if (containsEvidencePhrase(text, canonical)) tokens.add(normalizeSignal(canonical));
  }
  return tokens;
}
function contextualRelevance(candidateText: string, roleText: string): number | null {
  if (!candidateText.trim() || !roleText.trim()) return null;
  const candidate = meaningfulTokens(candidateText);
  const role = meaningfulTokens(roleText);
  if (candidate.size < 2 || role.size < 2) return null;
  const overlap = [...role].filter(token => candidate.has(token)).length;
  const tokenCoverage = overlap / Math.min(role.size, 14);
  const capabilitySignals = Object.keys(SKILL_ALIASES);
  const candidateCapabilities = capabilitySignals.filter(signal => containsEvidencePhrase(candidateText, signal));
  const roleCapabilities = capabilitySignals.filter(signal => containsEvidencePhrase(roleText, signal));
  const sharedCapabilities = roleCapabilities.filter(signal => candidateCapabilities.includes(signal));
  // When the role description includes named capabilities, give equivalent capability
  // wording more weight than generic shared words such as "analysis" or "management".
  const capabilityCoverage = roleCapabilities.length
    ? sharedCapabilities.length / Math.min(roleCapabilities.length, 10)
    : tokenCoverage;
  const coverage = roleCapabilities.length ? capabilityCoverage * 0.72 + tokenCoverage * 0.28 : tokenCoverage;
  return Math.min(98, Math.round(28 + coverage * 70));
}
function projectRelevance(job: Job, projects: string[]): number | null {
  if (!projects.length) return null;
  const signals = unique([...(job.requiredSkills || []), ...(job.preferredSkills || []), ...(job.tags || [])]).slice(0, 250);
  if (signals.length) {
    const matched = signals.filter(signal => projects.some(project => containsEvidencePhrase(project, signal)));
    const transfer = signals.filter(signal => projects.some(project => {
      const projectSkill = [...Object.keys(SKILL_ALIASES), ...TRANSFERABLE_SKILL_GROUPS.flat()].find(item => containsEvidencePhrase(project, item));
      return Boolean(projectSkill && TRANSFERABLE_SKILL_GROUPS.some(group => group.some(value => signalMatches(value, signal)) && group.some(value => signalMatches(value, projectSkill))));
    }));
    return Math.min(98, Math.round(24 + (matched.length / signals.length) * 68 + (transfer.length / signals.length) * 14));
  }
  return contextualRelevance(projects.join(' '), [job.title, ...job.responsibilities].join(' '));
}
function seniorityFit(job: Job, profile: UserProfileAssessment): number | null {
  if (!job.experienceLevel || job.experienceLevel === 'Not stated' || !profile.currentSeniority || profile.currentSeniority === 'Not specified') return null;
  const ranks: Record<string, number> = { Internship: 0, 'Entry-Level': 1, 'Mid-Level': 2, Senior: 3, 'Staff/Lead': 4 };
  const gap = (ranks[profile.currentSeniority] ?? 1) - (ranks[job.experienceLevel] ?? 1);
  if (gap === 0) return 96;
  if (gap === -1) return 76;
  if (gap === -2) return 54;
  if (gap <= -3) return 32;
  if (gap === 1) return 84;
  return gap >= 2 ? 67 : 50;
}
function yearsFit(requiredYears: number, candidateYears: number): number | null {
  if (!requiredYears || candidateYears <= 0) return null;
  if (candidateYears >= requiredYears) return Math.min(98, Math.round(90 + Math.min(8, (candidateYears - requiredYears) * 2)));
  return Math.max(15, Math.round(90 * candidateYears / requiredYears));
}
function salaryFit(job: Job, profile: UserProfileAssessment): number | null {
  const bounds = parseSalaryBounds(job.salaryRange || 'N/A');
  if (!bounds || !profile.minSalaryExpectation || !profile.salaryCurrency || profile.salaryCurrency !== job.salaryCurrency || !profile.salaryPayPeriod || profile.salaryPayPeriod === 'Not stated' || !job.salaryPayPeriod || job.salaryPayPeriod !== profile.salaryPayPeriod) return null;
  const floor = profile.minSalaryExpectation;
  if (bounds.min >= floor) return 100;
  if (bounds.max < floor) return Math.max(0, Math.round(bounds.max / floor * 100));
  const position = (floor - bounds.min) / Math.max(1, bounds.max - bounds.min);
  return Math.max(50, Math.round(88 - position * 28));
}

export function calculateCompatibility(job: Job, profile: UserProfileAssessment): ScoreBreakdown {
  const comparisons: { name: string; score: number; weight: number; feedback: string }[] = [];
  const add = (name: string, score: number | null, weight: number, feedback: string) => { if (score !== null && Number.isFinite(score)) comparisons.push({ name, score: Math.max(0, Math.min(100, Math.round(score))), weight, feedback }); };
  const targetAlignment = calculateTargetRoleAlignment(profile.targetRole, job.title);
  add('Career direction', targetAlignment, 12, targetAlignment === null ? '' : `Target role “${profile.targetRole}” and posting title “${job.title}” show ${targetAlignment >= 85 ? 'close' : targetAlignment >= 65 ? 'adjacent' : 'partial'} directional alignment. This is a preference signal, not a capability test.`);
  add('Seniority alignment', seniorityFit(job, profile), 12, `Posting level: ${job.experienceLevel}; profile level: ${profile.currentSeniority}. Adjacent-level progression is possible but should be tested against responsibility scope.`);
  const expScore = yearsFit(job.minimumYearsExperience || 0, profile.yearsOfExperience || 0);
  add('Minimum experience', expScore, 13, `Candidate profile records ${profile.yearsOfExperience || 0} years (${profile.experienceEvidence || 'basis not recorded'}); posting minimum: ${job.minimumYearsExperience || 'not stated'}. Tenure alone does not prove relevant scope.`);
  const education = (job.requiredEducation?.length ? educationFit(job.requiredEducation, profile.educationBackground || []) : academicRoleFit(job, profile.educationBackground || []));
  add('Education & discipline', education?.score ?? null, 13, education?.feedback || 'Not compared: candidate education evidence is missing.');
  const roleText = [job.title, job.department, ...(job.responsibilities || []), ...(job.requirements || [])].join(' ');
  const workRelevance = contextualRelevance(profile.workExperience || '', roleText);
  add('Relevant work context', workRelevance, 20, workRelevance === null ? 'Not compared: role responsibilities or candidate work-history text is insufficient.' : `Directional keyword/context alignment is ${workRelevance}/100. This checks relevance of recorded work context, not quality or seniority; review the specific evidence below.`);
  const projects = projectRelevance(job, profile.notableProjects || []);
  add('Project relevance', projects, 14, projects === null ? 'Not compared: no project records were provided.' : `Project-to-role overlap is ${projects}/100 based on extracted capabilities. Add project ownership, method and measurable outcome to strengthen proof.`);
  const workStyle = job.workStyle !== 'Not stated' && profile.preferredWorkType !== 'Not specified'
    ? profile.preferredWorkType === 'Remote Only' ? (job.workStyle === 'Remote' ? 100 : 12)
      : profile.preferredWorkType === 'Hybrid Flexible' ? (job.workStyle === 'Remote' ? 88 : job.workStyle === 'Hybrid' ? 100 : 62)
      : 100
    : null;
  add('Work arrangement', workStyle, 8, `Posting: ${job.workStyle}; preference: ${profile.preferredWorkType}.`);
  add('Compensation alignment', salaryFit(job, profile), 8, `Compared only when currency and pay period match. Posting: ${job.salaryRange} / ${job.salaryPayPeriod || 'period not stated'}; candidate floor: ${profile.minSalaryExpectation || 'not set'} ${profile.salaryCurrency || ''} / ${profile.salaryPayPeriod || 'period not stated'}.`);
  if (!comparisons.length) return unscored(
    'No comparable profile and job facts are available yet. Add at least one candidate evidence dimension and useful job criteria; unknown fields are excluded rather than guessed.',
    ['Add education, work history, projects, years of experience or preferences where known.']
  );
  const totalWeight = comparisons.reduce((sum, item) => sum + item.weight, 0);
  const rawScore = Math.round(comparisons.reduce((sum, item) => sum + item.score * item.weight, 0) / totalWeight);
  const evidenceCoverage = Math.min(100, Math.round(comparisons.length / 8 * 100));
  // Sparse comparison data must not make a handful of favourable dimensions look conclusive.
  const score = Math.round(50 + (rawScore - 50) * evidenceCoverage / 100);
  const dataQuality = Math.round((profileCompleteness(profile) + postingCompleteness(job)) / 2);
  const weightedComponents = comparisons.map(item => ({ name: item.name, weight: Math.round(item.weight / totalWeight * 100), pointsScored: item.score, maxPoints: 100, feedback: item.feedback }));
  return {
    score, ratingTier: scoreTier(score), convictionLevel: evidenceCoverage >= 75 && dataQuality >= 65 ? 'High' : evidenceCoverage >= 50 && dataQuality >= 45 ? 'Moderate' : 'Guarded',
    components: weightedComponents,
    evidenceCoverage,
    dataQuality,
    verdict: `${score}/100 evidence-adjusted compatibility (raw dimension alignment ${rawScore}/100) across ${comparisons.length} of 8 comparable dimensions; the available dimensions are reweighted to 100% and the coverage warning remains separate. With missing dimensions, the displayed index moves toward neutral instead of treating unknowns as either a pass or a failure.`,
    keyStrengths: comparisons.filter(item => item.score >= 80).map(item => `${item.name} (${item.score})`),
    riskFactors: comparisons.filter(item => item.score < 60).map(item => `${item.name} (${item.score})`)
  };
}

function boundedDepth(length: number, low: number, medium: number, high: number): number {
  if (length <= 0) return 0;
  if (length >= high) return 100;
  if (length >= medium) return 72;
  if (length >= low) return 42;
  return 18;
}
function profileCompleteness(profile: UserProfileAssessment): number {
  const work = `${profile.workExperience || ''} ${(profile.workHistory || []).map(item => `${item.role} ${item.description}`).join(' ')}`.trim();
  const summary = (profile.cvSummary || '').trim();
  const projects = [...(profile.notableProjects || []), ...getSupplementalExperienceEntries(profile).map(item => item.text)].join(' ').trim();
  const skillCount = ((profile.skillRecords || []).length || (profile.primarySkills?.length || 0) + (profile.secondarySkills?.length || 0)) + (profile.tools?.length || 0) + (profile.customFields || []).filter(field => field.enabled !== false && field.value.trim()).length;
  const educationText = (profile.educationBackground || []).join(' ').trim();
  const weighted = [
    { score: profile.targetRole?.trim() ? 100 : 0, weight: 8 },
    { score: boundedDepth(educationText.length, 12, 36, 90), weight: 14 },
    { score: boundedDepth(work.length, 80, 240, 620), weight: 22 },
    { score: boundedDepth(projects.length, 45, 160, 420), weight: 18 },
    { score: Math.min(100, skillCount * 10), weight: 16 },
    { score: boundedDepth(summary.length, 35, 100, 240), weight: 8 },
    { score: profile.yearsOfExperience > 0 ? (profile.experienceEvidence && profile.experienceEvidence !== 'Not stated' ? 100 : 70) : 0, weight: 7 },
    { score: (profile.preferredWorkType !== 'Not specified' ? 35 : 0) + (profile.salaryCurrency && profile.salaryCurrency !== 'Not specified' && profile.minSalaryExpectation > 0 ? 35 : 0) + (profile.workAuthorizationCountries?.length ? 20 : 0) + (profile.preferredIndustries?.length ? 10 : 0), weight: 7 }
  ];
  return Math.round(weighted.reduce((sum, item) => sum + item.score * item.weight, 0) / weighted.reduce((sum, item) => sum + item.weight, 0));
}
function postingCompleteness(job: Job): number {
  const requirements = job.requirements || [];
  const responsibilities = job.responsibilities || [];
  const skills = job.requiredSkills?.length || job.tags?.length || 0;
  const description = (job.description || '').trim().length;
  const weighted = [
    { score: job.title && job.company ? 100 : 0, weight: 5 },
    { score: boundedDepth(description, 100, 320, 850), weight: 30 },
    { score: Math.min(100, requirements.length * 25), weight: 15 },
    { score: Math.min(100, responsibilities.length * 25), weight: 15 },
    { score: Math.min(100, skills * 22), weight: 15 },
    { score: (job.requiredEducation?.length || 0) ? 100 : 0, weight: 5 },
    { score: job.minimumYearsExperience ? 100 : 0, weight: 5 },
    { score: job.salaryRange && job.salaryRange !== 'N/A' && job.salaryPayPeriod && job.salaryPayPeriod !== 'Not stated' ? 100 : 0, weight: 5 },
    { score: job.workStyle !== 'Not stated' && job.experienceLevel !== 'Not stated' ? 100 : 0, weight: 5 }
  ];
  return Math.round(weighted.reduce((sum, item) => sum + item.score * item.weight, 0) / weighted.reduce((sum, item) => sum + item.weight, 0));
}
export function getProfileEvidenceGaps(profile: UserProfileAssessment): string[] {
  const gaps: string[] = [];
  if (!profile.targetRole) gaps.push('Set a target role or role family so career direction can be assessed.');
  if (!profile.educationBackground?.length) gaps.push('Add degree, discipline and institution to assess education fit.');
  if (!profile.workExperience?.trim() && !profile.workHistory?.length) gaps.push('Add role-by-role work history with responsibilities and outcomes.');
  if (!profile.notableProjects?.length) gaps.push('Add 2–3 relevant projects with your contribution, method and scope.');
  if (!(profile.primarySkills?.length || profile.secondarySkills?.length || profile.tools?.length)) gaps.push('Add confirmed core and supporting skills, plus relevant tools or systems.');
  if (!profile.industryExperience?.length) gaps.push('Name the industries, customer types or operating environments you have actually worked in.');
  if (!profile.workAuthorizationCountries?.length && !profile.workAuthorizationDetails?.trim()) gaps.push('Add self-declared work-authorization details only where relevant; do not infer this from nationality or residence.');
  if (!profile.yearsOfExperience) gaps.push('Confirm total relevant experience and whether it includes internships or project work.');
  return gaps;
}

function buildJobApplicationPathway(
  job: Job,
  profile: UserProfileAssessment,
  factorAssessment: JobFitFactorAssessment,
  hasHardPreferenceConflict: boolean
): JobApplicationPathway {
  const rating = factorAssessment.overallRating;
  const eligibility = factorAssessment.eligibility;
  const requiredQuestions = getJobClarificationQuestions(job, profile).filter(question => question.required);
  const topGap = factorAssessment.factors
    .filter(factor => factor.weight > 0 && (factor.rating === null || factor.rating <= 5))
    .sort((a, b) => b.weight - a.weight || (a.rating ?? 0) - (b.rating ?? 0))[0];
  const firstBlocker = eligibility.blockers[0];
  const firstUncertainty = eligibility.uncertainties[0];
  const hardConflict = factorAssessment.factors.find(factor =>
    factor.id === 'careerAlignment' && factor.gaps.some(gap => /Matches an excluded (role|industry) preference:/i.test(gap))
  )?.gaps.find(gap => /Matches an excluded (role|industry) preference:/i.test(gap));

  let mode: JobApplicationPathway['mode'] = 'Validate evidence';
  let applicationReadiness: JobApplicationPathway['applicationReadiness'] = 'Validate first';
  let summary = 'Resolve the highest-impact unknown before spending time on a tailored application.';

  if (hasHardPreferenceConflict || eligibility.status === 'Potential blocker') {
    mode = 'Resolve blocker';
    applicationReadiness = 'Blocked';
    summary = 'A stated deal-breaker or potential eligibility blocker takes priority over the fit score.';
  } else if (eligibility.status === 'Needs verification' || requiredQuestions.length > 0 || rating === null || factorAssessment.confidence === 'Low' || factorAssessment.confidence === 'Insufficient') {
    mode = 'Validate evidence';
    applicationReadiness = 'Validate first';
    summary = 'The assessment needs job-specific confirmation or stronger evidence before this role should be prioritized.';
  } else if ((rating ?? 0) >= 8 && (factorAssessment.confidence === 'High' || factorAssessment.confidence === 'Moderate')) {
    mode = 'Prepare application';
    applicationReadiness = 'Ready to prepare';
    summary = 'The recorded evidence supports a focused application. Verify that the posting is still open, then tailor the strongest examples.';
  } else if ((rating ?? 0) >= 5) {
    mode = 'Bridge a stretch';
    applicationReadiness = 'Build proof';
    summary = 'This is a credible stretch. Build proof for the largest role-specific gap before investing heavily.';
  } else {
    mode = 'Validate evidence';
    applicationReadiness = 'Build proof';
    summary = 'Current evidence does not justify a high-effort application. Check whether the main capability gaps are genuinely bridgeable.';
  }

  const firstStep = hasHardPreferenceConflict
    ? `Recheck the stated preference conflict first: ${hardConflict || 'confirm whether the excluded condition actually applies to this role.'}`
    : firstBlocker
      ? `Resolve the eligibility blocker before preparing documents: ${firstBlocker}`
      : eligibility.status === 'Needs verification' && firstUncertainty
        ? `Verify work location, authorization or other eligibility details: ${firstUncertainty}`
        : requiredQuestions.length
          ? `Answer the required job-specific question: “${requiredQuestions[0].label}”. These answers affect this job only and remain self-reported.`
          : job.postedDaysAgo !== undefined && job.postedDaysAgo > 30
            ? `Confirm the vacancy is still open; the saved posting age is ${job.postedDaysAgo} days.`
            : 'Confirm the vacancy is still open and that the posting details match the employer’s current requirements.';

  const secondStep = topGap
    ? `Improve ${topGap.label.toLowerCase()}: ${topGap.gaps[0] || 'add a specific, truthful work or project example.'}`
    : 'Choose the strongest directly evidenced responsibility or project outcome and map it to the employer’s required work.';

  const applicationRoute = job.applyUrl
    ? 'Use the saved direct application link after tailoring the evidence.'
    : job.applicationEmail
      ? `Use the employer’s saved application email after tailoring the evidence: ${job.applicationEmail}`
      : job.sourceUrl
        ? 'Open the saved source posting, confirm the application instructions and capture the official apply route.'
        : 'Find and verify the employer’s official application route before investing in document preparation.';

  const steps = unique([firstStep, secondStep, applicationRoute]).slice(0, 3);
  return { mode, summary, steps, applicationReadiness };
}

function buildBlockedFactorAssessment(
  profile: UserProfileAssessment,
  eligibility: JobEligibilityAssessment
): JobFitFactorAssessment {
  const weights = normalizeAssessmentWeights(profile.assessmentWeights);
  const factors: JobFitFactor[] = ASSESSMENT_FACTOR_DEFINITIONS.map(definition => ({
    id: definition.id,
    label: definition.label,
    definition: definition.definition,
    rating: null,
    weight: weights[definition.id],
    evidenceQuality: 'Missing',
    explanation: 'Not assessed because the Work & Eligibility gate returned NO.',
    supportingEvidence: [],
    gaps: eligibility.decisionReasons
  }));
  return {
    overallRating: null,
    overallLabel: 'Not enough evidence',
    factors,
    ratedFactorCount: 0,
    weightedFactorCount: 0,
    totalFactors: ASSESSMENT_FACTOR_DEFINITIONS.length,
    confidence: 'Insufficient',
    eligibility,
    strengths: [],
    priorityGaps: eligibility.decisionReasons,
    nextActions: [
      'Resolve the work or eligibility conflict above, or correct the saved job/profile facts if they are inaccurate.',
      ...eligibility.caveats
    ],
    methodologyNote: 'The Work & Eligibility gate returned NO. Capability analysis and all role-fit scoring are intentionally paused, so no misleading score is displayed. Resolve the stated blocker and the job will be assessed across the eight saved weighted factors.'
  };
}

/** Builds a role-specific decision view. The eligibility gate always runs before capability scoring. */
export function assessJob(job: Job, profile: UserProfileAssessment, matchingConnectionsCount = 0): JobAssessmentResult {
  const eligibility = assessJobEligibility(job, profile);
  if (eligibility.assessmentDecision === 'No') {
    const factorAssessment = buildBlockedFactorAssessment(profile, eligibility);
    const applicationPathway = buildJobApplicationPathway(job, profile, factorAssessment, true);
    return {
      jobId: job.id,
      notScored: true,
      workProgress: computeWorkProgress(job, matchingConnectionsCount),
      strategicAction: 'High Friction - Caution',
      calculatedAt: new Date().toISOString(),
      evidenceConfidence: 'Insufficient',
      evidenceCoverage: 0,
      decisionLabel: 'High practical friction',
      decisionSummary: `NO · Assessment paused. ${eligibility.decisionReasons.join(' ')}`,
      decisionRationale: [
        'Work & Eligibility gate: NO. The capability assessment was not run.',
        ...eligibility.decisionReasons,
        ...eligibility.caveats.map(item => `Caveat: ${item}`)
      ],
      nextActions: factorAssessment.nextActions,
      applicationPathway,
      factorAssessment
    };
  }

  const skillFit = calculateSkillFit(job, profile);
  const factorAssessment = buildFactorAssessment(job, profile, skillFit, eligibility);
  const evidenceCoverage = Math.round((factorAssessment.ratedFactorCount / factorAssessment.totalFactors) * 100);
  const careerAlignmentGaps = factorAssessment.factors.find(factor => factor.id === 'careerAlignment')?.gaps || [];
  const hardPreferenceConflicts = careerAlignmentGaps.filter(gap => /Matches an excluded (role|industry) preference:/i.test(gap));
  const hasHardPreferenceConflict = hardPreferenceConflicts.length > 0;
  const decisionRationale = [
    'Work & Eligibility gate: YES. Capability assessment was permitted.',
    ...eligibility.caveats.slice(0, 3).map(item => `Caveat: ${item}`),
    `Role alignment: ${factorAssessment.overallRating === null ? 'not rated' : `${factorAssessment.overallRating}/10 · ${factorAssessment.overallLabel.toLowerCase()}`}.`,
    `${factorAssessment.ratedFactorCount} of ${factorAssessment.totalFactors} factors have evidence; all eight saved 1–5 weights are applied directly. Evidence confidence is ${factorAssessment.confidence.toLowerCase()}.`,
    `Eligibility: ${factorAssessment.eligibility.status.toLowerCase()}.`,
    ...hardPreferenceConflicts.slice(0, 2).map(item => `Hard preference conflict: ${item}`),
    ...factorAssessment.strengths.slice(0, 2).map(item => `Evidence strength: ${item}`),
    ...factorAssessment.priorityGaps.slice(0, 2).map(item => `Priority gap: ${item}`),
    ...(matchingConnectionsCount > 0 ? [`${matchingConnectionsCount} saved contact(s) share the employer name; relationship strength still needs verification.`] : [])
  ];
  const hasTransferableEvidence = skillFit.evidenceDetails?.some(item => item.match === 'Transferable');
  const nextActions = unique([
    ...factorAssessment.nextActions,
    ...(hardPreferenceConflicts.length ? ['Do not prioritize this posting unless the conflicting requirement is confirmed to be absent or the profile exclusion is intentionally changed.'] : []),
    ...(hasTransferableEvidence ? ['Translate adjacent experience into this role only where the underlying work is genuinely equivalent; do not relabel adjacent skills as direct experience.'] : []),
    ...(eligibility.caveats.length ? ['Confirm the unresolved work-location, authorization or job-condition caveats before investing heavily or applying.'] : []),
    ...(factorAssessment.confidence === 'Low' || factorAssessment.confidence === 'Insufficient' ? ['Improve the evidence base before relying on this assessment: add relevant work history, projects, education and job-specific requirements.'] : []),
    ...((factorAssessment.overallRating || 0) >= 8 && !hasHardPreferenceConflict ? ['Prioritize a tailored application. Lead with the strongest directly evidenced work or project example, not a generic skills list.'] : [])
  ]);
  if (!nextActions.length) nextActions.push('Review the source posting and confirm that the extracted requirements accurately represent the employer’s actual screening criteria.');
  let decisionLabel: JobAssessmentResult['decisionLabel'] = 'Selective opportunity';
  const rating = factorAssessment.overallRating;
  if (hasHardPreferenceConflict) decisionLabel = 'High practical friction';
  else if (factorAssessment.confidence === 'Insufficient' || factorAssessment.confidence === 'Low') decisionLabel = rating === null ? 'Insufficient evidence' : 'Validate before prioritizing';
  else if (rating === null) decisionLabel = 'Insufficient evidence';
  else if (rating <= 4) decisionLabel = 'Build capability evidence first';
  else if (rating >= 8) decisionLabel = 'Priority application';
  else if (rating >= 6) decisionLabel = 'Credible stretch';
  const decisionSummary = `YES · Capability assessment completed. ${decisionLabel}: ${rating === null ? 'Not enough evidence to rate' : `${rating}/10 · ${factorAssessment.overallLabel}`}. ${factorAssessment.ratedFactorCount} of ${factorAssessment.totalFactors} factors have evidence. Evidence confidence is ${factorAssessment.confidence.toLowerCase()}.`;
  const applicationPathway = buildJobApplicationPathway(job, profile, factorAssessment, hasHardPreferenceConflict);
  let strategicAction: JobAssessmentResult['strategicAction'] = 'Schedule Tailored Prep';
  if (decisionLabel === 'Priority application') strategicAction = 'Apply Immediately';
  else if (decisionLabel === 'Build capability evidence first') strategicAction = 'Address Skill Gap First';
  else if (decisionLabel === 'High practical friction') strategicAction = 'High Friction - Caution';
  return {
    jobId: job.id, notScored: rating === null,
    workProgress: computeWorkProgress(job, matchingConnectionsCount), strategicAction,
    calculatedAt: new Date().toISOString(),
    evidenceConfidence: factorAssessment.confidence === 'Insufficient' ? 'Insufficient' : factorAssessment.confidence === 'High' ? 'High' : factorAssessment.confidence === 'Moderate' ? 'Moderate' : 'Low',
    evidenceCoverage,
    decisionLabel, decisionSummary, decisionRationale, nextActions: unique([...factorAssessment.nextActions, ...nextActions]),
    applicationPathway,
    factorAssessment
  };
}


/** Converts an internal evidence-alignment signal to a whole-number user-facing rating. */
function ratingFromEvidenceSignal(score: number | null | undefined): number | null {
  if (score === null || score === undefined || !Number.isFinite(score)) return null;
  return Math.max(1, Math.min(10, Math.round(Math.max(0, Math.min(100, score)) / 10)));
}

function evidenceQualityFor(support: string[], gaps: string[] = []): JobFitFactor['evidenceQuality'] {
  if (!support.length) return 'Missing';
  if (support.length >= 3 && !gaps.length) return 'Strong';
  if (support.length >= 2) return 'Moderate';
  return 'Limited';
}

function countryFromLocation(value: string): string | null {
  const text = normalizeSignal(value);
  const countries = [
    'bangladesh', 'united states', 'usa', 'united kingdom', 'uk', 'canada', 'australia',
    'singapore', 'united arab emirates', 'uae', 'india', 'germany', 'france', 'netherlands',
    'ireland', 'sweden', 'switzerland', 'malaysia', 'japan', 'new zealand', 'saudi arabia'
  ];
  const padded = ` ${text} `;
  return countries.find(country => padded.includes(` ${country} `)) || null;
}

function industryAliases(industry: string): string[] {
  const map: Record<string, string[]> = {
    'financial services': ['banking', 'finance', 'financial services', 'asset management', 'insurance', 'payments', 'investment'],
    'consulting advisory': ['consulting', 'advisory', 'strategy', 'management consulting', 'professional services'],
    'marketing growth': ['marketing', 'advertising', 'brand', 'digital marketing', 'growth'],
    'people hr': ['human resources', 'hr', 'recruitment', 'talent', 'people operations'],
    'real estate construction': ['real estate', 'property', 'construction', 'property development'],
    'business operations': ['operations', 'business operations', 'business services', 'commercial'],
    'saas enterprise': ['saas', 'software', 'enterprise software', 'technology', 'cloud'],
    'ai models': ['artificial intelligence', 'ai', 'machine learning', 'data'],
    'education': ['education', 'training', 'learning', 'academic'],
    'ngo development': ['ngo', 'development', 'nonprofit', 'social impact']
  };
  const key = normalizeSignal(industry);
  return map[key] || [industry.toLowerCase()];
}

function assessEligibility(job: Job, profile: UserProfileAssessment): JobEligibilityAssessment {
  const blockers: string[] = [];
  const uncertainties: string[] = [];
  const jobCountry = countryFromLocation(job.location || '');
  const candidateCountries = (profile.workAuthorizationCountries || []).map(normalizeSignal);
  const workDetails = normalizeSignal(profile.workAuthorizationDetails || '');
  const nationality = normalizeSignal(profile.nationality || '');
  const profileCountry = countryFromLocation(profile.profileLocation || '');
  const isRemote = job.workStyle === 'Remote' || /\b(remote|worldwide|global remote|work from anywhere)\b/i.test(job.location || '');
  const worldwideRemote = hasWorldwideRemoteScope(job);
  const locationText = normalizeSignal(`${job.location} ${job.description} ${(job.requirements || []).join(' ')}`);
  const explicitCountryRestriction = /\b(us only|united states only|bangladesh only|must be based in the (united states|uk|canada|bangladesh)|based in (the )?(united states|uk|canada|bangladesh) only|citizens only|citizenship required|permanent residents only|must be a (citizen|national) of)\b/.test(locationText);

  if (jobCountry && candidateCountries.length && !isRemote) {
    const authorized = candidateCountries.includes(jobCountry) || candidateCountries.some(country => country === 'global' || country === 'worldwide');
    if (!authorized && job.visaSponsorship === 'Not Sponsored') {
      blockers.push(`The role is based in ${jobCountry}, your saved work-authorization countries do not include it, and the posting says sponsorship is not available.`);
    } else if (!authorized && (job.visaSponsorship === 'Available' || job.visaSponsorship === 'Transfers Only')) {
      uncertainties.push(`Confirm that the employer's ${job.visaSponsorship.toLowerCase()} policy covers your specific visa route for ${jobCountry}.`);
    } else if (!authorized) {
      uncertainties.push(`Work authorization for ${jobCountry} is not recorded in your profile.`);
    }
  } else if (jobCountry && !candidateCountries.length && !isRemote) {
    uncertainties.push(`Confirm whether you already have, or can obtain, work authorization for ${jobCountry}. Residence and nationality do not establish work authorization.`);
  }

  if (isRemote && jobCountry && !worldwideRemote && (!profileCountry || profileCountry !== jobCountry)) {
    const candidateLocation = profileCountry || 'your current country';
    uncertainties.push(`The role is labelled remote but is associated with ${jobCountry}. The posting does not confirm that someone working from ${candidateLocation} is accepted. Remote does not automatically mean worldwide; verify the employer's permitted work countries.`);
  }

  if (explicitCountryRestriction && !jobCountry) {
    if (!profileCountry && !candidateCountries.length && !nationality && !workDetails) {
      uncertainties.push('The posting contains a country or citizenship restriction, but the exact condition cannot be checked against your profile yet.');
    } else {
      const supported = candidateCountries.some(country => locationText.includes(country)) || (nationality ? locationText.includes(nationality) && /citizen|citizenship|nationality|national/i.test(locationText) : false);
      if (!supported && job.visaSponsorship === 'Not Sponsored') blockers.push('The posting appears to restrict applications by country or citizenship, and the current profile does not show matching work authorization. Verify before treating this as final.');
      else uncertainties.push('Verify the exact country/citizenship wording with the employer.');
    }
  }

  if (job.workStyle === 'Not stated') uncertainties.push('The posting does not clearly state remote, hybrid or on-site arrangements.');
  if (job.visaSponsorship === 'Not stated' && jobCountry && !isRemote) uncertainties.push('Visa sponsorship policy is not stated.');

  const confirmedCountryMatch = Boolean(jobCountry && candidateCountries.some(country => country === jobCountry || country === 'global' || country === 'worldwide'));
  const confirmedAuthorizationStatement = Boolean(jobCountry && workDetails.includes(jobCountry) && /authori[sz]ed|right to work|work permit|permanent resident|citizen/.test(workDetails));
  const status: JobEligibilityAssessment['status'] = blockers.length
    ? 'Potential blocker'
    : uncertainties.length
      ? 'Needs verification'
      : confirmedCountryMatch || confirmedAuthorizationStatement
        ? 'Eligible'
        : 'No explicit restriction found';
  const explanation = status === 'Potential blocker'
    ? 'A material work-authorization or location conflict appears in the available information. Treat this as a verification blocker, not a final legal conclusion.'
    : status === 'Needs verification'
      ? 'The posting leaves at least one important eligibility condition unresolved. Confirm it before investing heavily in the application.'
      : status === 'Eligible'
        ? 'No conflict was found in the recorded eligibility information. This is not legal verification or an employer decision.'
        : 'No explicit eligibility restriction was identified in the available posting. Confirm country-specific conditions before applying.';

  return {
    status, blockers, uncertainties, explanation,
    assessmentDecision: blockers.length ? 'No' : 'Yes',
    decisionReasons: [...blockers],
    caveats: [...uncertainties]
  };
}

/** Runs before capability scoring. Missing facts remain caveats; only known conflicts return NO. */
function assessJobEligibility(job: Job, profile: UserProfileAssessment): JobEligibilityAssessment {
  let base = assessEligibility(job, profile);
  const country = countryFromLocation(job.location || '');
  const currentCountry = countryFromLocation(profile.profileLocation || '') || 'your current country';
  const remoteScopeQuestionKey = country && job.workStyle === 'Remote' && !hasWorldwideRemoteScope(job)
    ? jobClarificationKey('Eligibility', `remote work from ${currentCountry}`)
    : null;
  const remoteScopeAnswer = remoteScopeQuestionKey ? clarificationFor(profile, job.id, remoteScopeQuestionKey) : null;
  if (remoteScopeAnswer === 'Yes') {
    const uncertainties = base.uncertainties.filter(item => !/remote.*(country|location)|remote does not automatically mean worldwide/i.test(item));
    const status: JobEligibilityAssessment['status'] = base.blockers.length ? 'Potential blocker' : uncertainties.length ? 'Needs verification' : 'No explicit restriction found';
    base = { ...base, status, uncertainties, explanation: 'You self-confirmed that this employer accepts remote work from your recorded location. This is a self-report, not employer or legal verification.' };
  } else if (remoteScopeAnswer === 'No') {
    base = {
      ...base,
      status: 'Potential blocker',
      blockers: [...base.blockers, `The employer does not accept candidates working remotely from ${currentCountry} for this posting, based on your job-specific response.`],
      uncertainties: base.uncertainties.filter(item => !/remote.*(country|location)|remote does not automatically mean worldwide/i.test(item)),
      explanation: 'Your job-specific response indicates that the employer excludes your location. Confirm with the employer if the source wording is ambiguous.'
    };
  }
  const authorizationAnswer = country ? clarificationFor(profile, job.id, jobClarificationKey('Eligibility', `authorization ${country}`)) : null;
  if (authorizationAnswer === 'Yes') {
    base = { ...base, status: 'Eligible', blockers: [], uncertainties: [], explanation: `You confirmed that you are authorized to work in ${country} for this specific posting. This is a self-attestation, not a document check.` };
  } else if (authorizationAnswer === 'No') {
    base = { ...base, status: 'Potential blocker', blockers: [...base.blockers, `You confirmed that you are not currently authorized to work in ${country}.`], explanation: 'Your job-specific response indicates that you are not currently authorized to work in this country. Confirm whether sponsorship is available.' };
  }

  const reasons = [...base.blockers];
  const caveats = [...base.uncertainties];
  const jobText = [job.title, job.department, job.description, ...(job.requirements || []), ...(job.responsibilities || []), ...(job.perks || []), ...(job.tags || [])].join(' ');
  const excludedRoles = (profile.excludedRoleKeywords || []).filter(value => value.trim() && containsActivePreferencePhrase(jobText, value));
  excludedRoles.forEach(value => reasons.push(`The posting matches your explicit role exclusion: “${value}”.`));

  const excludedIndustry = (profile.excludedIndustries || []).some(value => {
    const target = normalizeSignal(value);
    const actual = normalizeSignal(job.industry);
    return target && (target === actual || industryAliases(value).some(alias => {
      const aliasText = normalizeSignal(alias);
      return aliasText === actual || (aliasText.length >= 4 && actual.includes(aliasText)) || (actual.length >= 4 && aliasText.includes(actual));
    }));
  });
  if (excludedIndustry) reasons.push(`The posting belongs to an industry you explicitly excluded: ${job.industry}.`);

  const workStyleAnswer = clarificationFor(profile, job.id, jobClarificationKey('Work preference', 'work-style'));
  const acceptedStyles = profile.preferredWorkStyles || [];
  if (workStyleAnswer === 'No') {
    reasons.push(`You answered NO to the ${job.workStyle.toLowerCase()} arrangement for this specific role.`);
  } else if (workStyleAnswer !== 'Yes' && job.workStyle !== 'Not stated' && acceptedStyles.length && !acceptedStyles.includes(job.workStyle)) {
    reasons.push(`The posting is ${job.workStyle}, outside the work arrangements you selected as acceptable (${acceptedStyles.join(', ')}).`);
  }
  if (workStyleAnswer !== 'Yes' && profile.preferredWorkType === 'Remote Only' && job.workStyle !== 'Not stated' && job.workStyle !== 'Remote') {
    reasons.push(`Your profile is set to Remote Only, but this posting is ${job.workStyle}.`);
  }

  const acceptedEmployment = profile.preferredEmploymentTypes || [];
  if (job.type && job.type !== 'Not stated' && acceptedEmployment.length && !acceptedEmployment.some(value => normalizeSignal(value) === normalizeSignal(job.type))) {
    reasons.push(`The employment type “${job.type}” is outside your selected acceptable types (${acceptedEmployment.join(', ')}).`);
  }

  const preferredLocations = profile.preferredLocations || [];
  const location = normalizeSignal(job.location || '');
  const isRemote = job.workStyle === 'Remote' || /\b(remote|worldwide|global remote|work from anywhere)\b/i.test(job.location || '');
  if (!isRemote && location) {
    const locationMatches = preferredLocations.some(value => {
      const preferred = normalizeSignal(value);
      return preferred && (location.includes(preferred) || preferred.includes(location));
    });
    const postingCountry = countryFromLocation(job.location || '');
    const homeCountry = countryFromLocation(profile.profileLocation || '');
    const clearlyForeign = Boolean(postingCountry && homeCountry && postingCountry !== homeCountry);
    if (!locationMatches && profile.relocationPreference === 'Not open' && (preferredLocations.length > 0 || clearlyForeign)) {
      reasons.push(`The role is located at “${job.location}”, outside your accepted locations, and your relocation preference is Not open.`);
    } else if (!locationMatches && preferredLocations.length && profile.relocationPreference !== 'Open') {
      caveats.push(`The role location (${job.location}) is outside your preferred locations. Confirm commute or relocation feasibility.`);
    } else if (clearlyForeign && profile.relocationPreference !== 'Open' && profile.relocationPreference !== 'Not open') {
      caveats.push(`The role is based in ${postingCountry}, outside your recorded home country (${homeCountry}); confirm relocation feasibility.`);
    }
  }

  const uniqueReasons = unique(reasons);
  const decision: 'Yes' | 'No' = uniqueReasons.length ? 'No' : 'Yes';
  return {
    ...base,
    status: decision === 'No' ? 'Potential blocker' : base.status,
    blockers: decision === 'No' ? uniqueReasons : base.blockers,
    uncertainties: unique(caveats),
    assessmentDecision: decision,
    decisionReasons: uniqueReasons,
    caveats: unique(caveats),
    explanation: decision === 'No'
      ? 'NO: a recorded work, location, exclusion or eligibility condition conflicts with this posting. Capability assessment and role-fit scoring are paused. Review the reasons below; this is a practical fit decision, not a legal determination.'
      : `${/self-confirmed|self-attestation/i.test(base.explanation) ? `${base.explanation} ` : ''}YES: no known hard work or eligibility conflict was found, so the role can proceed to capability assessment. Unresolved facts remain visible as caveats; YES is not legal clearance or an employer eligibility confirmation.`
  };
}

/** Compares user-selected work-life preferences only with facts explicitly present in the posting. */
function assessExplicitCareerPreferences(job: Job, profile: UserProfileAssessment): { scores: number[]; evidence: string[]; gaps: string[]; excludedIndustryMatch: boolean } {
  const text = [job.title, job.department, job.description, ...(job.requirements || []), ...(job.responsibilities || []), ...(job.perks || [])].join(' ');
  const scores: number[] = [];
  const evidence: string[] = [];
  const gaps: string[] = [];
  const addListMatch = (label: string, selected: string[] | undefined, actual: string, missingMessage: string) => {
    if (!selected?.length) return;
    if (!actual || normalizeSignal(actual) === 'not stated') { gaps.push(missingMessage); return; }
    const normalizedActual = normalizeSignal(actual);
    const matched = selected.some(value => {
      const normalized = normalizeSignal(value);
      return normalized && (normalized === normalizedActual || normalizedActual.includes(normalized) || normalized.includes(normalizedActual));
    });
    scores.push(matched ? 95 : 18);
    evidence.push(`${label}: ${matched ? 'matches' : 'conflicts with'} the selected preference (${actual}).`);
  };

  if (profile.preferredRoleFamilies?.length) {
    const roleFamilyScores = profile.preferredRoleFamilies
      .map(value => calculateTargetRoleAlignment(value, job.title))
      .filter((value): value is number => value !== null);
    if (roleFamilyScores.length) {
      const score = Math.max(...roleFamilyScores);
      scores.push(score);
      evidence.push(`Role-family alignment: ${score}/100 against the selected role families.`);
    } else gaps.push('The posting title could not be confidently mapped to the selected role families.');
  }
  addListMatch('Employment type', profile.preferredEmploymentTypes, job.type, 'Employment type is not stated in the posting.');
  addListMatch('Work arrangement', profile.preferredWorkStyles, job.workStyle, 'Work arrangement is not stated in the posting.');

  if (profile.preferredLocations?.length) {
    const location = normalizeSignal(job.location || '');
    if (!location || location === 'not stated') gaps.push('The posting does not state a location to compare with your preferred locations.');
    else {
      const matched = profile.preferredLocations.some(value => {
        const preferred = normalizeSignal(value);
        return preferred && (preferred === location || location.includes(preferred) || preferred.includes(location));
      });
      if (matched) {
        scores.push(95);
        evidence.push(`Location preference: matches the posting location (${job.location}).`);
      } else if (job.workStyle === 'Remote' && !hasWorldwideRemoteScope(job)) {
        gaps.push(`The role is remote, but the posting does not confirm whether your preferred location can be used as the work location (${job.location}). Verify permitted countries rather than treating the location as a mismatch.`);
      } else if (job.workStyle === 'Remote' && hasWorldwideRemoteScope(job)) {
        scores.push(95);
        evidence.push('Location preference: the posting explicitly permits worldwide remote work.');
      } else {
        scores.push(18);
        evidence.push(`Location preference: conflicts with the stated posting location (${job.location}).`);
      }
    }
  }

  const explicitStage = /\b(startup|start-up|seed[- ]stage|pre[- ]seed|series [a-f]|growth[- ]stage|scale[- ]up|mid[- ]market|medium[- ]sized|enterprise|multinational|global company|public company|public sector|government agency|ngo|nonprofit|non-profit|development organisation|development organization)\b/i.test(text);
  const companyStageMatches = (selection: string) => {
    const value = normalizeSignal(selection);
    if (value.includes('early stage startup')) return /\b(pre[- ]seed|seed[- ]stage|early[- ]stage startup|early stage startup|startup|start-up)\b/i.test(text);
    if (value.includes('growth stage startup')) return /\b(growth[- ]stage startup|growth stage startup|scale[- ]up|series [bcde]|high[- ]growth startup|venture[- ]backed startup)\b/i.test(text);
    if (value.includes('established mid market')) return /\b(mid[- ]market|medium[- ]sized (company|business|organisation|organization)|established mid[- ]size|mid[- ]sized (company|business))\b/i.test(text);
    if (value.includes('large enterprise')) return /\b(large enterprise|enterprise|large corporation|large company|large organisation|large organization)\b/i.test(text);
    if (value.includes('multinational')) return /\b(multinational|multi[- ]national|global company|international corporation)\b/i.test(text);
    if (value.includes('public sector')) return /\b(public sector|government agency|government department|state[- ]owned|public administration)\b/i.test(text);
    if (value.includes('ngo') || value.includes('development organisation') || value.includes('development organization')) return /\b(ngo|nonprofit|non[- ]profit|development organisation|development organization|humanitarian organisation|humanitarian organization)\b/i.test(text);
    return containsEvidencePhrase(text, selection);
  };
  if (profile.preferredCompanyStages?.length) {
    if (!explicitStage) gaps.push('Company stage or employer scale is not explicit in the posting.');
    else {
      const matched = profile.preferredCompanyStages.some(companyStageMatches);
      scores.push(matched ? 95 : 20);
      evidence.push(`Company-stage preference: ${matched ? 'supported' : 'appears inconsistent'} with explicit posting language.`);
    }
  }

  const teamEnvironmentMatches = (selection: string) => {
    const value = normalizeSignal(selection);
    if (value.includes('independent ownership')) return /\b(independent ownership|individual ownership|work independently|autonomous ownership|own workstream)\b/i.test(text);
    if (value.includes('small cross functional team')) return /\b(small team|lean team|cross[- ]functional team|multidisciplinary team)\b/i.test(text);
    if (value.includes('structured department')) return /\b(structured department|established department|clear reporting lines|well[- ]defined processes|standardi[sz]ed processes)\b/i.test(text);
    if (value.includes('client facing team')) return /\b(client[- ]facing|customer[- ]facing|stakeholder[- ]facing|external clients)\b/i.test(text);
    if (value.includes('research led team')) return /\b(research[- ]led|research[- ]driven|research team|research function|evidence[- ]led team)\b/i.test(text);
    if (value.includes('people management role')) return /\b(people management|manage a team|direct reports|team lead|supervise staff|line management)\b/i.test(text);
    return containsEvidencePhrase(text, selection);
  };
  if (profile.preferredTeamEnvironments?.length) {
    const explicitTeamSignal = /\b(cross[- ]functional|distributed team|remote team|small team|lean team|large team|global team|independent ownership|individual ownership|collaborative team|close collaboration|matrixed team|structured department|client[- ]facing|customer[- ]facing|research[- ]led|research[- ]driven|people management|direct reports|team lead|clear reporting lines)\b/i.test(text);
    if (!explicitTeamSignal) gaps.push('Team environment is not described clearly enough to compare with your preference.');
    else {
      const matched = profile.preferredTeamEnvironments.some(teamEnvironmentMatches);
      scores.push(matched ? 92 : 25);
      evidence.push(`Team environment: explicit posting language ${matched ? 'aligns' : 'may not align'} with your preference.`);
    }
  }

  const travelPreference = profile.travelPreference;
  if (travelPreference && travelPreference !== 'Not specified' && travelPreference !== 'Flexible') {
    const noTravel = /\b(no travel|no travel required|travel is not required|without travel)\b/i.test(text);
    const occasionalTravel = /\b(occasional travel|travel occasionally|up to 10% travel|up to 15% travel)\b/i.test(text);
    const regularTravel = /\b(regular travel|frequent travel|travel up to 25%|travel up to 50%|extensive travel|extensive travelling)\b/i.test(text);
    const hasTravelSignal = noTravel || occasionalTravel || regularTravel || /\btravel required|travel up to \d+%\b/i.test(text);
    if (!hasTravelSignal) gaps.push('Travel expectations are not explicit in the posting.');
    else {
      const match = travelPreference === 'No travel' ? (noTravel ? 95 : 15)
        : travelPreference === 'Occasional' ? (occasionalTravel ? 95 : noTravel ? 75 : regularTravel ? 18 : 45)
          : travelPreference === 'Regular' ? (regularTravel ? 95 : noTravel ? 20 : 55)
            : 60;
      scores.push(match);
      evidence.push(`Travel requirement: ${travelPreference.toLowerCase()} preference compared with explicit posting wording.`);
    }
  }

  if (profile.managementPreference && profile.managementPreference !== 'Not specified' && profile.managementPreference !== 'Either') {
    const peopleManagement = /\b(manage a team|manage direct reports|people manager|direct reports|lead a team|team management|supervise staff)\b/i.test(text);
    const individualContributor = /\b(individual contributor|no direct reports|without people management|non[- ]managerial|individual ownership)\b/i.test(text);
    if (peopleManagement || individualContributor) {
      const matched = profile.managementPreference === 'People manager' ? peopleManagement : individualContributor;
      scores.push(matched ? 95 : 18);
      evidence.push(`Management scope: ${matched ? 'matches' : 'conflicts with'} your ${profile.managementPreference.toLowerCase()} preference.`);
    } else gaps.push('The posting does not make individual-contributor versus people-management scope clear.');
  }

  if (profile.pressurePreference && profile.pressurePreference !== 'Not specified') {
    const predictable = /\b(predictable|structured routine|stable schedule|standard business hours|steady workload)\b/i.test(text);
    const fast = /\b(fast[- ]paced|high[- ]pressure|high pressure|rapidly changing|demanding deadlines|work under pressure)\b/i.test(text);
    if (predictable || fast) {
      const match = profile.pressurePreference === 'Predictable' ? (predictable ? 95 : 18)
        : profile.pressurePreference === 'Fast-paced' || profile.pressurePreference === 'High-pressure acceptable' ? (fast ? 95 : 70)
          : 70;
      scores.push(match);
      evidence.push(`Work pace: explicit posting signals compared with your ${profile.pressurePreference.toLowerCase()} preference.`);
    } else gaps.push('Work pace and predictability are not explicit in the posting.');
  }

  if (profile.shiftPreference?.length) {
    const explicitShift = /\b(day shift|night shift|evening shift|overnight|rotating shift|rotational shift|flexible hours|standard business hours|standard hours|weekend shift|weekend availability)\b/i.test(text);
    if (!explicitShift) gaps.push('Shift or working-hour expectations are not explicit in the posting.');
    else {
      const shiftMatches = (selection: string) => {
        const value = normalizeSignal(selection);
        if (value === 'standard business hours') return /\b(standard business hours|regular business hours|monday to friday|monday-friday|9 to 5|9am to 5pm)\b/i.test(text);
        if (value === 'flexible hours') return /\b(flexible hours|flexible schedule|flexitime|flextime)\b/i.test(text);
        if (value === 'evening shift') return /\b(evening shift|evening hours|late shift)\b/i.test(text);
        if (value === 'night shift') return /\b(night shift|overnight shift|overnight hours|night hours)\b/i.test(text);
        if (value === 'rotational shift') return /\b(rotating shift|rotational shift|shift rotation|rotating schedule)\b/i.test(text);
        if (value === 'weekend availability') return /\b(weekend availability|weekends required|weekend work|weekend shifts)\b/i.test(text);
        return containsEvidencePhrase(text, selection);
      };
      const matched = profile.shiftPreference.some(shiftMatches);
      scores.push(matched ? 95 : 20);
      evidence.push(`Shift preference: ${matched ? 'matches' : 'may conflict with'} explicit working-hour language.`);
    }
  }

  if (profile.personalWorkPriorities?.length) {
    const priorityAliases: Record<string, string[]> = {
      'quick hiring immediate start': ['immediate start', 'start immediately', 'urgent hiring', 'quick hiring', 'fast recruitment process', 'rapid hiring process', 'join immediately', 'immediate joining'],
      'reliable base salary': ['base salary', 'fixed salary', 'fixed monthly pay', 'guaranteed salary', 'fixed compensation'],
      'compensation growth': ['compensation growth', 'salary progression', 'pay progression', 'salary review', 'annual salary review', 'merit increase', 'performance bonus', 'bonus structure'],
      'learning and development': ['learning and development', 'professional development', 'career development', 'training budget', 'mentorship', 'coaching', 'upskilling'],
      'career stability': ['career stability', 'long term position', 'permanent position', 'job security', 'stable employment'],
      'autonomy': ['autonomy', 'independent ownership', 'work independently', 'own workstream', 'decision making authority'],
      'meaningful impact': ['meaningful impact', 'social impact', 'community impact', 'mission driven', 'public impact', 'measurable impact'],
      'leadership opportunities': ['leadership opportunities', 'leadership development', 'lead a team', 'team lead opportunity'],
      'international exposure': ['international exposure', 'cross border work', 'global team', 'international clients', 'regional projects'],
      'work life boundaries': ['work life balance', 'predictable schedule', 'standard business hours', 'reasonable working hours', 'flexible hours', 'clear working hours'],
      'creative problem solving': ['creative problem solving', 'complex problem solving', 'strategic problem solving', 'analytical problem solving'],
      'intellectual variety': ['intellectual variety', 'varied responsibilities', 'variety of projects', 'diverse projects'],
      'clear progression': ['clear progression', 'career progression', 'promotion opportunities', 'defined career path', 'progression framework'],
      'ownership of outcomes': ['ownership of outcomes', 'end to end ownership', 'accountability for outcomes', 'own outcomes']
    };
    const matchedPriorities = profile.personalWorkPriorities
      .map((value, index) => {
        const aliases = priorityAliases[normalizeSignal(value)] || [value];
        const matched = aliases.some(alias => containsEvidencePhrase(text, alias));
        return { value, index, matched, score: Math.max(55, 95 - index * 10), weight: 1 / (index + 1) };
      });
    const supportedPriorities = matchedPriorities.filter(item => item.matched);
    const unsupportedPriorities = matchedPriorities.filter(item => !item.matched);
    if (supportedPriorities.length) {
      const weighted = supportedPriorities.reduce((sum, item) => sum + item.score * item.weight, 0);
      const totalWeight = supportedPriorities.reduce((sum, item) => sum + item.weight, 0);
      const score = Math.round(weighted / totalWeight);
      scores.push(score);
      evidence.push(`Ranked priorities explicitly supported by the posting: ${supportedPriorities.map(item => `${item.value} (rank #${item.index + 1})`).join(', ')}. Higher-ranked priorities carry more influence.`);
    }
    if (unsupportedPriorities.length) {
      gaps.push(`The posting does not explicitly address these ranked priorities: ${unsupportedPriorities.map(item => `${item.value} (#${item.index + 1})`).join(', ')}. Unstated details remain unknown, not mismatches.`);
    }
  }

  if (profile.relocationPreference && profile.relocationPreference !== 'Not specified') {
    const currentCountry = countryFromLocation(profile.profileLocation || '');
    const postingCountry = countryFromLocation(job.location || '');
    const requiresRelocation = Boolean(currentCountry && postingCountry && currentCountry !== postingCountry && job.workStyle !== 'Remote');
    if (requiresRelocation) {
      const score = profile.relocationPreference === 'Not open' ? 12 : profile.relocationPreference === 'Open' ? 92 : 60;
      scores.push(score);
      evidence.push(`Relocation: the posting is in ${postingCountry} and the saved preference is ${profile.relocationPreference.toLowerCase()}.`);
    } else if (job.workStyle === 'Remote' && currentCountry && postingCountry && currentCountry !== postingCountry) {
      scores.push(95);
      evidence.push('Relocation: the role is advertised as remote, so the foreign posting location does not by itself require relocation.');
    } else if (!postingCountry || !currentCountry) gaps.push('Relocation cannot be compared because the posting country or current profile country is not explicit.');
  }

  const industryTerms = industryAliases(job.industry);
  const excludedIndustryMatch = (profile.excludedIndustries || []).some(value =>
    normalizeSignal(value) === normalizeSignal(job.industry) ||
    industryAliases(value).some(term => industryTerms.includes(term))
  );
  return { scores, evidence, gaps, excludedIndustryMatch };
}

export function classifyEvidenceConfidence(
  factors: Array<Pick<JobFitFactor, 'rating' | 'weight' | 'evidenceQuality'>>,
  profileQuality: number,
  jobQuality: number
): JobFitFactorAssessment['confidence'] {
  const rated = factors.filter(factor => factor.rating !== null && factor.weight > 0);
  const corroborated = rated.filter(factor => factor.evidenceQuality === 'Strong' || factor.evidenceQuality === 'Moderate');
  const strong = rated.filter(factor => factor.evidenceQuality === 'Strong');
  if (rated.length >= 8 && corroborated.length >= 7 && strong.length >= 2 && profileQuality >= 72 && jobQuality >= 65) return 'High';
  if (rated.length >= 6 && corroborated.length >= 4 && profileQuality >= 48 && jobQuality >= 45) return 'Moderate';
  return rated.length >= 4 ? 'Low' : 'Insufficient';
}

function softwareDevelopmentRole(job: Job): boolean {
  const title = (job.title + ' ' + job.department).toLowerCase();
  return /\b(software engineer|software developer|frontend engineer|frontend developer|front end engineer|front end developer|backend engineer|backend developer|back end engineer|back end developer|full stack engineer|full stack developer|web developer|web engineer|mobile developer|mobile engineer|application developer|application engineer|android developer|ios developer|ios engineer|devops engineer|site reliability engineer|sre|firmware engineer|embedded software engineer|machine learning engineer|ml engineer|mlops engineer|qa automation engineer|test automation engineer|automation software engineer|systems software engineer)\b/i.test(title)
    || /\b(java|python|javascript|typescript|react|node(?:\.js)?|c\+\+|c#|golang|rust|kotlin|swift) developer\b/i.test(title);
}

function specialistSoftwareEvidence(job: Job, profile: UserProfileAssessment): { cap: number; gap: string } | null {
  if (!softwareDevelopmentRole(job)) return null;
  const technicalSkill = /\b(programming|software development|software engineering|computer science|javascript|typescript|python|java|c\+\+|c#|golang|rust|kotlin|swift|react|angular|vue|node(?:\.js)?|\.net|spring boot|django|flask|laravel|ruby on rails|android development|ios development|mobile development|web development|api development|backend development|frontend development|data structures|algorithms|database design|devops|kubernetes|docker|cloud engineering)\b/i;
  const requirements = [...(job.requiredSkills || []), ...(job.preferredSkills || []), ...(job.requirements || [])];
  const roleMatchedTechnicalSkills = (profile.skillRecords || []).filter(item =>
    technicalSkill.test(item.name) &&
    (requirements.length === 0 || requirements.some(required => signalMatches(required, item.name) || signalMatches(item.name, required)))
  );
  const efficient = roleMatchedTechnicalSkills.some(item => item.proficiency === 'Efficient');
  const basic = roleMatchedTechnicalSkills.some(item => item.proficiency === 'Basic');
  const learning = roleMatchedTechnicalSkills.some(item => item.proficiency === 'Learning');
  const workAndProjectText = [
    profile.workExperience || '',
    ...(profile.workHistory || []).flatMap(item => [item.role, item.description]),
    ...(profile.notableProjects || [])
  ].join(' ');
  const codeDeliveryEvidence = /\b(software engineer|software developer|frontend|front-end|backend|back-end|full[- ]stack|web developer|mobile developer|programmer|devops|site reliability|application developer)\b/i.test(workAndProjectText)
    || /\b(built|developed|programmed|coded|debugged|deployed|architected|shipped|maintained|implemented)\b.{0,100}\b(software|application|website|web app|mobile app|api|backend|frontend|database|codebase|code|program|platform)\b/i.test(workAndProjectText);
  const technicalEducation = (profile.educationBackground || []).some(item =>
    /\b(computer science|software engineering|computer engineering|information technology|information systems|computing|computer programming)\b/i.test(item)
  );
  if (codeDeliveryEvidence && efficient) return null;
  if (efficient) return { cap: 4, gap: 'A software-development skill is self-rated Efficient, but no relevant software delivery example or technical qualification is recorded to corroborate it.' };
  if (technicalEducation) return { cap: basic ? 4 : 3, gap: 'Technical education is recorded, but no Efficient-level role-matched development skill or relevant software delivery evidence is present.' };
  if (basic) return { cap: 3, gap: 'Only Basic-level software-development skills are selected; the posting requires stronger practical capability.' };
  if (learning) return { cap: 2, gap: 'The relevant software-development skills are marked Learning, not job-ready proficiency.' };
  return { cap: 2, gap: 'No role-matched software-development skill, technical education or software delivery work/project evidence is recorded in your profile.' };
}

function buildFactorAssessment(job: Job, profile: UserProfileAssessment, skillFit: ScoreBreakdown, eligibility: JobEligibilityAssessment): JobFitFactorAssessment {
  const definitions = ASSESSMENT_FACTOR_DEFINITIONS;
  const roleText = [job.title, job.department, ...(job.responsibilities || []), ...(job.requirements || []), ...(job.requiredSkills || [])].join(' ');
  const customRoleEvidence = (profile.customFields || []).filter(field => field.enabled !== false && !/achievement|outcome|award|certification|credential|training|course|workshop/i.test(`${field.label} ${field.category || ''}`) && /work|role|responsib|industry|sector|project|experience|capability/i.test(`${field.label} ${field.category || ''}`)).map(field => `${field.label}: ${field.value}`);
  const workText = [profile.workExperience || '', ...(profile.workHistory || []).map(item => `${item.role} ${item.employer || ''} ${item.description}`), ...customRoleEvidence].join('\n');
  const projectText = [...(profile.notableProjects || [])].join('\n');
  const supplementalExperienceText = getSupplementalExperienceEntries(profile).map(item => `${item.category}: ${item.text}`).join('\n');
  const workRelevance = contextualRelevance(workText, roleText);
  const projectRelevanceScore = contextualRelevance(projectText, roleText);
  const professionalResponsibilityScore = workRelevance === null && projectRelevanceScore === null
    ? null
    : workRelevance === null ? projectRelevanceScore
      : projectRelevanceScore === null ? workRelevance
        : Math.round(workRelevance * 0.75 + projectRelevanceScore * 0.25);
  const supplementalRelevance = contextualRelevance(supplementalExperienceText, roleText);
  const cappedSupplementalRelevance = supplementalRelevance === null ? null : Math.min(64, Math.round(42 + (supplementalRelevance - 28) * 0.34));
  const responsibilityScore = professionalResponsibilityScore === null
    ? cappedSupplementalRelevance
    : cappedSupplementalRelevance === null ? professionalResponsibilityScore
      : Math.round(professionalResponsibilityScore * 0.88 + cappedSupplementalRelevance * 0.12);
  const otherRequirementAnswers = (profile.jobClarifications || []).filter(item => item.jobId === job.id && item.category === 'Other' && item.answer !== 'Not sure');
  const otherRequirementScore = otherRequirementAnswers.length
    ? Math.round(otherRequirementAnswers.reduce((sum, item) => sum + (item.answer === 'Yes' ? 72 : 0), 0) / otherRequirementAnswers.length)
    : null;
  const adjustedResponsibilityScore = responsibilityScore === null
    ? otherRequirementScore
    : otherRequirementScore === null ? responsibilityScore
      : Math.round(responsibilityScore * 0.7 + otherRequirementScore * 0.3);

  const yearsClarification = clarificationFor(profile, job.id, jobClarificationKey('Experience', 'minimum-years'));
  const supportedExperienceDuration = profile.yearsOfExperience > 0 &&
    Boolean(profile.experienceEvidence && profile.experienceEvidence !== 'Not stated');
  const tenureAlignment = job.minimumYearsExperience && supportedExperienceDuration
    ? yearsFit(job.minimumYearsExperience, profile.yearsOfExperience)
    : null;
  const yearsScore = yearsClarification === 'Yes' ? Math.max(68, tenureAlignment ?? 0)
    : yearsClarification === 'No' ? 2
      : tenureAlignment !== null
        ? workRelevance !== null ? Math.round(tenureAlignment * 0.65 + workRelevance * 0.35) : tenureAlignment
        : workRelevance;

  const education = job.requiredEducation?.length
    ? educationFit(job.requiredEducation, profile.educationBackground || []) ?? (() => {
        const answers = job.requiredEducation!.map(item => clarificationFor(profile, job.id, jobClarificationKey('Education', item)));
        if (answers.includes('Yes')) return { score: 68, feedback: 'You confirmed an accepted equivalent for this vacancy; verify the credential details before applying.' };
        if (answers.includes('No')) return { score: 2, feedback: 'You indicated that the required qualification is not held. Confirm whether the employer accepts an alternative route.' };
        return null;
      })()
    : academicRoleFit(job, profile.educationBackground || []);
  const seniorityScore = seniorityFit(job, profile);

  const industryTerms = industryAliases(job.industry);
  const explicitIndustry = (profile.industryExperience || []).filter(value => industryTerms.some(term => containsEvidencePhrase(value, term)) || containsEvidencePhrase(value, job.industry));
  const industryCustomEvidence = (profile.customFields || []).filter(field => field.enabled !== false && /industry|sector|domain/i.test(`${field.label} ${field.category || ''}`)).map(field => field.value).join(' ');
  const professionalIndustryText = `${workText} ${projectText} ${(profile.industryExperience || []).join(' ')} ${industryCustomEvidence}`;
  const professionalIndustryHits = industryTerms.filter(term => containsEvidencePhrase(professionalIndustryText, term));
  const supplementalIndustryHits = industryTerms.filter(term => containsEvidencePhrase(supplementalExperienceText, term));
  const industryScore = job.industry === 'Unclassified' || (!professionalIndustryText.trim() && !supplementalExperienceText.trim())
    ? null
    : explicitIndustry.length
      ? 90
      : professionalIndustryHits.length
        ? Math.min(82, 58 + professionalIndustryHits.length * 6)
        : supplementalIndustryHits.length
          ? Math.min(70, 48 + supplementalIndustryHits.length * 5)
          : profile.industryExperience?.length
            ? 35
            : null;

  const transferableRows = (skillFit.evidenceDetails || []).filter(item => item.match === 'Transferable');
  const transferableScore = transferableRows.length
    ? Math.min(88, 58 + transferableRows.length * 7)
    : null;

  const targetScore = calculateTargetRoleAlignment(profile.targetRole, job.title);
  const salaryClarification = clarificationFor(profile, job.id, jobClarificationKey('Compensation', 'posted-range'));
  const salaryScore = salaryFit(job, profile) ?? (salaryClarification === 'Yes' ? 80 : salaryClarification === 'No' ? 15 : null);
  const preferredIndustryMatch = (profile.preferredIndustries || []).some(value => normalizeSignal(value) === normalizeSignal(job.industry) || industryAliases(value).some(term => industryTerms.includes(term)));
  const exclusionSource = [
    job.title, job.department, job.description,
    ...(job.requirements || []), ...(job.responsibilities || []), ...(job.perks || []), ...(job.tags || [])
  ].join(' ');
  const excluded = (profile.excludedRoleKeywords || []).filter(value =>
    value.trim() && containsActivePreferencePhrase(exclusionSource, value)
  );
  const preferenceAlignment = assessExplicitCareerPreferences(job, profile);
  const hasHardPreferenceConflict = excluded.length > 0 || preferenceAlignment.excludedIndustryMatch;
  const careerInputs = [
    ...(targetScore === null ? [] : [targetScore]),
    ...(salaryScore === null ? [] : [salaryScore]),
    ...(profile.preferredIndustries?.length && job.industry !== 'Unclassified' ? [preferredIndustryMatch ? 95 : 38] : []),
    ...(preferenceAlignment.scores.length ? [Math.round(preferenceAlignment.scores.reduce((sum, score) => sum + score, 0) / preferenceAlignment.scores.length)] : [])
  ];
  const careerScore = excluded.length || preferenceAlignment.excludedIndustryMatch ? 8 : careerInputs.length ? Math.round(careerInputs.reduce((sum, score) => sum + score, 0) / careerInputs.length) : null;

  const rows: Array<{ id: AssessmentFactorId; rawScore: number | null; support: string[]; gaps: string[]; explanation: string }> = [
    { id: 'responsibilities', rawScore: adjustedResponsibilityScore, support: [workRelevance !== null ? 'Candidate work history compared with role duties' : '', projectRelevanceScore !== null ? 'Project experience compared with role duties' : '', supplementalRelevance !== null ? 'Volunteering, awards, publications or additional CV information used as lower-weight transferable context' : '', otherRequirementAnswers.length ? `${otherRequirementAnswers.length} job-specific requirement(s) explicitly answered` : ''].filter(Boolean), gaps: [...(workRelevance === null ? ['Add role-by-role responsibilities, stakeholders and deliverables.'] : []), ...otherRequirementAnswers.filter(item => item.answer === 'No').map(item => `Requirement not met: ${item.label}`)], explanation: adjustedResponsibilityScore === null ? 'Not rated: there is not enough work, project or explicit requirement evidence to compare against the responsibilities.' : 'Compares described work and project tasks with the responsibilities and explicit job-specific requirement confirmations.' },
    { id: 'skills', rawScore: skillFit.notScored ? null : skillFit.score, support: (skillFit.evidenceDetails || []).filter(item => item.match === 'Direct').slice(0, 5).map(item => `${item.signal}: ${item.source || 'profile evidence'}`), gaps: (skillFit.evidenceDetails || []).filter(item => item.priority === 'Required' && item.match === 'No evidence').slice(0, 5).map(item => `Required skill not evidenced: ${item.signal}`), explanation: skillFit.notScored ? 'Not rated: the posting or candidate profile does not contain enough capability evidence.' : 'Required capabilities carry more weight than preferred and additional signals. A skill label is weaker evidence than a real work or project example.' },
    { id: 'experience', rawScore: yearsScore, support: [profile.experienceEvidence && profile.experienceEvidence !== 'Not stated' ? `${profile.yearsOfExperience} years recorded (${profile.experienceEvidence})` : '', workRelevance !== null ? 'Relevant work context identified' : ''].filter(Boolean), gaps: !profile.yearsOfExperience ? ['Confirm experience duration and distinguish internships, employment and projects.'] : job.minimumYearsExperience && profile.yearsOfExperience < job.minimumYearsExperience ? [`Posting states ${job.minimumYearsExperience} years; profile records ${profile.yearsOfExperience}.`] : [], explanation: yearsScore === null ? 'Not rated: neither a stated minimum nor relevant work-history evidence is available.' : 'Uses stated experience requirements and relevant work context. Tenure alone does not prove scope or quality.' },
    { id: 'education', rawScore: education?.score ?? null, support: (profile.educationBackground || []).slice(0, 4), gaps: !profile.educationBackground?.length ? ['Add exact degree, major and institution.'] : [], explanation: education?.feedback || 'Not rated: no explicit education requirement or role-specific academic relationship could be established.' },
    { id: 'industry', rawScore: industryScore, support: [
      ...explicitIndustry,
      ...professionalIndustryHits.slice(0, 5).map(term => `Professional industry context: ${term}`),
      ...supplementalIndustryHits.slice(0, 5).map(term => `Transferable sector context: ${term}`)
    ], gaps: industryScore !== null && industryScore < 60 ? ['Add the specific sector, customer type, products or operating environment you have worked with.'] : [], explanation: industryScore === null ? 'Not rated: no industry experience was recorded or the posting industry is unclassified.' : 'Checks stated industry exposure and terms appearing in your documented work, rather than assuming that a job title proves sector expertise.' },
    { id: 'seniority', rawScore: seniorityScore, support: [profile.currentSeniority !== 'Not specified' ? `Profile level: ${profile.currentSeniority}` : '', job.experienceLevel !== 'Not stated' ? `Posting level: ${job.experienceLevel}` : ''].filter(Boolean), gaps: seniorityScore !== null && seniorityScore < 55 ? ['Compare the role scope with examples of ownership, autonomy and decision-making.'] : [], explanation: seniorityScore === null ? 'Not rated: one or both seniority levels are missing.' : 'Compares the stated career level with the employer’s role level. A title is only a proxy; responsibility scope still matters.' },
    { id: 'transferability', rawScore: transferableScore, support: transferableRows.slice(0, 6).map(item => `${item.signal} supported by adjacent capability (${item.source || 'profile evidence'})`), gaps: transferableRows.length ? ['Translate adjacent experience into the role only when the underlying work is genuinely comparable.'] : [], explanation: transferableScore === null ? 'Not rated: no adjacent-skill relationship was necessary or confidently identified.' : 'Credits adjacent capabilities cautiously. Transferable does not mean identical or already proven at the same depth.' },
    { id: 'careerAlignment', rawScore: careerScore, support: [targetScore !== null ? `Target direction compared with ${job.title}` : '', salaryScore !== null ? 'Salary floor compared using matching currency and pay period' : '', preferredIndustryMatch ? `Preferred sector includes ${job.industry}` : '', ...preferenceAlignment.evidence, excluded.length ? `Excluded role terms found in the posting: ${excluded.join(', ')}` : '', preferenceAlignment.excludedIndustryMatch ? `Excluded industry preference: ${job.industry}` : ''].filter(Boolean), gaps: [...(targetScore === null ? ['Set a target role or role family to assess direction.'] : []), ...(salaryScore === null ? ['Compensation could not be compared because a comparable salary/currency/pay period is missing.'] : []), ...preferenceAlignment.gaps, ...excluded.map(value => `Matches an excluded role preference: ${value}`), ...(preferenceAlignment.excludedIndustryMatch ? [`Matches an excluded industry preference: ${job.industry}`] : [])], explanation: careerScore === null ? 'Not rated: career direction, work preferences and comparable compensation are not sufficiently specified by the profile and posting.' : hasHardPreferenceConflict ? 'A selected exclusion is explicitly present in the job posting. Treat this as a hard practical conflict even if the capability match is strong; do not prioritize unless the wording is confirmed to be irrelevant or incorrect.' : 'Combines career direction, comparable compensation, preferred sectors and explicit work-life preferences such as employment type, work arrangement, location, company and team environment, travel, management scope, work pace, shifts and ranked personal priorities. Unstated job facts remain unknown, not mismatches. This is a preference signal, not a capability judgement.' }
  ];

  const weights = normalizeAssessmentWeights(profile.assessmentWeights);
  const factors: JobFitFactor[] = rows.map(row => {
    const definition = definitions.find(item => item.id === row.id)!;
    const support = unique(row.support);
    const gaps = unique(row.gaps);
    const rating = ratingFromEvidenceSignal(row.rawScore);
    return {
      id: row.id,
      label: definition.label,
      definition: definition.definition,
      rating,
      weight: weights[row.id],
      evidenceQuality: rating === null ? 'Missing' : evidenceQualityFor(support, gaps),
      explanation: row.explanation,
      supportingEvidence: support,
      gaps
    };
  });
  const rated = factors.filter(factor => factor.rating !== null);
  const weightedRated = rated.filter(factor => factor.weight > 0);
  const totalWeight = weightedRated.reduce((sum, factor) => sum + factor.weight, 0);
  const rawWeightedRating = totalWeight > 0
    ? weightedRated.reduce((sum, factor) => sum + (factor.rating || 0) * factor.weight, 0) / totalWeight
    : null;
  // Missing factors stay N/R. We do not pull an incomplete assessment toward a neutral 5/10.
  const coreCapabilityIds = new Set<AssessmentFactorId>(['responsibilities', 'skills', 'experience', 'education']);
  const ratedCoreCapabilities = weightedRated.filter(factor => coreCapabilityIds.has(factor.id)).length;
  const specialistGap = specialistSoftwareEvidence(job, profile);
  const requiredSkillRows = (skillFit.evidenceDetails || []).filter(item => item.priority === 'Required');
  const directlyMatchedRequiredSkills = requiredSkillRows.filter(item => item.match === 'Direct').length;
  const criticalRequirementCap = requiredSkillRows.length >= 2 && directlyMatchedRequiredSkills / requiredSkillRows.length < 0.5 ? 4 : null;
  const evidenceCaps = [specialistGap?.cap, criticalRequirementCap, hasHardPreferenceConflict ? 3 : null].filter((value): value is number => value !== null && value !== undefined);
  const evidenceCap = evidenceCaps.length ? Math.min(...evidenceCaps) : null;
  const uncappedRating = weightedRated.length >= 5 && ratedCoreCapabilities >= 2 && rawWeightedRating !== null
    ? Math.max(1, Math.min(10, Math.round(rawWeightedRating)))
    : null;
  const overallRating = uncappedRating === null ? null : evidenceCap === null ? uncappedRating : Math.min(uncappedRating, evidenceCap);
  const profileQuality = profileCompleteness(profile);
  const jobQuality = postingCompleteness(job);
  const confidence = classifyEvidenceConfidence(factors, profileQuality, jobQuality);
  const overallLabel: JobFitFactorAssessment['overallLabel'] = overallRating === null ? 'Not enough evidence'
    : overallRating >= 9 ? 'Exceptional fit'
      : overallRating >= 7 ? 'Strong alignment'
        : overallRating >= 5 ? 'Partial alignment'
          : overallRating >= 3 ? 'Limited alignment' : 'Very weak alignment';
  const strengths = factors.filter(factor => factor.rating !== null && factor.rating >= 8 && factor.weight > 0).sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 4).map(factor => `${factor.label}: ${factor.rating}/10`);
  const priorityGaps = unique([
    ...factors.filter(factor => factor.rating !== null && factor.rating <= 5 && factor.weight > 0).sort((a, b) => (b.weight - a.weight) || ((a.rating || 0) - (b.rating || 0))).slice(0, 5).map(factor => `${factor.label}: ${factor.rating}/10`),
    ...(specialistGap ? [specialistGap.gap] : []),
    ...(criticalRequirementCap !== null ? ['Less than half of the stated required skills has direct profile support.'] : [])
  ]).slice(0, 7);
  const nextActions = unique([
    ...factors.filter(factor => factor.weight > 0 && (factor.rating === null || factor.rating <= 5)).sort((a, b) => b.weight - a.weight).flatMap(factor => factor.gaps.slice(0, 2)),
    ...(specialistGap ? [specialistGap.gap, 'Treat this as a capability-development target, not an application-ready match, until relevant coding work or project evidence is added.'] : []),
    ...(criticalRequirementCap !== null ? ['Resolve the unsupported required capabilities individually before treating this role as a credible match.'] : []),
    ...eligibility.blockers,
    ...eligibility.uncertainties
  ]).slice(0, 9);
  if (!nextActions.length) nextActions.push('Verify the source posting and prepare the strongest directly evidenced work or project example for this role.');
  return {
    overallRating,
    overallLabel,
    factors,
    ratedFactorCount: rated.length,
    weightedFactorCount: weightedRated.length,
    totalFactors: definitions.length,
    confidence,
    eligibility,
    strengths,
    priorityGaps,
    nextActions,
    methodologyNote: 'Whole-number 1–10 ratings assess evidence-backed alignment, not personal worth, independently tested proficiency or probability of being hired. Work & Eligibility is a prior YES/NO gate and is never blended into the capability score. A NO pauses capability scoring and explains the conflict; a YES permits assessment while unresolved facts remain caveats. The eight adjustable factors each use the saved 1–5 Likert multiplier exactly, so 2 and 3 have distinct influence. Missing factors remain N/R and are never pulled toward a neutral score. Explicit required skills without profile support count as gaps in the skills denominator. A publishable overall score requires at least five rated factors including at least two core capabilities (responsibilities, skills, experience or education). Achievements/outcomes, certifications and training are not scoring inputs. Specialist software-development roles retain an additional non-compensatory technical-evidence gate. Skill levels are candidate self-reports and are not independently verified.'
  };
}

/** Portfolio-level diagnostics; strategicLeverageScore is reported on a 1–10 scale. */
export interface FunnelDiagnostics {
  totalJobs: number;
  scheduledCount: number;
  appliedOrFurtherCount: number;
  interviewCount: number;
  offerCount: number;
  highConvictionCount: number;
  warmNetworkMatches: number;
  avgWorkProgress: number;
  strategicLeverageScore: number;
  topUnscheduledJob: Job | null;
}

export function computeFunnelDiagnostics(
  jobs: Job[],
  connections: LinkedInConnection[],
  assessments: Record<string, JobAssessmentResult>
): FunnelDiagnostics {
  const assessedList = jobs
    .map((j) => ({ job: j, assessment: assessments[j.id] }))
    .filter((x) => x.assessment?.factorAssessment?.overallRating !== null && x.assessment?.factorAssessment?.overallRating !== undefined);

  const totalJobs = jobs.length;
  const scheduledCount = jobs.filter((j) => Boolean(j.scheduledData) || j.status === 'scheduled').length;
  const appliedOrFurtherCount = jobs.filter(
    (j) => j.stage === 'applied' || j.stage === 'interview' || j.stage === 'offer'
  ).length;
  const interviewCount = jobs.filter((j) => j.stage === 'interview').length;
  const offerCount = jobs.filter((j) => j.stage === 'offer').length;

  const highConvictionList = assessedList
    .filter((x) => (x.assessment?.factorAssessment?.overallRating ?? 0) >= 8)
    .filter((x) => x.assessment?.factorAssessment?.confidence === 'High' || x.assessment?.factorAssessment?.confidence === 'Moderate')
    .sort((a, b) => (b.assessment?.factorAssessment?.overallRating ?? 0) - (a.assessment?.factorAssessment?.overallRating ?? 0));

  const warmNetworkMatches = jobs.filter(
    (j) => findMatchingConnections(j, connections).length > 0
  ).length;

  const avgWorkProgress =
    assessedList.length > 0
      ? Math.round(
          assessedList.reduce((acc, x) => acc + (x.assessment?.workProgress.percent || 0), 0) /
            assessedList.length
        )
      : 0;

  const averageRoleRating = assessedList.length
    ? assessedList.reduce((sum, item) => sum + (item.assessment?.factorAssessment?.overallRating || 0), 0) / assessedList.length
    : 0;
  // A compact 1–10 portfolio signal; network availability can nudge it slightly but never substitute for role evidence.
  const strategicLeverageScore = assessedList.length
    ? Math.min(10, Math.round((averageRoleRating + Math.min(0.5, warmNetworkMatches * 0.1)) * 10) / 10)
    : 0;

  const topUnscheduledJob =
    highConvictionList.find((x) => !x.job.scheduledData && x.job.stage === 'shortlist')?.job ||
    assessedList.find((x) => !x.job.scheduledData && x.job.stage === 'shortlist')?.job ||
    null;

  return {
    totalJobs,
    scheduledCount,
    appliedOrFurtherCount,
    interviewCount,
    offerCount,
    highConvictionCount: highConvictionList.length,
    warmNetworkMatches,
    avgWorkProgress,
    strategicLeverageScore,
    topUnscheduledJob
  };
}
