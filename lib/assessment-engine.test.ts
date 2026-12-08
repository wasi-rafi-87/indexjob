import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USER_PROFILE, DEFAULT_ASSESSMENT_WEIGHTS, ASSESSMENT_FACTOR_DEFINITIONS, normalizeAssessmentWeights, assessJob, classifyEvidenceConfidence, calculateCompatibility, calculateSkillFit,
  applyScheduleUpdate, clearJobSchedule, parseSalaryBounds, sortScheduledJobs,
  nextConnectionStatus, validateVaultBackup, calculateTargetRoleAlignment, getJobClarificationQuestions, jobClarificationKey,
  companiesMatch, findMatchingConnections, findJobsForConnection, assessJob
} from './assessment-engine';
import { Job, UserProfileAssessment, LinkedInConnection } from './types';

const role: Job = {
  id: 'role-1', title: 'Business Analyst', company: 'Northstar Advisory',
  industry: 'Consulting & Advisory', industryEvidence: 'Inferred', location: 'Dhaka',
  type: 'Full-time', workStyle: 'Hybrid', experienceLevel: 'Entry-Level',
  visaSponsorship: 'Not stated', competitionLevel: 'Not stated',
  salaryRange: 'BDT 50,000 - 70,000', salaryCurrency: 'BDT', equity: 'N/A',
  tags: ['Excel', 'Market Research', 'Power BI'], department: 'Consulting & Advisory',
  description: 'Entry-level role requiring 1 years of experience. Salary is BDT 50,000 - 70,000 per month.',
  minimumYearsExperience: 1, salaryPayPeriod: 'Monthly',
  requiredSkills: ['Excel', 'Market Research', 'Power BI'],
  requirements: ['Excel', 'Market Research', 'Power BI'], responsibilities: [], perks: [],
  stage: 'shortlist'
};

const calibratedProfile: UserProfileAssessment = {
  ...DEFAULT_USER_PROFILE,
  fullName: 'Sample Candidate', targetRole: 'Business Analyst',
  primarySkills: ['Excel', 'Market Research'], secondarySkills: ['Power BI'],
  currentSeniority: 'Entry-Level', yearsOfExperience: 2,
  preferredWorkType: 'Hybrid Flexible', minSalaryExpectation: 45000,
  salaryCurrency: 'BDT', salaryPayPeriod: 'Monthly'
};

test('the three selected-skill levels have distinct, conservative evidence values', () => {
  const make = (proficiency: 'Efficient' | 'Learning' | 'Basic'): UserProfileAssessment => ({
    ...DEFAULT_USER_PROFILE, skillRecords: [{ id: 'skill-1', name: 'Market Research', category: 'Research', proficiency }]
  });
  const posting = { ...role, requiredSkills: ['Market Research'], preferredSkills: [], tags: [], requirements: ['Market Research'] };
  const efficient = calculateSkillFit(posting, make('Efficient'));
  const basic = calculateSkillFit(posting, make('Basic'));
  const learning = calculateSkillFit(posting, make('Learning'));
  assert.ok(efficient.score > basic.score && basic.score > learning.score);
  assert.equal(efficient.evidenceDetails?.[0].source, 'Self-rated skill');
  assert.match(efficient.evidenceDetails?.[0].basis || '', /self-reported/i);
});

test('a lower explicit skill level limits even stronger generic CV wording', () => {
  const profile: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE,
    workExperience: 'Led market research and prepared detailed competitor analysis for three client projects.',
    skillRecords: [{ id: 'market-research', name: 'Market Research', category: 'Research', proficiency: 'Learning' }]
  };
  const result = calculateSkillFit({ ...role, requiredSkills: ['Market Research'], preferredSkills: [], tags: [] }, profile);
  assert.ok(result.score <= 32);
  assert.match(result.evidenceDetails?.[0].basis || '', /limits this signal score/i);
});

test('missing required capabilities stay in the skills denominator rather than disappearing', () => {
  const posting = { ...role, requiredSkills: ['Excel', 'Rust programming', 'Embedded Linux drivers'], preferredSkills: [], tags: [], requirements: ['Excel', 'Rust programming', 'Embedded Linux drivers'] };
  const profile: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE, educationBackground: ['BBA in Marketing'],
    skillRecords: [{ id: 'excel', name: 'Excel', category: 'Business', proficiency: 'Efficient' }]
  };
  const result = calculateSkillFit(posting, profile);
  assert.equal(result.notScored, undefined);
  assert.equal(result.evidenceCoverage, 33);
  assert.equal(result.evidenceDetails?.filter(item => item.priority === 'Required' && item.match === 'No evidence').length, 2);
  assert.equal(result.components.find(item => item.name === 'Required capabilities')?.pointsScored, Math.round(82 / 3));
});

test('multiple unsupported required skills prevent unrelated dimensions from creating a good match', () => {
  const posting: Job = {
    ...role,
    id: 'business-role-critical-skills-gap',
    requiredSkills: ['SAP S/4HANA', 'French language proficiency', 'Supply chain forecasting'],
    preferredSkills: [],
    tags: ['SAP S/4HANA', 'French language proficiency', 'Supply chain forecasting'],
    requirements: ['SAP S/4HANA', 'French language proficiency', 'Supply chain forecasting']
  };
  const profile: UserProfileAssessment = {
    ...calibratedProfile,
    skillRecords: [{ id: 'excel', name: 'Excel', category: 'Business', proficiency: 'Efficient' }]
  };
  const result = assessJob(posting, profile);
  assert.ok(result.factorAssessment?.overallRating === null || result.factorAssessment.overallRating <= 4);
  assert.notEqual(result.decisionLabel, 'Priority application');
  assert.ok(result.factorAssessment?.priorityGaps.some(item => /less than half/i.test(item)));
});

test('software developer role cannot score as a credible fit from a non-technical business profile', () => {
  const developer: Job = {
    ...role, id: 'software-developer-no-match', title: 'Software Developer', department: 'Engineering',
    industry: 'SaaS & Enterprise', requiredSkills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'API development'],
    preferredSkills: ['SQL', 'Docker'], tags: ['JavaScript', 'TypeScript', 'React', 'Node.js'],
    requirements: ['Build production software using JavaScript, TypeScript, React and Node.js'],
    responsibilities: ['Design, code, test, debug and deploy software applications.']
  };
  const profile: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE, targetRole: 'Business Analyst', currentSeniority: 'Entry-Level',
    educationBackground: ['BBA in Marketing, Institute of Business Administration'],
    primarySkills: ['Market Research', 'Business Development'],
    workExperience: 'Conducted market research, prepared stakeholder reports and supported banking partnership development.',
    workHistory: [{ role: 'Business Development Intern', employer: 'Bank', description: 'Conducted market research and prepared banking partnership reports.', achievements: [] }],
    industryExperience: ['Banking'], preferredIndustries: ['Financial Services']
  };
  const result = assessJob(developer, profile);
  assert.ok(result.factorAssessment?.overallRating === null || result.factorAssessment.overallRating <= 2);
  assert.notEqual(result.decisionLabel, 'Priority application');
  assert.ok(result.factorAssessment?.priorityGaps.some(item => /software-development skill|software delivery/i.test(item)));
  assert.ok(result.nextActions.some(item => /capability-development target/i.test(item)));
});

