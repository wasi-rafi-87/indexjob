import test from 'node:test';
import assert from 'node:assert/strict';
import { extractApplicationEmail, inferIndustry, mergeParsedJobFacts, parseJobFromHtml, parseJobFromText } from './job-parser';

test('job parser extracts explicit job facts without fabricating an apply URL', () => {
  const text = `Business Analyst at Northstar Advisory\nLocation: Dhaka\nHybrid full-time position\nSalary: BDT 50,000 - 70,000 per month\nEntry-level role\nRequirements:\n- Excel\n- Power BI\nResponsibilities:\n- Prepare business reports`;
  const parsed = parseJobFromText(text, { sourceUrl: 'https://example.com/careers/role' });
  assert.equal(parsed.title, 'Business Analyst');
  assert.equal(parsed.company, 'Northstar Advisory');
  assert.equal(parsed.industry, 'Consulting & Advisory');
  assert.equal(parsed.industryEvidence, 'Inferred');
  assert.equal(parsed.workStyle, 'Hybrid');
  assert.equal(parsed.type, 'Full-time');
  assert.equal(parsed.salaryCurrency, 'BDT');
  assert.equal(parsed.salaryPayPeriod, 'Monthly');
  assert.equal(parsed.sourceUrl, 'https://example.com/careers/role');
  assert.equal(parsed.applyUrl, undefined);
  assert.ok(parsed.tags?.includes('Excel'));
  assert.deepEqual(parsed.requiredSkills, ['Excel', 'Power BI']);
  assert.equal(parsed.industryEvidence, 'Inferred');
});


test('job parser identifies an employer on a company-and-location metadata line', () => {
  const parsed = parseJobFromText(`Business Analyst
Northstar Advisory | Dhaka, Bangladesh
Full-time, Hybrid
Responsibilities:
- Analyze business processes and prepare reports.
Requirements:
- Excel
- Power BI`);
  assert.equal(parsed.title, 'Business Analyst');
  assert.equal(parsed.company, 'Northstar Advisory');
  assert.equal(parsed.location, 'Not stated');
  assert.deepEqual(parsed.requiredSkills, ['Excel', 'Power BI']);
});

test('business, finance and real-estate capabilities are extracted for deeper role matching', () => {
  const parsed = parseJobFromText(`Investment and Real Estate Analyst at Northstar Capital
Requirements:
- Financial statement analysis and valuation
- Commercial due diligence
- Market sizing and competitive analysis
- Feasibility analysis and property valuation
Responsibilities:
- Conduct investment research and prepare portfolio analysis`);
  for (const signal of ['Financial Statement Analysis', 'Valuation', 'Due Diligence', 'Market Sizing', 'Competitive Analysis', 'Feasibility Analysis', 'Property Valuation', 'Investment Research', 'Portfolio Analysis']) {
    assert.ok(parsed.tags?.includes(signal), `Expected extracted capability: ${signal}`);
  }
});

test('work arrangement and employment type require clear job-specific signals', () => {
  const explicit = parseJobFromText('Business Analyst at Acme\nHybrid full-time position. The team collaborates across locations.');
  assert.equal(explicit.type, 'Full-time');
  assert.equal(explicit.workStyle, 'Hybrid');
  const vagueRemote = parseJobFromText('Operations Analyst at Acme\nWork with remote teams and colleagues across the country.');
  assert.equal(vagueRemote.workStyle, 'Not stated');
  assert.equal(vagueRemote.type, 'Not stated');
});

test('unknown metadata stays unknown rather than receiving demo defaults', () => {
  const parsed = parseJobFromText('Support Coordinator at Acme\nHelp coordinate internal teams.');
  assert.equal(parsed.salaryRange, 'N/A');
  assert.equal(parsed.workStyle, 'Not stated');
  assert.equal(parsed.type, 'Not stated');
  assert.equal(parsed.experienceLevel, 'Not stated');
  assert.equal(parsed.competitionLevel, 'Not stated');
  assert.equal(parsed.industry, 'Unclassified');
  assert.equal(parsed.applyUrl, undefined);
});

