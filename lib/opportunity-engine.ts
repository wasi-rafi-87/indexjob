import { Opportunity, OpportunityAssessment, OpportunityScoreComponent, UserProfileAssessment } from './types';

const norm = (value: string) => (value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const uniq = (values: string[]) => [...new Set(values.map(v => v.trim()).filter(Boolean))];
const NATIONALITY_ALIASES: Record<string,string[]> = {
  bangladeshi:['bangladesh'], indian:['india'], nepali:['nepal'], pakistani:['pakistan'], 'sri lankan':['sri lanka'], american:['united states','usa','us citizen'], british:['united kingdom','uk'], canadian:['canada'], australian:['australia'], nigerian:['nigeria'], kenyan:['kenya'], ghanaian:['ghana'], filipino:['philippines'], indonesian:['indonesia'], malaysian:['malaysia'], singaporean:['singapore'], vietnamese:['vietnam'], chinese:['china'], japanese:['japan'], korean:['south korea','korea']
};

function localDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}
function dateDiffDays(date: Date, now: Date): number {
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((a - b) / 86400000);
}
function profileCorpus(profile: UserProfileAssessment): string {
  return norm([
    ...profile.educationBackground, profile.targetRole, profile.workExperience || '', profile.cvSummary || '',
    ...profile.primarySkills, ...profile.secondarySkills, ...profile.notableProjects,
    profile.profileLocation || '', profile.nationality || '', profile.gpaScale || ''
  ].join(' '));
}
function degreeMatch(criteria: string, education: string[]): boolean | null {
  const c = norm(criteria);
  const e = norm(education.join(' '));
  if (!e) return null;
  const levelPatterns: { pattern: RegExp; aliases: string[] }[] = [
    { pattern: /\b(phd|doctorate|doctoral)\b/, aliases: ['phd', 'doctorate', 'doctoral'] },
    { pattern: /\b(master|masters|mba|msc|ma|postgraduate)\b/, aliases: ['master', 'masters', 'mba', 'msc', 'ma', 'postgraduate'] },
    { pattern: /\b(bachelor|bachelors|undergraduate|bba|bsc|ba|llb)\b/, aliases: ['bachelor', 'bachelors', 'undergraduate', 'bba', 'bsc', 'ba', 'llb'] }
  ];
  const requiredLevels = levelPatterns.filter(f => f.pattern.test(c));
  if (!requiredLevels.length) return null;
  const hasRequiredLevel = requiredLevels.some(f => f.aliases.some(alias => e.includes(alias)));
  if (!hasRequiredLevel) return false;

  const disciplines: { group: string; aliases: string[] }[] = [
    { group: 'business', aliases: ['business', 'commerce', 'business administration', 'management', 'marketing', 'finance', 'accounting', 'bba', 'mba'] },
    { group: 'economics', aliases: ['economics', 'economic', 'econometrics'] },
    { group: 'public policy', aliases: ['public policy', 'public administration', 'governance', 'policy studies'] },
    { group: 'law', aliases: ['law', 'llb', 'llm', 'legal studies'] },
    { group: 'engineering', aliases: ['engineering', 'engineer'] },
    { group: 'computer science', aliases: ['computer science', 'software engineering', 'information technology', 'computing'] },
    { group: 'health', aliases: ['medicine', 'medical', 'public health', 'nursing', 'pharmacy'] },
    { group: 'social sciences', aliases: ['sociology', 'political science', 'international relations', 'social science', 'anthropology'] },
    { group: 'education', aliases: ['education', 'teaching', 'pedagogy'] },
    { group: 'science', aliases: ['physics', 'chemistry', 'biology', 'mathematics', 'statistics', 'natural science'] }
  ];
  const requiredDisciplines = disciplines.filter(d => d.aliases.some(alias => c.includes(norm(alias))));
  if (!requiredDisciplines.length) return true;
  return requiredDisciplines.some(required => required.aliases.some(alias => e.includes(norm(alias))));
}