test('efficient technical skills raise software-role evidence, but remain capped without delivery proof', () => {
  const developer: Job = {
    ...role, id: 'software-developer-self-rated', title: 'Software Developer', department: 'Engineering',
    industry: 'SaaS & Enterprise', requiredSkills: ['JavaScript', 'React'], preferredSkills: [],
    tags: ['JavaScript', 'React'], responsibilities: ['Build and maintain software applications.']
  };
  const profile: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE, educationBackground: ['BBA in Marketing'],
    skillRecords: [
      { id: 'js', name: 'JavaScript', category: 'Programming', proficiency: 'Efficient' },
      { id: 'react', name: 'React', category: 'Programming', proficiency: 'Efficient' }
    ]
  };
  const result = assessJob(developer, profile);
  assert.ok((result.factorAssessment?.overallRating ?? 0) <= 4);
  assert.ok(result.factorAssessment?.priorityGaps.some(item => /self-rated Efficient/i.test(item)));
});

test('blank profile and evidence-free roles are not assigned fictional scores', () => {
  assert.equal(calculateSkillFit(role, DEFAULT_USER_PROFILE).notScored, true);
  assert.equal(calculateCompatibility({ ...role, workStyle: 'Not stated', experienceLevel: 'Not stated', salaryRange: 'N/A', salaryCurrency: undefined }, DEFAULT_USER_PROFILE).notScored, true);
  assert.equal(assessJob(role, DEFAULT_USER_PROFILE).notScored, true);
  assert.equal(assessJob(role, DEFAULT_USER_PROFILE).decisionLabel, 'Insufficient evidence');
});

test('skill fit grades self-reported and contextual evidence differently instead of binary overlap', () => {
  const result = calculateSkillFit(role, calibratedProfile);
  assert.equal(result.notScored, undefined);
  assert.ok(result.score >= 40 && result.score < 70);
  assert.match(result.verdict, /direct-evidence signals/i);
  assert.ok(result.components.some(c => c.name === 'Required capabilities'));
  assert.ok(result.evidenceDetails?.some(detail => detail.signal === 'Power BI' && detail.source === 'Legacy skill list'));
  assert.equal(result.evidenceDetails?.length, 3);
  assert.ok(result.evidenceDetails?.every(detail => detail.match === 'Direct'));
  assert.equal(result.evidenceDetails?.[0].score, 60);
});

test('compatibility only compares stated, comparable facts and respects currency', () => {
  const aligned = calculateCompatibility(role, calibratedProfile);
  assert.ok(aligned.score >= 75 && aligned.score < 90);
  assert.ok(aligned.evidenceCoverage && aligned.evidenceCoverage < 100);
  assert.ok(aligned.components.some(c => c.name === 'Career direction'));
  assert.ok(aligned.components.some(c => c.name === 'Minimum experience'));
  const differentCurrency = calculateCompatibility(
    { ...role, salaryCurrency: 'USD', salaryRange: 'USD 50,000 - 70,000' }, calibratedProfile
  );
  assert.equal(differentCurrency.components.some((c) => c.name === 'Compensation alignment'), false);
  const differentPeriod = calculateCompatibility({ ...role, salaryPayPeriod: 'Annual' }, calibratedProfile);
  assert.equal(differentPeriod.components.some((c) => c.name === 'Compensation alignment'), false);
  const unknown = calculateCompatibility({ ...role, workStyle: 'Not stated', experienceLevel: 'Not stated', salaryRange: 'N/A', salaryCurrency: undefined }, DEFAULT_USER_PROFILE);
  assert.equal(unknown.notScored, true);
});


test('sparse compatibility evidence is calibrated toward neutral instead of reading as a near-perfect match', () => {
  const sparseProfile = { ...DEFAULT_USER_PROFILE, currentSeniority: 'Entry-Level' as const };
  const sparseJob = { ...role, experienceLevel: 'Entry-Level' as const, workStyle: 'Not stated' as const, minimumYearsExperience: 0, salaryRange: 'N/A', salaryCurrency: undefined, requiredEducation: [] };
  const result = calculateCompatibility(sparseJob, sparseProfile);
  assert.equal(result.components.length, 1);
  assert.equal(result.evidenceCoverage, 13);
  assert.ok(result.score >= 54 && result.score <= 57);
  assert.match(result.verdict, /raw dimension alignment/i);
});

test('schedule stores exactly a date and action, without overwriting application deadline', () => {
  const original = { ...role, deadline: '2027-01-15' };
  const scheduled = applyScheduleUpdate(original, { appointedDate: '2026-12-02', action: 'Research' });
  assert.deepEqual(scheduled.scheduledData, { appointedDate: '2026-12-02', action: 'Research' });
  assert.equal(scheduled.deadline, '2027-01-15');
  assert.equal(scheduled.statusAssurance, 'scheduled');
  assert.equal(scheduled.checklist?.scheduleLocked, true);
  const cleared = clearJobSchedule(scheduled);
  assert.equal(cleared.scheduledData, undefined);
  assert.equal(cleared.checklist?.scheduleLocked, false);
});

test('schedules sort by assigned date and only known connection workflow transitions are used', () => {
  const later = applyScheduleUpdate({ ...role, id: 'later' }, { appointedDate: '2026-12-12', action: 'Apply' });
  const earlier = applyScheduleUpdate({ ...role, id: 'earlier' }, { appointedDate: '2026-11-25', action: 'CV Update' });
  assert.deepEqual(sortScheduledJobs([later, earlier]).map((j) => j.id), ['earlier', 'later']);
  assert.equal(nextConnectionStatus('To Investigate'), 'Make Project Proposal');
  assert.equal(nextConnectionStatus('Connected / Engaged'), 'Connected / Engaged');
});

test('salary parsing requires a visible currency and backup validation rejects malformed payloads', () => {
  assert.deepEqual(parseSalaryBounds('USD 50k - 70k'), { min: 50000, max: 70000 });
  assert.equal(parseSalaryBounds('50,000 - 70,000'), null);
  assert.equal(validateVaultBackup({ nope: true }), null);
  const restored = validateVaultBackup({ jobs: [role], connections: [], profile: DEFAULT_USER_PROFILE });
  assert.equal(restored?.jobs.length, 1);
});


test('education requirements are assessed only when both sides contain usable evidence', () => {
  const candidate = { ...calibratedProfile, educationBackground: ['BBA, Institute of Business Administration'] };
  const requirement = { ...role, requiredEducation: ["Bachelor's degree in business administration"] };
  const result = calculateCompatibility(requirement, candidate);
  assert.ok(result.components.some(component => component.name === 'Education & discipline' && component.pointsScored === 100));
  const unknown = calculateCompatibility({ ...requirement, requiredEducation: [] }, { ...candidate, educationBackground: [] });
  assert.equal(unknown.components.some(component => component.name === 'Education & discipline'), false);
});


