import { UserProfileAssessment } from './types';

const KNOWN_SKILLS = [
  'Excel','Advanced Excel','PowerPoint','Word','Power BI','Tableau','SQL','Python','JavaScript','TypeScript','React','Next.js','Node.js','Java','C#','PostgreSQL','MySQL','Base44','Qoder','v0','Emergent','GitHub','Canva','Figma','Google Workspace','Notion','Miro','Jira','Trello','Slack','Zapier','Make','n8n','Prompt Engineering','AI Evaluation','RLHF','Data Annotation','Quality Assurance','User Experience','UI/UX Design','HTML','CSS','Git','GitHub','REST API','API Integration','Automation','Process Optimization','KPI Development','Regulatory Research','Feasibility Testing','Event Management','Logistics Coordination','Curriculum Development','Talent Development','Organizational Development','Marketing','Digital Marketing','Market Research','Brand Management','Business Development','Financial Analysis','Financial Modeling','Accounting','Audit','Investment Analysis','Human Resources','Recruitment','Talent Acquisition','HR Analytics','Compensation & Benefits','Learning & Development','Project Management','Program Management','Agile','Scrum','CRM','Salesforce','HubSpot','SEO','Google Analytics','Operations','Strategy','Strategic Planning','Business Analysis','Process Improvement','Supply Chain','Procurement','Negotiation','Stakeholder Management','Client Relationship Management','Customer Service','Presentation Skills','Report Writing','Communication','Data Analysis','Data Visualization','Research','Partnership Management','Product Management','Risk Management','Compliance','Portfolio Management','Financial Reporting','Budgeting','Business Planning','Market Mapping','Power BI','Microsoft Office','Critical Thinking','Financial Statement Analysis','Corporate Finance','Valuation','Due Diligence','Investment Research','Portfolio Analysis','Market Sizing','Competitive Analysis','Pricing Strategy','Customer Segmentation','Go-to-Market Strategy','Growth Strategy','Commercial Strategy','Workforce Planning','Organizational Design','Employee Experience','Process Mapping','Real Estate Research','Feasibility Analysis','Property Valuation','Risk Analysis'
];

const SECTION_GROUPS: Record<string, string[]> = {
  education: ['education','academic background','qualifications','academic qualifications','education and training','academic history','academics','educational background'],
  experience: ['experience','work experience','employment history','professional experience','career history','work history','relevant experience','professional experience and achievements','employment','career overview','internships','internship experience','professional and internship experience','career experience','entrepreneurial leadership','leadership experience','entrepreneurial experience','founder experience','founding experience','professional and entrepreneurial experience'],
  skills: ['skills','core competencies','core competencies and languages','core competencies & languages','technical skills','key skills','areas of expertise','competencies','skills and tools','key competencies','technical competencies','core skills','competency profile','skills profile','technical expertise','functional expertise','tools and technologies','tools and systems'],
  projects: ['projects','selected projects','key projects','portfolio','project experience','academic projects','selected work','key assignments'],
  summary: ['summary','profile','professional summary','career summary','objective','about me','professional profile','career objective','profile summary','executive summary'],
  achievements: ['achievements','selected achievements','key achievements','nominated achievements','notable achievements','accomplishments','selected accomplishments','career highlights and achievements'],
  certifications: ['certifications','certificates','professional certifications','licenses and certifications','licenses'],
  languages: ['languages','language skills','languages spoken'],
  awards: ['awards','honors','honours','recognition','awards and honours'],
  publications: ['publications','published work','papers','research publications'],
  volunteering: ['volunteering','volunteer experience','community involvement','community service'],
  training: ['training','courses','professional development','workshops','learning and development'],
  interests: ['interests','areas of interest','hobbies'],
  additionalInformation: ['additional information','additional details','other information','references','personal details']
};
const ALL_HEADINGS = new Set(Object.values(SECTION_GROUPS).flat().map(value => value.toLowerCase()));
function isKnownHeadingLine(line: string): boolean {
  const normalized = normalizeHeading(line);
  const withoutInline = normalized.replace(/\s*[:：].*$/, '').trim();
  return ALL_HEADINGS.has(normalized) || ALL_HEADINGS.has(withoutInline) || OTHER_HEADINGS.test(normalized) || OTHER_HEADINGS.test(withoutInline);
}
const OTHER_HEADINGS = /^(references|awards|honou?rs|interests|publications|volunteering|volunteer experience|courses|training|activities|additional information|professional development|workshops|community involvement|extracurricular activities|leadership|memberships|affiliations|patents|projects and research|key contributions|career highlights|personal details)$/i;

