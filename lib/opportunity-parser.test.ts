import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOpportunityFromHtml, parseOpportunityFromText } from './opportunity-parser';
import { assessOpportunity, clearOpportunitySchedule, updateOpportunitySchedule, updateOpportunityStage } from './opportunity-engine';
import { UserProfileAssessment, Opportunity } from './types';
import { DEFAULT_USER_PROFILE, validateVaultBackup } from './assessment-engine';
import { normalizeOpportunityRecord } from './opportunity-utils';

test('parses scholarship title, provider, deadline, amount, coverage and requirements', () => {
  const parsed = parseOpportunityFromText(`Global Public Policy Scholarship\nOffered by: Example Foundation\nDeadline: 15 December 2026\nFully funded tuition and living stipend. Award of USD 12,000 per year.\nEligibility\nApplicants must have a bachelor's degree in public policy, economics or business.\nHow to apply\nSubmit CV, academic transcript, personal statement and recommendation letter.`);
  assert.equal(parsed.title, 'Global Public Policy Scholarship');
  assert.equal(parsed.provider, 'Example Foundation');
  assert.equal(parsed.deadline, '2026-12-15');
  assert.equal(parsed.fundingCoverage, 'Fully funded');
  assert.equal(parsed.awardCurrency, 'USD');
  assert.equal(parsed.awardPeriod, 'Annual');
  assert.ok((parsed.awardAmountMin || 0) >= 12000);
  assert.ok(parsed.eligibilityCriteria?.length);
  assert.ok(parsed.applicationRequirements?.some(x => /transcript/i.test(x)));
});

test('parses startup grant without inventing amount or deadline', () => {
  const parsed = parseOpportunityFromText('Bangladesh Climate Startup Grant\nA non-dilutive grant for early-stage climate founders. Applications are welcome from early stage startups.');
  assert.equal(parsed.kind, 'Grant');
  assert.equal(parsed.fundingCoverage, 'Not stated');
  assert.equal(parsed.deadline, undefined);
  assert.equal(parsed.awardAmountMin, undefined);
});

const profile: UserProfileAssessment = {
  ...DEFAULT_USER_PROFILE,
  fullName: 'Candidate',
  targetRole: 'Strategy Analyst',
  educationBackground: ['BBA in Marketing'],
  primarySkills: ['Market Research','Financial Analysis','Business Development'],
  yearsOfExperience: 2,
  workExperience: 'Business development internship; market research and partnership analysis',
  notableProjects: ['SME market-entry feasibility analysis'],
  cvSummary: 'Business graduate interested in strategy and development finance',
  profileLocation: 'Dhaka, Bangladesh',
  nationality: 'Bangladeshi',
  cvFileName: 'candidate.pdf'
};
function opportunity(overrides: Partial<Opportunity> = {}): Opportunity {
  return {
    id: 'opp-1', title: 'Development Strategy Fellowship', provider: 'Foundation', kind: 'Fellowship', country: 'Global', deliveryMode: 'Online',
    eligibleCountries: ['Bangladesh'], eligibleCountriesBasis: 'Citizenship', targetFields: ['business','economics','marketing'], targetLevels: ['early-career'],
    eligibilityCriteria: ['Applicants must be Bangladeshi citizens', 'Applicants must hold a bachelor degree in business or economics'],
    applicationRequirements: ['CV / Resume','Academic transcript','Statement of purpose / essay','Recommendation letter'], benefits: ['Mentoring'],
    fundingCoverage: 'Fully funded', awardAmountMin: 5000, awardAmountMax: 5000, awardCurrency: 'USD', awardAmountRaw: 'USD 5,000', deadline: '2026-12-15',
    description: 'A fellowship for business and economics graduates interested in development strategy.', stage: 'discovered', addedAt: '2026-11-21', evidence: { provider: 'Stated' }, ...overrides
  };
}

test('eligibility and background assessment use education, nationality, projects and experience', () => {
  const result = assessOpportunity(opportunity(), profile, new Date(2026,10,21));
  assert.ok(result.score !== null);
  assert.ok(result.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.length);
  assert.ok(result.components.find(c => c.name === 'Background relevance')?.score !== null);
  assert.ok(result.strengths.some(x => /eligibility/i.test(x)));
  assert.ok(result.nextActions.some(x => /review/i.test(x)));
});