test('salary parsing handles international currencies, pay period normalization and compact lakh notation', () => {
  assert.deepEqual(parseSalaryBounds('EUR 50k – 70k'), { min: 50000, max: 70000 });
  assert.deepEqual(parseSalaryBounds('BDT 1.2 lakh - 1.5 lakh'), { min: 120000, max: 150000 });
  assert.deepEqual(parseSalaryBounds('GBP 42,000 to 48,000'), { min: 42000, max: 48000 });
});

test('work-history and project evidence are differentiated from transferable-only matches', () => {
  const candidate = { ...calibratedProfile, primarySkills: ['Excel'], secondarySkills: ['Stakeholder Management'], workExperience: 'Coordinated stakeholder meetings and prepared Excel reports.', notableProjects: ['Market mapping project using secondary research'] };
  const job = { ...role, requiredSkills: ['Excel', 'Market Research', 'Power BI'], preferredSkills: ['Stakeholder Management'] };
  const result = calculateSkillFit(job, candidate);
  const byName = Object.fromEntries((result.evidenceDetails || []).map(item => [item.signal, item]));
  assert.equal(byName.Excel?.match, 'Direct');
  assert.equal(byName['Market Research']?.match, 'Direct');
  assert.equal(byName['Power BI']?.match, 'Transferable');
  assert.equal(byName['Stakeholder Management']?.priority, 'Preferred');
});


test('target-role alignment distinguishes adjacent roles from known unrelated role families', () => {
  assert.ok((calculateTargetRoleAlignment('Financial Analyst', 'Investment Analyst') || 0) >= 80);
  assert.ok((calculateTargetRoleAlignment('Management Consultant', 'Strategy Consultant') || 0) >= 80);
  assert.ok((calculateTargetRoleAlignment('Talent Acquisition', 'Recruitment Specialist') || 0) >= 80);
  assert.equal(calculateTargetRoleAlignment('Financial Analyst', 'Digital Marketing Manager'), 26);
  assert.equal(calculateTargetRoleAlignment('', 'Business Analyst'), null);
});

test('education matching does not confuse incidental letters with professional qualifications', () => {
  const candidate = { ...calibratedProfile, educationBackground: ['BBA, Institute of Business Administration'] };
  const bachelorsOnly = calculateCompatibility({ ...role, requiredEducation: ["Bachelor's degree"] }, candidate);
  assert.ok(bachelorsOnly.components.some(component => component.name === 'Education & discipline' && component.pointsScored === 100));
  const finance = calculateCompatibility({ ...role, requiredEducation: ["Bachelor's degree in finance"] }, candidate);
  assert.ok(finance.components.some(component => component.name === 'Education & discipline' && component.pointsScored < 100));
});




test('career direction conflict receives a meaningful compatibility penalty', () => {
  const unrelated = calculateCompatibility(
    { ...role, title: 'Digital Marketing Manager', department: 'Marketing', industry: 'Marketing & Growth' as const },
    { ...calibratedProfile, targetRole: 'Financial Analyst' }
  );
  const direction = unrelated.components.find(component => component.name === 'Career direction');
  assert.equal(direction?.pointsScored, 26);
  assert.equal(direction?.weight, 23);
});

test('academic specialization changes discipline alignment across role families', () => {
  const marketingGraduate = { ...calibratedProfile, educationBackground: ['BBA in Marketing'] };
  const marketingRole = { ...role, title: 'Marketing Manager', department: 'Marketing', industry: 'Marketing & Growth' as const, requiredEducation: [] };
  const strategyRole = { ...role, title: 'Strategy Consultant', department: 'Strategy', industry: 'Consulting & Advisory' as const, requiredEducation: [] };
  const financeRole = { ...role, title: 'Investment Analyst', department: 'Investments', industry: 'Financial Services' as const, requiredEducation: [] };
  const educationScore = (job: Job) => calculateCompatibility(job, marketingGraduate).components.find(item => item.name === 'Education & discipline')?.pointsScored;
  assert.equal(educationScore(marketingRole), 100);
  assert.equal(educationScore(strategyRole), 84);
  assert.equal(educationScore(financeRole), 42);
});



test('specific role functions outrank generic consultant wording and unmapped education stays unscored', () => {
  assert.ok((calculateTargetRoleAlignment('Marketing Manager', 'Marketing Consultant') || 0) >= 80);
  assert.ok((calculateTargetRoleAlignment('HR Business Partner', 'Recruitment Consultant') || 0) >= 80);
  const candidate = { ...calibratedProfile, educationBackground: ['BBA in Marketing'] };
  const unmapped = { ...role, title: 'Regional Liaison Officer', department: 'External Affairs', industry: 'Unclassified' as const, requiredEducation: [] };
  const result = calculateCompatibility(unmapped, candidate);
  assert.equal(result.components.some(component => component.name === 'Education & discipline'), false);
});

test('contextual work relevance recognizes equivalent commercial and real-estate wording', () => {
  const candidate = {
    ...calibratedProfile,
    workExperience: 'Researched property market trends, prepared feasibility studies and assessed commercial opportunities for a residential development project.'
  };
  const related = calculateCompatibility({
    ...role, title: 'Real Estate Analyst', industry: 'Real Estate & Construction', department: 'Property Investments',
    responsibilities: ['Conduct real estate market analysis', 'Prepare feasibility analysis for property investment'],
    requiredSkills: [], preferredSkills: [], tags: [], requiredEducation: [], requirements: []
  }, candidate);
  const relevance = related.components.find(component => component.name === 'Relevant work context');
  assert.ok((relevance?.pointsScored || 0) >= 70);
});

test('role scores change when project, work-history and education evidence change', () => {
  const wellEvidenced: UserProfileAssessment = {
    ...calibratedProfile,
    targetRole: 'Business Analyst',
    educationBackground: ['BBA in Business Administration'],
    workExperience: 'Prepared Excel and Power BI dashboards for management reporting and analysed monthly sales trends. Coordinated stakeholder interviews and delivered market research summaries.',
    notableProjects: ['Market research project: conducted competitor analysis, interviewed 18 customers and presented recommendations.']
  };
  const thinEvidence: UserProfileAssessment = { ...calibratedProfile, primarySkills: [], secondarySkills: ['Excel'], workExperience: '', notableProjects: [], educationBackground: [] };
  const strong = assessJob(role, wellEvidenced);
  const thin = assessJob(role, thinEvidence);
  const strongSkills = calculateSkillFit(role, wellEvidenced);
  const thinSkills = calculateSkillFit(role, thinEvidence);
  const strongContext = calculateCompatibility(role, wellEvidenced);
  assert.ok(strongSkills.score > thinSkills.score);
  assert.ok(strongContext.components.some(component => component.name === 'Education & discipline'));
  assert.ok(strongContext.components.some(component => component.name === 'Relevant work context'));
  assert.ok((strong.factorAssessment?.overallRating ?? 0) > (thin.factorAssessment?.overallRating ?? 0));
  assert.ok(strong.evidenceCoverage > thin.evidenceCoverage);
  assert.ok(strong.nextActions.length > 0);
  assert.ok(strong.decisionSummary.length > 20);
  assert.ok([
    'Insufficient evidence', 'Validate before prioritizing', 'Build capability evidence first',
    'High practical friction', 'Priority application', 'Credible stretch', 'Selective opportunity'
  ].includes(strong.decisionLabel));
});

