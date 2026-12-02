import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCvText } from './cv-parser';

test('CV parser extracts editable profile evidence from text-based CV content', () => {
  const cv = `Wasi Uz Zaman\nwasi@example.com | +880 1712 345678\nhttps://www.linkedin.com/in/sample-person\nDhaka, Bangladesh\n\nPROFESSIONAL SUMMARY\nBBA graduate with experience in business development and market research.\n\nEDUCATION\nBBA, Institute of Business Administration\n\nWORK EXPERIENCE\nBusiness Development Intern, Example Bank\nSupported partner research and reporting.\n\nSKILLS\nExcel\nMarket Research\nPower BI\n\nPROJECTS\nSME market mapping project\n\n3 years of professional experience`;
  const parsed = parseCvText(cv, 'candidate-cv.txt');
  assert.equal(parsed.fullName, 'Wasi Uz Zaman');
  assert.equal(parsed.contactEmail, 'wasi@example.com');
  assert.ok(parsed.linkedinUrl?.includes('linkedin.com/in/'));
  assert.equal(parsed.currentSeniority, 'Mid-Level');
  assert.equal(parsed.yearsOfExperience, 3);
  assert.ok(parsed.educationBackground?.some((x) => x.includes('BBA')));
  assert.ok(parsed.secondarySkills?.includes('Excel'));
  assert.equal(parsed.primarySkills?.length, 0);
  assert.ok(parsed.workExperience?.includes('Business Development Intern'));
  assert.ok(parsed.cvSummary?.includes('BBA graduate'));
});

test('CV parser derives calendar tenure only from explicit employment date ranges', () => {
  const cv = `Candidate Name\nSUMMARY\nBusiness graduate.\nWORK EXPERIENCE\nAnalyst, 2022-2024\nEDUCATION\nBBA, 2017-2021`;
  const parsed = parseCvText(cv, 'cv.txt');
  assert.equal(parsed.yearsOfExperience, 2);
  assert.equal(parsed.experienceEvidence, 'Date-derived');
  assert.equal(parsed.currentSeniority, 'Mid-Level');
});

test('CV parser counts overlapping work periods once and includes explicit month end dates', () => {
  const cv = `Candidate Name\nWORK EXPERIENCE\nAnalyst, Jan 2021 - Dec 2022\nConsultant, Jan 2022 - Dec 2023\nEDUCATION\nBBA`;
  const parsed = parseCvText(cv, 'cv.txt');
  assert.equal(parsed.yearsOfExperience, 3);
  assert.equal(parsed.experienceEvidence, 'Date-derived');
});

test('explicit CV experience statement takes precedence over date-derived tenure', () => {
  const cv = `Candidate Name\nWORK EXPERIENCE\nAnalyst, 2020-2024\nEDUCATION\nBBA\n5 years of professional experience`;
  const parsed = parseCvText(cv, 'cv.txt');
  assert.equal(parsed.yearsOfExperience, 5);
  assert.equal(parsed.experienceEvidence, 'Explicit');
});

test('CV parser rejects files with no meaningful selectable text', () => {
  assert.throws(() => parseCvText('tiny', 'scan.pdf'), /too little readable text/i);
});

import { parseCvTextDetailed } from './cv-parser';

test('detailed CV extraction preserves role headers, employers, dates and extraction audit', () => {
  const cv = `Wasi Uz Zaman\nwasi@example.com\n\nPROFESSIONAL SUMMARY\nBusiness graduate with banking and consulting exposure.\n\nWORK EXPERIENCE\nBusiness Development Intern, Mutual Trust Bank PLC\nOct 2026 - Present\nPrepared partner research, analysed competitor information and documented a process improvement SOP.\nMarketing Project Assistant, Student Venture\nJan 2024 - May 2025\nCoordinated a campaign, improved response by 18 percent and prepared weekly performance reports.\n\nEDUCATION\nBBA in Marketing, Institute of Business Administration\n\nSKILLS\nExcel\nMarket Research\nPower BI\n\nACHIEVEMENTS\nCoordinated a 12-member student team and delivered the final market-entry report.\n\nCERTIFICATIONS\nGoogle Analytics Certification\n\nLANGUAGES\nBengali - Native\nEnglish - Professional`;
  const result = parseCvTextDetailed(cv, 'wasi-cv.txt');
  assert.equal(result.profile.workHistory?.length, 2);
  assert.match(result.profile.workHistory?.[0]?.role || '', /Business Development Intern/i);
  assert.match(result.profile.workHistory?.[0]?.employer || '', /Mutual Trust Bank/i);
  assert.match(result.profile.workHistory?.[1]?.role || '', /Marketing Project Assistant/i);
  assert.match(result.profile.workHistory?.[1]?.description || '', /campaign/i);
  assert.ok(result.profile.achievements?.some(item => /12-member/i.test(item)));
  assert.ok(result.profile.certifications?.some(item => /Google Analytics/i.test(item)));
  assert.ok(result.profile.languages?.some(item => /Bengali/i.test(item)));
  assert.ok(result.audit.sectionsDetected.includes('Work experience'));
  assert.ok(result.audit.extractedFields.some(item => item.field === 'Work-history entries' && item.count === 2));
  assert.ok(result.audit.warnings.length === 0 || result.audit.warnings.every(warning => typeof warning === 'string'));
});