test('end-to-end opportunity lifecycle: parse, normalize, analyse, schedule, move stage and restore', () => {
  const parsed = parseOpportunityFromText(`Global Development Fellowship
Offered by: Example Foundation
Deadline: 15 December 2026
Fully funded tuition and living stipend. Award of USD 8,000 per year.
Eligibility: Applicants must be Bangladeshi citizens and hold a bachelor's degree in business, economics or public policy.
Target applicants: early-career professionals.
To apply, submit a CV, academic transcript, personal statement and two recommendation letters.`, { sourceUrl: 'https://foundation.example/fellowship', source: 'Pasted text' });
  const imported = normalizeOpportunityRecord({ ...parsed, id: 'opp-e2e-1', stage: 'discovered', addedAt: '2026-11-21' });
  assert.ok(imported);
  assert.equal(imported.sourceUrl, 'https://foundation.example/fellowship');
  assert.equal(imported.deadline, '2026-12-15');
  const assessment = assessOpportunity(imported, profile, new Date(2026, 10, 21));
  assert.equal(assessment.components.length, 5);
  assert.equal(assessment.components.reduce((sum, component) => sum + component.weight, 0), 100);
  assert.ok(assessment.score !== null && assessment.score >= 0 && assessment.score <= 100);
  assert.ok(assessment.coverage >= 0 && assessment.coverage <= 100);
  const scheduled = updateOpportunitySchedule(imported, { appointedDate: '2026-11-25', action: 'Prepare Application' });
  const preparing = updateOpportunityStage(scheduled, 'preparing');
  const restored = normalizeOpportunityRecord(preparing);
  assert.ok(restored);
  assert.equal(restored.stage, 'preparing');
  assert.deepEqual(restored.scheduledData, { appointedDate: '2026-11-25', action: 'Prepare Application' });
  const unscheduled = clearOpportunitySchedule(restored);
  assert.equal(unscheduled.scheduledData, undefined);
  assert.equal(unscheduled.deadline, '2026-12-15');
});

test('nationality is never inferred from profile location', () => {
  const noNationality = { ...profile, nationality: '' };
  const result = assessOpportunity(opportunity(), noNationality, new Date(2026,10,21));
  assert.ok(result.risks.some(x => /unverified/i.test(x)));
});

test('deadline score reflects actual remaining time and expired deadlines', () => {
  const urgent = assessOpportunity(opportunity({ deadline: '2026-11-23' }), profile, new Date(2026,10,21));
  const expired = assessOpportunity(opportunity({ deadline: '2026-11-20' }), profile, new Date(2026,10,21));
  const urgentScore = urgent.components.find(c => c.name === 'Deadline feasibility')?.score;
  const expiredScore = expired.components.find(c => c.name === 'Deadline feasibility')?.score;
  assert.ok(expiredScore! < urgentScore!);
  assert.ok(expired.risks.some(x => /passed/i.test(x)));
});

test('empty profile and sparse opportunity do not get a fake high-confidence score', () => {
  const sparse = opportunity({ eligibilityCriteria: [], targetFields: [], applicationRequirements: [], fundingCoverage: 'Not stated', awardAmountMin: undefined, awardAmountRaw: undefined, awardCurrency: undefined, deadline: undefined, description: '' });
  const result = assessOpportunity(sparse, DEFAULT_USER_PROFILE, new Date(2026,10,21));
  assert.equal(result.score, null);
  assert.equal(result.confidence, 'Insufficient');
  assert.equal(result.coverage, 0);
});


test('restricted country lists match self-declared nationality and never rely on residence', () => {
  const eligible = opportunity({ eligibilityCriteria: [], eligibleCountries: ['Bangladesh', 'Nepal'], eligibleCountriesBasis: 'Citizenship' });
  const bangladeshi = assessOpportunity(eligible, profile, new Date(2026,10,21));
  const anotherNationality = assessOpportunity(eligible, { ...profile, nationality: 'Indian' }, new Date(2026,10,21));
  const missingNationality = assessOpportunity(eligible, { ...profile, nationality: '' }, new Date(2026,10,21));
  assert.ok(bangladeshi.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.some(x => /eligible nationality/i.test(x)));
  assert.ok(anotherNationality.components.find(c => c.name === 'Eligibility alignment')?.missingEvidence.some(x => /eligible nationality/i.test(x)));
  assert.equal(anotherNationality.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.some(x => /eligible nationality/i.test(x)), false);
  assert.ok(missingNationality.risks.some(x => /unverified/i.test(x)));
});