test('a hard work-arrangement conflict returns NO and stops capability scoring', () => {
  const remoteOnly = { ...calibratedProfile, preferredWorkType: 'Remote Only' as const, preferredWorkStyles: ['Remote'], workExperience: 'Managed local branch partnerships and prepared financial reports.', notableProjects: ['Retail banking analysis project.'] };
  const onSiteRole = { ...role, workStyle: 'On-site' as const, title: 'Digital Marketing Executive', requiredSkills: ['SEO', 'Google Analytics'], tags: ['SEO', 'Google Analytics'], responsibilities: ['Manage SEO performance and digital acquisition campaigns'] };
  const result = assessJob(onSiteRole, remoteOnly);
  assert.equal(result.factorAssessment?.eligibility.assessmentDecision, 'No');
  assert.equal(result.factorAssessment?.overallRating, null, 'A failed gate must not be compensated by a high capability fit.');
  assert.equal(result.factorAssessment?.ratedFactorCount, 0);
  assert.ok(result.factorAssessment?.eligibility.decisionReasons.some(reason => /Remote Only|outside the work arrangements/i.test(reason)));
  assert.ok(result.notScored);
});

test('role assessment returns eight explainable whole-number factors and no percentage match', () => {
  const evidenceRichProfile: UserProfileAssessment = {
    ...calibratedProfile,
    targetRole: 'Business Analyst',
    educationBackground: ['BBA in Marketing, Institute of Business Administration'],
    workExperience: 'Conducted market research, analysed competitors, prepared Excel reports and Power BI dashboards. Coordinated stakeholder interviews and drafted SOPs for banking operations.',
    workHistory: [{ role: 'Business Development Intern', employer: 'Mutual Trust Bank PLC', dateRange: 'Oct 2026 – Present', description: 'Conducted partner research, prepared SOPs and analysed competitors for non-resident banking services.', achievements: ['Prepared a structured partner opportunity assessment and presented findings to the team.'] }],
    notableProjects: ['Market-entry research project with competitor mapping, customer interviews and recommendations.'],
    achievements: ['Led a 5-person student team and delivered a market-entry proposal within 3 weeks.'],
    industryExperience: ['Banking and financial services', 'Management consulting'],
    tools: ['Excel', 'Power BI'],
    preferredIndustries: ['Consulting & Advisory'],
    workAuthorizationCountries: ['Bangladesh']
  };
  const result = assessJob(role, evidenceRichProfile);
  const factors = result.factorAssessment?.factors || [];
  assert.equal(factors.length, 8);
  assert.equal(new Set(factors.map(factor => factor.id)).size, 8);
  assert.deepEqual(factors.map(factor => factor.id), ASSESSMENT_FACTOR_DEFINITIONS.map(factor => factor.id));
  assert.ok(factors.every(factor => factor.rating === null || (Number.isInteger(factor.rating) && factor.rating >= 1 && factor.rating <= 10)));
  assert.ok(result.factorAssessment?.ratedFactorCount >= 4);
  assert.ok(result.factorAssessment?.overallRating === null || (Number.isInteger(result.factorAssessment?.overallRating) && result.factorAssessment.overallRating >= 1 && result.factorAssessment.overallRating <= 10));
  assert.ok(factors.every(factor => factor.definition.length > 20 && factor.explanation.length > 20));
  assert.ok(['High', 'Moderate', 'Low', 'Insufficient'].includes(result.factorAssessment?.confidence || ''));
  assert.match(result.decisionSummary, /\/10/);
  assert.equal('compositeScore' in result, false, 'The former composite percentage score is removed from job assessments.');
  assert.equal('skillFit' in result, false, 'The former top-level skill-fit percentage is no longer part of job assessments.');
  assert.equal('compatibility' in result, false, 'The former top-level compatibility percentage is no longer part of job assessments.');
  assert.ok(result.decisionRationale.every(line => !/\/100|combined coverage/i.test(line)), 'Job decision explanations must use the 1–10 model rather than the old percentage model.');
});

test('high evidence confidence requires corroborated factor evidence, not just a high factor count', () => {
  const makeFactors = (qualities: Array<'Strong' | 'Moderate' | 'Limited'>) =>
    qualities.map(evidenceQuality => ({ rating: 8, weight: 10, evidenceQuality }));

  assert.equal(
    classifyEvidenceConfidence(makeFactors(Array(8).fill('Limited')), 100, 100),
    'Low',
    'A complete-looking profile cannot turn weakly supported factors into high confidence.'
  );
  assert.equal(
    classifyEvidenceConfidence(makeFactors(['Moderate', 'Moderate', 'Moderate', 'Moderate', 'Moderate', 'Moderate', 'Limited', 'Limited']), 100, 100),
    'Moderate',
    'Multiple corroborated factors support moderate, not high, confidence without strong evidence.'
  );
  assert.equal(
    classifyEvidenceConfidence(makeFactors(['Strong', 'Strong', 'Moderate', 'Moderate', 'Moderate', 'Moderate', 'Moderate', 'Limited']), 90, 90),
    'High'
  );
  assert.equal(
    classifyEvidenceConfidence(makeFactors(['Strong', 'Strong', 'Moderate', 'Moderate', 'Moderate', 'Moderate', 'Moderate', 'Limited']), 60, 90),
    'Moderate',
    'A weak candidate profile must cap confidence even when the posting is detailed.'
  );
});

test('eight saved Likert weights preserve 1–5 values and a priority of 3 has more influence than 2', () => {
  assert.equal(ASSESSMENT_FACTOR_DEFINITIONS.length, 8);
  assert.ok(Object.values(DEFAULT_ASSESSMENT_WEIGHTS).every(value => value >= 1 && value <= 5));
  assert.equal(normalizeAssessmentWeights({ skills: 2 }).skills, 2);
  assert.equal(normalizeAssessmentWeights({ skills: 3 }).skills, 3);
  assert.equal(normalizeAssessmentWeights({ skills: 16 }).skills, 3, 'Legacy 0–30 values are migrated to the nearest 1–5 multiplier.');
  const priorityTwo = assessJob(role, { ...calibratedProfile, assessmentWeights: { skills: 2 } }).factorAssessment?.factors.find(factor => factor.id === 'skills');
  const priorityThree = assessJob(role, { ...calibratedProfile, assessmentWeights: { skills: 3 } }).factorAssessment?.factors.find(factor => factor.id === 'skills');
  assert.equal(priorityTwo?.weight, 2);
  assert.equal(priorityThree?.weight, 3);
  assert.ok((priorityThree?.weight || 0) > (priorityTwo?.weight || 0));
});

