import test from 'node:test';
import assert from 'node:assert/strict';
import { detectJobSource, parseJobFromSourceApi, companyNameFromBoardPayload, companyLabelFromBoardSlug } from './job-source-adapters';

const base = 'https://example.com/jobs/abc';

test('detects and constructs the Greenhouse public posting endpoint', () => {
  const plan = detectJobSource('https://boards.greenhouse.io/brightlabs/jobs/1234567');
  assert.equal(plan?.provider, 'Greenhouse');
  assert.equal(plan?.endpoint, 'https://boards-api.greenhouse.io/v1/boards/brightlabs/jobs/1234567?content=true');
});

test('detects Lever and extracts its normalized posting fields', () => {
  const plan = detectJobSource('https://jobs.lever.co/brightlabs/abc123');
  assert.equal(plan?.provider, 'Lever');
  const job = parseJobFromSourceApi('Lever', {
    text: 'Strategy Analyst',
    categories: { location: 'Dhaka, Bangladesh', commitment: 'Full-time', team: 'Strategy' },
    descriptionPlain: 'We need strong Excel, Power BI and financial modelling skills.\nRequirements:\n- Bachelor degree\n- 2 years of experience',
    salaryRange: { currency: 'BDT', min: 50000, max: 70000, interval: 'month' },
    hostedUrl: 'https://jobs.lever.co/brightlabs/abc123',
    applyUrl: 'https://jobs.lever.co/brightlabs/abc123/apply'
  }, base, 'abc123');
  assert.equal(job?.title, 'Strategy Analyst');
  assert.equal(job?.location, 'Dhaka, Bangladesh');
  assert.equal(job?.type, 'Full-time');
  assert.equal(job?.salaryRange, 'BDT 50,000 - 70,000');
  assert.equal(job?.salaryPayPeriod, 'Monthly');
  assert.equal(job?.applyUrl, 'https://jobs.lever.co/brightlabs/abc123/apply');
  assert.ok(job?.description?.includes('Bachelor degree'));
});

test('detects Ashby board and matches requested posting from its public job list', () => {
  const plan = detectJobSource('https://jobs.ashbyhq.com/brightlabs/abcd-1234');
  assert.equal(plan?.provider, 'Ashby');
  const job = parseJobFromSourceApi('Ashby', { jobs: [
    { id: 'other', title: 'Wrong job', jobUrl: 'https://jobs.ashbyhq.com/brightlabs/other' },
    { id: 'abcd-1234', title: 'People Operations Lead', location: 'Remote - Bangladesh', isRemote: true, employmentType: 'FullTime', descriptionPlain: 'Build HR analytics and talent acquisition systems.' }
  ] }, base, 'abcd-1234');
  assert.equal(job?.title, 'People Operations Lead');
  assert.equal(job?.workStyle, 'Remote');
  assert.equal(job?.type, 'Full-time');
});

test('detects SmartRecruiters and maps company, posting sections and location', () => {
  const plan = detectJobSource('https://jobs.smartrecruiters.com/brightlabs/743999999999999');
  assert.equal(plan?.provider, 'SmartRecruiters');
  const job = parseJobFromSourceApi('SmartRecruiters', {
    name: 'Commercial Strategy Associate',
    company: { name: 'Bright Labs', url: 'https://brightlabs.com' },
    location: { city: 'Dhaka', country: 'Bangladesh' },
    typeOfEmployment: { label: 'Full-time' },
    jobAd: { sections: [
      { title: 'Qualifications', text: '<ul><li>Market research</li><li>Financial analysis</li></ul>' },
      { title: 'Responsibilities', text: '<p>Build growth strategy.</p>' }
    ] }
  }, base, '743999999999999');
  assert.equal(job?.company, 'Bright Labs');
  assert.equal(job?.title, 'Commercial Strategy Associate');
  assert.equal(job?.location, 'Dhaka, Bangladesh');
  assert.equal(job?.companyUrl, 'https://brightlabs.com');
  assert.ok(job?.description?.includes('Financial analysis'));
});