test('GPA and age requirements remain unverified until explicitly supplied', () => {
  const strict = opportunity({ eligibilityCriteria: ['Minimum GPA 3.00 on a 4.0 scale', 'Applicants must be under 30 years old'] });
  const unknown = assessOpportunity(strict, { ...profile, gpa: undefined, ageYears: undefined }, new Date(2026,10,21));
  assert.ok(unknown.risks.some(x => /unverified/i.test(x)));
  const qualified = assessOpportunity(strict, { ...profile, gpa: 3.2, gpaScale: '4.0', ageYears: 24 }, new Date(2026,10,21));
  assert.ok(qualified.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.length);
  const below = assessOpportunity(strict, { ...profile, gpa: 2.5, gpaScale: '4.0', ageYears: 31 }, new Date(2026,10,21));
  assert.ok(below.risks.some(x => /potential eligibility blocker/i.test(x)));
});


test('parses inline eligibility headings and only labels a distinct apply anchor as the application URL', () => {
  const html = `<html><head><title>Scholarship</title></head><body><h1>Global Scholarship</h1><p>Eligibility: Applicants must hold a bachelor's degree in business.</p><a href="/apply">Apply now</a><a href="/privacy">Privacy</a></body></html>`;
  const parsed = parseOpportunityFromHtml(html, 'https://example.org/scholarships/global');
  assert.equal(parsed.sourceUrl, 'https://example.org/scholarships/global');
  assert.equal(parsed.applicationUrl, 'https://example.org/apply');
  assert.ok(parsed.eligibilityCriteria?.some(x => /bachelor/i.test(x)));
});


test('opportunity scheduling stores only date and action and can be cleared without touching the deadline', () => {
  const original = opportunity({ deadline: '2026-12-15' });
  const scheduled = updateOpportunitySchedule(original, { appointedDate: '2026-11-25', action: 'Draft Essay / Proposal' });
  assert.deepEqual(scheduled.scheduledData, { appointedDate: '2026-11-25', action: 'Draft Essay / Proposal' });
  assert.equal(scheduled.deadline, '2026-12-15');
  assert.equal(original.scheduledData, undefined);
  assert.equal(clearOpportunitySchedule(scheduled).scheduledData, undefined);
});

test('opportunity stage movement is immutable and supports completed outcomes', () => {
  const original = opportunity();
  const submitted = updateOpportunityStage(original, 'submitted');
  const awarded = updateOpportunityStage(submitted, 'awarded');
  assert.equal(original.stage, 'discovered');
  assert.equal(submitted.stage, 'submitted');
  assert.equal(awarded.stage, 'awarded');
});

test('vault backup keeps funding opportunities and remains backward compatible with older backups', () => {
  const opp = opportunity();
  const backup = validateVaultBackup({ jobs: [], connections: [], profile: { ...DEFAULT_USER_PROFILE, fullName: 'Candidate' }, opportunities: [opp] });
  assert.equal(backup?.opportunities?.length, 1);
  assert.equal(backup?.opportunities?.[0].id, opp.id);
  const older = validateVaultBackup({ jobs: [], connections: [], profile: { ...DEFAULT_USER_PROFILE, fullName: '' } });
  assert.deepEqual(older?.opportunities, []);
});


test('a GPA scale mismatch remains unverified rather than passing by raw number alone', () => {
  const strict = opportunity({ eligibilityCriteria: ['Minimum GPA 3.00 on a 4.0 scale'] });
  const result = assessOpportunity(strict, { ...profile, gpa: 3.4, gpaScale: undefined }, new Date(2026,10,21));
  assert.ok(result.components.find(c => c.name === 'Eligibility alignment')?.missingEvidence.some(x => /scale/i.test(x)));
});

test('scholarship degree matching checks discipline as well as degree level', () => {
  const strict = opportunity({ eligibilityCriteria: ["Applicants must hold a bachelor's degree in economics"] });
  const unrelated = assessOpportunity(strict, { ...profile, educationBackground: ['BSc in Physics'] }, new Date(2026,10,21));
  const business = assessOpportunity(strict, { ...profile, educationBackground: ['BBA in Economics'] }, new Date(2026,10,21));
  assert.ok(unrelated.components.find(c => c.name === 'Eligibility alignment')?.missingEvidence.length);
  assert.ok(business.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.length);
});

test('age ranges are evaluated at both boundaries', () => {
  const strict = opportunity({ eligibilityCriteria: ['Applicants must be aged 18-30 years'] });
  const within = assessOpportunity(strict, { ...profile, ageYears: 30 }, new Date(2026,10,21));
  const outside = assessOpportunity(strict, { ...profile, ageYears: 31 }, new Date(2026,10,21));
  assert.ok(within.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.length);
  assert.ok(outside.components.find(c => c.name === 'Eligibility alignment')?.missingEvidence.length);
});