test('custom profile fields can provide contextual evidence without pretending to be verified work history', () => {
  const customEvidenceProfile = {
    ...DEFAULT_USER_PROFILE,
    customFields: [{ id: 'cf-1', label: 'SQL capability evidence', category: 'Technical skills', value: 'Used SQL to query sales and customer data for a class project.', enabled: true }]
  };
  const customJob = { ...role, requiredSkills: ['SQL'], preferredSkills: [], tags: ['SQL'], requirements: ['Use SQL to query and analyse business data'] };
  const result = calculateSkillFit(customJob, customEvidenceProfile);
  const sqlEvidence = result.evidenceDetails?.find(item => item.signal === 'SQL');
  assert.equal(sqlEvidence?.source, 'Custom profile evidence');
  assert.equal(sqlEvidence?.match, 'Direct');
});

test('volunteering, awards and publications can inform transferable evidence, while training is not a scoring input', () => {
  const candidate: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE,
    volunteering: ['Coordinated stakeholder interviews and market research for a community enterprise programme.'],
    training: ['Completed Power BI training and built reporting dashboards for a 10-week analytics project.'],
    awards: ['Recognized for leading a university research and debate team.'],
    publications: ['Published a market research article on consumer behaviour.']
  };
  const posting = {
    ...role,
    id: 'supplemental-evidence-role',
    requiredSkills: ['Market Research', 'Power BI'],
    preferredSkills: [],
    tags: ['Market Research', 'Power BI'],
    requirements: ['Market Research', 'Power BI']
  };
  const skills = calculateSkillFit(posting, candidate);
  assert.equal(skills.notScored, undefined);
  const bySignal = Object.fromEntries((skills.evidenceDetails || []).map(item => [item.signal, item]));
  assert.equal(bySignal['Market Research']?.match, 'Transferable');
  assert.equal(bySignal['Power BI']?.match, 'No evidence', 'Course/training records do not establish a skill signal.');
  assert.ok(getJobClarificationQuestions(posting, candidate).some(question => question.label === 'Power BI'), 'A course/training record does not suppress the job-specific capability confirmation.');
  assert.equal(candidate.yearsOfExperience, 0, 'Volunteering and training must not be converted into employment years.');
});

test('career alignment considers explicit work-life preferences and leaves unstated conditions unknown', () => {
  const aligned = assessJob({
    ...role,
    description: 'Business Analyst role in Dhaka. Full-time hybrid position. Collaborative cross-functional team. Predictable standard business hours. Individual contributor role.'
  }, {
    ...calibratedProfile,
    targetRole: '',
    minSalaryExpectation: 0,
    preferredRoleFamilies: ['Business Analyst'],
    preferredEmploymentTypes: ['Full-time'],
    preferredWorkStyles: ['Hybrid'],
    preferredLocations: ['Dhaka'],
    preferredTeamEnvironments: ['cross-functional'],
    pressurePreference: 'Predictable',
    managementPreference: 'Individual contributor'
  });
  const misaligned = assessJob({
    ...role,
    description: 'Business Analyst role in Dhaka. Full-time on-site role. Fast-paced environment with direct reports and regular travel.'
  }, {
    ...calibratedProfile,
    targetRole: '',
    minSalaryExpectation: 0,
    preferredRoleFamilies: ['Business Analyst'],
    preferredEmploymentTypes: ['Full-time'],
    preferredWorkStyles: ['Hybrid'],
    preferredLocations: ['Dhaka'],
    preferredTeamEnvironments: ['cross-functional'],
    pressurePreference: 'Predictable',
    managementPreference: 'Individual contributor'
  });
  const score = (result: ReturnType<typeof assessJob>) => result.factorAssessment?.factors.find(factor => factor.id === 'careerAlignment')?.rating ?? null;
  assert.ok((score(aligned) || 0) > (score(misaligned) || 0));
  assert.ok(aligned.factorAssessment?.factors.find(factor => factor.id === 'careerAlignment')?.supportingEvidence.some(item => /Work arrangement: matches/i.test(item)));
  const unknown = assessJob({ ...role, description: 'Business Analyst role.' }, {
    ...calibratedProfile,
    targetRole: '',
    minSalaryExpectation: 0,
    preferredCompanyStages: ['Early-stage startup'],
    travelPreference: 'No travel'
  });
  const factor = unknown.factorAssessment?.factors.find(item => item.id === 'careerAlignment');
  assert.ok(factor?.gaps.some(item => /company stage/i.test(item)));
  assert.ok(factor?.gaps.some(item => /Travel expectations/i.test(item)));
});

test('company-stage and team preference synonyms are compared without relying on literal option wording', () => {
  const result = assessJob({
    ...role,
    title: 'Research Associate',
    location: 'Dhaka, Bangladesh',
    workStyle: 'Hybrid',
    description: 'A nonprofit development organisation with a research-driven cross-functional team in Dhaka. Full-time research role.'
  }, {
    ...calibratedProfile,
    targetRole: '',
    minSalaryExpectation: 0,
    preferredCompanyStages: ['NGO / development organisation'],
    preferredTeamEnvironments: ['Research-led team'],
    preferredEmploymentTypes: ['Full-time'],
    preferredWorkStyles: ['Hybrid']
  });
  const factor = result.factorAssessment?.factors.find(item => item.id === 'careerAlignment');
  assert.ok(factor?.supportingEvidence.some(item => /Company-stage preference: supported/i.test(item)));
  assert.ok(factor?.supportingEvidence.some(item => /Team environment: explicit posting language aligns/i.test(item)));
});

test('non-open relocation blocks clearly foreign on-site roles, not remote roles with unclear country scope', () => {
  const profile: UserProfileAssessment = {
    ...calibratedProfile,
    targetRole: '',
    minSalaryExpectation: 0,
    profileLocation: 'Dhaka, Bangladesh',
    relocationPreference: 'Not open'
  };
  const onSite = assessJob({ ...role, location: 'London, United Kingdom', workStyle: 'On-site' }, profile);
  const remote = assessJob({ ...role, location: 'London, United Kingdom', workStyle: 'Remote' }, profile);
  assert.equal(onSite.factorAssessment?.eligibility.assessmentDecision, 'No');
  assert.equal(onSite.factorAssessment?.overallRating, null);
  assert.equal(remote.factorAssessment?.eligibility.assessmentDecision, 'Yes');
  assert.ok(remote.factorAssessment?.eligibility.caveats.some(item => /remote|work|authorization/i.test(item)));
});

test('nationality and residence alone do not mark a candidate eligible for work', () => {
  const overseasRole = { ...role, location: 'Toronto, Canada', workStyle: 'On-site' as const, visaSponsorship: 'Not Sponsored' as const };
  const candidate = { ...calibratedProfile, nationality: 'Bangladeshi', profileLocation: 'Dhaka, Bangladesh', workAuthorizationCountries: [] };
  const result = assessJob(overseasRole, candidate);
  assert.equal(result.factorAssessment?.eligibility.status, 'Needs verification');
  assert.ok(result.factorAssessment?.eligibility.uncertainties.some(item => /work authorization/i.test(item)));
});