interface CriterionResult { matched: string[]; mismatched: string[]; unknown: string[]; }
function evaluateEligibility(opportunity: Opportunity, profile: UserProfileAssessment): CriterionResult {
  const matched: string[] = [], mismatched: string[] = [], unknown: string[] = [];
  const corpus = profileCorpus(profile);
  const criteria = [...opportunity.eligibilityCriteria];
  for (const criterion of criteria) {
    const c = norm(criterion);
    if (/resident|residency|residents of/.test(c) && !/citizen|nationality|nationals of|citizens of|passport holder/.test(c)) {
      const residence = norm(profile.profileLocation || '');
      const countries = Object.values(NATIONALITY_ALIASES).flat();
      const namedCountry = countries.find(country => c.includes(norm(country)));
      if (!residence) unknown.push(`${criterion} (residence not provided)`);
      else if (namedCountry && residence.includes(norm(namedCountry))) matched.push(criterion);
      else if (/(only|must|eligible applicants|restricted to|residents of)/.test(c)) mismatched.push(criterion);
      else unknown.push(criterion);
      continue;
    }
    if (/citizen|nationality|nationals of|citizens of|passport holder/.test(c)) {
      const nationality = norm(profile.nationality || '');
      const candidates = [nationality, ...(NATIONALITY_ALIASES[nationality] || [])].filter(Boolean);
      if (!nationality) unknown.push(`${criterion} (nationality/citizenship not provided)`);
      else if (candidates.some(value => c.includes(value) || value.includes(c))) matched.push(criterion);
      else if (/(only|must|eligible applicants|restricted to|citizens of|nationals of)/.test(c)) mismatched.push(criterion);
      else unknown.push(criterion);
      continue;
    }
    if (/minimum gpa|min(?:imum)?\.? gpa|grade point average|cgpa/.test(c)) {
      const threshold = Number((criterion.match(/(\d+(?:\.\d+)?)/) || [])[1]);
      const scaleMatch = criterion.toLowerCase().match(/(?:on|out of)\s*(?:a\s*)?(4(?:\.0)?|5(?:\.0)?|10(?:\.0)?|100)/);
      if (profile.gpa == null || !Number.isFinite(threshold)) unknown.push(`${criterion} (GPA not provided)`);
      else if (scaleMatch && (!profile.gpaScale || Number(profile.gpaScale) !== Number(scaleMatch[1]))) unknown.push(`${criterion} (GPA scale missing or different)`);
      else if (profile.gpa >= threshold) matched.push(criterion);
      else mismatched.push(criterion);
      continue;
    }
    if (/age|aged|under \d+|below \d+ years old|not older than/.test(c)) {
      const range = criterion.toLowerCase().match(/(?:age(?:d)?\s*)?(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\s*years?/);
      const ageLimit = Number((c.match(/(?:under|below|not older than|maximum age(?: of)?|age limit(?: of)?|up to)\s*(\d{1,2})/) || [])[1]);
      const minimumAge = Number((c.match(/(?:at least|minimum age(?: of)?|aged?\s*)\s*(\d{1,2})/) || [])[1]);
      if (profile.ageYears == null) unknown.push(`${criterion} (age not provided)`);
      else if (range) (profile.ageYears >= Number(range[1]) && profile.ageYears <= Number(range[2]) ? matched : mismatched).push(criterion);
      else if (Number.isFinite(ageLimit) && ageLimit > 0) (profile.ageYears < ageLimit ? matched : mismatched).push(criterion);
      else if (Number.isFinite(minimumAge) && minimumAge > 0) (profile.ageYears >= minimumAge ? matched : mismatched).push(criterion);
      else unknown.push(criterion);
      continue;
    }
    if (/at least \d+ years|minimum \d+ years|\d+ years of (?:professional )?experience/.test(c)) {
      const years = Number((c.match(/(\d+) years/) || [])[1]);
      if (!profile.yearsOfExperience) unknown.push(`${criterion} (experience duration not confirmed)`);
      else if (profile.yearsOfExperience >= years) matched.push(criterion);
      else mismatched.push(criterion);
      continue;
    }
    const degree = degreeMatch(criterion, profile.educationBackground);
    if (degree !== null) {
      if (degree) matched.push(criterion); else if (profile.educationBackground.length) mismatched.push(criterion); else unknown.push(`${criterion} (education not provided)`);
      continue;
    }
    const words = c.split(' ').filter(w => w.length > 3 && !['must','have','with','from','only','applicants','eligible','demonstrated','strong','good','knowledge','experience','background'].includes(w));
    const hits = words.filter(w => corpus.includes(w));
    if (hits.length >= Math.min(2, Math.max(1, Math.ceil(words.length * .35)))) matched.push(criterion);
    else unknown.push(criterion);
  }
  if (opportunity.eligibleCountries.length) {
    const basis = opportunity.eligibleCountriesBasis || 'Unclear';
    const identity = basis === 'Residency' ? norm(profile.profileLocation || '') : basis === 'Citizenship' ? norm(profile.nationality || '') : '';
    const aliases = basis === 'Citizenship' ? (NATIONALITY_ALIASES[identity] || []) : [];
    if (!identity) unknown.push(`Eligible-country restriction (${basis === 'Residency' ? 'residence' : basis === 'Citizenship' ? 'nationality/citizenship' : 'citizenship or residence basis'} not sufficiently provided)`);
    else {
      const identityNames = uniq([identity, ...aliases].map(norm));
      const identityTokens = identity.split(' ').filter(Boolean);
      const matches = opportunity.eligibleCountries.some(country => {
        const countryName = norm(country);
        if (basis === 'Residency') {
          const countryTokens = countryName.split(' ').filter(Boolean);
          return countryTokens.length > 0 && countryTokens.every(token => identityTokens.includes(token));
        }
        const countryNationalityNames = Object.entries(NATIONALITY_ALIASES)
          .filter(([nationality, countryAliases]) => norm(nationality) === countryName || countryAliases.some(alias => norm(alias) === countryName))
          .map(([nationality]) => norm(nationality));
        const countryNames = uniq([countryName, ...countryNationalityNames]);
        return identityNames.some(identityName => countryNames.some(candidate => identityName === candidate));
      });
      (matches ? matched : mismatched).push(`${basis === 'Residency' ? 'Eligible residence' : 'Eligible nationality'} list: ${opportunity.eligibleCountries.join(', ')}`);
    }
  }
  if (opportunity.targetLevels.length) {
    const levels = norm(opportunity.targetLevels.join(' '));
    const intended = profile.intendedStudyLevel || 'Not specified';
    const asksUndergrad = /undergraduate|bachelor|bba|bsc/.test(levels);
    const asksMasters = /postgraduate|masters|master|mba|msc/.test(levels);
    const asksDoctoral = /doctoral|phd|doctorate/.test(levels);
    const knownStudyLevels = asksUndergrad || asksMasters || asksDoctoral;
    if (knownStudyLevels && intended === 'Not specified') {
      unknown.push(`Target study level: ${opportunity.targetLevels.join(', ')} (intended study level not provided; completed education is not used as a substitute)`);
    } else if (knownStudyLevels) {
      const compatible = (asksUndergrad && intended === 'Undergraduate') || (asksMasters && intended === 'Masters') || (asksDoctoral && intended === 'Doctoral');
      (compatible ? matched : mismatched).push(`Intended study level: ${intended} · opportunity target: ${opportunity.targetLevels.join(', ')}`);
    }
    const nonAcademic = opportunity.targetLevels.filter(level => /early[- ]career|founder|startup|researcher|women|youth|students/i.test(level));
    if (nonAcademic.length) {
      const earlyCareer = nonAcademic.some(level => /early[- ]career/i.test(level));
      if (earlyCareer && profile.yearsOfExperience > 0) {
        (profile.yearsOfExperience <= 5 ? matched : mismatched).push(`Early-career profile: ${profile.yearsOfExperience} years of experience`);
      } else {
        unknown.push(`Target applicant group not verified from current profile: ${nonAcademic.join(', ')}`);
      }
    }
  }
  return { matched: uniq(matched), mismatched: uniq(mismatched), unknown: uniq(unknown) };
}
function backgroundRelevance(opportunity: Opportunity, profile: UserProfileAssessment): { score: number | null; matched: string[]; missing: string[]; explanation: string; evidenceCoverage: number } {
  const education = norm(profile.educationBackground.join(' '));
  const skills = norm([...profile.primarySkills, ...profile.secondarySkills].join(' '));
  const project = norm(profile.notableProjects.join(' '));
  const work = norm(profile.workExperience || '');
  const role = norm(profile.targetRole || '');
  const sources = [education, skills, project, work, role];
  const populated = sources.filter(Boolean).length;
  const fieldSignals = opportunity.targetFields;
  if (!fieldSignals.length && !opportunity.description && !opportunity.title) return { score: null, matched: [], missing: [], explanation: 'The opportunity does not contain enough field or topic detail to compare.', evidenceCoverage: 0 };
  if (!populated) return { score: null, matched: [], missing: fieldSignals, explanation: 'Add education, projects, skills or experience to compare background relevance.', evidenceCoverage: 0 };
  const fieldAliases: Record<string, string[]> = {
    business: ['business', 'commerce', 'business administration', 'management', 'marketing', 'finance', 'accounting', 'bba', 'mba'],
    finance: ['finance', 'financial analysis', 'accounting', 'investment', 'banking', 'economics'],
    economics: ['economics', 'economic', 'econometrics'],
    marketing: ['marketing', 'digital marketing', 'brand', 'growth', 'market research'],
    policy: ['policy', 'public administration', 'governance', 'public affairs'],
    technology: ['technology', 'software', 'engineering', 'computer science', 'information technology'],
    health: ['health', 'medicine', 'medical', 'nursing', 'public health'],
    education: ['education', 'teaching', 'pedagogy', 'learning']
  };
  const sourceHasField = (source: string, field: string) => {
    const key = norm(field);
    const aliases = fieldAliases[key] || [key];
    return aliases.some(alias => alias && source.includes(norm(alias)));
  };
  const matched = fieldSignals.filter(field => sources.some(source => sourceHasField(source, field)));
  const topicCorpus = norm(`${opportunity.title} ${opportunity.description} ${fieldSignals.join(' ')}`);
  const tokens = uniq(topicCorpus.split(' ').filter(w => w.length > 4 && !['opportunity','program','programme','application','applicants','funding','scholarship','fellowship','deadline','eligible','provider','award','apply','grant'].includes(w)));
  const overlap = tokens.filter(token => sources.some(source => source.includes(token)));
  const directFieldScore = fieldSignals.length ? (matched.length / fieldSignals.length) * 65 : 0;
  const contextualScore = Math.min(35, overlap.length * 5);
  const score = Math.max(0, Math.min(100, Math.round(directFieldScore + contextualScore)));
  const sourceCoverage = populated / sources.length;
  const opportunityCoverage = fieldSignals.length ? 1 : (opportunity.description.length > 120 ? 0.65 : 0.35);
  const evidenceCoverage = Math.round(sourceCoverage * opportunityCoverage * 100);
  return { score, matched, missing: fieldSignals.filter(field => !matched.includes(field)), explanation: `${matched.length} of ${fieldSignals.length || 'no extracted'} target fields directly match. Context overlap contributes ${contextualScore}/35. Your profile supplies ${populated}/5 relevant evidence areas; source-field extraction is ${fieldSignals.length ? 'available' : 'limited'}.`, evidenceCoverage };
}

function fundingValue(opportunity: Opportunity): { score: number | null; evidenceCoverage: number; explanation: string } {
  const hasAmount = opportunity.awardAmountMin != null || Boolean(opportunity.awardAmountRaw);
  if (opportunity.fundingCoverage === 'Not stated') {
    if (!hasAmount) return { score: null, evidenceCoverage: 0, explanation: 'Award amount and coverage are not stated, so financial support cannot be compared.' };
    return { score: 50, evidenceCoverage: 30, explanation: `The award amount is recorded (${opportunity.awardAmountRaw || `${opportunity.awardCurrency || ''} ${opportunity.awardAmountMin}`.trim()}), but coverage is not stated. This component stays neutral; compare raw amounts only within the same currency, award period and coverage basis.` };
  }
  const coverageScores: Record<string, number> = {
    'Fully funded': 100, 'Tuition only': 82, 'Living stipend': 78, 'Partial funding': 62,
    'Fixed award': 55, 'Equity investment': 45, 'In-kind support': 38, 'Not stated': 50
  };
  const base = coverageScores[opportunity.fundingCoverage] ?? 50;
  return { score: base, evidenceCoverage: hasAmount ? 100 : 65, explanation: `${opportunity.fundingCoverage}${hasAmount ? ` · stated award: ${opportunity.awardAmountRaw || `${opportunity.awardCurrency || ''} ${opportunity.awardAmountMin}`.trim()}` : ' · exact award amount not stated'}. This scores the type of coverage, not monetary generosity; amounts in different currencies or periods are not converted or ranked against each other.` };
}

function deadlineFeasibility(opportunity: Opportunity, now: Date): { score: number | null; days: number | null; explanation: string } {
  if (!opportunity.deadline) return { score: null, days: null, explanation: 'No verified deadline is available.' };
  const deadline = localDay(opportunity.deadline);
  if (!deadline) return { score: null, days: null, explanation: 'The deadline could not be normalized to a reliable date.' };
  const days = dateDiffDays(deadline, now);
  const score = days < 0 ? 0 : days <= 2 ? 20 : days <= 5 ? 35 : days <= 10 ? 55 : days <= 21 ? 72 : days <= 45 ? 88 : 100;
  return { score, days, explanation: days < 0 ? `Deadline passed ${Math.abs(days)} day(s) ago.` : `${days} day(s) remain. This is a time-window estimate, not a guarantee that applications are still open.` };
}
function applicationReadiness(opportunity: Opportunity, profile: UserProfileAssessment): { score: number | null; matched: string[]; missing: string[]; explanation: string; evidenceCoverage: number } {
  const requirements = opportunity.applicationRequirements;
  if (!requirements.length) return { score: null, matched: [], missing: [], explanation: 'Application materials are not clearly listed in the source.', evidenceCoverage: 0 };
  const cv = Boolean(profile.cvFileName);
  const projects = profile.notableProjects.length > 0 || profile.shippedProjectsCount > 0;
  const skills = profile.primarySkills.length > 0;
  const matched: string[] = [], missing: string[] = [], unclassified: string[] = [];
  for (const requirement of requirements) {
    const r = norm(requirement);
    let available: boolean | null = null;
    if (/cv|resume/.test(r)) available = cv;
    else if (/transcript|academic record|diploma/.test(r)) available = null; // Education entered in a profile is not proof that an official document is uploaded.
    else if (/portfolio|project/.test(r)) available = projects;
    else if (/proposal|essay|statement|sop|motivation letter/.test(r)) available = Boolean(profile.cvSummary || projects || profile.workExperience);
    else if (/recommendation|reference/.test(r)) available = null;
    else if (/budget|financial plan/.test(r)) available = null;
    else if (/skill|experience|professional background/.test(r)) available = skills || Boolean(profile.workExperience);
    else available = null;
    if (available === true) matched.push(requirement);
    else if (available === false) missing.push(requirement);
    else unclassified.push(requirement);
  }
  const evaluable = matched.length + missing.length;
  const score = evaluable ? Math.round((matched.length / evaluable) * 100) : null;
  const evidenceCoverage = Math.round((evaluable / requirements.length) * 100);
  return { score, matched, missing: [...missing, ...unclassified.map(x => `${x} (not represented in profile)`)], explanation: `${matched.length} of ${evaluable} mapped material types have supporting profile evidence; ${unclassified.length} requirement(s) cannot be assessed from the profile. This indicates preparation evidence, not proof that a document is ready to submit.`, evidenceCoverage };
}

export function assessOpportunity(opportunity: Opportunity, profile: UserProfileAssessment, now = new Date()): OpportunityAssessment {
  const eligibility = evaluateEligibility(opportunity, profile);
  const eligibilityKnown = eligibility.matched.length + eligibility.mismatched.length;
  const eligibilitySignals = opportunity.eligibilityCriteria.length + (opportunity.eligibleCountries.length ? 1 : 0) + (opportunity.targetLevels.length ? 1 : 0);
  const eligibilityScore = eligibilityKnown ? Math.round((eligibility.matched.length / eligibilityKnown) * 100) : null;
  const eligibilityCoverage = eligibilitySignals ? Math.round((eligibilityKnown / eligibilitySignals) * 100) : 0;
  const background = backgroundRelevance(opportunity, profile);
  const funding = fundingValue(opportunity);
  const deadline = deadlineFeasibility(opportunity, now);
  const readiness = applicationReadiness(opportunity, profile);
  const components: OpportunityScoreComponent[] = [
    { name: 'Eligibility alignment', score: eligibilityScore, weight: 35, evidenceCoverage: eligibilityCoverage, explanation: eligibilityScore === null ? 'No eligibility signal can yet be compared against the supplied profile.' : `${eligibility.matched.length} matched, ${eligibility.mismatched.length} mismatched and ${eligibility.unknown.length} unverified signal(s). ${eligibilityCoverage}% of extracted eligibility signals are currently comparable.`, matchedEvidence: eligibility.matched, missingEvidence: [...eligibility.mismatched, ...eligibility.unknown] },
    { name: 'Background relevance', score: background.score, weight: 25, evidenceCoverage: background.evidenceCoverage, explanation: background.explanation, matchedEvidence: background.matched, missingEvidence: background.missing },
    { name: 'Funding coverage', score: funding.score, weight: 15, evidenceCoverage: funding.evidenceCoverage, explanation: funding.explanation, matchedEvidence: opportunity.awardAmountRaw ? [opportunity.awardAmountRaw] : opportunity.fundingCoverage !== 'Not stated' ? [opportunity.fundingCoverage] : [], missingEvidence: funding.score === null ? ['Award amount and funding coverage'] : opportunity.fundingCoverage === 'Not stated' ? ['Funding coverage type'] : [] },
    { name: 'Deadline feasibility', score: deadline.score, weight: 15, evidenceCoverage: deadline.score === null ? 0 : 100, explanation: deadline.explanation, matchedEvidence: deadline.days !== null && deadline.days >= 0 ? [`${deadline.days} days remaining`] : [], missingEvidence: deadline.score === null ? ['Verified deadline'] : deadline.days !== null && deadline.days < 0 ? ['Deadline has passed'] : [] },
    { name: 'Application readiness', score: readiness.score, weight: 10, evidenceCoverage: readiness.evidenceCoverage, explanation: readiness.explanation, matchedEvidence: readiness.matched, missingEvidence: readiness.missing }
  ];
  const coverage = Math.round(components.reduce((sum, component) => sum + component.weight * component.evidenceCoverage / 100, 0));
  const calibratedWeighted = components.reduce((sum, component) => {
    const raw = component.score ?? 50;
    const calibrated = 50 + (raw - 50) * (component.evidenceCoverage / 100);
    return sum + calibrated * component.weight;
  }, 0) / 100;
  const score = coverage ? Math.round(calibratedWeighted) : null;
  const confidence: OpportunityAssessment['confidence'] = coverage >= 85 ? 'High' : coverage >= 65 ? 'Moderate' : coverage >= 35 ? 'Low' : 'Insufficient';
  const strengths = uniq([
    eligibility.matched.length ? `${eligibility.matched.length} eligibility signal(s) match your declared profile.` : '',
    ...background.matched.map(item => `Relevant background: ${item}.`),
    opportunity.fundingCoverage !== 'Not stated' ? `${opportunity.fundingCoverage} support is described.` : '',
    readiness.matched.length ? `${readiness.matched.length} requested material type(s) have supporting profile evidence.` : ''
  ]);
  const risks = uniq([
    ...eligibility.mismatched.map(item => `Potential eligibility blocker: ${item}`),
    eligibility.unknown.length ? `${eligibility.unknown.length} eligibility item(s) remain unverified; do not assume you qualify.` : '',
    deadline.days !== null && deadline.days < 0 ? 'The listed deadline has passed; confirm whether a new cycle is open.' : deadline.days !== null && deadline.days <= 7 ? 'Short application window: confirm all documents and recommendation lead times immediately.' : '',
    readiness.missing.length ? `Materials not evidenced in your profile: ${readiness.missing.join(', ')}.` : '',
    !opportunity.applicationUrl && !opportunity.sourceUrl ? 'No source or application URL is saved; independently verify the opportunity before sharing personal documents.' : '',
    funding.score === null ? 'Funding amount and coverage are unclear.' : ''
  ]);
  const nextActions = uniq([
    eligibility.mismatched.length ? 'Verify the apparent eligibility conflict with the official provider before spending time on the application.' : '',
    eligibility.unknown.length ? 'Resolve unverified citizenship, age, degree, GPA or experience requirements against the official eligibility rules.' : '',
    !opportunity.deadline ? 'Find and record the official application deadline.' : deadline.days !== null && deadline.days >= 0 && deadline.days <= 14 ? 'Confirm recommendation and document lead times, then decide whether a complete application is feasible.' : '',
    readiness.missing.length ? `Prepare or request: ${readiness.missing.join(', ')}.` : '',
    !opportunity.applicationUrl && !opportunity.sourceUrl ? 'Add the official source URL and verify provider legitimacy.' : '',
    'Review the source and update any incorrectly extracted fields before shortlisting.'
  ]);
  return { opportunityId: opportunity.id, score, confidence, coverage, components, strengths, risks, nextActions, daysToDeadline: deadline.days, assessedAt: now.toISOString() };
}

export function updateOpportunityStage(opportunity: Opportunity, stage: Opportunity['stage']): Opportunity {
  return { ...opportunity, stage };
}
export function updateOpportunitySchedule(opportunity: Opportunity, data: NonNullable<Opportunity['scheduledData']>): Opportunity {
  return { ...opportunity, scheduledData: { appointedDate: data.appointedDate, action: data.action } };
}
export function clearOpportunitySchedule(opportunity: Opportunity): Opportunity {
  return { ...opportunity, scheduledData: undefined };
}