test('evidence coverage calibrates the overall score when only one eligibility signal is known', () => {
  const complete = opportunity({ eligibilityCriteria: ['Applicants must be Bangladeshi citizens'], targetFields: ['business', 'economics'], targetLevels: ['women'], applicationRequirements: ['CV / Resume', 'Academic transcript', 'Recommendation letter'] });
  const result = assessOpportunity(complete, { ...profile, nationality: 'Bangladeshi' }, new Date(2026,10,21));
  const eligibility = result.components.find(c => c.name === 'Eligibility alignment');
  assert.ok(eligibility);
  assert.ok(eligibility.evidenceCoverage > 0 && eligibility.evidenceCoverage < 100);
  assert.ok(result.coverage < 100);
  assert.ok(result.coverage < 100);
});


test('application readiness does not mistake profile education or experience text for uploaded documents', () => {
  const item = opportunity({
    eligibilityCriteria: [], targetFields: [], targetLevels: [],
    applicationRequirements: ['CV / Resume', 'Academic transcript', 'Recommendation letter'],
    fundingCoverage: 'Not stated', awardAmountMin: undefined, awardAmountRaw: undefined, awardCurrency: undefined, deadline: undefined
  });
  const noFile = assessOpportunity(item, { ...profile, cvFileName: '', educationBackground: ['BBA in Marketing'], workExperience: 'Business Development Intern' }, new Date(2026, 10, 21));
  const ready = noFile.components.find(component => component.name === 'Application readiness');
  assert.ok(ready);
  assert.equal(ready.score, 0);
  assert.equal(ready.evidenceCoverage, 33);
  assert.ok(ready.missingEvidence.some(value => /CV \/ Resume/.test(value)));
  assert.ok(ready.missingEvidence.some(value => /Academic transcript.*not represented/.test(value)));
});

test('funding coverage score does not pretend monetary amounts across currencies are comparable', () => {
  const usd = assessOpportunity(opportunity({ awardAmountRaw: 'USD 5,000', awardAmountMin: 5000, awardCurrency: 'USD', fundingCoverage: 'Tuition only' }), profile, new Date(2026,10,21));
  const bdt = assessOpportunity(opportunity({ awardAmountRaw: 'BDT 5,000,000', awardAmountMin: 5000000, awardCurrency: 'BDT', fundingCoverage: 'Tuition only' }), profile, new Date(2026,10,21));
  const usdScore = usd.components.find(c => c.name === 'Funding coverage')?.score;
  const bdtScore = bdt.components.find(c => c.name === 'Funding coverage')?.score;
  assert.equal(usdScore, bdtScore);
});

test('residency-based eligibility compares location while citizenship-based eligibility uses declared nationality', () => {
  const residency = opportunity({ eligibilityCriteria: [], eligibleCountries: ['Bangladesh'], eligibleCountriesBasis: 'Residency' });
  const result = assessOpportunity(residency, { ...profile, profileLocation: 'Dhaka, Bangladesh', nationality: 'Indian' }, new Date(2026,10,21));
  assert.ok(result.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.some(x => /residence/i.test(x)));
});


test('eligible-country extraction stops before eligibility prose and preserves a clean country list', () => {
  const parsed = parseOpportunityFromText('Regional Scholarship\nApplicants must be citizens of Bangladesh, Nepal and India and meet the minimum academic criteria.');
  assert.deepEqual(parsed.eligibleCountries, ['Bangladesh', 'Nepal', 'India']);
  assert.equal(parsed.eligibleCountriesBasis, 'Citizenship');
});


test('target study level is compared against explicit intent, never against completed degree alone', () => {
  const mastersOpportunity = opportunity({ eligibilityCriteria: [], eligibleCountries: [], eligibleCountriesBasis: 'Unclear', targetLevels: ['Masters'] });
  const unknown = assessOpportunity(mastersOpportunity, { ...profile, intendedStudyLevel: 'Not specified' }, new Date(2026,10,21));
  const aligned = assessOpportunity(mastersOpportunity, { ...profile, intendedStudyLevel: 'Masters' }, new Date(2026,10,21));
  const different = assessOpportunity(mastersOpportunity, { ...profile, intendedStudyLevel: 'Undergraduate' }, new Date(2026,10,21));
  assert.ok(unknown.components.find(c => c.name === 'Eligibility alignment')?.missingEvidence.some(x => /intended study level/i.test(x)));
  assert.ok(aligned.components.find(c => c.name === 'Eligibility alignment')?.matchedEvidence.some(x => /intended study level/i.test(x)));
  assert.ok(different.components.find(c => c.name === 'Eligibility alignment')?.missingEvidence.some(x => /intended study level/i.test(x)));
});