test('missing job requirements create per-job yes/no/not-sure questions and never become global profile claims', () => {
  const clarificationRole: Job = {
    ...role,
    id: 'clarification-role-1',
    requiredSkills: ['Power BI', 'Salesforce'],
    preferredSkills: ['English'],
    tags: ['Power BI', 'Salesforce', 'English'],
    requirements: ['Able to attend 9pm–5am Bangladesh time', 'Willing to travel up to 10%']
  };
  const listedOnly: UserProfileAssessment = { ...DEFAULT_USER_PROFILE, secondarySkills: ['Power BI'] };
  const questions = getJobClarificationQuestions(clarificationRole, listedOnly);
  assert.ok(questions.some(question => question.label === 'Power BI' && question.required));
  assert.ok(questions.some(question => question.label === 'Salesforce' && question.required));
  assert.ok(questions.some(question => question.category === 'Other' && /9pm/i.test(question.label)));

  const answered: UserProfileAssessment = {
    ...listedOnly,
    jobClarifications: [
      { id: 'answer-1', jobId: clarificationRole.id, key: jobClarificationKey('Skill', 'Power BI'), category: 'Skill', label: 'Power BI', answer: 'No', updatedAt: '2026-11-25T00:00:00.000Z' },
      { id: 'answer-2', jobId: clarificationRole.id, key: jobClarificationKey('Skill', 'Salesforce'), category: 'Skill', label: 'Salesforce', answer: 'Yes', updatedAt: '2026-11-25T00:00:00.000Z' },
      { id: 'answer-3', jobId: clarificationRole.id, key: jobClarificationKey('Skill', 'English'), category: 'Skill', label: 'English', answer: 'Not sure', updatedAt: '2026-11-25T00:00:00.000Z' }
    ]
  };
  const resolvedQuestions = getJobClarificationQuestions(clarificationRole, answered);
  assert.ok(!resolvedQuestions.some(question => ['Power BI', 'Salesforce', 'English'].includes(question.label)));
  assert.ok(resolvedQuestions.some(question => question.category === 'Other'), 'Other job-specific requirements remain answerable.');

  const skillResult = calculateSkillFit(clarificationRole, answered);
  assert.equal(skillResult.notScored, undefined, 'Every required skill has a job-specific answer.');
  const evidence = Object.fromEntries((skillResult.evidenceDetails || []).map(item => [item.signal, item]));
  assert.equal(evidence['Power BI']?.score, 0, 'No is recorded as a role-specific gap.');
  assert.equal(evidence.Salesforce?.source, 'Job-specific self-confirmation');
  assert.equal(evidence.English?.score, null, 'Not sure is not converted to a pass or fail.');

  const anotherRoleQuestions = getJobClarificationQuestions({ ...clarificationRole, id: 'clarification-role-2' }, answered);
  assert.ok(anotherRoleQuestions.some(question => question.label === 'Salesforce'), 'An answer for one vacancy must not leak into another vacancy.');
});


test('a user-declared dealbreaker anywhere in the job post overrides an otherwise strong fit score', () => {
  const evidenceRich: UserProfileAssessment = {
    ...calibratedProfile,
    targetRole: 'Business Analyst',
    educationBackground: ['BBA in Business Administration'],
    workExperience: 'Prepared market research, financial reports and Excel dashboards for management decisions.',
    workHistory: [{
      role: 'Business Development Intern',
      employer: 'Mutual Trust Bank PLC',
      dateRange: 'Sep 2026 – Nov 2026',
      description: 'Researched prospective partners, interviewed stakeholders and prepared standard operating procedures.',
      achievements: ['Prepared an end-to-end SOP through employee interviews and management review.']
    }],
    notableProjects: ['Market-entry research project with competitor mapping, customer interviews and recommendations.'],
    achievements: ['Led a student team and delivered a market-entry proposal within three weeks.'],
    industryExperience: ['Banking and financial services', 'Business consulting'],
    workAuthorizationCountries: ['Bangladesh'],
    profileLocation: 'Dhaka, Bangladesh',
    preferredLocations: ['Dhaka, Bangladesh'],
    preferredWorkStyles: ['Remote', 'Hybrid', 'On-site'],
    excludedRoleKeywords: ['commission-only', 'cold calling']
  };
  const excludedJob: Job = {
    ...role,
    description: 'Business analyst role. Compensation is commission-only and the successful candidate must make cold calling to 100 prospects each day.',
    responsibilities: ['Make outbound calls and close sales against aggressive daily targets.']
  };
  const result = assessJob(excludedJob, evidenceRich);
  const career = result.factorAssessment?.factors.find(factor => factor.id === 'careerAlignment');
  assert.ok(career?.gaps.some(gap => /commission-only/i.test(gap)));
  assert.ok(career?.gaps.some(gap => /cold calling/i.test(gap)));
  assert.equal(result.decisionLabel, 'High practical friction');
  assert.equal(result.strategicAction, 'High Friction - Caution');
  assert.ok(result.factorAssessment?.overallRating === null || result.factorAssessment.overallRating <= 3,
    'A hard exclusion must cap the overall recommendation even when capability evidence is strong.');
});

test('negative mentions of excluded work are not treated as active dealbreakers', () => {
  const candidate: UserProfileAssessment = {
    ...calibratedProfile,
    excludedRoleKeywords: ['commission-only', 'cold calling']
  };
  const nonSalesRole: Job = {
    ...role,
    description: 'This is a salaried research role. There is no commission-only compensation and no cold calling. Work focuses on inbound research and stakeholder analysis.',
    responsibilities: ['Prepare market research and reports; cold calling is not required.']
  };
  const result = assessJob(nonSalesRole, candidate);
  const career = result.factorAssessment?.factors.find(factor => factor.id === 'careerAlignment');
  assert.ok(!career?.gaps.some(gap => /Matches an excluded (role|industry) preference:/i.test(gap)));
  assert.notEqual(result.decisionLabel, 'High practical friction');
});

test('foreign remote roles require confirmation of permitted work location instead of assuming worldwide access', () => {
  const candidate: UserProfileAssessment = {
    ...calibratedProfile,
    profileLocation: 'Dhaka, Bangladesh',
    preferredLocations: ['Dhaka, Bangladesh'],
    preferredWorkStyles: ['Remote'],
    workAuthorizationCountries: ['Bangladesh']
  };
  const foreignRemote: Job = {
    ...role,
    id: 'remote-us-role',
    location: 'Remote - United States',
    workStyle: 'Remote',
    description: 'Remote Business Analyst role aligned to a United States team. The posting does not list eligible work countries.'
  };
  const result = assessJob(foreignRemote, candidate);
  assert.equal(result.factorAssessment?.eligibility.status, 'Needs verification');
  assert.notEqual(result.decisionLabel, 'Priority application');
  assert.ok(result.nextActions.some(action => /work-location|eligible countries|remote/i.test(action)));

  const questions = getJobClarificationQuestions(foreignRemote, candidate);
  const remoteQuestion = questions.find(question => question.category === 'Eligibility');
  assert.ok(remoteQuestion);
  assert.match(remoteQuestion?.label || '', /Bangladesh/i);
  assert.match(remoteQuestion?.prompt || '', /accept.*remotely from Bangladesh/i);
  assert.ok(!remoteQuestion?.prompt.match(/legally authorized to work in United States/i),
    'Cross-border remote eligibility must not be confused with US work authorization.');
});