test('CV extraction keeps repeated sections, language proficiency and unclassified headings visible', () => {
  const cv = `Candidate Example\n\nEDUCATION\nBBA in Marketing, Example University\n\nSKILLS\nExcel\nMarket Research\n\nTECHNICAL SKILLS\nPower BI\nSQL\n\nWORK EXPERIENCE\nBusiness Development Intern, Example Bank\nJan 2023 - Dec 2023\nPrepared Excel reports and supported partner research.\n\nPROJECTS\nMarket-entry research project\n\nLANGUAGES\nBengali - Native\nEnglish - C1\n\nLEADERSHIP & ACTIVITIES\nLed a 10-person student team and organized a national debate event.`;
  const result = parseCvTextDetailed(cv, 'multi-section-cv.txt');
  assert.ok(result.profile.secondarySkills?.includes('Excel'));
  assert.ok(result.profile.secondarySkills?.includes('Power BI'));
  assert.ok(result.profile.secondarySkills?.includes('SQL'));
  assert.equal(result.profile.languages?.length, 2);
  assert.ok(result.profile.languageProficiency?.some(item => item.language === 'Bengali' && item.level === 'Native'));
  assert.ok(result.profile.languageProficiency?.some(item => item.language === 'English' && item.cefrLevel === 'C1'));
  assert.ok(result.profile.cvAdditionalSections?.some(section => /LEADERSHIP/i.test(section.heading) && /10-person/i.test(section.content)));
  assert.ok(result.audit.extractedFields.some(item => item.field === 'Unclassified CV sections' && item.count === 1));
  assert.ok(result.profile.cvRawText?.includes('LEADERSHIP & ACTIVITIES'));
});


test('CV parser routes founder roles, achievement variants, competency clusters and combined language headings', () => {
  const cv = `Candidate Example

PROFESSIONAL EXPERIENCE
Business Development Intern
Sep 2025 - Present
Validated banking partnerships and prepared market analysis.

ENTREPRENEURIAL LEADERSHIP
Co-Founder (Startup)
Jul 2020 - Nov 2021
iTeach | EdTech Platform
Built a 20+ member cross-functional team and launched two events.

NOMINATED ACHIEVEMENTS
National debate finalist and MUN award recipient.

CORE COMPETENCIES & LANGUAGES
Business Strategy, Commercial & Regulatory Development: Business Strategy & Process Optimization, B2B Business Development, Sales & Strategic Partnerships, Regulatory Framework Research & Analysis
Data, People & Organizational Development: KPI-Driven Data Analysis, Talent Management & Development, Team Leadership
Tools: Microsoft Office Tools, Google Workspace, Canva, GitHub, UI UX & Agentic Coding Tools (Base44, Qoder, v0, Emergent)
Languages: Bengali (Native) | English (Professional)

EDUCATIONAL BACKGROUND
BBA in Marketing, Example University`;
  const result = parseCvTextDetailed(cv, 'structured-founder-cv.txt');
  assert.equal(result.profile.workHistory?.length, 2);
  assert.ok(result.profile.workHistory?.some(item => /Co-Founder/i.test(item.role) && /20\+ member/i.test(item.description)));
  assert.ok(result.profile.achievements?.some(item => /National debate finalist/i.test(item)));
  for (const skill of ['Business Strategy & Process Optimization', 'B2B Business Development', 'Sales & Strategic Partnerships', 'Regulatory Framework Research & Analysis', 'KPI-Driven Data Analysis', 'Base44', 'Qoder', 'v0', 'Emergent']) {
    assert.ok(result.profile.secondarySkills?.some(item => item.toLowerCase() === skill.toLowerCase()), `missing ${skill}`);
  }
  assert.ok(result.profile.tools?.some(item => /Base44/i.test(item)));
  assert.equal(result.profile.languageProficiency?.length, 2);
  assert.ok(result.profile.languageProficiency?.some(item => item.language === 'English' && item.level === 'Professional'));
  assert.ok(result.profile.educationBackground?.some(item => /BBA in Marketing/i.test(item)));
});