function normalizeHeading(line: string): string {
  return line.replace(/^#+\s*/, '').replace(/[：:]\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function isPotentialSectionHeading(line: string): boolean {
  const value = line.trim();
  if (!value || value.length > 70 || value.length < 3 || /[.!?]$/.test(value)) return false;
  if (isKnownHeadingLine(value)) return true;
  // All-caps display headings are common in CVs. Do not treat ordinary Title Case
  // category labels ending in a colon as section boundaries: they often contain
  // skill clusters such as 'Business Strategy: Market Research, Partnerships'.
  return /^[A-Z0-9][A-Z0-9 &/(),.'’\-]{2,69}$/.test(value);
}

/** Extracts every occurrence of a recognised section, not just the first heading. */
function extractSection(text: string, group: keyof typeof SECTION_GROUPS, maxLength = 20000): string {
  const lines = text.replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean);
  const headingList = SECTION_GROUPS[group];
  const starts: Array<{ index: number; inline: string }> = [];
  lines.forEach((line, index) => {
    const matchedHeading = headingList.find(heading => {
      const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`^${escaped}(?:\\s*[:：]\\s*.*)?$`, 'i').test(line);
    });
    if (!matchedHeading) return;
    const escaped = matchedHeading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const inlineMatch = line.match(new RegExp(`^${escaped}\\s*[:：]\\s*(.*)$`, 'i'));
    // Plain section headings carry no content. Only retain text after an explicit inline colon.
    const inline = inlineMatch?.[1]?.trim() || '';
    starts.push({ index, inline });
  });
  if (!starts.length) return '';
  const blocks: string[] = [];
  for (const start of starts) {
    const output: string[] = start.inline ? [start.inline] : [];
    for (let index = start.index + 1; index < lines.length; index += 1) {
      // A new recognised or probable heading ends this section. This prevents an
      // unknown CV heading from being absorbed into the preceding section.
      if (isPotentialSectionHeading(lines[index])) break;
      output.push(lines[index]);
      if (output.join('\n').length >= maxLength) break;
    }
    const block = output.join('\n').trim();
    if (block && !blocks.some(existing => existing.toLowerCase() === block.toLowerCase())) blocks.push(block);
    if (blocks.join('\n\n').length >= maxLength) break;
  }
  return blocks.join('\n\n').slice(0, maxLength).trim();
}

function splitSkillItems(value: string): string[] {
  const output: string[] = [];
  let current = '';
  let depth = 0;
  for (const character of value) {
    if (character === '(' || character === '[') depth += 1;
    if (character === ')' || character === ']') depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,;|•]/.test(character)) {
      if (current.trim()) output.push(current.trim());
      current = '';
    } else {
      current += character;
    }
  }
  if (current.trim()) output.push(current.trim());
  return output;
}

function parseSkillEntries(section: string): string[] {
  if (!section) return [];
  const lines = section.split(/\r?\n/).map(cleanBullet).filter(Boolean);
  const hasCategoryLabels = lines.some(line => /^[^:：]{2,100}[:：]\s*\S/.test(line));
  let values: string[];
  if (hasCategoryLabels) {
    // In a competency matrix, the line break is often only visual wrapping.
    // Start a new cluster at each 'Category: ...' label, then join its wrapped
    // continuation lines before splitting the actual comma/semicolon list.
    const clusters: string[] = [];
    let active = '';
    for (const line of lines) {
      let content = line.replace(/^(?:technical|functional|soft|hard|core|key|professional)?\s*skills?\s*[:：-]\s*/i, '');
      const category = content.match(/^[^:：]{2,100}[:：]\s*(.*)$/);
      if (category) {
        if (active) clusters.push(active);
        active = category[1].trim();
      } else if (!/^[^:：]{2,100}[:：]$/.test(content)) {
        active = [active, content].filter(Boolean).join(' ');
      }
    }
    if (active) clusters.push(active);
    values = clusters.flatMap(splitSkillItems);
  } else {
    values = lines.flatMap(line => splitSkillItems(line
      .replace(/^(?:technical|functional|soft|hard|core|key|professional)?\s*skills?\s*[:：-]\s*/i, '')));
  }
  const cleaned = values.map(value => value.trim().replace(/^[-*•▪◦]+\s*/, '').replace(/\s+/g, ' ').replace(/^microsoft office tools?$/i, 'Microsoft Office'))
    .filter(value => value.length >= 2 && value.length <= 140 && !/[.!?]$/.test(value) && !/^skills?$/i.test(value));
  return [...new Map(cleaned.map(value => [value.toLowerCase(), value])).values()].slice(0, 300);
}