test('remote-country confirmation is job-specific and remains visibly self-attested', () => {
  const candidate: UserProfileAssessment = {
    ...calibratedProfile,
    profileLocation: 'Dhaka, Bangladesh',
    workAuthorizationCountries: ['Bangladesh']
  };
  const foreignRemote: Job = {
    ...role,
    id: 'remote-confirm-role',
    location: 'Remote - United States',
    workStyle: 'Remote',
    description: 'Remote role. The posting does not list eligible work countries.'
  };
  const yes: UserProfileAssessment = {
    ...candidate,
    jobClarifications: [{
      id: 'remote-yes',
      jobId: foreignRemote.id,
      key: jobClarificationKey('Eligibility', 'remote work from Bangladesh'),
      category: 'Eligibility',
      label: 'Remote-country eligibility · Bangladesh',
      answer: 'Yes',
      updatedAt: '2026-12-03T00:00:00.000Z'
    }]
  };
  const yesResult = assessJob(foreignRemote, yes);
  assert.notEqual(yesResult.factorAssessment?.eligibility.status, 'Needs verification');
  assert.match(yesResult.factorAssessment?.eligibility.explanation || '', /self-confirmed|self-attested/i);

  const no: UserProfileAssessment = {
    ...candidate,
    jobClarifications: [{
      id: 'remote-no',
      jobId: foreignRemote.id,
      key: jobClarificationKey('Eligibility', 'remote work from Bangladesh'),
      category: 'Eligibility',
      label: 'Remote-country eligibility · Bangladesh',
      answer: 'No',
      updatedAt: '2026-12-03T00:00:00.000Z'
    }]
  };
  const noResult = assessJob(foreignRemote, no);
  assert.equal(noResult.factorAssessment?.eligibility.status, 'Potential blocker');
  assert.ok(noResult.factorAssessment?.eligibility.blockers.some(blocker => /Bangladesh/i.test(blocker)));
});

test('remote employer location is not scored as a geographic conflict when country eligibility is unknown', () => {
  const candidate: UserProfileAssessment = {
    ...calibratedProfile,
    profileLocation: 'Dhaka, Bangladesh',
    preferredLocations: ['Dhaka, Bangladesh'],
    preferredWorkStyles: ['Remote']
  };
  const foreignRemote: Job = {
    ...role,
    location: 'Remote - United States',
    workStyle: 'Remote',
    description: 'Remote Business Analyst role. Eligible work countries are not stated.'
  };
  const result = assessJob(foreignRemote, candidate);
  const career = result.factorAssessment?.factors.find(factor => factor.id === 'careerAlignment');
  assert.ok(!career?.supportingEvidence.some(item => /location preference: conflicts/i.test(item)));
  assert.ok(career?.gaps.some(gap => /remote.*does not confirm|verify permitted countries/i.test(gap)));
  assert.equal(result.factorAssessment?.eligibility.status, 'Needs verification');
});

test('explicit worldwide-remote wording clears the country-scope uncertainty without claiming legal verification', () => {
  const candidate: UserProfileAssessment = {
    ...calibratedProfile,
    profileLocation: 'Dhaka, Bangladesh',
    preferredLocations: ['Dhaka, Bangladesh'],
    preferredWorkStyles: ['Remote']
  };
  const worldwideRole: Job = {
    ...role,
    location: 'Remote / Worldwide',
    workStyle: 'Remote',
    description: 'Work from anywhere in the world. The employer accepts remote applicants from any country.'
  };
  const result = assessJob(worldwideRole, candidate);
  assert.equal(result.factorAssessment?.eligibility.status, 'No explicit restriction found');
  assert.ok(!result.factorAssessment?.eligibility.uncertainties.some(item => /remote/i.test(item)));
});

test('ranked personal work priorities influence career alignment in the order selected', () => {
  const immediateStartJob: Job = {
    ...role,
    description: 'Quick hiring process with immediate start available. The role supports a meaningful impact.'
  };
  const firstPriority: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE,
    personalWorkPriorities: ['Quick hiring / immediate start']
  };
  const fifthPriority: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE,
    personalWorkPriorities: [
      'Learning and development',
      'Compensation growth',
      'Career stability',
      'Autonomy',
      'Quick hiring / immediate start'
    ]
  };
  const first = assessJob(immediateStartJob, firstPriority).factorAssessment?.factors.find(factor => factor.id === 'careerAlignment');
  const fifth = assessJob(immediateStartJob, fifthPriority).factorAssessment?.factors.find(factor => factor.id === 'careerAlignment');
  assert.ok((first?.rating || 0) > (fifth?.rating || 0));
  assert.match(first?.supportingEvidence.join(' ') || '', /Quick hiring.*rank #1/i);
  assert.match(fifth?.supportingEvidence.join(' ') || '', /Quick hiring.*rank #5/i);
});


test('initial search defaults reflect practical Dhaka job-search constraints without inventing legal eligibility', () => {
  assert.equal(DEFAULT_USER_PROFILE.profileLocation, 'Dhaka, Bangladesh');
  assert.equal(DEFAULT_USER_PROFILE.minSalaryExpectation, 40000);
  assert.equal(DEFAULT_USER_PROFILE.salaryCurrency, 'BDT');
  assert.equal(DEFAULT_USER_PROFILE.salaryPayPeriod, 'Monthly');
  assert.deepEqual(DEFAULT_USER_PROFILE.preferredWorkStyles, ['Remote', 'Hybrid', 'On-site']);
  assert.deepEqual(DEFAULT_USER_PROFILE.preferredLocations, ['Dhaka, Bangladesh']);
  assert.equal(DEFAULT_USER_PROFILE.personalWorkPriorities?.[0], 'Quick hiring / immediate start');
  for (const term of ['commission-only', 'performance-only', 'cold calling', 'outbound sales', 'aggressive targets']) {
    assert.ok(DEFAULT_USER_PROFILE.excludedRoleKeywords?.includes(term), `Expected initial exclusion: ${term}`);
  }
  assert.deepEqual(DEFAULT_USER_PROFILE.workAuthorizationCountries, undefined,
    'Residence must not be converted into a claim of work authorization.');
});