test('CV parser flags long preview truncation without losing the original upload reference', () => {
  const longCv = `Candidate Example\n\nSUMMARY\n${'Business development, market research and operations experience. '.repeat(9000)}\n\nEDUCATION\nBBA in Business`;
  const result = parseCvTextDetailed(longCv, 'long-cv.txt');
  assert.equal(result.audit.rawTextTruncated, true);
  assert.equal(result.profile.cvRawText?.length, 500000);
  assert.ok(result.audit.warnings.some(warning => /original uploaded file remains archived/i.test(warning)));
});

test('known CV sections stay in their dedicated fields instead of being duplicated as unclassified sections', () => {
  const cv = `Candidate Example\n\nAWARDS\nNational Debate Prize\n\nPUBLICATIONS\nCo-authored research guide\n\nVOLUNTEERING\nMentored first-year students\n\nTRAINING\nFinancial modelling workshop\n\nEDUCATION\nBBA`;
  const result = parseCvTextDetailed(cv, 'known-sections.txt');
  assert.ok(result.profile.awards?.some(item => /National Debate Prize/i.test(item)));
  assert.ok(result.profile.publications?.some(item => /research guide/i.test(item)));
  assert.ok(result.profile.volunteering?.some(item => /Mentored/i.test(item)));
  assert.ok(result.profile.training?.some(item => /Financial modelling/i.test(item)));
  assert.equal(result.profile.cvAdditionalSections?.length || 0, 0);
});


test('CV skills keep parenthesized tool clusters intact while extracting each named tool', () => {
  const cv = `Candidate Example

CORE COMPETENCIES & LANGUAGES
Business Strategy: Market Research, Digital Marketing, B2B Development, Regulatory Analysis
UI UX & Agentic Coding Tools (Base44, Qoder, v0, Emergent)
Languages: Bengali (Native) | English (Professional)`;
  const result = parseCvTextDetailed(cv, 'clustered-skills.txt');
  assert.ok(result.profile.secondarySkills?.some(item => /UI UX & Agentic Coding Tools \(Base44, Qoder, v0, Emergent\)/i.test(item)));
  assert.ok(result.profile.secondarySkills?.includes('Digital Marketing'));
  for (const tool of ['Base44','Qoder','v0','Emergent']) assert.ok(result.profile.tools?.includes(tool), `missing ${tool}`);
  assert.ok(result.profile.languageProficiency?.some(item => item.language === 'English' && item.level === 'Professional'));
  assert.ok(!result.profile.tools?.includes('UI/UX Design'));
  assert.ok(!result.profile.tools?.includes('Digital Marketing'));
});


test('CV extraction groups degree records, pipes-separated achievements and employer metadata cleanly', () => {
  const cv = `WASI UZ ZAMAN

PROFESSIONAL EXPERIENCE
Academic Intern
Sep 2026 – Nov 2026
Non-Resident Banking Division, Example Bank | Internship, On-site
Validated the digital export remittance framework and documented regulatory analysis.

ENTREPRENEURIAL LEADERSHIP
Co-Founder (Startup)
Jul 2020 – Nov 2021
iTeach | EdTech Platform
Built a 20+ member cross-functional team and launched a pilot.

EDUCATIONAL BACKGROUND
Bachelor of Business Administration (BBA)
Jun 2022 – Nov 2026
Example University | Major: Marketing | Minor: HRM
Higher Secondary School
Mar 2020 – Dec 2021
Example College | Science

NOMINATED ACHIEVEMENTS
Semi-finalist, Startup Challenge 2025 | Finalist, SocioCamp XI 2024 | Best Debater, National Debate Competition 2020

CORE COMPETENCIES & LANGUAGES
Business Strategy: Market Research, B2B Development
Tools: Microsoft Office Tools, Google Workspace, Canva
Languages: Bengali (Native) | English (Professional)`;
  const result = parseCvTextDetailed(cv, 'structured-resume.pdf');
  assert.equal(result.profile.workHistory?.length, 2);
  assert.equal(result.profile.workHistory?.[0]?.employer, 'Non-Resident Banking Division, Example Bank');
  assert.match(result.profile.workHistory?.[0]?.description || '', /Internship, On-site/);
  assert.equal(result.profile.workHistory?.[1]?.employer, 'iTeach');
  assert.match(result.profile.workHistory?.[1]?.description || '', /EdTech Platform/);
  assert.equal(result.profile.educationBackground?.length, 2);
  assert.ok(result.profile.educationBackground?.[0].includes('Bachelor of Business Administration'));
  assert.equal(result.profile.achievements?.length, 3);
  assert.ok(result.profile.tools?.includes('Microsoft Office'));
  assert.ok(!result.profile.tools?.includes('Microsoft Office Tools'));
});