test('detects Workable postings and selects the requested shortcode', () => {
  const plan = detectJobSource('https://apply.workable.com/brightlabs/j/AB12CD34');
  assert.equal(plan?.provider, 'Workable');
  assert.equal(plan?.matchKey, 'AB12CD34');
  assert.equal(plan?.endpoint, 'https://apply.workable.com/api/v1/widget/accounts/brightlabs?details=true');
  const job = parseJobFromSourceApi('Workable', { name: 'Bright Labs', jobs: [
    { shortcode: 'OTHER', title: 'Other role' },
    { shortcode: 'AB12CD34', title: 'Growth Analyst', location: 'Dhaka, Bangladesh', department: 'Growth', telecommuting: true, employment_type: 'Full-time', description: 'Build market research and analytics.', published_on: '2026-11-20T00:00:00.000Z', url: 'https://apply.workable.com/brightlabs/j/AB12CD34' }
  ] }, base, 'AB12CD34');
  assert.equal(job?.title, 'Growth Analyst');
  assert.equal(job?.company, 'Bright Labs');
  assert.equal(job?.location, 'Dhaka, Bangladesh');
  assert.equal(job?.department, 'Growth');
  assert.equal(job?.workStyle, 'Remote');
  assert.equal(job?.applyUrl, 'https://apply.workable.com/brightlabs/j/AB12CD34');
  assert.equal(job?.postedAt, '2026-11-20T00:00:00.000Z');
});

test('rejects unsupported ATS patterns without pretending an API exists', () => {
  assert.equal(detectJobSource('https://www.linkedin.com/jobs/view/123'), null);
  assert.equal(detectJobSource('file:///etc/passwd'), null);
  assert.equal(detectJobSource('https://apply.workable.com/j/AB12CD34'), null); // short links must be resolved through the page, not mistaken for an account slug
});


test('Greenhouse adds a public board metadata endpoint for company-name verification', () => {
  const plan = detectJobSource('https://boards.greenhouse.io/northstar/jobs/1234567');
  assert.equal(plan?.companyEndpoint, 'https://boards-api.greenhouse.io/v1/boards/northstar');
  assert.equal(companyNameFromBoardPayload({ name: 'Northstar Advisory' }), 'Northstar Advisory');
});

test('Recruitee feed selects a matching offer and maps the public description', () => {
  const plan = detectJobSource('https://northstar.recruitee.com/o/commercial-analyst');
  assert.equal(plan?.provider, 'Recruitee');
  const job = parseJobFromSourceApi('Recruitee', { offers: [
    { slug: 'other', title: 'Other role' },
    { slug: 'commercial-analyst', title: 'Commercial Analyst', location: 'Dhaka, Bangladesh', description: '<p>Prepare reports and commercial analysis.</p>', requirements: ['Excel', 'Power BI'], careers_apply_url: 'https://northstar.recruitee.com/o/commercial-analyst/apply' }
  ] }, base, 'commercial-analyst');
  assert.equal(job?.title, 'Commercial Analyst');
  assert.equal(job?.location, 'Dhaka, Bangladesh');
  assert.ok(job?.description?.includes('commercial analysis'));
  assert.ok(job?.requirements?.includes('Excel'));
});

test('Workday CXS detail endpoint is detected and parsed without assuming a public company name', () => {
  const plan = detectJobSource('https://northstar.wd5.myworkdayjobs.com/en-US/External/job/Dhaka/Commercial-Analyst_R12345');
  assert.equal(plan?.provider, 'Workday');
  assert.equal(plan?.endpoint, 'https://northstar.wd5.myworkdayjobs.com/wday/cxs/northstar/External/job/Dhaka/Commercial-Analyst_R12345');
  const job = parseJobFromSourceApi('Workday', { jobPostingInfo: {
    title: 'Commercial Analyst', location: 'Dhaka, Bangladesh', timeType: 'Full time', remoteType: 'Hybrid', jobDescription: '<p>Prepare financial models and commercial analysis.</p>', jobFamily: 'Strategy'
  } }, base);
  assert.equal(job?.title, 'Commercial Analyst');
  assert.equal(job?.location, 'Dhaka, Bangladesh');
  assert.equal(job?.workStyle, 'Hybrid');
});

test('an ATS slug is humanized only as a provisional company label, never as verified branding', () => {
  assert.equal(companyLabelFromBoardSlug('northstar-advisory'), 'Northstar Advisory');
  assert.equal(companyLabelFromBoardSlug('careers'), undefined);
});