function extractInlineLanguageText(text: string): string {
  const matches = [...text.matchAll(/^\s*(?:languages?|language proficiency)\s*[:：-]\s*(.+)$/gim)];
  return matches.map(match => match[1].trim()).filter(Boolean).join('\n');
}

function parseLanguageEntries(section: string): Array<{ language: string; level: 'Native' | 'Fluent' | 'Professional' | 'Conversational' | 'Basic' | 'Learning' | 'Not assessed'; evidence: 'CV-listed'; cefrLevel?: 'A1'|'A2'|'B1'|'B2'|'C1'|'C2'|'Not assessed' }> {
  const items = section.split(/\r?\n|[;,|]/).map(cleanBullet).filter(Boolean);
  const output: Array<{ language: string; level: 'Native' | 'Fluent' | 'Professional' | 'Conversational' | 'Basic' | 'Learning' | 'Not assessed'; evidence: 'CV-listed'; cefrLevel?: 'A1'|'A2'|'B1'|'B2'|'C1'|'C2'|'Not assessed' }> = [];
  for (const item of items) {
    const match = item.match(/^(.+?)\s*(?:\(([^)]+)\)|[:：–—-]\s*(.+))$/);
    const language = (match?.[1] || item).trim().replace(/\s+/g, ' ');
    if (language.length < 2 || language.length > 40) continue;
    const levelText = (match?.[2] || match?.[3] || '').toLowerCase();
    const cefrMatch = levelText.match(/\b([abc][12])\b/i)?.[1]?.toUpperCase() as 'A1'|'A2'|'B1'|'B2'|'C1'|'C2'|undefined;
    const level = /native|mother tongue/.test(levelText) ? 'Native' : /fluent|bilingual/.test(levelText) ? 'Fluent' : /professional|business|advanced|\bc1\b|\bc2\b/.test(levelText) ? 'Professional' : /conversational|intermediate|\bb1\b|\bb2\b/.test(levelText) ? 'Conversational' : /basic|elementary|\ba1\b|\ba2\b/.test(levelText) ? 'Basic' : /learning|beginner/.test(levelText) ? 'Learning' : 'Not assessed';
    if (!output.some(value => value.language.toLowerCase() === language.toLowerCase())) output.push({ language, level, evidence: 'CV-listed', ...(cefrMatch ? { cefrLevel: cefrMatch } : {}) });
  }
  return output.slice(0, 50);
}

function cleanBullet(line: string): string {
  return line.replace(/^\s*(?:[-*•▪◦]|\d+[.)])\s*/, '').replace(/\s{2,}/g, ' ').trim();
}

function sectionEntries(section: string, limit = 50): string[] {
  return section.split(/\r?\n/).map(cleanBullet).filter(line => line.length > 2).slice(0, limit);
}

function parseEducationEntries(section: string): string[] {
  const lines = section.split(/\r?\n/).map(cleanBullet).filter(line => line.length > 2);
  const used = new Set<number>();
  const grouped: string[] = [];
  const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  const dateToken = `(?:(?:(?:${month})\\.?\\s+)?(?:19|20)\\d{2}|Present|Current|Now)`;
  const dateRange = new RegExp(`${dateToken}\\s*(?:-|–|—|to|through)\\s*${dateToken}`, 'i');
  lines.forEach((line, index) => {
    if (!dateRange.test(line) || used.has(index)) return;
    const parts: string[] = [];
    if (index > 0 && !used.has(index - 1)) { parts.push(lines[index - 1]); used.add(index - 1); }
    parts.push(line); used.add(index);
    if (index + 1 < lines.length && !used.has(index + 1)) { parts.push(lines[index + 1]); used.add(index + 1); }
    grouped.push(parts.join(' | '));
  });
  lines.forEach((line, index) => { if (!used.has(index)) grouped.push(line); });
  return [...new Map(grouped.map(value => [value.toLowerCase(), value])).values()].slice(0, 150);
}

function findSkills(text: string): string[] {
  // Scan the whole CV rather than only a dedicated skills heading: responsibilities
  // and project outcomes often contain stronger capability evidence than a keyword list.
  const normalized = text.toLowerCase();
  return [...new Set(KNOWN_SKILLS.filter(skill => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(normalized);
  }))].slice(0, 250);
}