test('JSON-LD JobPosting metadata is parsed and source URL remains distinct from apply URL', () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@type': 'JobPosting', title: 'Senior AI Evaluation Engineer',
    description: '<p>Build AI model evaluations using Python and TypeScript. Remote.</p>',
    hiringOrganization: { name: 'Example AI', url: 'https://example.ai', logo: 'https://example.ai/assets/logo.png' }, jobLocationType: 'TELECOMMUTE',
    baseSalary: { currency: 'USD', value: { minValue: 120000, maxValue: 150000, unitText: 'YEAR' } }, industry: 'Artificial Intelligence'
  })}</script></head><body><a class="apply-button" href="/apply/ai-role">Apply now</a></body></html>`;
  const parsed = parseJobFromHtml(html, 'https://example.com/jobs/ai');
  assert.equal(parsed.title, 'Senior AI Evaluation Engineer');
  assert.equal(parsed.company, 'Example AI');
  assert.equal(parsed.workStyle, 'Remote');
  assert.equal(parsed.salaryCurrency, 'USD');
  assert.equal(parsed.salaryPayPeriod, 'Annual');
  assert.equal(parsed.industry, 'AI & Models');
  assert.equal(parsed.industryEvidence, 'Stated');
  assert.match(parsed.salaryRange || '', /120,000/);
  assert.equal(parsed.sourceUrl, 'https://example.com/jobs/ai');
  assert.equal(parsed.companyUrl, 'https://example.ai/');
  assert.equal(parsed.companyLogoUrl, 'https://example.ai/assets/logo.png');
  assert.equal(parsed.applyUrl, 'https://example.com/apply/ai-role');
});

test('industry classification spans requested non-technology sectors', () => {
  assert.equal(inferIndustry('Strategy consulting engagement for a regional client'), 'Consulting & Advisory');
  assert.equal(inferIndustry('Digital wallet and payment processing infrastructure'), 'Fintech & Payments');
  assert.equal(inferIndustry('Recruitment and talent acquisition operations'), 'People & HR');
  assert.equal(inferIndustry('Clinical trial and biotech research'), 'Healthcare & Life Sciences');
  assert.equal(inferIndustry('No recognizable sector in this posting'), 'Unclassified');
  assert.equal(inferIndustry('Industry: Real Estate & Construction'), 'Real Estate & Construction');
});


test('job parser retains short bullets and separates preferred skill signals', () => {
  const parsed = parseJobFromText(`Operations Analyst at Example Co
Minimum qualifications:
- BBA or bachelor's degree in business
- Excel
- 2+ years of professional experience
Preferred skills:
- Power BI
- SQL
What you will do:
- Prepare monthly reports and coordinate analysis`);
  assert.ok(parsed.requirements?.includes('Excel'));
  assert.ok(parsed.requiredSkills?.includes('Excel'));
  assert.ok(parsed.preferredSkills?.includes('Power BI'));
  assert.equal(parsed.minimumYearsExperience, 2);
  assert.ok(parsed.requiredEducation?.length);
});


test('employment metadata is not inferred from incidental mentions of other job types', () => {
  const parsed = parseJobFromText('Investment Associate at Example Capital\nWe work with full-time and contract stakeholders across the industry.');
  assert.equal(parsed.type, 'Not stated');
  assert.equal(parsed.experienceLevel, 'Not stated');
});

test('salary extraction recognizes currency abbreviations and lakh notation', () => {
  const parsed = parseJobFromText('Finance Analyst at Example Group\nSalary: BDT 1.2 lakh - 1.5 lakh per month');
  assert.equal(parsed.salaryCurrency, 'BDT');
  assert.equal(parsed.salaryPayPeriod, 'Monthly');
  assert.match(parsed.salaryRange || '', /120,000 - 150,000/);
});


test('email-only social job posts normalize spoken email addresses without inventing a destination', () => {
  assert.equal(extractApplicationEmail('Mail your CV to wasiuzzaman at gmail dot com'), 'wasiuzzaman@gmail.com');
  assert.equal(extractApplicationEmail('Send portfolio to wasiuzzaman gmail dot com'), 'wasiuzzaman@gmail.com');
  assert.equal(extractApplicationEmail('Email: wasiuzzaman [at] example [dot] org'), 'wasiuzzaman@example.org');
  assert.equal(extractApplicationEmail('No contact address is provided'), undefined);
});

test('pasted job details capture explicitly labelled apply and company URLs', () => {
  const parsed = parseJobFromText('Marketing Analyst at Example Group\nApply here: https://jobs.example.org/apply/123\nCompany website: https://example.org\nEmail CV to hr@example.org');
  assert.equal(parsed.applyUrl, 'https://jobs.example.org/apply/123');
  assert.equal(parsed.companyUrl, 'https://example.org/');
  assert.equal(parsed.applicationEmail, 'hr@example.org');
});


test('job parser preserves every requirement and skill from a longer posting', () => {
  const parsed = parseJobFromText(`Strategy Analyst at Example Co\nOfficial posting: https://jobs.example.org/strategy\nRequirements:\n- Excel\n- Power BI\n- SQL\n- Financial Modeling\n- Market Research\n- Strategy\n- Business Analysis\n- PowerPoint\n- Python\n- Tableau\n- Stakeholder Management\n- Communication`);
  assert.equal(parsed.sourceUrl, 'https://jobs.example.org/strategy');
  assert.equal((parsed.requirements || []).length, 12);
  assert.ok((parsed.requiredSkills || []).length >= 8);
  assert.ok((parsed.requiredSkills || []).includes('Stakeholder Management'));
});



