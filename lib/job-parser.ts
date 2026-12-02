import { Job, JobIndustry, WorkStyle, ExperienceLevel, EmploymentType, SalaryPayPeriod } from './types';
import { extractApplicationUrlFromHtml, extractCompanyUrlFromOrganization } from './job-links';

const SKILLS = [
  'Excel','Advanced Excel','PowerPoint','Word','Power BI','Tableau','SQL','Python','JavaScript','TypeScript','React','Next.js','Node.js','Java','C#','Go','Rust','PostgreSQL','MySQL','MongoDB','GraphQL','REST APIs','Docker','Kubernetes','AWS','GCP','Azure','Tailwind CSS','System Design','Distributed Systems','LLM','AI Evals','Machine Learning','Data Analysis','Data Visualization','Financial Modeling','Financial Analysis','Accounting','Audit','Risk Management','Investment Analysis','Portfolio Management','Market Research','Business Analysis','Business Development','Strategy','Strategic Planning','Project Management','Program Management','Operations','Process Improvement','Supply Chain','Procurement','CRM','Salesforce','HubSpot','SEO','Performance Marketing','Digital Marketing','Brand Management','Content Strategy','Google Analytics','Recruitment','Talent Acquisition','HR Analytics','Compensation & Benefits','Learning & Development','Employee Relations','Stakeholder Management','Client Relationship Management','Negotiation','Presentation Skills','Communication','Report Writing','Agile','Scrum','Financial Statement Analysis','Corporate Finance','Valuation','Due Diligence','Investment Research','Portfolio Analysis','Market Sizing','Competitive Analysis','Pricing Strategy','Customer Segmentation','Go-to-Market Strategy','Growth Strategy','Commercial Strategy','Workforce Planning','Organizational Design','Employee Experience','Process Mapping','Real Estate Research','Feasibility Analysis','Property Valuation','Risk Analysis','English','Bengali','Arabic','Mandarin','Chinese','French','German','Hindi','Japanese','Korean','Spanish','Portuguese','Russian','Urdu','Figma','Canva','Git','GitHub','Notion','Jira','Slack','Trello','Base44','Qoder','v0','Emergent','Prompt Engineering','AI Evaluation','RLHF','Data Annotation','Quality Assurance','UI/UX Design','Automation','API Integration','Regulatory Research','Feasibility Testing','KPI Development','Event Management','Logistics Coordination','Curriculum Development','Talent Development','Organizational Development','Commercial Strategy','Partnership Development','Business Process Optimization','Vendor Management','Contract Negotiation','Financial Compliance','AML','KYC','Customer Segmentation','Market Mapping','Partnership Management','People Management','Team Leadership','Change Management','Power Automate','Zapier','Make','n8n','Google Workspace','Microsoft Office','M365'
];

const INDUSTRY_RULES: [RegExp, JobIndustry][] = [
  [/\b(real estate|property development|property management|construction|civil engineering|built environment)\b/, 'Real Estate & Construction'],
  [/\b(fmcg|fast[- ]moving consumer goods|consumer goods|food and beverage|beverage|personal care|consumer products)\b/, 'FMCG & Consumer Goods'],
  [/\b(telecom|telecommunications|mobile network|connectivity|isp|internet service provider)\b/, 'Telecom & Connectivity'],
  [/\b(logistics|supply chain|freight|shipping|warehousing|last mile|transportation)\b/, 'Logistics & Supply Chain'],
  [/\b(retail|e[- ]commerce|ecommerce|marketplace|online marketplace|omnichannel)\b/, 'Retail & E-commerce'],
  [/\b(manufacturing|industrial production|factory|production plant)\b/, 'Manufacturing'],
  [/\b(ngo|non[- ]governmental|development sector|humanitarian|social impact|international development)\b/, 'NGO & Development'],
  [/\b(media|broadcast|journalism|public relations|communications agency|publishing)\b/, 'Media & Communications'],
  [/\b(travel|tourism|hospitality|hotel|airline|restaurant|leisure)\b/, 'Travel & Hospitality'],
  [/\b(legal|law firm|compliance|regulatory affairs|company secretary)\b/, 'Legal & Compliance'],
  [/\b(public sector|government|civil service|public administration|ministry|municipality)\b/, 'Public Sector'],
  [/\b(consulting|advisory|management consultant|strategy consulting|professional services)\b/, 'Consulting & Advisory'],
  [/\b(fintech|payments|payment infrastructure|payment processing|digital wallet|merchant acquiring)\b/, 'Fintech & Payments'],
  [/\b(bank|banking|asset management|investment|capital markets|insurance|financial services|microfinance)\b/, 'Financial Services'],
  [/\b(marketing|growth|seo|advertising|brand|performance marketing)\b/, 'Marketing & Growth'],
  [/\b(human resources|\bhr\b|recruitment|talent acquisition|people operations)\b/, 'People & HR'],
  [/\b(operations|business analyst|business operations|procurement)\b/, 'Business & Operations'],
  [/\b(healthcare|clinical|pharma|biotech|life sciences|hospital|medical device)\b/, 'Healthcare & Life Sciences'],
  [/\b(education|edtech|academic|learning|university|school)\b/, 'Education'],
  [/\b(ai|machine learning|llm|artificial intelligence|model training)\b/, 'AI & Models'],
  [/\b(developer tools|devtools|sdk|ide|compiler)\b/, 'Developer Tools'],
  [/\b(cloud|infrastructure|devops|kubernetes|aws|gcp)\b/, 'Cloud & Infra'],
  [/\b(robotics|hardware|embedded|firmware)\b/, 'Robotics & Hardware'],
  [/\b(saas|enterprise software|software platform|crm|erp)\b/, 'SaaS & Enterprise']
];

function decode(value: string): string {
  return value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}