test('employer matching is consistent across job and network views and avoids empty or substring matches', () => {
  const contact: LinkedInConnection = {
    id: 'contact-1',
    name: 'Sample Contact',
    role: 'Business Development Manager',
    company: 'Northstar Advisory Ltd.',
    industry: 'Consulting & Advisory',
    linkedinUrl: 'https://www.linkedin.com/in/sample-contact',
    utility: 'Investigate',
    selectedAction: 'Investigate',
    actionStatus: 'To Investigate',
    notes: '',
    addedAt: '2026-12-01T00:00:00.000Z'
  };
  const emptyCompanyContact = { ...contact, id: 'contact-empty', company: '   ' };
  const unrelatedContact = { ...contact, id: 'contact-unrelated', company: 'Mailroom Systems' };
  const matchingJob = { ...role, id: 'role-matching', company: 'The Northstar Advisory' };
  const unrelatedJob = { ...role, id: 'role-unrelated', company: 'Mailroom Systems' };

  assert.equal(companiesMatch('Northstar Advisory Ltd.', 'The Northstar Advisory'), true);
  assert.equal(companiesMatch('AI', 'Mailroom Systems'), false);
  assert.equal(companiesMatch('', 'Northstar Advisory'), false);
  assert.equal(companiesMatch('Northstar', 'Northstarship Labs'), false);

  const matchingContacts = findMatchingConnections(matchingJob, [contact, emptyCompanyContact, unrelatedContact]);
  assert.deepEqual(matchingContacts.map(item => item.id), ['contact-1']);
  assert.deepEqual(findJobsForConnection(contact, [matchingJob, unrelatedJob]).map(item => item.id), ['role-matching']);
  assert.deepEqual(findJobsForConnection(emptyCompanyContact, [matchingJob, unrelatedJob]), []);
});

test('standalone achievement and outcome fields never influence role-fit scores', () => {
  const profile: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE,
    targetRole: '',
    yearsOfExperience: 0,
    currentSeniority: 'Not specified',
    educationBackground: [],
    primarySkills: [],
    secondarySkills: [],
    workExperience: '',
    workHistory: [],
    notableProjects: [],
    achievements: ['Organized a campus football tournament for 80 students.'],
    industryExperience: [],
    tools: []
  };
  const financialRole: Job = {
    ...role,
    id: 'financial-analyst-evidence',
    title: 'Financial Analyst',
    company: 'Northstar Bank',
    industry: 'Financial Services',
    department: 'Finance',
    industryEvidence: 'Stated',
    workStyle: 'Not stated',
    experienceLevel: 'Not stated',
    salaryRange: 'N/A',
    salaryCurrency: undefined,
    salaryPayPeriod: 'Not stated',
    requiredSkills: ['Financial Reporting', 'Excel'],
    preferredSkills: [],
    tags: ['Financial Reporting', 'Excel'],
    requirements: ['Prepare financial reporting and Excel analysis.'],
    responsibilities: ['Analyse budget variances and prepare monthly financial reports.'],
    description: 'Financial analyst role focused on financial reporting and Excel analysis.',
    minimumYearsExperience: undefined
  };

  const baselineProfile: UserProfileAssessment = {
    ...profile,
    achievements: [],
    workHistory: [{ role: 'Analyst', employer: 'Example Co', description: 'General administrative support.', achievements: [] }]
  };
  const baseline = assessJob(financialRole, baselineProfile);
  const achievementHeavy: UserProfileAssessment = {
    ...baselineProfile,
    achievements: ['Prepared monthly financial reports and analysed budget variances in Excel, reducing reporting time by 20%.'],
    workHistory: [{ role: 'Analyst', employer: 'Example Co', description: 'General administrative support.', achievements: ['Built a full financial dashboard and reduced reporting time by 70%.'] }]
  };
  const withAchievementFields = assessJob(financialRole, achievementHeavy);
  assert.deepEqual(
    withAchievementFields.factorAssessment?.factors.map(factor => factor.rating),
    baseline.factorAssessment?.factors.map(factor => factor.rating),
    'Standalone achievement fields cannot raise or lower any factor rating.'
  );
  assert.equal(withAchievementFields.factorAssessment?.overallRating, baseline.factorAssessment?.overallRating);
  assert.equal(withAchievementFields.factorAssessment?.factors.some(factor => (factor.id as string) === 'achievements'), false);
});

test('experience scoring requires a declared duration or a job-specific confirmation and respects that confirmation', () => {
  const experienceRole: Job = {
    ...role,
    id: 'experience-confirmation-role',
    minimumYearsExperience: 3,
    requiredSkills: [],
    preferredSkills: [],
    tags: [],
    requirements: [],
    responsibilities: [],
    description: 'Business Analyst role requiring three years of relevant experience.',
    salaryRange: 'N/A',
    salaryCurrency: undefined,
    salaryPayPeriod: 'Not stated'
  };
  const unverifiedDuration: UserProfileAssessment = {
    ...DEFAULT_USER_PROFILE,
    targetRole: '',
    yearsOfExperience: 5,
    experienceEvidence: 'Not stated',
    currentSeniority: 'Not specified',
    educationBackground: [],
    primarySkills: [],
    secondarySkills: [],
    workExperience: '',
    workHistory: [],
    notableProjects: [],
    achievements: []
  };
  const unknown = assessJob(experienceRole, unverifiedDuration).factorAssessment?.factors.find(factor => factor.id === 'experience');
  assert.equal(unknown?.rating, null, 'A number with no recorded evidence basis must not be treated as verified relevant tenure.');

  const jobSpecificYes: UserProfileAssessment = {
    ...unverifiedDuration,
    jobClarifications: [{
      id: 'experience-confirmed',
      jobId: experienceRole.id,
      key: jobClarificationKey('Experience', 'minimum-years'),
      category: 'Experience',
      label: '3+ years of relevant experience',
      answer: 'Yes',
      updatedAt: '2026-12-08T00:00:00.000Z'
    }]
  };
  const confirmed = assessJob(experienceRole, jobSpecificYes).factorAssessment?.factors.find(factor => factor.id === 'experience');
  assert.equal(confirmed?.rating, 7, 'An explicit job-specific yes is recorded as moderate self-reported evidence, not ignored or treated as verified tenure.');
});

test('each job receives an application pathway that keeps eligibility and fit separate', () => {
  const candidate = {
    ...calibratedProfile,
    workExperience: 'Conducted market research, prepared Excel reports and coordinated stakeholder interviews.',
    workHistory: [{
      role: 'Business Development Intern',
      employer: 'Mutual Trust Bank PLC',
      description: 'Researched partners and prepared operating procedures.',
      achievements: ['Prepared a structured partner assessment and presented findings.']
    }],
    notableProjects: ['Market research project with competitor mapping and recommendations.']
  };
  const result = assessJob(role, candidate);
  assert.ok(result.applicationPathway);
  assert.ok(result.applicationPathway?.steps.length >= 2 && result.applicationPathway.steps.length <= 3);
  assert.ok(['Blocked', 'Validate first', 'Build proof', 'Ready to prepare'].includes(result.applicationPathway?.applicationReadiness || ''));
  assert.ok(result.applicationPathway?.summary.length > 20);
});

test('network matches improve execution progress but never inflate the role-fit score', () => {
  const withoutContacts = assessJob(role, calibratedProfile, 0);
  const withContacts = assessJob(role, calibratedProfile, 2);

  assert.equal(
    withContacts.factorAssessment?.overallRating,
    withoutContacts.factorAssessment?.overallRating
  );
  assert.ok(withContacts.workProgress.percent > withoutContacts.workProgress.percent);
  assert.match(withContacts.decisionRationale.join(' '), /2 saved contact\(s\) share the employer name/);
});