test('job parser collects repeated requirement and duty sections and preserves long source text', () => {
  const requirements = Array.from({ length: 12 }, (_, index) => `- Requirement ${index + 1}: demonstrate capability ${index + 1}`).join('\n');
  const dutiesA = Array.from({ length: 8 }, (_, index) => `- Lead responsibility ${index + 1} for a strategic workstream.`).join('\n');
  const dutiesB = Array.from({ length: 7 }, (_, index) => `- Additional duty ${index + 1} across the operating model.`).join('\n');
  const longTail = `Context: ${'The role supports measurable commercial outcomes and cross-functional delivery. '.repeat(140)}`;
  const parsed = parseJobFromText(`Senior Commercial Analyst at Example Advisory\nRequirements:\n${requirements}\nPreferred qualifications:\n- Excellent written communication\nResponsibilities:\n${dutiesA}\nKey duties:\n${dutiesB}\n${longTail}`);
  assert.equal(parsed.requirements?.length, 12);
  assert.ok((parsed.responsibilities?.length || 0) >= 15);
  assert.ok(parsed.preferredSkills?.includes('Communication'), 'Known capabilities are retained as concise skill labels.');
  assert.ok(!parsed.preferredSkills?.includes('Excellent written communication'), 'A whole preferred-qualification sentence must not become a skill tag.');
  assert.ok((parsed.description || '').length > 7000);
  assert.ok(parsed.description?.includes('measurable commercial outcomes'));
});


test('preferred qualification prose stays in the job description instead of becoming literal skill tags', () => {
  const parsed = parseJobFromText(`Operations Analyst at Example Co
Preferred qualifications:
- Excellent written communication and presentation skills.
- Ability to work independently in a fast-paced environment and coordinate multiple stakeholders.
- Familiarity with Excel, Power BI and SQL.`);
  assert.ok(parsed.description?.includes('Ability to work independently'));
  assert.ok(parsed.preferredSkills?.includes('Communication'));
  assert.ok(parsed.preferredSkills?.includes('Presentation Skills'));
  assert.ok(parsed.preferredSkills?.includes('Excel'));
  assert.ok(parsed.preferredSkills?.includes('Power BI'));
  assert.ok(parsed.preferredSkills?.includes('SQL'));
  assert.ok(!parsed.preferredSkills?.some(item => /ability to|fast-paced environment|excellent written communication/i.test(item)));
  assert.ok(!parsed.preferredSkills?.some(item => /bachelor|degree|qualification/i.test(item)));
  assert.ok((parsed.preferredSkills || []).every(item => item.split(/\s+/).length <= 7 && !/[.!?;:]/.test(item)));
});

test('job parser retains requirement and responsibility lists beyond legacy item limits', () => {
  const requirements = Array.from({ length: 140 }, (_, index) => `- Requirement ${index + 1}: demonstrate capability ${index + 1} with documented evidence.`).join('\n');
  const responsibilities = Array.from({ length: 135 }, (_, index) => `- Responsibility ${index + 1}: own delivery workstream ${index + 1} and report outcomes.`).join('\n');
  const parsed = parseJobFromText(`Senior Program Manager at Example Group\nRequirements:\n${requirements}\nResponsibilities:\n${responsibilities}`);
  assert.equal(parsed.requirements?.length, 140);
  assert.equal(parsed.responsibilities?.length, 135);
  assert.ok(parsed.requirements?.includes('Requirement 140: demonstrate capability 140 with documented evidence.'));
  assert.ok(parsed.responsibilities?.includes('Responsibility 135: own delivery workstream 135 and report outcomes.'));
});

test('job intake merge enriches pasted details without erasing user-supplied facts', () => {
  const pasted = parseJobFromText('Business Analyst at Example Group\nLocation: Dhaka, Bangladesh\nSalary: BDT 60,000 per month\nRequirements:\n- Excel\n- Power BI\nResponsibilities:\n- Prepare reports', { sourceUrl: 'https://jobs.example.org/role' });
  const fetched = { title: 'Untitled role', company: 'Company not identified', location: 'Not stated', salaryRange: 'N/A', applyUrl: 'https://jobs.example.org/apply', companyLogoUrl: 'https://example.org/logo.png', tags: ['SQL'] };
  const merged = mergeParsedJobFacts(pasted, fetched);
  assert.equal(merged.title, 'Business Analyst');
  assert.equal(merged.company, 'Example Group');
  assert.equal(merged.location, 'Dhaka, Bangladesh');
  assert.equal(merged.salaryRange, 'BDT 60,000');
  assert.equal(merged.sourceUrl, 'https://jobs.example.org/role');
  assert.equal(merged.applyUrl, 'https://jobs.example.org/apply');
  assert.ok(merged.tags?.includes('SQL'));
  assert.ok(merged.tags?.includes('Excel'));
});


