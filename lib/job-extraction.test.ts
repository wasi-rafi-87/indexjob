import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJobExtractionAudit, isReadableJobPostingPage } from './job-extraction';

const now = new Date('2026-11-25T00:00:00.000Z');

test('marks genuinely absent disclosure as Not Mentioned when a source was readable', () => {
  const audit = buildJobExtractionAudit({
    job: { title: 'Research Analyst', company: 'Northstar' },
    sourceText: 'Research Analyst at Northstar. The successful person will prepare research reports and support client projects.',
    provider: 'Generic page', method: 'HTML page', sourceReadable: true, now
  });
  const salary = audit.fields.find(field => field.key === 'salary');
  const deadline = audit.fields.find(field => field.key === 'deadline');
  assert.equal(salary?.status, 'Not Mentioned');
  assert.equal(deadline?.status, 'Not Mentioned');
  assert.ok(audit.fieldsFound >= 2);
});

test('distinguishes a detected cue that the parser could not map as Needs Review', () => {
  const audit = buildJobExtractionAudit({
    job: { title: 'Analyst', company: 'Northstar', salaryRange: 'N/A' },
    sourceText: 'Analyst role at Northstar. Salary will be based on the successful candidate\'s profile and discussed later.',
    provider: 'Generic page', method: 'HTML page', sourceReadable: true, now
  });
  assert.equal(audit.fields.find(field => field.key === 'salary')?.status, 'Needs Review');
});

test('marks all missing fields Unable to Verify when the source was not readable', () => {
  const audit = buildJobExtractionAudit({
    job: {}, sourceText: '', provider: 'Blocked page', method: 'HTML page', sourceReadable: false, now
  });
  assert.equal(audit.fields.every(field => field.status === 'Unable to Verify'), true);
  assert.equal(audit.outcome, 'Limited extraction');
});

test('captures a disclosed negotiable salary as a stated fact', () => {
  const { parseJobFromText } = require('./job-parser') as typeof import('./job-parser');
  const job = parseJobFromText('Business Analyst at Northstar\nSalary: Negotiable');
  assert.equal(job.salaryRange, 'Negotiable');
  assert.equal(job.metadataEvidence?.salary, 'Stated');
});


test('a generic sign-in or anti-bot screen is not accepted as readable job content', () => {
  assert.equal(isReadableJobPostingPage({ pageText: 'Sign in to continue. Please verify you are human before accessing the website.', job: { title: 'Sign In', company: 'Northstar' } }), false);
  assert.equal(isReadableJobPostingPage({ pageText: 'Access denied. Checking your browser before accessing this site.', job: { title: 'Senior Analyst', company: 'Northstar' } }), false);
});

test('a real job page is readable when its posting content or complete job identity is present', () => {
  assert.equal(isReadableJobPostingPage({ pageText: 'Senior Analyst. Job description: Prepare commercial research, analyze markets, support the leadership team and coordinate strategic priorities.', job: { title: 'Senior Analyst', company: 'Northstar' } }), true);
  assert.equal(isReadableJobPostingPage({ pageText: 'A long posting with requirements and qualifications. The successful candidate will join our strategy team.', job: { title: 'Untitled role', company: 'Company not identified' } }), true);
});

test('expanded audit checks capture the full job specification and benefits evidence', () => {
  const { parseJobFromText } = require('./job-parser') as typeof import('./job-parser');
  const sourceText = `Commercial Analyst at Northstar Advisory
Department: Strategy
Location: Dhaka, Bangladesh
Employment Type: Full-time
Work arrangement: Hybrid
Salary: Negotiable
Equity: Stock options
Minimum 2 years of relevant experience
Education: Bachelor's degree
Required skills:
- Excel
- Power BI
Responsibilities:
- Prepare market research
Benefits:
- Health insurance
- Annual leave
Apply by: 10 December 2026
Apply here: https://jobs.northstar.example/apply
Company website: https://northstar.example
Contact: careers@northstar.example`;
  const job = parseJobFromText(sourceText);
  const audit = buildJobExtractionAudit({ job, sourceText, provider: 'Pasted job description', method: 'Pasted text', sourceReadable: true, now });
  const status = (key: string) => audit.fields.find(field => field.key === key)?.status;
  assert.equal(status('company'), 'Found');
  assert.equal(status('title'), 'Found');
  assert.equal(status('salary'), 'Found');
  assert.equal(status('equity'), 'Found');
  assert.equal(status('perks'), 'Found');
  assert.deepEqual(job.perks, ['Health insurance', 'Annual leave']);
  assert.ok(job.requiredSkills?.includes('Excel'));
  assert.equal(status('applicationUrl'), 'Found');
  assert.equal(status('applicationEmail'), 'Found');
  assert.equal(status('deadline'), 'Found');
  assert.equal(audit.fields.length, 25);
});


test('uses explicit structured posting date and applicant count instead of marking them absent', () => {
  const audit = buildJobExtractionAudit({
    job: { title: 'Research Analyst', company: 'Northstar', postedAt: '2026-11-20T00:00:00.000Z', applicantsCount: 1250 },
    sourceText: 'Research Analyst at Northstar', provider: 'Workable', method: 'ATS public API', sourceReadable: true, now
  });
  assert.equal(audit.fields.find(field => field.key === 'postedDate')?.status, 'Found');
  assert.equal(audit.fields.find(field => field.key === 'applicants')?.value, '1250');
  assert.equal(audit.fields.find(field => field.key === 'applicants')?.status, 'Found');
});