export function stripHtmlToText(html: string): string {
  return decode(html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|br|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n').trim();
}

function unique(values: string[]): string[] {
  return [...new Map(values.map(value => [value.trim().toLowerCase(), value.trim()])).values()].filter(Boolean);
}

function skillsFrom(text: string): string[] {
  return unique(SKILLS.filter(skill => new RegExp(`(^|[^a-z0-9])${skill.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i').test(text))).slice(0, 250);
}

function classifyIndustry(text: string): JobIndustry {
  const normalized = text.toLowerCase();
  for (const [pattern, industry] of INDUSTRY_RULES) if (pattern.test(normalized)) return industry;
  return 'Unclassified';
}

function extractIndustry(text: string, company = ''): { industry: JobIndustry; evidence: 'Stated' | 'Inferred' | 'Unclassified' } {
  const stated = text.match(/(?:industry|sector|business vertical)\s*[:\-]\s*([^\n|;,]{2,80})/i)?.[1]?.trim();
  if (stated) {
    const classified = classifyIndustry(stated);
    return { industry: classified, evidence: classified === 'Unclassified' ? 'Unclassified' : 'Stated' };
  }
  const inferred = classifyIndustry(`${company}\n${text}`);
  return { industry: inferred, evidence: inferred === 'Unclassified' ? 'Unclassified' : 'Inferred' };
}

export function inferIndustry(text: string, company = ''): JobIndustry {
  return extractIndustry(text, company).industry;
}

function salaryAmount(raw: string): number | null {
  const match = raw.toLowerCase().replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(k|thousand|lakh|lac|crore)?/);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2] || '';
  const multiplier = unit === 'k' || unit === 'thousand' ? 1_000 : unit === 'lakh' || unit === 'lac' ? 100_000 : unit === 'crore' ? 10_000_000 : 1;
  return Number.isFinite(amount) ? amount * multiplier : null;
}

function parseSalary(text: string): { salaryRange: string; salaryCurrency?: string; salaryPayPeriod: SalaryPayPeriod; evidence: 'Stated' | 'Not stated' } {
  const currencyPattern = '(?:USD|US\\$|BDT|৳|Tk\\.?|EUR|€|GBP|£|INR|₹|CAD|C\\$|AUD|A\\$|SGD|S\\$|AED|CHF|JPY|¥|\\$)';
  const amountPattern = '[\\d,]+(?:\\.\\d+)?(?:\\s*(?:k|thousand|lakh|lac|crore))?';
  const lines = text.split(/\r?\n/);
  const relevantLine = lines.find(line => /salary|compensation|remuneration|pay range|base pay|stipend|annual salary|monthly salary/i.test(line)) || text;
  const range = new RegExp(`(${currencyPattern})\\s*(${amountPattern})\\s*(?:-|–|—|to|through)\\s*(?:(${currencyPattern})\\s*)?(${amountPattern})`, 'i').exec(relevantLine)
    || new RegExp(`(${amountPattern})\\s*(?:-|–|—|to|through)\\s*(${amountPattern})\\s*(${currencyPattern})`, 'i').exec(relevantLine);
  const single = new RegExp(`(${currencyPattern})\\s*(${amountPattern})`, 'i').exec(relevantLine)
    || new RegExp(`(${amountPattern})\\s*(${currencyPattern})`, 'i').exec(relevantLine);
  const match = range || single;
  if (!match) {
    if (/\b(negotiable|competitive(?: salary| compensation| pay)?|market[- ]?based|salary disclosed later)\b/i.test(relevantLine)) {
      return { salaryRange: /negotiable/i.test(relevantLine) ? 'Negotiable' : 'Competitive / not quantified', salaryPayPeriod: 'Not stated', evidence: 'Stated' };
    }
    return { salaryRange: 'N/A', salaryPayPeriod: 'Not stated', evidence: 'Not stated' };
  }

  let currencyRaw = '';
  let firstRaw = '';
  let secondRaw = '';
  if (range) {
    if (range[1] && /^[A-Za-z৳$€£₹¥]/.test(range[1])) {
      currencyRaw = range[1]; firstRaw = range[2]; secondRaw = range[4];
    } else {
      firstRaw = range[1]; secondRaw = range[2]; currencyRaw = range[3];
    }
  } else if (/^[A-Za-z৳$€£₹¥]/.test(single![1])) {
    currencyRaw = single![1]; firstRaw = single![2];
  } else {
    firstRaw = single![1]; currencyRaw = single![2];
  }
  const token = currencyRaw.toUpperCase();
  const currency = /BDT|৳|TK/.test(token) ? 'BDT'
    : /EUR|€/.test(token) ? 'EUR'
    : /GBP|£/.test(token) ? 'GBP'
    : /INR|₹/.test(token) ? 'INR'
    : /CAD|C\$/.test(token) ? 'CAD'
    : /AUD|A\$/.test(token) ? 'AUD'
    : /SGD|S\$/.test(token) ? 'SGD'
    : /AED/.test(token) ? 'AED'
    : /CHF/.test(token) ? 'CHF'
    : /JPY|¥/.test(token) ? 'JPY' : 'USD';
  const period: SalaryPayPeriod = /per\s*hour|hourly|\/hr\b/i.test(relevantLine) ? 'Hourly'
    : /per\s*week|weekly|\/week/i.test(relevantLine) ? 'Weekly'
    : /per\s*month|monthly|\/month|\bmonthly salary\b/i.test(relevantLine) ? 'Monthly'
    : /per\s*year|per\s*annum|annual(?:ly)?|yearly|\/year/i.test(relevantLine) ? 'Annual' : 'Not stated';
  const first = salaryAmount(firstRaw);
  const second = secondRaw ? salaryAmount(secondRaw) : null;
  if (first === null) return { salaryRange: 'N/A', salaryPayPeriod: 'Not stated', evidence: 'Not stated' };
  const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const formatted = second !== null && second !== first ? `${currency} ${formatter.format(Math.min(first, second))} - ${formatter.format(Math.max(first, second))}` : `${currency} ${formatter.format(first)}`;
  return { salaryRange: formatted, salaryCurrency: currency, salaryPayPeriod: period, evidence: 'Stated' };
}

function detectWorkStyle(text: string): { value: WorkStyle; evidence: 'Stated' | 'Inferred' | 'Not stated' } {
  const labeled = text.match(/(?:work arrangement|work model|workplace type|location type|remote policy)\s*[:\-]\s*([^\n]{2,70})/i)?.[1] || '';
  const source = labeled || text;
  const t = source.toLowerCase();
  const explicit: WorkStyle[] = [];
  if (/\bhybrid(?: work| working| model| arrangement| schedule)?\b/.test(t)) explicit.push('Hybrid');
  if (/\b(fully remote|remote[- ]first|remote position|remote role|remote work|work from home|work remotely|work from anywhere|telecommute|100% remote)\b/.test(t)) explicit.push('Remote');
  if (/\b(on[- ]site|onsite|in[- ]office|office[- ]based|must work (?:from|at) (?:the|our|an?) office|must report to (?:the|an?) office)\b/.test(t)) explicit.push('On-site');
  if (/\b(no remote|not remote|remote work (?:is )?not available|must be on[- ]site)\b/.test(t)) explicit.push('On-site');
  const uniqueSignals = [...new Set(explicit)];
  if (uniqueSignals.length === 1) return { value: uniqueSignals[0], evidence: labeled ? 'Stated' : 'Inferred' };
  if (uniqueSignals.length > 1) return { value: 'Not stated', evidence: 'Not stated' };
  return { value: 'Not stated', evidence: 'Not stated' };
}

function detectType(text: string): { value: EmploymentType; evidence: 'Stated' | 'Inferred' | 'Not stated' } {
  const labeled = text.match(/(?:employment type|job type|contract type)\s*[:\-]\s*([^\n]{2,70})/i)?.[1] || '';
  const title = (text.split(/\r?\n/).find(line => line.trim()) || '').toLowerCase();
  const source = (labeled || title).toLowerCase();
  const values: EmploymentType[] = [];
  const candidateText = labeled ? source : `${source}\n${text.slice(0, 1200).toLowerCase()}`;
  if (/\b(internship|intern role|intern position)\b/.test(source) || /\b(internship position|internship opportunity)\b/i.test(text.slice(0, 1200))) values.push('Internship');
  if (/\bpart[- ]time\b/.test(candidateText) && /\b(part[- ]time (?:position|role|employment|opportunity)|employment type\s*[:\-]\s*part[- ]time)\b/i.test(text.slice(0, 1500))) values.push('Part-time');
  if (/\b(contract|contractor|freelance)\b/.test(source) || /\b(contract (?:position|role|employment)|independent contractor)\b/i.test(text.slice(0, 1200))) values.push('Contract');
  if (/\b(temporary|temp role|fixed[- ]term)\b/.test(source) || /\b(temporary position|fixed[- ]term (?:position|contract))\b/i.test(text.slice(0, 1200))) values.push('Temporary');
  if (/\b(full[- ]time|permanent role)\b/.test(source) || /\b(full[- ]time (?:position|role|employment|opportunity)|position is full[- ]time|role is full[- ]time|permanent employment)\b/i.test(text.slice(0, 1500))) values.push('Full-time');
  const uniqueValues = [...new Set(values)];
  if (uniqueValues.length === 1) return { value: uniqueValues[0], evidence: labeled ? 'Stated' : 'Inferred' };
  return { value: 'Not stated', evidence: 'Not stated' };
}

function detectLevel(title: string, text: string): { value: ExperienceLevel; evidence: 'Stated' | 'Inferred' | 'Not stated' } {
  const titleText = title.toLowerCase();
  if (/\b(intern|internship)\b/.test(titleText)) return { value: 'Internship', evidence: 'Inferred' };
  if (/\b(junior|entry[- ]level|graduate|new grad|early career)\b/.test(titleText)) return { value: 'Entry-Level', evidence: 'Stated' };
  if (/\b(chief|c[- ]suite|vice president|vp|head of|director|principal|staff engineer|tech lead|team lead)\b/.test(titleText)) return { value: 'Staff/Lead', evidence: 'Stated' };
  if (/\b(senior|sr\.)\b/.test(titleText)) return { value: 'Senior', evidence: 'Stated' };
  if (/\b(mid[- ]level|intermediate)\b/.test(titleText)) return { value: 'Mid-Level', evidence: 'Stated' };
  if (/\b(manager|management)\b/.test(titleText)) return { value: 'Mid-Level', evidence: 'Inferred' };
  if (/\b(entry[- ]level|junior|graduate|new grad|early career)\b/i.test(text)) return { value: 'Entry-Level', evidence: 'Stated' };
  if (/\b(mid[- ]level|intermediate)\b/i.test(text)) return { value: 'Mid-Level', evidence: 'Stated' };
  if (/\b(senior|sr\.)\b/i.test(text)) return { value: 'Senior', evidence: 'Stated' };
  const years = text.match(/(?:at least|minimum of|minimum|\bmin\.?\s*)?(\d+)\+?\s*years? of (?:relevant )?(?:professional )?experience/i);
  if (years) {
    const n = Number(years[1]);
    return { value: n <= 2 ? 'Entry-Level' : n <= 4 ? 'Mid-Level' : n <= 7 ? 'Senior' : 'Staff/Lead', evidence: 'Inferred' };
  }
  return { value: 'Not stated', evidence: 'Not stated' };
}

const SECTION_HEADINGS = /^(?:requirements?|qualifications?|minimum qualifications|basic qualifications|what you(?:'|’)ll need|what you(?:'|’)ll bring|you will bring|you have|responsibilities|key responsibilities|key duties|duties and responsibilities|what you(?:'|’)ll do|what you will do|your responsibilities|your impact|role overview|about the role|the role|role description|job description|job summary|what we do|about us|about the company|skills(?: and experience)?|required skills|technical skills|benefits|perks|what we offer|what you get|preferred qualifications|nice to have|preferred skills|bonus points|good to have|education|what we(?:'|’)re looking for|what we are looking for|who you are|who we are looking for|your profile|experience|what you bring|success in this role|why join us|our offer|equal opportunity|company overview|application process|how to apply|about the team|the team)\s*[:：-]?[ \t]*$/i;
const LABELED_FIELD_LINE = /^(?:company|employer|organization|job title|position|role|department|team|business unit|function|location|based in|office location|job location|employment type|job type|contract type|work arrangement|work model|workplace type|location type|remote policy|salary|compensation|remuneration|pay range|base pay|stipend|equity|stock options?|esop|rsu|minimum experience|experience required|education|application deadline|deadline|apply by|applications close|closing date|last date to apply|apply here|apply now|application url|application link|company website|official website|website|email|contact|visa sponsorship|work authorization|work authorisation|reporting to|hours|schedule|travel requirement|clearance)\s*[:：-]/i;

/** Collect every occurrence of a relevant job section, not only the first one.
 * Repeated headings occur in scraped multi-column ads and ATS descriptions.
 * The caller supplies the section-start expression; this scanner stops only on
 * another recognized section/label, and keeps a generous safety limit.
 */
function findSectionLines(text: string, headings: RegExp, maxItems = 100): string[] {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const output: string[] = [];
  let collecting = false;
  for (const line of lines) {
    const start = line.match(headings);
    if (start) {
      collecting = true;
      const inline = (start[start.length - 1] || '').trim().replace(/^[-*•\d.)\s]+/, '');
      if (inline.length > 2) output.push(inline);
      continue;
    }
    if (SECTION_HEADINGS.test(line) || LABELED_FIELD_LINE.test(line)) {
      if (collecting) collecting = false;
      continue;
    }
    if (!collecting) continue;
    const cleaned = line.replace(/^[-*•▪◦\d.)\s]+/, '').trim();
    if (cleaned.length > 2) output.push(cleaned);
    if (output.length >= maxItems) break;
  }
  return unique(output).slice(0, maxItems);
}

function isAtomicSkillLabel(value: string): boolean {
  const text = value.trim();
  const words = text.split(/\s+/).filter(Boolean);
  if (!text || text.length > 64 || words.length > 7 || /[.!?;:]/.test(text)) return false;
  if (/^(?:strong|excellent|proven|demonstrated|solid|good working knowledge|working knowledge)\b/i.test(text) || /\b(?:ability to|able to|willing to|must have|minimum of|at least|years of experience|experience with|experience in|knowledge of|familiarity with|demonstrated|proven track record|responsible for|is preferred|would be an advantage|bachelor|master|phd|diploma|degree|qualification|visa sponsorship|work authorization)\b/i.test(text)) return false;
  return true;
}

/** Keep capability labels atomic. Prose stays in the posting, not in the skills list. */
export function cleanSkillLabels(values: string[]): string[] {
  return unique(values.map(value => value.trim()).filter(isAtomicSkillLabel)).slice(0, 250);
}

function extractSkillPhrases(text: string): string[] {
  const output: string[] = [];
  const cue = /(?:experience|proficiency|expertise|knowledge|strong skills|skills|familiarity|working knowledge|hands-on experience)\s+(?:with|in|of|using|across)\s+([^.;\n]{2,180})/gi;
  for (const match of text.matchAll(cue)) {
    const phrase = match[1].replace(/\b(?:is preferred|preferred|required|is required|would be an advantage|is a plus)\b.*$/i, '').trim();
    output.push(...phrase.split(/[,;|] |\s+and\s+/i).map(item => item.trim()).filter(isAtomicSkillLabel));
  }
  return cleanSkillLabels(output);
}

function extractEducationRequirements(text: string): string[] {
  const lines = text.split(/\r?\n/).map(line => line.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean);
  const matches = lines.filter(line => /\b(bachelor|bba|bcom|bsc|mba|master|msc|ph\.?d|doctorate|diploma|associate degree|professional qualification|acca|cfa|cima|chartered accountant|llb|llm)\b/i.test(line));
  if (matches.length) return unique(matches.map(line => line.slice(0, 350))).slice(0, 80);
  const inline = text.match(/(?:bachelor(?:'s)?(?: degree)?|bba|bcom|mba|master(?:'s)?(?: degree)?|ph\.?d\.?|doctorate|diploma|acca|cfa|cima|llb|llm)[^\n.;]{0,100}/gi) || [];
  return unique(inline).slice(0, 80);
}

function getLocationFromJsonLd(node: any): string {
  const locations = Array.isArray(node.jobLocation) ? node.jobLocation : node.jobLocation ? [node.jobLocation] : [];
  const first = locations[0];
  const address = first?.address || first?.location?.address;
  if (!address) return '';
  if (typeof address === 'string') return address;
  return [address.addressLocality, address.addressRegion, address.addressCountry?.name || address.addressCountry]
    .filter(Boolean).join(', ');
}

function normalizeEmploymentType(value: unknown): EmploymentType {
  const text = String(value || '').toLowerCase();
  if (text.includes('intern')) return 'Internship';
  if (text.includes('part')) return 'Part-time';
  if (text.includes('contract')) return 'Contract';
  if (text.includes('temporary')) return 'Temporary';
  if (text.includes('full') || text.includes('permanent')) return 'Full-time';
  return 'Not stated';
}

function normalizePayPeriod(value: unknown): SalaryPayPeriod {
  const text = String(value || '').toLowerCase();
  if (/hour|hr/.test(text)) return 'Hourly';
  if (/week/.test(text)) return 'Weekly';
  if (/month/.test(text)) return 'Monthly';
  if (/year|annual/.test(text)) return 'Annual';
  return 'Not stated';
}

export function extractApplicationEmail(text: string): string | undefined {
  const spacedProvider = text.replace(/\b(?!at\b)([A-Z0-9._%+-]+)\s+(gmail|googlemail|yahoo|outlook|hotmail|icloud|protonmail)\s+dot\s+(com|net|org|co\s+dot\s+uk)\b/gi,
    (_, user: string, provider: string, tld: string) => `${user}@${provider}.${tld.replace(/\s+dot\s+/i, '.')}`);
  const normalized = spacedProvider
    .replace(/\s*\[at\]\s*|\s*\(at\)\s*/gi, '@')
    .replace(/\s+at\s+/gi, '@')
    .replace(/\s*\[dot\]\s*|\s*\(dot\)\s*|\s+dot\s+/gi, '.')
    .replace(/\s+/g, ' ');
  const match = normalized.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (!match) return undefined;
  const email = match[0].replace(/[),.;:]+$/g, '').toLowerCase();
  return email.length <= 254 ? email : undefined;
}

function extractFirstHttpUrl(text: string): string | undefined {
  const raw = text.match(/https?:\/\/[^\s<>\"']+/i)?.[0];
  if (!raw) return undefined;
  try { const url = new URL(raw.replace(/[),.;]+$/g, '')); return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined; } catch { return undefined; }
}

function extractLabeledUrl(text: string, label: RegExp): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    if (!label.test(line)) continue;
    const explicit = line.match(/https?:\/\/[^\s<>"']+/i)?.[0];
    const hasDestinationLabel = /\b(?:url|link|website|web site|official site)\b/i.test(line);
    const withoutEmails = line.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, ' ');
    const bareDomain = hasDestinationLabel
      ? withoutEmails.match(/(?:^|[:\s])((?:www\.)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:\/[^\s<>"']*)?)/i)?.[1]
      : undefined;
    const raw = (explicit || bareDomain || '').replace(/[),.;]+$/g, '');
    if (!raw) continue;
    try {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      if ((url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')) return url.toString();
    } catch { /* Ignore malformed URL. */ }
  }
  return undefined;
}

export function parseJobFromText(rawText: string, options?: { fileName?: string; sourceUrl?: string }): Partial<Job> {
  const text = rawText.trim();
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const titleMatch = text.match(/(?:job title|position|role|title)\s*[:\-]\s*([^\n]{3,90})/i);
  const companyMatch = text.match(/(?:company|organization|employer)\s*[:\-]\s*([^\n]{2,70})/i);
  const first = lines[0] || '';
  const at = first.match(/^(.{3,80}?)\s+(?:at|@)\s+(.{2,60})$/i);
  const dash = first.match(/^(.{2,50}?)\s+[—|]\s+(.{3,80})$/);
  const title = (titleMatch?.[1] || at?.[1] || dash?.[2] || (/\b(manager|analyst|consultant|specialist|executive|officer|engineer|designer|intern|director|coordinator|administrator|strategist|accountant|recruiter|architect)\b/i.test(first) ? first : '')).trim();
  const companyFromLocationLine = lines.slice(1, 6).map(line => {
    const parts = line.split(/\s*[|•—–]\s*/).map(part => part.trim()).filter(Boolean);
    if (parts.length < 2) return '';
    const candidate = parts[0];
    const suffix = parts.slice(1).join(' ');
    const locationLike = /\b(dhaka|chattogram|chittagong|sylhet|khulna|rajshahi|barishal|rangpur|mymensingh|bangladesh|india|nepal|pakistan|singapore|malaysia|indonesia|thailand|vietnam|philippines|japan|south korea|china|uae|united arab emirates|saudi arabia|qatar|united kingdom|\buk\b|united states|\busa\b|canada|australia|new zealand|germany|france|netherlands|ireland|remote|hybrid|on[- ]site)\b/i.test(suffix);
    if (!locationLike || candidate.length < 2 || candidate.length > 70 || candidate.toLowerCase() === title.toLowerCase()) return '';
    if (/^(full[- ]time|part[- ]time|contract|internship|temporary)$/i.test(candidate)) return '';
    return candidate;
  }).find(Boolean);
  const company = (companyMatch?.[1] || at?.[2] || dash?.[1] || companyFromLocationLine || '').trim();
  const tags = skillsFrom(text).slice(0, 100);
  const salary = parseSalary(text);
  const work = detectWorkStyle(text);
  const employment = detectType(text);
  const level = detectLevel(title, text);
  const industry = extractIndustry(text, company);
  const locationMatch = text.match(/(?:location|based in|office location|job location)\s*[:\-]\s*([^\n]{2,90})/i);
  const departmentMatch = text.match(/(?:department|team|business unit|function)\s*[:\-]\s*([^\n]{2,90})/i);
  const deadlineMatch = text.match(/(?:application\s+)?(?:deadline|apply by|applications close|closing date|last date to apply)\s*[:\-]?\s*([^\n]{3,80})/i);
  const postedDateMatch = text.match(/(?:date posted|posted on|published on|date published|posted)\s*[:\-]\s*([^\n]{3,80})/i);
  const postedDaysMatch = text.match(/\bposted\s+(\d{1,3})\s+days?\s+ago\b/i);
  const applicantsMatch = text.match(/\b(\d[\d,]*)\s+(?:applicants?|people applied|applications received)\b/i);
  const perks = findSectionLines(text, /^(benefits|perks|what we offer|employee benefits|compensation and benefits|what you get|our benefits)(?:\s*[:：-]\s*(.*))?$/i, 250);
  const equityMatch = text.match(/(?:equity|stock options?|esop|rsu|restricted stock)\s*[:\-]\s*([^\n]{2,120})/i);
  const requirements = findSectionLines(text, /^(requirements?|qualifications?|minimum qualifications|basic qualifications|what you(?:'|’)ll need|what you(?:'|’)ll bring|you will bring|you have|what we(?:'|’)re looking for|what we are looking for|who you are|your profile|skills and experience|required skills|technical requirements|minimum requirements|what you bring)(?:\s*[:：-]\s*(.*))?$/i, 250);
  const preferred = findSectionLines(text, /^(preferred qualifications|preferred skills|nice to have|bonus points|good to have|additional qualifications|desirable skills)(?:\s*[:：-]\s*(.*))?$/i, 250);
  const responsibilities = findSectionLines(text, /^(responsibilities|key responsibilities|key duties|duties and responsibilities|what you(?:'|’)ll do|what you will do|your responsibilities|your impact|role responsibilities|principal duties)(?:\s*[:：-]\s*(.*))?$/i, 250);
  const minimumYears = text.match(/(?:at least|minimum of|minimum|\bmin\.?\s*)?(\d+)\+?\s*years? of (?:relevant )?(?:professional )?experience/i);
  const visa = /no sponsorship|unable to sponsor|not sponsor/i.test(text) ? 'Not Sponsored'
    : /h-1b transfer|transfer only/i.test(text) ? 'Transfers Only'
    : /stem opt|opt\/cpt/i.test(text) ? 'STEM OPT Friendly'
    : /visa sponsorship available|will sponsor|sponsorship available/i.test(text) ? 'Available' : 'Not stated';
  const requiredSkills = cleanSkillLabels([...skillsFrom(requirements.join('\n')), ...extractSkillPhrases(requirements.join('\n'))]);
  const preferredSkills = cleanSkillLabels([...skillsFrom(preferred.join('\n')), ...extractSkillPhrases(preferred.join('\n'))]);
  return {
    title: title || 'Untitled role', company: company || 'Company not identified',
    applicationEmail: extractApplicationEmail(text),
    applyUrl: extractLabeledUrl(text, /\b(apply|application|submit|apply here|send your application)\b.*\b(url|link|https?:)/i),
    companyUrl: extractLabeledUrl(text, /\b(company|employer|website|official site)\b.*\b(url|link|website|site|https?:)/i),
    industry: industry.industry, industryEvidence: industry.evidence,
    location: locationMatch?.[1].trim() || 'Not stated', type: employment.value, workStyle: work.value,
    experienceLevel: level.value, visaSponsorship: visa, competitionLevel: 'Not stated',
    postedAt: postedDateMatch?.[1]?.trim(),
    postedDaysAgo: postedDaysMatch ? Number(postedDaysMatch[1]) : undefined,
    applicantsCount: applicantsMatch ? Number(applicantsMatch[1].replace(/,/g, '')) : undefined,
    salaryRange: salary.salaryRange, salaryCurrency: salary.salaryCurrency, salaryPayPeriod: salary.salaryPayPeriod,
    equity: equityMatch?.[1]?.trim() || 'N/A', deadline: deadlineMatch?.[1]?.trim(), sourceUrl: options?.sourceUrl || extractFirstHttpUrl(text), fetchMethod: options?.sourceUrl ? 'fetched_url' : options?.fileName ? 'parsed_text' : 'manual',
    tags, requiredSkills, preferredSkills, requiredEducation: extractEducationRequirements(`${requirements.join('\n')}\n${text}`).slice(0, 80),
    minimumYearsExperience: minimumYears ? Number(minimumYears[1]) : undefined,
    department: departmentMatch?.[1]?.trim() || industry.industry, description: text.slice(0, 150000), requirements, responsibilities, perks, stage: 'shortlist',
    details: [
      { label: 'Location', value: locationMatch?.[1].trim() || 'Not stated' },
      { label: 'Salary', value: salary.salaryRange },
      { label: 'Seniority', value: level.value }
    ],
    metadataEvidence: {
      industry: industry.evidence,
      company: company ? 'Stated' : 'Not stated',
      workStyle: work.evidence,
      employmentType: employment.evidence,
      seniority: level.evidence,
      salary: salary.evidence
    }
  };
}

function readMeta(html: string, key: string): string {
  const normalizedKey = key.toLowerCase();
  for (const match of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const attributes = match[1] || '';
    const values: Record<string, string> = {};
    for (const attr of attributes.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      values[String(attr[1]).toLowerCase()] = decode(attr[2] || attr[3] || attr[4] || '');
    }
    if ((values.name || values.property || values.itemprop || '').toLowerCase() !== normalizedKey) continue;
    if (values.content) return values.content;
  }
  return '';
}

function structuredSalary(node: any): { salaryRange: string; salaryCurrency?: string; salaryPayPeriod: SalaryPayPeriod } {
  const base = node.baseSalary;
  if (!base) return { salaryRange: 'N/A', salaryPayPeriod: 'Not stated' };
  const value = base.value || base;
  const minValue = value.minValue ?? value.value ?? value;
  const maxValue = value.maxValue ?? minValue;
  const currency = base.currency || value.currency;
  if (!currency || !Number.isFinite(Number(minValue))) return { salaryRange: 'N/A', salaryPayPeriod: 'Not stated' };
  const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const formatted = `${currency} ${formatter.format(Number(minValue))}${Number(maxValue) !== Number(minValue) ? ` - ${formatter.format(Number(maxValue))}` : ''}`;
  return { salaryRange: formatted, salaryCurrency: String(currency).toUpperCase(), salaryPayPeriod: normalizePayPeriod(value.unitText || base.unitText) };
}

function metaImage(html: string, keys: string[], sourceUrl?: string): string | undefined {
  for (const key of keys) {
    const value = readMeta(html, key);
    if (!value) continue;
    try {
      const url = new URL(value, sourceUrl);
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString();
    } catch { /* continue */ }
  }
  return undefined;
}

function organizationLogo(organization: any, sourceUrl?: string): string | undefined {
  const value = organization?.logo;
  const candidate = typeof value === 'string' ? value : value?.url || value?.contentUrl;
  if (typeof candidate !== 'string' || !candidate.trim()) return undefined;
  try {
    const url = new URL(candidate, sourceUrl);
    return ['https:', 'http:'].includes(url.protocol) ? url.toString() : undefined;
  } catch { return undefined; }
}

function extractMailtoFromHtml(html: string): string | undefined {
  for (const match of html.matchAll(/href\s*=\s*(["'])mailto:([^"'?]+)(?:\?[^"']*)?\1/gi)) {
    const candidate = decode(match[2]).replace(/%40/gi, '@').trim();
    const email = extractApplicationEmail(candidate);
    if (email) return email;
  }
  return undefined;
}

function companyFavicon(companyUrl?: string): string | undefined {
  if (!companyUrl) return undefined;
  try {
    const company = new URL(companyUrl);
    if (company.protocol !== 'https:' && company.protocol !== 'http:') return undefined;
    return `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(company.origin)}&sz=128`;
  } catch { return undefined; }
}


/** Merge a fetched page with pasted details. Empty/default metadata never erases a known fact. */
export function mergeParsedJobFacts(primary: Partial<Job>, enrichment: Partial<Job>): Partial<Job> {
  const merged: Partial<Job> = { ...primary, ...enrichment };
  const placeholders: Partial<Record<keyof Job, string[]>> = {
    title: ['Untitled role'], company: ['Company not identified'], location: ['Not stated'],
    type: ['Not stated'], workStyle: ['Not stated'], experienceLevel: ['Not stated'],
    visaSponsorship: ['Not stated'], industry: ['Unclassified'], salaryRange: ['N/A']
  };
  for (const key of Object.keys(placeholders) as (keyof Job)[]) {
    const candidate = enrichment[key];
    const empty = candidate === undefined || candidate === null || (typeof candidate === 'string' && (!candidate.trim() || placeholders[key]?.includes(candidate.trim())));
    if (empty && primary[key] !== undefined) (merged as Record<string, unknown>)[key] = primary[key];
  }
  const combine = (left?: string[], right?: string[], limit = 100) => [...new Map([...(right || []), ...(left || [])].map(item => [item.trim().toLowerCase(), item.trim()])).values()].filter(Boolean).slice(0, limit);
  merged.tags = combine(primary.tags, enrichment.tags, 100);
  merged.requiredSkills = cleanSkillLabels(combine(primary.requiredSkills, enrichment.requiredSkills, 250));
  merged.preferredSkills = cleanSkillLabels(combine(primary.preferredSkills, enrichment.preferredSkills, 250));
  merged.requiredEducation = combine(primary.requiredEducation, enrichment.requiredEducation, 80);
  merged.requirements = combine(primary.requirements, enrichment.requirements, 250);
  merged.responsibilities = combine(primary.responsibilities, enrichment.responsibilities, 250);
  merged.perks = combine(primary.perks, enrichment.perks, 250);
  if ((primary.description || '').length > (enrichment.description || '').length) merged.description = primary.description;
  merged.sourceUrl = enrichment.sourceUrl || primary.sourceUrl;
  merged.applyUrl = enrichment.applyUrl || primary.applyUrl;
  merged.companyUrl = enrichment.companyUrl || primary.companyUrl;
  merged.companyLogoUrl = enrichment.companyLogoUrl || primary.companyLogoUrl;
  merged.applicationEmail = enrichment.applicationEmail || primary.applicationEmail;
  merged.employerPostImageRef = primary.employerPostImageRef || enrichment.employerPostImageRef;
  merged.employerPostCaption = primary.employerPostCaption || enrichment.employerPostCaption;
  merged.metadataEvidence = { ...primary.metadataEvidence, ...enrichment.metadataEvidence };
  return merged;
}

function collectJobPostingNodes(value: unknown, output: any[] = [], depth = 0): any[] {
  if (!value || depth > 8) return output;
  if (Array.isArray(value)) {
    for (const item of value) collectJobPostingNodes(item, output, depth + 1);
    return output;
  }
  if (typeof value !== 'object') return output;
  const node = value as Record<string, unknown>;
  const type = node['@type'];
  if ((Array.isArray(type) ? type : [type]).some(item => String(item || '').toLowerCase() === 'jobposting')) output.push(node);
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    if (node[key]) collectJobPostingNodes(node[key], output, depth + 1);
  }
  return output;
}

export function isGenericPageTitle(value: string): boolean {
  return /^(?:sign[ -]?in|log[ -]?in|login|register|access denied|forbidden|page not found|not found|just a moment|attention required|careers?|jobs?|job search|search jobs|open positions|career opportunities|welcome|home)(?:\s+(?:to|with|for|at|into|your|using)\b.*|\s*[:|–—-].*)?$/i.test(value.trim());
}

function splitPageIdentity(rawTitle: string, siteName: string): { title: string; company: string } {
  const raw = decode(rawTitle).replace(/\s+/g, ' ').trim();
  const title = isGenericPageTitle(raw) ? '' : raw;
  const cleanedSite = decode(siteName).replace(/\s+/g, ' ').trim();
  const at = title.match(/^(.{3,100}?)\s+(?:at|@)\s+(.{2,90})$/i);
  if (at) return { title: at[1].trim(), company: at[2].trim() };
  const separators = title.match(/^(.{3,100}?)\s+(?:\||\u2013|\u2014| - )\s+(.{2,90})$/);
  if (separators) {
    const left = separators[1].trim();
    const right = separators[2].trim();
    if (isGenericPageTitle(left)) return { title: '', company: cleanedSite || right };
    if (isGenericPageTitle(right)) return { title: '', company: cleanedSite || left };
    if (cleanedSite && right.toLowerCase().includes(cleanedSite.toLowerCase())) return { title: left, company: cleanedSite };
    if (cleanedSite && left.toLowerCase().includes(cleanedSite.toLowerCase())) return { title: right, company: cleanedSite };
    if (/careers|jobs|work at|join/i.test(left)) return { title: right, company: left.replace(/\b(careers|jobs)\b/ig, '').trim() };
    return { title: left, company: right };
  }
  return { title, company: cleanedSite };
}

export function parseJobFromHtml(html: string, sourceUrl?: string): Partial<Job> {
  for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(match[1]);
      const candidates = collectJobPostingNodes(parsed);
      const node = candidates.find(candidate => candidate?.title || candidate?.description);
      if (!node) continue;
      const description = stripHtmlToText(node.description || '');
      const base = parseJobFromText(`${node.title || ''}\n${description}`, { sourceUrl });
      const industryValue = Array.isArray(node.industry) ? node.industry.join(', ') : String(node.industry || node.occupationalCategory || '');
      const structuredIndustry = industryValue ? classifyIndustry(industryValue) : 'Unclassified';
      const structuredPay = structuredSalary(node);
      const location = getLocationFromJsonLd(node) || base.location || 'Not stated';
      const employmentType = normalizeEmploymentType(Array.isArray(node.employmentType) ? node.employmentType.join(' ') : node.employmentType);
      const jobLocationType = String(node.jobLocationType || '').toUpperCase();
      const workStyle = jobLocationType === 'TELECOMMUTE' ? 'Remote' : base.workStyle;
      const skillsFromSchema = typeof node.skills === 'string' ? skillsFrom(node.skills) : Array.isArray(node.skills) ? unique(node.skills.map(String)) : [];
      const qualifications = node.qualifications && typeof node.qualifications === 'object' && typeof node.qualifications.description === 'string'
        ? stripHtmlToText(node.qualifications.description)
        : typeof node.qualifications === 'string' ? stripHtmlToText(node.qualifications) : '';
      const responsibilitiesSchema = typeof node.responsibilities === 'string' ? stripHtmlToText(node.responsibilities) : '';
      const requirementsFromSchema = qualifications ? qualifications.split(/[\n•;]/).map((x: string) => x.trim()).filter(Boolean) : base.requirements || [];
      const requiredSkills = unique([...(base.requiredSkills || []), ...skillsFromSchema]).slice(0, 250);
      const structuredCompanyUrl = extractCompanyUrlFromOrganization(node.hiringOrganization);
      const structuredCompanyLogo = organizationLogo(node.hiringOrganization, sourceUrl) || companyFavicon(structuredCompanyUrl);
      const deadline = typeof node.validThrough === 'string' ? node.validThrough : undefined;
      return {
        ...base,
        title: node.title || base.title,
        company: node.hiringOrganization?.name || base.company,
        companyUrl: structuredCompanyUrl,
        companyLogoUrl: structuredCompanyLogo,
        applyUrl: extractApplicationUrlFromHtml(html, sourceUrl),
        applicationEmail: base.applicationEmail || extractMailtoFromHtml(html),
        location,
        industry: structuredIndustry !== 'Unclassified' ? structuredIndustry : base.industry,
        industryEvidence: structuredIndustry !== 'Unclassified' ? 'Stated' : base.industryEvidence,
        type: employmentType !== 'Not stated' ? employmentType : base.type,
        workStyle,
        salaryRange: structuredPay.salaryRange !== 'N/A' ? structuredPay.salaryRange : base.salaryRange,
        salaryCurrency: structuredPay.salaryCurrency || base.salaryCurrency,
        salaryPayPeriod: structuredPay.salaryPayPeriod !== 'Not stated' ? structuredPay.salaryPayPeriod : base.salaryPayPeriod,
        tags: unique([...(base.tags || []), ...skillsFromSchema]).slice(0, 100),
        requiredSkills: requiredSkills.slice(0, 250),
        requiredEducation: extractEducationRequirements(`${requirementsFromSchema.join('\n')}\n${description}`),
        minimumYearsExperience: Number(node.experienceRequirements?.monthsOfExperience) > 0
          ? Math.ceil(Number(node.experienceRequirements.monthsOfExperience) / 12)
          : base.minimumYearsExperience,
        requirements: unique([...requirementsFromSchema, ...(base.requirements || [])]).slice(0, 250),
        responsibilities: responsibilitiesSchema ? unique([...responsibilitiesSchema.split(/[\n•;]/).map((x: string) => x.trim()).filter(Boolean), ...(base.responsibilities || [])]).slice(0, 250) : base.responsibilities,
        deadline,
        postedAt: typeof node.datePosted === 'string' ? node.datePosted : base.postedAt,
        applicantsCount: base.applicantsCount,
        sourceUrl,
        fetchMethod: 'fetched_url',
        metadataEvidence: {
          ...base.metadataEvidence,
          company: node.hiringOrganization?.name ? 'Stated' : base.metadataEvidence?.company,
          industry: structuredIndustry !== 'Unclassified' ? 'Stated' : base.industryEvidence,
          workStyle: jobLocationType === 'TELECOMMUTE' ? 'Stated' : base.metadataEvidence?.workStyle,
          employmentType: employmentType !== 'Not stated' ? 'Stated' : base.metadataEvidence?.employmentType,
          salary: structuredPay.salaryRange !== 'N/A' ? 'Stated' : base.metadataEvidence?.salary
        }
      };
    } catch {
      // Continue to the next JSON-LD block and then the metadata/page-text fallback.
    }
  }

  const titleMeta = readMeta(html, 'og:title') || readMeta(html, 'twitter:title') || (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const siteName = readMeta(html, 'og:site_name') || readMeta(html, 'application-name');
  const identity = splitPageIdentity(titleMeta, siteName);
  const description = readMeta(html, 'og:description') || readMeta(html, 'description') || readMeta(html, 'twitter:description');
  const pageText = stripHtmlToText(html);
  const text = [identity.title, identity.company ? `Company: ${identity.company}` : '', decode(description), pageText.slice(0, 100000)].filter(Boolean).join('\n');
  const parsed = parseJobFromText(text, { sourceUrl });
  return {
    ...parsed,
    title: parsed.title && parsed.title !== 'Untitled role' ? parsed.title : identity.title || parsed.title,
    company: parsed.company && parsed.company !== 'Company not identified' ? parsed.company : identity.company || parsed.company,
    metadataEvidence: { ...parsed.metadataEvidence, company: identity.company ? 'Stated' : parsed.metadataEvidence?.company },
    applyUrl: extractApplicationUrlFromHtml(html, sourceUrl),
    applicationEmail: parsed.applicationEmail || extractMailtoFromHtml(html),
    companyLogoUrl: metaImage(html, ['og:logo', 'twitter:image'], sourceUrl) || companyFavicon(parsed.companyUrl),
    sourceUrl,
    fetchMethod: 'fetched_url'
  };
}