test('opportunity text parser retains explicitly labelled application and official URLs', () => {
  const parsed = parseOpportunityFromText(`Global Innovation Fellowship\nOffered by: Example Institute\nOfficial source: https://example.org/fellowship\nApply here: https://apply.example.org/start\nDeadline: 15 December 2026`);
  assert.equal(parsed.sourceUrl, 'https://example.org/fellowship');
  assert.equal(parsed.applicationUrl, 'https://apply.example.org/start');
});

test('opportunity URL extraction never treats mailto or javascript links as web destinations', () => {
  const parsed = parseOpportunityFromHtml(`<html><head><link rel=\"canonical\" href=\"https://example.org/program\"></head><body><a href=\"javascript:alert(1)\">Apply now</a></body></html>`);
  assert.equal(parsed.sourceUrl, 'https://example.org/program');
  assert.equal(parsed.applicationUrl, undefined);
});


test('opportunity intake accumulates repeated eligibility, application and benefit sections without dropping the later blocks', () => {
  const parsed = parseOpportunityFromText(`Global Enterprise Fellowship
Offered by: Example Foundation
Eligibility
Applicants must be a citizen of Bangladesh.
Applicants must hold a bachelor's degree.
How to apply
Submit a CV and resume.
Application requirements
Provide an academic transcript.
Submit a statement of purpose.
Benefits
Tuition support and mentorship.
Award benefits
Monthly living stipend and travel support.`);
  assert.ok(parsed.eligibilityCriteria?.some(item => /citizen of Bangladesh/i.test(item)));
  assert.ok(parsed.eligibilityCriteria?.some(item => /bachelor/i.test(item)));
  assert.ok(parsed.applicationRequirements?.some(item => /academic transcript/i.test(item)));
  assert.ok(parsed.applicationRequirements?.some(item => /statement of purpose/i.test(item)));
  assert.ok(parsed.benefits?.some(item => /living stipend/i.test(item)));
  assert.ok(parsed.benefits?.some(item => /travel support/i.test(item)));
});


test('HTML extraction prefers JobPosting structured data for exact role and employer', () => {
  const html = '<html><head><title>Careers | Example ATS</title><script type="application/ld+json">' +
    JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: 'Market Research Analyst',
      hiringOrganization: { '@type': 'Organization', name: 'Northstar Analytics' },
      description: '<p>Research markets, analyse customer behaviour and prepare reports.</p>',
      employmentType: 'FULL_TIME',
      experienceRequirements: 'At least 2 years of market research experience',
      baseSalary: { currency: 'USD', value: { minValue: 65000, maxValue: 80000 } },
      validThrough: '2027-01-15'
    }) +
    '</script></head><body><h1>Careers</h1></body></html>';
  const parsed = parseOpportunityFromHtml(html, 'https://jobs.example.org/role/123');
  assert.equal(parsed.title, 'Market Research Analyst');
  assert.equal(parsed.provider, 'Northstar Analytics');
  assert.equal(parsed.sourceUrl, 'https://jobs.example.org/role/123');
  assert.equal(parsed.deadline, '2027-01-15');
  assert.equal(parsed.employmentType, 'FULL_TIME');
  assert.equal(parsed.experienceRequirement, 'At least 2 years of market research experience');
  assert.equal(parsed.salaryRange, 'USD 65000–80000');
  assert.match(parsed.description || '', /Research markets/);
});

test('plain text extraction does not guess an employer from arbitrary nearby lines', () => {
  const parsed = parseOpportunityFromText('Marketing Research Analyst\nRemote, Bangladesh\nResponsibilities\nConduct market research and prepare concise reports.');
  assert.equal(parsed.title, 'Marketing Research Analyst');
  assert.equal(parsed.provider, 'Provider not identified');
});


test('pasted webpage navigation is not mistaken for the role title', () => {
  const parsed = parseOpportunityFromText('Home | Jobs | Sign in\nSenior Market Research Analyst\nCompany: Northstar Analytics\nResponsibilities\nConduct market research and synthesise findings.');
  assert.equal(parsed.title, 'Senior Market Research Analyst');
  assert.equal(parsed.provider, 'Northstar Analytics');
});


test('application and incidental links are never substituted for the official source URL', () => {
  const parsed = parseOpportunityFromText('Senior Research Analyst\nApply here: https://apply.example.org/start\nMore information: https://tracking.example.net/click');
  assert.equal(parsed.applicationUrl, 'https://apply.example.org/start');
  assert.equal(parsed.sourceUrl, undefined);
});