function extractUnclassifiedSections(text: string): Array<{ heading: string; content: string; entries: string[] }> {
  const lines = text.replace(/\r/g, '').split('\n').map(line => line.trim());
  const known = ALL_HEADINGS;
  const headingLine = (line: string) => {
    if (!line || line.length > 58 || line.length < 3 || /[.!?]$/.test(line)) return false;
    const clean = normalizeHeading(line);
    if (known.has(clean) || OTHER_HEADINGS.test(clean) || isKnownHeadingLine(line)) return false;
    return /^[A-Z0-9][A-Z0-9 &/(),.'’-]{2,57}$/.test(line) || /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,4}:$/.test(line);
  };
  const results: Array<{heading:string;content:string;entries:string[]}> = [];
  for (let index=0; index<lines.length; index+=1) {
    const line = lines[index];
    if (index < 5 && /^[A-Z][A-Z .'-]+$/.test(line) && line.trim().split(/\s+/).length >= 2 && line.trim().split(/\s+/).length <= 5) continue;
    if (!headingLine(line)) continue;
    const content: string[] = [];
    for (let next=index+1; next<lines.length; next+=1) {
      if (headingLine(lines[next]) || isKnownHeadingLine(lines[next])) break;
      if (lines[next]) content.push(lines[next]);
      if (content.join('\n').length > 30000) break;
    }
    const value = content.join('\n').trim();
    if (value.length >= 12) results.push({ heading: line.replace(/:$/, '').trim(), content: value, entries: sectionEntries(value, 100) });
    if (results.length >= 100) break;
  }
  return results;
}

function inferSeniority(years: number): UserProfileAssessment['currentSeniority'] {
  if (years >= 8) return 'Staff/Lead';
  if (years >= 5) return 'Senior';
  if (years >= 2) return 'Mid-Level';
  if (years > 0) return 'Entry-Level';
  return 'Not specified';
}

function extractName(lines: string[]): string {
  const rejected = /^(resume|curriculum vitae|cv|profile|professional summary|objective|contact|education|experience|skills)$/i;
  for (const line of lines.slice(0, 7)) {
    const candidate = line.replace(/[|•].*$/, '').trim();
    if (candidate.length < 4 || candidate.length > 55 || rejected.test(candidate)) continue;
    if (/@|https?:\/\/|\+?\d[\d ()-]{6,}/.test(candidate)) continue;
    if (/^[A-Za-z][A-Za-z .'-]+$/.test(candidate) && candidate.split(/\s+/).length >= 2) return candidate;
  }
  return '';
}

function countExplicitExperience(text: string): number | null {
  const patterns = [
    /(\d+(?:\.\d+)?)\s*\+?\s*years?\s+(?:of\s+)?(?:relevant\s+|professional\s+)?experience/i,
    /(?:experience|professional experience)\s*[:\-]\s*(\d+(?:\.\d+)?)\s*\+?\s*years?/i
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return Math.max(0, Math.min(50, Number(match[1])));
  }
  return null;
}

const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8,
  sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
};
function dateTokenToMonth(token: string): number | null {
  const clean = token.trim().toLowerCase().replace(/[.,]/g, '');
  const monthYear = clean.match(/^([a-z]+)\s+(19\d{2}|20\d{2})$/);
  if (monthYear && MONTHS[monthYear[1]] !== undefined) return Number(monthYear[2]) * 12 + MONTHS[monthYear[1]];
  const yearOnly = clean.match(/^(19\d{2}|20\d{2})$/);
  if (yearOnly) return Number(yearOnly[1]) * 12;
  if (/^(present|current|now)$/i.test(clean)) {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }
  return null;
}

/** Derives non-overlapping calendar tenure only from explicit date ranges inside the experience section. */
function deriveExperienceYears(experience: string): number | null {
  if (!experience) return null;
  const monthNames = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  const date = `(?:${monthNames}\\.?\\s+)?(?:19|20)\\d{2}`;
  const pattern = new RegExp(`\\b(${date})\\s*(?:-|–|—|to|through)\\s*((?:${date})|Present|Current|Now)\\b`, 'gi');
  const ranges: Array<[number, number]> = [];
  for (const match of experience.matchAll(pattern)) {
    const start = dateTokenToMonth(match[1]);
    const end = dateTokenToMonth(match[2]);
    if (start === null || end === null || end < start) continue;
    const endToken = match[2].trim();
    const inclusiveEndMonth = /^[a-z]/i.test(endToken) || /^(present|current|now)$/i.test(endToken) ? 1 : 0;
    ranges.push([start, Math.max(start + 1, end + inclusiveEndMonth)]);
  }
  if (!ranges.length) return null;
  ranges.sort((a, b) => a[0] - b[0]);
  let totalMonths = 0;
  let [start, end] = ranges[0];
  for (const [nextStart, nextEnd] of ranges.slice(1)) {
    if (nextStart <= end) end = Math.max(end, nextEnd);
    else { totalMonths += end - start; start = nextStart; end = nextEnd; }
  }
  totalMonths += end - start;
  if (totalMonths <= 0) return null;
  return Math.min(50, Math.round((totalMonths / 12) * 10) / 10);
}

function inferLocation(lines: string[]): string {
  const knownPlace = /\b(Dhaka|Chattogram|Chittagong|Sylhet|Khulna|Rajshahi|Barishal|Rangpur|Mymensingh|Bangladesh|London|New York|Singapore|Dubai|Toronto|Kuala Lumpur)\b/i;
  for (const line of lines.slice(0, 12)) {
    if (/@|https?:\/\/|\+?\d[\d ()-]{6,}/.test(line)) continue;
    const match = line.match(knownPlace);
    if (match) return line.slice(0, 100);
  }
  return '';
}

function parseWorkHistoryEntries(experience: string): NonNullable<UserProfileAssessment['workHistory']> {
  if (!experience.trim()) return [];
  const lines = experience.replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean);
  const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
  const dateRange = new RegExp(`(?:${month}\\.?\\s+)?(?:19|20)\\d{2}\\s*(?:-|–|—|to|through)\\s*(?:(?:${month}\\.?\\s+)?(?:19|20)\\d{2}|Present|Current|Now)`, 'i');
  const isBullet = (line: string) => /^\s*(?:[-*•▪◦]|\d+[.)])\s*/.test(line);
  const isLikelyDescription = (line: string) => {
    const clean = cleanBullet(line);
    return clean.length > 145 || /[.!?]$/.test(clean) || /^(responsible for|worked on|duties include|key responsibilities|achievements include)\b/i.test(clean);
  };
  const dateIndexes = lines.map((line, index) => dateRange.test(line) ? index : -1).filter(index => index >= 0);
  const entries: NonNullable<UserProfileAssessment['workHistory']> = [];

  dateIndexes.forEach((dateIndex, entryIndex) => {
    const dateLine = lines[dateIndex];
    const match = dateLine.match(dateRange);
    if (!match) return;
    const prefix = dateLine.slice(0, match.index || 0).replace(/[|,·•\-–—]+\s*$/, '').trim();
    const priorDateIndex = entryIndex > 0 ? dateIndexes[entryIndex - 1] : -1;
    const nextDateIndex = dateIndexes[entryIndex + 1] ?? lines.length;
    const preDateLines = lines.slice(priorDateIndex + 1, dateIndex).filter(line => !isBullet(line) && !isLikelyDescription(line));
    // Most CVs place the role/employer on the line immediately before its date range.
    // Inline prefixes are preferred; otherwise use the final plausible heading before the dates.
    const titleLine = prefix || preDateLines[preDateLines.length - 1] || '';
    const titleParts = titleLine.split(/\s+[|•·]\s+|\s+@\s+|\s+at\s+|,\s+(?=[A-Z])/i).map(value => value.trim()).filter(Boolean);
    const role = (titleParts[0] || 'Role not clearly identified').replace(dateRange, '').trim();
    let employer = titleParts.length > 1 ? titleParts.slice(1).join(', ').trim() : undefined;
    let nextBlock = lines.slice(dateIndex + 1, nextDateIndex);
    // Do not let the next role title become the previous role's final bullet.
    if (entryIndex + 1 < dateIndexes.length && dateIndex + 1 < nextDateIndex) {
      const nextRoleHeader = nextBlock.filter(line => !isBullet(line) && !isLikelyDescription(line) && !isPotentialSectionHeading(line)).at(-1);
      const headerIndex = nextRoleHeader ? nextBlock.lastIndexOf(nextRoleHeader) : -1;
      if (headerIndex >= 0) nextBlock = nextBlock.slice(0, headerIndex);
    }
    // Some CV layouts place the employer / business name immediately after the
    // date line. Treat one short, non-bullet header as employer metadata rather
    // than accidentally dropping the entire achievement block that follows it.
    const postDateHeaderIndex = nextBlock.findIndex(line => !isBullet(line) && !isLikelyDescription(line));
    const postDateHeader = postDateHeaderIndex >= 0 ? nextBlock[postDateHeaderIndex] : '';
    let employerContext = '';
    if (!employer && postDateHeader && postDateHeaderIndex === 0) {
      const segments = postDateHeader.split(/\s*[|•·]\s*/).map(value => value.trim()).filter(Boolean);
      employer = segments[0] || postDateHeader;
      employerContext = segments.slice(1).join(' · ');
    }
    const descriptionLines = nextBlock.filter((line, offset) => offset !== postDateHeaderIndex && line.length > 2 && !isPotentialSectionHeading(line));
    const description = [...(employerContext ? [`Engagement: ${employerContext}`] : []), ...descriptionLines.map(cleanBullet)].join(' ').slice(0, 25000);
    const achievements = descriptionLines.map(cleanBullet).filter(line =>
      /\b(?:increased|improved|reduced|delivered|built|led|managed|launched|grew|saved|generated|achieved|automated|created|implemented|coordinated|researched|analysed|analyzed|prepared|presented)\b/i.test(line) ||
      /\b\d+(?:[.,]\d+)?\s*(?:%|percent|people|clients|users|employees|BDT|USD|৳|\$|hours|days|weeks|months)\b/i.test(line)
    ).slice(0, 100);
    if (role || description) entries.push({
      role,
      ...(employer ? { employer } : {}),
      dateRange: match[0],
      description,
      achievements
    });
  });
  return entries.slice(0, 150);
}

export interface CvParseAudit {
  fileName: string;
  fileType?: string;
  wordCount: number;
  textCharacters?: number;
  pagesDetected?: number | null;
  reviewRequired?: boolean;
  sectionsDetected: string[];
  extractedFields: Array<{ field: string; count: number; status: 'Extracted' | 'Not found' }>;
  warnings: string[];
  unclassifiedTextCharacters?: number;
  rawTextTruncated?: boolean;
  ocrUsed?: boolean;
  ocrProvider?: string;
  extractionStrength: 'Strong text extraction' | 'Partial text extraction' | 'Weak text extraction';
}

export interface CvParseResult {
  profile: Partial<UserProfileAssessment>;
  audit: CvParseAudit;
}

export function parseCvTextDetailed(text: string, fileName: string): CvParseResult {
  const cleaned = text.replace(/[\u200b-\u200f\uFEFF]/g, '').replace(/\u0000/g, ' ').replace(/\u00a0/g, ' ').trim();
  if (cleaned.length < 40) throw new Error('The file contains too little readable text. Scanned PDFs need OCR before import.');
  const lines = cleaned.replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean);
  const email = cleaned.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  const phone = cleaned.match(/(?:\+?\d[\d ()-]{7,}\d)/)?.[0];
  const linkedin = cleaned.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9%_-]+/i)?.[0];
  const education = extractSection(cleaned, 'education', 100000);
  const experience = extractSection(cleaned, 'experience', 200000);
  const projects = extractSection(cleaned, 'projects', 100000);
  const summary = extractSection(cleaned, 'summary', 8000) || lines.slice(0, 4).join(' ').slice(0, 900);
  const achievementsText = extractSection(cleaned, 'achievements', 100000);
  const certificationsText = extractSection(cleaned, 'certifications', 60000);
  const languagesText = [extractSection(cleaned, 'languages', 30000), extractInlineLanguageText(cleaned)].filter(Boolean).join('\n');
  const skillsText = extractSection(cleaned, 'skills', 100000);
  const awardsText = extractSection(cleaned, 'awards', 60000);
  const publicationsText = extractSection(cleaned, 'publications', 60000);
  const volunteeringText = extractSection(cleaned, 'volunteering', 60000);
  const trainingText = extractSection(cleaned, 'training', 60000);
  const interestsText = extractSection(cleaned, 'interests', 40000);
  const additionalText = extractSection(cleaned, 'additionalInformation', 60000);
  const unclassifiedSections = extractUnclassifiedSections(cleaned);
  const educationItems = parseEducationEntries(education);
  const projectItems = sectionEntries(projects, 150);
  const achievementItems = achievementsText.includes('|')
    ? [...new Set(achievementsText.split('|').map(item => item.replace(/\s+/g, ' ').trim()).filter(item => item.length > 2))].slice(0, 150)
    : sectionEntries(achievementsText, 150);
  const certificationItems = sectionEntries(certificationsText, 150);
  const languageProficiency = parseLanguageEntries(languagesText);
  // CVs often combine 'Core competencies & languages' in one section. Keep the
  // original text while also routing the language row to its dedicated profile field.
  const nonLanguageSkillsText = skillsText.replace(/^\s*(?:languages?|language proficiency)\s*[:：-].*$/gim, '');
  const languageItems = languageProficiency.map(item => `${item.language}${item.cefrLevel && item.cefrLevel !== 'Not assessed' ? ` (${item.cefrLevel})` : item.level !== 'Not assessed' ? ` (${item.level})` : ''}`);

  const gpaMatch = cleaned.match(/\b(?:cgpa|gpa)\s*[:：-]?\s*(\d+(?:\.\d+)?)\s*(?:\/|out of)?\s*(4(?:\.0)?|5(?:\.0)?|10(?:\.0)?|100)?/i);
  const gpa = gpaMatch ? Number(gpaMatch[1]) : undefined;
  const gpaScale = gpaMatch?.[2] ? String(Number(gpaMatch[2])) : undefined;
  const awardItems = sectionEntries(awardsText, 150);
  const publicationItems = sectionEntries(publicationsText, 150);
  const volunteeringItems = sectionEntries(volunteeringText, 150);
  const trainingItems = sectionEntries(trainingText, 150);
  const interestItems = sectionEntries(interestsText, 150);
  const additionalItems = sectionEntries(additionalText, 150);
  const recognizedSkills = findSkills(cleaned);
  const skills = [...new Map([...recognizedSkills, ...parseSkillEntries(nonLanguageSkillsText)].map(value => [value.toLowerCase(), value])).values()].slice(0, 300);
  const skillTools = skills.filter(skill => !/^UI\s*\/?\s*UX\s*&?\s*Agentic Coding Tools?\s*\(/i.test(skill) && /excel|powerpoint|power bi|tableau|sql|python|javascript|typescript|react|next\.js|node\.js|java|salesforce|hubspot|google analytics|microsoft office|google workspace|canva|figma|github|\bgit\b|base44|qoder|\bv0\b|emergent|notion|jira|trello|slack|zapier|make|n8n|html|css|airtable|postman|figjam|miro|linear|webflow|wordpress|supabase|firebase|vercel/i.test(skill));
  const portfolioUrl = cleaned.match(/https?:\/\/(?:www\.)?(?:behance\.net|dribbble\.com|github\.com|gitlab\.com|notion\.site|medium\.com|wixsite\.com|portfolio\.com)\/[A-Za-z0-9._~%/?#=-]+/i)?.[0];
  const allLinks = [...cleaned.matchAll(/https?:\/\/[^\s)<>]+/gi)].map(match => match[0].replace(/[),.;]+$/, ''));
  const otherLinks = [...new Set(allLinks.filter(link => !/linkedin\.com\/in\//i.test(link) && link !== portfolioUrl))].slice(0, 20);
  const explicitYears = countExplicitExperience(cleaned);
  const dateYears = explicitYears === null ? deriveExperienceYears(experience) : null;
  const years = explicitYears ?? dateYears ?? 0;
  const experienceEvidence: NonNullable<UserProfileAssessment['experienceEvidence']> = explicitYears !== null ? 'Explicit' : dateYears !== null ? 'Date-derived' : 'Not stated';
  const name = extractName(lines);
  const workHistory = parseWorkHistoryEntries(experience);
  const sectionsDetected = [
    ['Education', education], ['Work experience', experience], ['Skills', extractSection(cleaned, 'skills')],
    ['Projects', projects], ['Summary', extractSection(cleaned, 'summary')], ['Achievements', achievementsText],
    ['Certifications', certificationsText], ['Languages', languagesText], ['Awards', awardsText], ['Publications', publicationsText], ['Volunteering', volunteeringText], ['Training', trainingText], ['Interests', interestsText], ['Additional information', additionalText]
  ].filter(([, value]) => Boolean(value)).map(([label]) => label as string);
  const profile: Partial<UserProfileAssessment> = {
    ...(name ? { fullName: name } : {}),
    yearsOfExperience: years,
    experienceEvidence,
    currentSeniority: inferSeniority(years),
    educationBackground: educationItems,
    primarySkills: [],
    secondarySkills: skills,
    workExperience: experience,
    cvSummary: summary,
    cvFileName: fileName,
    cvRawText: cleaned.slice(0, 500000),
    ...(gpa !== undefined && Number.isFinite(gpa) ? { gpa } : {}),
    ...(gpaScale ? { gpaScale } : {}),
    ...(languageProficiency.length ? { languageProficiency } : {}),
    // Only headings that cannot be mapped to a known profile field live here.
    // Standard sections (awards, publications, training, etc.) already have
    // dedicated typed destinations and must not appear twice as 'unclassified'.
    cvAdditionalSections: unclassifiedSections,
    ...(portfolioUrl ? { portfolioUrl } : {}),
    ...(otherLinks.length ? { otherLinks } : {}),
    tools: skillTools,
    skillRecords: skills.map((name, index) => ({
      id: `cv-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${index}`,
      name,
      category: skillTools.includes(name) ? 'Tools & systems' : 'CV-recognized skill',
      proficiency: 'Not rated' as const,
      evidenceBasis: 'CV-listed' as const,
      priority: 'Supporting' as const,
      wantsToUse: false
    })),
    ...(email ? { contactEmail: email } : {}),
    ...(phone ? { contactPhone: phone } : {}),
    ...(linkedin ? { linkedinUrl: linkedin } : {}),
    ...(inferLocation(lines) ? { profileLocation: inferLocation(lines) } : {}),
    notableProjects: projectItems,
    shippedProjectsCount: projectItems.length,
    ...(workHistory.length ? { workHistory } : {}),
    ...(achievementItems.length ? { achievements: achievementItems } : {}),
    ...(certificationItems.length ? { certifications: certificationItems } : {}),
    ...(languageItems.length ? { languages: languageItems.map(item => item.replace(/\s+\((?:A1|A2|B1|B2|C1|C2|Native|Fluent|Professional|Conversational|Basic|Learning)\)$/i, '')) } : {}),
    ...(awardItems.length ? { awards: awardItems } : {}),
    ...(publicationItems.length ? { publications: publicationItems } : {}),
    ...(volunteeringItems.length ? { volunteering: volunteeringItems } : {}),
    ...(trainingItems.length ? { training: trainingItems } : {}),
    ...(interestItems.length ? { interests: interestItems } : {}),
    ...(additionalItems.length ? { additionalInformation: additionalItems } : {})
  };
  const extractedFields = [
    ['Name', name ? 1 : 0], ['Education entries', educationItems.length], ['Skills', skills.length],
    ['Work-history entries', workHistory.length], ['Experience years', years > 0 ? 1 : 0],
    ['Projects', projectItems.length], ['Achievements', achievementItems.length], ['Certifications', certificationItems.length],
    ['Languages', languageItems.length], ['GPA / CGPA', gpa !== undefined ? 1 : 0], ['Awards', awardItems.length], ['Publications', publicationItems.length], ['Volunteering', volunteeringItems.length], ['Training', trainingItems.length], ['Interests', interestItems.length], ['Additional information', additionalItems.length], ['Portfolio / web links', [portfolioUrl, ...otherLinks].filter(Boolean).length], ['Contact details', [email, phone, linkedin].filter(Boolean).length], ['Unclassified CV sections', unclassifiedSections.length], ['Full readable CV text', cleaned.length]
  ].map(([field, count]) => ({ field: field as string, count: Number(count), status: Number(count) ? 'Extracted' as const : 'Not found' as const }));
  const warnings: string[] = [];
  if (!educationItems.length) warnings.push('No education section was confidently identified. Confirm the degree and institution manually.');
  if (!experience) warnings.push('No clearly headed work-experience section was identified. Add role-by-role experience manually.');
  else if (!workHistory.length) warnings.push('Work text was found, but role boundaries or dates were not clear enough to create separate entries. Review the raw extracted text.');
  if (!skills.length) warnings.push('No skills from the built-in recognition list were detected. Add specialist or differently worded skills manually.');
  if (!achievementItems.length) warnings.push('No separate achievements section was found. Add outcomes and measurable proof where available.');
  if (cleaned.length > 0 && skills.length < 3) warnings.push('Few skills were recognized. The full source text is preserved for manual review; specialist terms may not be in the current skill catalogue.');
  if (/scanned|image only/i.test(fileName)) warnings.push('The document may contain scanned pages; visual-only text can be missed.');
  if (cleaned.length > 500000) warnings.push('The profile text preview is limited to 500,000 characters. The original uploaded file remains archived; inspect it for any content beyond the preview.');
  if (unclassifiedSections.length) warnings.push('Additional headings were preserved as unclassified sections. Review their destination before relying on them.');
  const extractionStrength: CvParseAudit['extractionStrength'] = cleaned.length > 1400 && sectionsDetected.length >= 3 ? 'Strong text extraction' : cleaned.length > 500 && sectionsDetected.length >= 1 ? 'Partial text extraction' : 'Weak text extraction';
  return { profile, audit: { fileName, wordCount: cleaned.split(/\s+/).filter(Boolean).length, textCharacters: cleaned.length, reviewRequired: true, sectionsDetected, extractedFields, warnings, unclassifiedTextCharacters: unclassifiedSections.reduce((sum,item)=>sum+item.content.length,0), rawTextTruncated: cleaned.length>500000, extractionStrength } };
}

export function parseCvText(text: string, fileName: string): Partial<UserProfileAssessment> {
  return parseCvTextDetailed(text, fileName).profile;
}
