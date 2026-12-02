import { JobIndustry } from './types';

export interface SkillCatalogGroup {
  label: string;
  industry: JobIndustry | 'Cross-functional';
  skills: string[];
}

/** Searchable, curated starting taxonomy. Users can always add an unlisted skill. */
export const SKILL_CATALOG: SkillCatalogGroup[] = [
  { label: 'Strategy & Consulting', industry: 'Consulting & Advisory', skills: ['Strategic planning','Management consulting','Corporate strategy','Commercial strategy','Growth strategy','Market entry strategy','Operating model design','Business transformation','Due diligence','Scenario analysis','Problem structuring','Executive presentations','Value creation','Change management','Business case development','PMO'] },
  { label: 'Business Development & Partnerships', industry: 'Business & Operations', skills: ['Business development','Partnership management','Strategic partnerships','Partner sourcing','Account management','Client relationship management','Proposal development','Negotiation','Commercial operations','Pipeline analysis','Stakeholder management','Channel development','Contract coordination','Key account planning','Client onboarding'] },
  { label: 'Finance & Accounting', industry: 'Financial Services', skills: ['Financial analysis','Financial modelling','Financial modeling','Corporate finance','Financial statement analysis','Budgeting','Forecasting','Management accounting','Bookkeeping','Audit','Taxation','Cash-flow analysis','Variance analysis','Treasury','Credit analysis','Risk analysis','Internal controls','Regulatory reporting'] },
  { label: 'Investment & Asset Management', industry: 'Financial Services', skills: ['Investment research','Equity research','Fixed-income analysis','Portfolio analysis','Portfolio monitoring','Asset allocation','Valuation','Company analysis','Capital markets','Fund operations','Investment memo writing','DCF modelling','Comparable company analysis','Alternative investments','Performance attribution','Risk-adjusted returns'] },
  { label: 'Banking & Payments', industry: 'Fintech & Payments', skills: ['Retail banking','Corporate banking','Remittance operations','Trade finance','Foreign exchange operations','Payment operations','Cross-border payments','Merchant acquiring','KYC','AML / CFT','Customer due diligence','Digital banking','Regulatory compliance','Correspondent banking','Card operations','Settlement and reconciliation'] },
  { label: 'Marketing & Brand', industry: 'Marketing & Growth', skills: ['Marketing strategy','Brand management','Brand positioning','Market research','Consumer insights','Customer segmentation','Campaign planning','Integrated marketing','Product marketing','Content strategy','Copywriting','Public relations','Media planning','Social media marketing','Go-to-market strategy','Marketing analytics'] },
  { label: 'Digital Growth & Performance', industry: 'Marketing & Growth', skills: ['Digital marketing','Performance marketing','SEO','SEM','Google Ads','Meta Ads','Email marketing','Marketing automation','Conversion rate optimization','Growth experiments','Funnel analysis','Google Analytics','Attribution modelling','Landing-page optimization','Affiliate marketing','Community growth'] },
  { label: 'People, HR & Talent', industry: 'People & HR', skills: ['Human resources','Talent acquisition','Recruitment','Sourcing','Interviewing','Employer branding','HR operations','HR analytics','People analytics','Learning and development','Training design','Performance management','Compensation and benefits','Employee relations','Workforce planning','Organizational design','Employee experience','Onboarding'] },
  { label: 'Operations & Process', industry: 'Business & Operations', skills: ['Operations management','Process improvement','Process mapping','SOP development','Workflow design','Quality assurance','Service delivery','Vendor management','Procurement','Supply chain management','Inventory planning','Operational reporting','Business continuity','Resource planning','Lean operations','Root-cause analysis'] },
  { label: 'Project & Programme Delivery', industry: 'Business & Operations', skills: ['Project management','Program management','Project coordination','Agile','Scrum','Sprint planning','Risk registers','Project budgeting','Project reporting','Requirements gathering','Roadmapping','Cross-functional coordination','Change control','Resource scheduling','Delivery management'] },
  { label: 'Data, Research & Analytics', industry: 'SaaS & Enterprise', skills: ['Data analysis','Business intelligence','Market intelligence','Quantitative research','Qualitative research','Survey design','Statistical analysis','Data visualization','Dashboard development','Excel','Advanced Excel','Power BI','Tableau','SQL','Python','Google Sheets','Data cleaning','Data storytelling'] },
  { label: 'Technology & Software', industry: 'Developer Tools', skills: ['HTML','CSS','JavaScript','TypeScript','Python','Java','React','Next.js','Node.js','REST APIs','Git','GitHub','PostgreSQL','MySQL','MongoDB','Cloud fundamentals','Software testing','Technical documentation','UI implementation'] },
  { label: 'AI & Automation', industry: 'AI & Models', skills: ['Generative AI workflows','Prompt engineering','AI evaluation','Model response evaluation','Data annotation','Human feedback','LLM quality assurance','AI-assisted research','Workflow automation','No-code automation','Agent workflow design','Retrieval-augmented generation','AI policy review','AI adoption training','Automation opportunity analysis'] },
  { label: 'Product & UX', industry: 'SaaS & Enterprise', skills: ['Product management','Product discovery','User research','UX research','Usability testing','Wireframing','Prototyping','Product analytics','Feature prioritization','Product requirements','User journey mapping','Service design','Information architecture','Design QA','Product strategy'] },
  { label: 'Real Estate & Construction', industry: 'Real Estate & Construction', skills: ['Real estate research','Property market analysis','Feasibility analysis','Property valuation','Development appraisal','Land research','Asset management','Leasing analysis','Property operations','Construction project coordination','Investment memorandum','Comparable transactions','Site assessment','Development budgeting','Due diligence'] },
  { label: 'Education & Training', industry: 'Education', skills: ['Instructional design','Curriculum development','Lesson planning','Facilitation','Teaching','Assessment design','Learning management systems','Training delivery','Learning evaluation','Academic research','Student mentoring','Rubric design','Educational content','Workshop design'] },
  { label: 'Customer & Service', industry: 'SaaS & Enterprise', skills: ['Customer success','Customer support','Customer onboarding','Service operations','Ticket triage','Issue resolution','Customer retention','Customer health monitoring','Knowledge-base writing','Escalation management','Customer feedback analysis','Service quality monitoring'] },
  { label: 'Legal, Risk & Compliance', industry: 'Legal & Compliance', skills: ['Compliance monitoring','Regulatory research','Policy analysis','Contract review','Risk assessment','Operational risk','Internal audit','AML / CFT','KYC','Data privacy','Governance','Control testing','Legal research','Documentation control'] },
  { label: 'Supply Chain & Logistics', industry: 'Logistics & Supply Chain', skills: ['Supply chain analysis','Logistics coordination','Procurement','Vendor selection','Demand planning','Inventory management','Warehouse operations','Import-export documentation','Freight coordination','Supplier relationship management','Order fulfilment','Distribution planning'] },
  { label: 'Communication & General', industry: 'Cross-functional', skills: ['Business writing','Report writing','Presentation skills','Public speaking','Negotiation','Facilitation','Written communication','Verbal communication','Critical thinking','Problem solving','Decision making','Time management','Research synthesis','Documentation','Team leadership','Conflict resolution'] }
];