test('job HTML parser captures email-only applications from mailto links', () => {
  const parsed = parseJobFromHtml('<html><body><h1>Marketing Analyst</h1><a href=\"mailto:careers@example.org?subject=Application\">Email recruitment</a></body></html>', 'https://example.org/jobs/marketing');
  assert.equal(parsed.applicationEmail, 'careers@example.org');
  assert.equal(parsed.applyUrl, undefined);
});


test('pasted job details normalize labelled bare-domain links without mistaking contact email for a URL', () => {
  const parsed = parseJobFromText(`Business Analyst at Northstar Advisory
Application URL: apply.northstar.example/form
Company website: northstar.example
Contact: hiring@northstar.example`);
  assert.equal(parsed.applyUrl, 'https://apply.northstar.example/form');
  assert.equal(parsed.companyUrl, 'https://northstar.example/');
  assert.equal(parsed.applicationEmail, 'hiring@northstar.example');
});

test('extracts nested JSON-LD JobPosting data including company, deadline and normalized employment', () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', name: 'Northstar', url: 'https://northstar.example' },
      { '@type': 'JobPosting', title: 'Investment Analyst', hiringOrganization: { '@type': 'Organization', name: 'Northstar', url: 'https://northstar.example' },
        employmentType: 'FULL_TIME', jobLocationType: 'TELECOMMUTE', validThrough: '2026-12-10',
        description: 'Analyze financial statements and prepare investment research. Requirements: CFA preferred.',
        baseSalary: { currency: 'USD', value: { minValue: 70000, maxValue: 90000, unitText: 'YEAR' } } }
    ]
  })}</script></head><body><a href="/apply">Apply now</a></body></html>`;
  const parsed = parseJobFromHtml(html, 'https://northstar.example/jobs/analyst');
  assert.equal(parsed.title, 'Investment Analyst');
  assert.equal(parsed.company, 'Northstar');
  assert.equal(parsed.type, 'Full-time');
  assert.equal(parsed.workStyle, 'Remote');
  assert.equal(parsed.salaryRange, 'USD 70,000 - 90,000');
  assert.equal(parsed.salaryPayPeriod, 'Annual');
  assert.equal(parsed.deadline, '2026-12-10');
});

test('extracts employer and title from Open Graph and title metadata with variable attribute order', () => {
  const html = `<html><head>
    <meta content="Northstar Advisory" property="og:site_name">
    <meta content="Commercial Analyst | Northstar Advisory" property="og:title">
    <meta name="description" content="Full-time role in Dhaka. Apply now and support market research.">
  </head><body><main>Commercial Analyst. Location: Dhaka. Responsibilities: research.</main></body></html>`;
  const parsed = parseJobFromHtml(html, 'https://northstar.example/careers/commercial-analyst');
  assert.equal(parsed.title, 'Commercial Analyst');
  assert.equal(parsed.company, 'Northstar Advisory');
});

test('records a disclosed negotiable salary without fabricating an amount', () => {
  const parsed = parseJobFromText('Business Analyst at Northstar Advisory\nSalary: Negotiable');
  assert.equal(parsed.salaryRange, 'Negotiable');
  assert.equal(parsed.metadataEvidence?.salary, 'Stated');
});


test('generic sign-in metadata is not promoted to a job title', () => {
  const parsed = parseJobFromHtml(`<html><head>
    <meta property="og:title" content="Sign in | Northstar Careers">
    <meta property="og:site_name" content="Northstar">
  </head><body><main>Please sign in to continue and view available jobs.</main></body></html>`, 'https://careers.northstar.example/login');
  assert.equal(parsed.title, 'Untitled role');
  assert.equal(parsed.company, 'Northstar');
});

test('structured posting sections stop at labelled metadata instead of absorbing the remainder of the page', () => {
  const parsed = parseJobFromText(`Commercial Analyst at Northstar Advisory
Required skills:
- Excel
- Power BI
Benefits:
- Health insurance
- Annual leave
Apply by: 10 December 2026
Company website: https://northstar.example`);
  assert.deepEqual(parsed.requiredSkills, ['Excel', 'Power BI']);
  assert.deepEqual(parsed.perks, ['Health insurance', 'Annual leave']);
  assert.equal(parsed.deadline, '10 December 2026');
});


test('job parser captures explicit publication dates, relative posting age and applicant counts', () => {
  const byDate = parseJobFromText('Data Analyst at Example Co\nDate Posted: 2026-11-20\n1,250 applicants');
  assert.equal(byDate.postedAt, '2026-11-20');
  assert.equal(byDate.applicantsCount, 1250);
  const relative = parseJobFromText('Strategy Analyst at Example Co\nPosted 4 days ago');
  assert.equal(relative.postedDaysAgo, 4);
});