export const INDUSTRY_OPTIONS: JobIndustry[] = [
  'AI & Models','Developer Tools','Fintech & Payments','Cloud & Infra','SaaS & Enterprise','Robotics & Hardware',
  'Consulting & Advisory','Financial Services','Marketing & Growth','People & HR','Business & Operations',
  'Healthcare & Life Sciences','Education','Real Estate & Construction','FMCG & Consumer Goods','Telecom & Connectivity',
  'Logistics & Supply Chain','Retail & E-commerce','Manufacturing','NGO & Development','Media & Communications',
  'Travel & Hospitality','Legal & Compliance','Public Sector'
];

export const ROLE_FAMILY_OPTIONS = [
  'Strategy & management consulting','Business development & partnerships','Business analysis','Financial analysis','Investment & asset management',
  'Commercial advisory','Marketing & brand','Digital growth','People & HR','Talent acquisition','Learning & development','Operations & transformation',
  'Project / programme management','Research & insights','Data & business intelligence','AI operations & evaluation','Product management','Customer success',
  'Real estate & investment','Risk & compliance','Education & training','Entrepreneurship / venture building'
];

export const PREFERENCE_OPTIONS = {
  companyStages: ['Early-stage startup','Growth-stage startup','Established mid-market','Large enterprise','Multinational','Public sector','NGO / development organisation'],
  employmentTypes: ['Full-time','Part-time','Contract','Internship','Consulting / project-based','Freelance'],
  workStyles: ['Remote','Hybrid','On-site'],
  teamEnvironments: ['Independent ownership','Small cross-functional team','Structured department','Client-facing team','Research-led team','People-management role'],
  priorities: ['Quick hiring / immediate start','Reliable base salary','Learning and development','Compensation growth','Career stability','Autonomy','Meaningful impact','Leadership opportunities','International exposure','Work-life boundaries','Creative problem-solving','Intellectual variety','Clear progression','Ownership of outcomes'],
  shifts: ['Standard business hours','Flexible hours','Evening shift','Night shift','Rotational shift','Weekend availability']
};
