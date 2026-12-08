export type JobIndustry =
  | 'AI & Models' | 'Developer Tools' | 'Fintech & Payments' | 'Cloud & Infra'
  | 'SaaS & Enterprise' | 'Robotics & Hardware' | 'Consulting & Advisory'
  | 'Financial Services' | 'Marketing & Growth' | 'People & HR'
  | 'Business & Operations' | 'Healthcare & Life Sciences' | 'Education'
  | 'Real Estate & Construction' | 'FMCG & Consumer Goods' | 'Telecom & Connectivity'
  | 'Logistics & Supply Chain' | 'Retail & E-commerce' | 'Manufacturing'
  | 'NGO & Development' | 'Media & Communications' | 'Travel & Hospitality'
  | 'Legal & Compliance' | 'Public Sector' | 'Unclassified';

export type WorkStyle = 'Remote' | 'Hybrid' | 'On-site' | 'Not stated';
export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship' | 'Temporary' | 'Not stated';
export type ExperienceLevel = 'Internship' | 'Entry-Level' | 'Mid-Level' | 'Senior' | 'Staff/Lead' | 'Not stated';
export type SalaryPayPeriod = 'Hourly' | 'Weekly' | 'Monthly' | 'Annual' | 'Not stated';
export type ScheduledAction = 'CV Update' | 'Apply' | 'Research' | 'Similar Job Search' | 'Cover Letter';

export type JobExtractionFieldStatus = 'Found' | 'Not Mentioned' | 'Needs Review' | 'Unable to Verify' | 'Inferred';
export interface JobExtractionField {
  key: string;
  label: string;
  status: JobExtractionFieldStatus;
  value?: string;
  evidence?: string;
}
export interface JobExtractionAudit {
  provider: string;
  method: 'ATS public API' | 'HTML page' | 'Image reading' | 'Pasted text' | 'Manual';
  outcome: 'Strong extraction' | 'Partial extraction' | 'Limited extraction';
  fetchedAt: string;
  fieldsFound: number;
  fieldsNotMentioned: number;
  fieldsNeedReview: number;
  fieldsUnableToVerify: number;
  fields: JobExtractionField[];
  warnings: string[];
}
export type ConnectionAction = 'Investigate' | 'Project Proposal' | 'Pitch Solution' | 'Podcast' | 'Contact Warmly';

export interface PrepChecklist {
  jdReviewed: boolean;
  dnaMatched: boolean;
  scheduleLocked: boolean;
  networkMapped: boolean;
  artifactTailored: boolean;
  submitted: boolean;
}
export type StatusAssurance = 'unscheduled' | 'scheduled' | 'applied' | 'interviewing' | 'offer_received';
export interface Job {
  id: string;
  title: string;
  company: string;
  industry: JobIndustry;
  industryEvidence?: 'Stated' | 'Inferred' | 'Unclassified';
  location: string;
  type: EmploymentType;
  workStyle: WorkStyle;
  experienceLevel: ExperienceLevel;
  visaSponsorship: 'Available' | 'Transfers Only' | 'Not Sponsored' | 'STEM OPT Friendly' | 'Not stated';
  competitionLevel: 'Low' | 'Moderate' | 'High' | 'Extreme' | 'Not stated';
  postedDaysAgo?: number;
  postedAt?: string;
  applicantsCount?: number;
  salaryRange: string;
  salaryCurrency?: string;
  salaryPayPeriod?: SalaryPayPeriod;
  requiredSkills?: string[];
  preferredSkills?: string[];
  requiredEducation?: string[];
  minimumYearsExperience?: number;
  metadataEvidence?: {
    industry?: 'Stated' | 'Inferred' | 'Unclassified';
    company?: 'Stated' | 'Inferred' | 'Not stated';
    workStyle?: 'Stated' | 'Inferred' | 'Not stated';
    employmentType?: 'Stated' | 'Inferred' | 'Not stated';
    seniority?: 'Stated' | 'Inferred' | 'Not stated';
    salary?: 'Stated' | 'Not stated';
  };
  equity: string;
  /** Direct application form URL, when the source provides one. */
  applyUrl?: string;
  /** Employer's official website or declared company profile. */
  companyUrl?: string;
  /** Employer logo/image URL, or an IndexedDB reference beginning idb://. */
  companyLogoUrl?: string;
  /** Screenshot/photo of the employer's original social post, stored in IndexedDB. */
  employerPostImageRef?: string;
  /** Caption or message accompanying the employer's job post. */
  employerPostCaption?: string;
  /** Application contact email where the employer requests email applications. */
  applicationEmail?: string;
  /** Original job listing / source URL. */
  sourceUrl?: string;
  fetchMethod?: 'curated' | 'fetched_url' | 'parsed_text' | 'manual';
  /** Field-by-field source evidence captured at ingestion; unknown values are never guessed. */
  extraction?: JobExtractionAudit;
  tags: string[];
  department: string;
  description: string;
  requirements: string[];
  responsibilities: string[];
  perks: string[];
  stage: 'shortlist' | 'applied' | 'interview' | 'offer';
  deadline?: string;
  details?: { label: string; value: string }[];
  status?: 'unassigned' | 'canvas' | 'shortlisted' | 'scheduled' | 'applied';
  statusAssurance?: StatusAssurance;
  checklist?: PrepChecklist;
  scheduledData?: {
    appointedDate: string;
    action: ScheduledAction;
    // Optional legacy fields remain readable when loading older local backups.
    targetDeadline?: string;
    strategicAngle?: string;
    preparationCommitment?: string;
    keyDeliverable?: string;
  };
}

export type ConnectionUtility = ConnectionAction | 'Warm Referral' | 'Employment Opportunity';
export type ConnectionActionStatus = 'To Investigate' | 'Make Project Proposal' | 'Invite for Warm Session' | 'Warm Intro Active' | 'Connected / Engaged';
export interface LinkedInConnection {
  id: string;
  name: string;
  role: string;
  company: string;
  industry: JobIndustry;
  linkedinUrl: string;
  utility: ConnectionUtility;
  selectedAction?: ConnectionAction;
  actionStatus: ConnectionActionStatus;
  notes: string;
  nextStepDate?: string;
  addedAt: string;
  headline?: string;
  profileUrl?: string;
  /** LinkedIn profile image URL or an IndexedDB reference beginning idb://. */
  profileImageUrl?: string;
  generatedBrief?: { action: ConnectionAction; content: string; generatedAt: string; source: string; groundingSources?: { uri: string; title: string }[]; searchQueries?: string[]; searchSuggestionsHtml?: string };
}

export type AssessmentFactorId =
  | 'responsibilities' | 'skills' | 'experience' | 'achievements' | 'education'
  | 'industry' | 'seniority' | 'transferability' | 'workEligibility' | 'careerAlignment';

export interface ProfileCustomField {
  id: string;
  label: string;
  value: string;
  category?: string;
  enabled?: boolean;
}

export type SkillProficiency = 'Learning' | 'Basic' | 'Working' | 'Advanced' | 'Expert' | 'Not rated';
export type SkillEvidenceBasis = 'CV-listed' | 'Self-confirmed' | 'Work example' | 'Project example' | 'Certification' | 'Course / training' | 'Not yet evidenced';
export type SkillPriority = 'Core' | 'Supporting' | 'Interested';
export interface ProfileSkillRecord {
  id: string;
  name: string;
  category: string;
  proficiency: SkillProficiency;
  evidenceBasis: SkillEvidenceBasis;
  priority: SkillPriority;
  yearsUsed?: number;
  lastUsed?: 'Current' | 'Within 1 year' | '1–3 years ago' | 'Over 3 years ago' | 'Never';
  wantsToUse?: boolean;
  evidenceNote?: string;
  rank?: number;
}

export type JobClarificationAnswer = 'Yes' | 'No' | 'Not sure';
export type JobClarificationCategory = 'Skill' | 'Experience' | 'Education' | 'Eligibility' | 'Compensation' | 'Work preference' | 'Other';
export interface JobSpecificClarification {
  id: string;
  jobId: string;
  key: string;
  category: JobClarificationCategory;
  label: string;
  answer: JobClarificationAnswer;
  detail?: string;
  updatedAt: string;
}

export interface CVAdditionalSection {
  heading: string;
  content: string;
  entries: string[];
}

export interface CVAttachmentRecord {
  id: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  storageRef: string;
  addedAt: string;
  parseStatus: 'Extracted' | 'Failed';
  parseNote?: string;
}

export interface CVWorkHistoryEntry {
  role: string;
  employer?: string;
  dateRange?: string;
  location?: string;
  description: string;
  achievements: string[];
  industry?: string;
}

export interface JobFitFactor {
  id: AssessmentFactorId;
  label: string;
  definition: string;
  rating: number | null;
  weight: number;
  evidenceQuality: 'Strong' | 'Moderate' | 'Limited' | 'Missing';
  explanation: string;
  supportingEvidence: string[];
  gaps: string[];
}

export interface JobEligibilityAssessment {
  status: 'Eligible' | 'Potential blocker' | 'Needs verification' | 'No explicit restriction found';
  blockers: string[];
  uncertainties: string[];
  explanation: string;
}

export interface JobFitFactorAssessment {
  overallRating: number | null;
  overallLabel: 'Exceptional fit' | 'Strong alignment' | 'Partial alignment' | 'Limited alignment' | 'Very weak alignment' | 'Not enough evidence';
  factors: JobFitFactor[];
  /** Factors with enough evidence, whether or not the user has set their weight to zero. */
  ratedFactorCount: number;
  /** Factors with evidence that remain enabled in the weighted overall rating. */
  weightedFactorCount?: number;
  totalFactors: number;
  confidence: 'High' | 'Moderate' | 'Low' | 'Insufficient';
  eligibility: JobEligibilityAssessment;
  strengths: string[];
  priorityGaps: string[];
  nextActions: string[];
  methodologyNote: string;
}

export interface UserProfileAssessment {
  fullName: string;
  targetRole: string;
  educationBackground: string[];
  yearsOfExperience: number;
  /** Basis for experience duration: explicit CV statement, dates parsed from roles, or manual entry. */
  experienceEvidence?: 'Explicit' | 'Date-derived' | 'User-entered' | 'Not stated';
  currentSeniority: 'Entry-Level' | 'Mid-Level' | 'Senior' | 'Staff/Lead' | 'Not specified';
  primarySkills: string[];
  secondarySkills: string[];
  shippedProjectsCount: number;
  notableProjects: string[];
  visaStatus: 'US Citizen / Permanent Resident' | 'STEM OPT (24-month)' | 'H-1B Holder (Transfer Needed)' | 'Requires New H-1B / Visa' | 'EU / Global Remote Citizen' | 'Not specified';
  preferredWorkType: 'Remote Only' | 'Hybrid Flexible' | 'On-site Okay' | 'Not specified';
  riskTolerance: 'High Growth Startup' | 'Balanced Mid-Market' | 'High Stability / Big Tech' | 'Not specified';
  minSalaryExpectation: number;
  weeklyPreparationHours: number;
  salaryCurrency?: string;
  salaryPayPeriod?: SalaryPayPeriod;
  workExperience?: string;
  cvSummary?: string;
  cvFileName?: string;
  portfolioUrl?: string;
  otherLinks?: string[];
  contactEmail?: string;
  contactPhone?: string;
  linkedinUrl?: string;
  profileLocation?: string;
  /** Optional self-declared nationality/citizenship for scholarship eligibility checks. Never inferred from residence. */
  nationality?: string;
  gpa?: number;
  gpaScale?: string;
  ageYears?: number;
  /** Intended study level for scholarship comparisons; never inferred from completed education. */
  intendedStudyLevel?: 'Undergraduate' | 'Masters' | 'Doctoral' | 'Not specified';
  /** Additional structured profile evidence. All entries are user-editable. */
  workHistory?: CVWorkHistoryEntry[];
  skillRecords?: ProfileSkillRecord[];
  jobClarifications?: JobSpecificClarification[];
  profilePhotoUrl?: string;
  cvRawText?: string;
  cvAttachments?: CVAttachmentRecord[];
  cvAdditionalSections?: CVAdditionalSection[];
  awards?: string[];
  publications?: string[];
  volunteering?: string[];
  training?: string[];
  interests?: string[];
  additionalInformation?: string[];
  preferredRoleFamilies?: string[];
  preferredCompanyStages?: string[];
  preferredEmploymentTypes?: string[];
  preferredWorkStyles?: string[];
  preferredTeamEnvironments?: string[];
  excludedIndustries?: string[];
  travelPreference?: 'No travel' | 'Occasional' | 'Regular' | 'Extensive' | 'Flexible' | 'Not specified';
  managementPreference?: 'Individual contributor' | 'People manager' | 'Either' | 'Not specified';
  pressurePreference?: 'Predictable' | 'Balanced' | 'Fast-paced' | 'High-pressure acceptable' | 'Not specified';
  shiftPreference?: string[];
  personalWorkPriorities?: string[];
  languageProficiency?: Array<{ language: string; level: 'Native' | 'Fluent' | 'Professional' | 'Conversational' | 'Basic' | 'Learning' | 'Not assessed'; evidence: 'Self-reported' | 'CV-listed' | 'Tested'; cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'Not assessed'; testName?: string; testScore?: string }>;
  preferredSkillCategories?: string[];
  achievements?: string[];
  certifications?: string[];
  industryExperience?: string[];
  tools?: string[];
  languages?: string[];
  preferredIndustries?: string[];
  preferredLocations?: string[];
  excludedRoleKeywords?: string[];
  workAuthorizationCountries?: string[];
  workAuthorizationDetails?: string;
  relocationPreference?: 'Open' | 'Not open' | 'Conditional' | 'Not specified';
  assessmentWeights?: Partial<Record<AssessmentFactorId, number>>;
  customFields?: ProfileCustomField[];
}

export interface ScoreBreakdown {
  score: number;
  ratingTier: 'Exceptional' | 'Strong' | 'Viable' | 'Marginal' | 'Critical Risk' | 'Not scored';
  notScored?: boolean;
  components: { name: string; weight: number; pointsScored: number; maxPoints: number; feedback: string }[];
  evidenceDetails?: { signal: string; score: number | null; basis: string; priority: 'Required' | 'Preferred' | 'Additional'; match: 'Direct' | 'Transferable' | 'No evidence'; source?: string }[];
  evidenceCoverage?: number;
  dataQuality?: number;
  verdict: string;
  keyStrengths: string[];
  riskFactors: string[];
  convictionLevel: 'Absolute' | 'High' | 'Moderate' | 'Guarded' | 'Not scored';
}
export interface WorkProgressSummary {
  completedSteps: number;
  totalSteps: number;
  percent: number;
  tierLabel: 'Untouched' | 'Calibrated' | 'Scheduled' | 'Warm Path' | 'Execution Ready';
}
export type JobDecisionLabel =
  | 'Insufficient evidence'
  | 'Validate before prioritizing'
  | 'Build capability evidence first'
  | 'High practical friction'
  | 'Priority application'
  | 'Credible stretch'
  | 'Selective opportunity';

export interface JobApplicationPathway {
  mode: 'Resolve blocker' | 'Validate evidence' | 'Bridge a stretch' | 'Prepare application';
  summary: string;
  steps: string[];
  applicationReadiness: 'Blocked' | 'Validate first' | 'Build proof' | 'Ready to prepare';
}

export interface JobAssessmentResult {
  jobId: string;
  notScored?: boolean;
  workProgress: WorkProgressSummary;
  strategicAction: 'Apply Immediately' | 'Schedule Tailored Prep' | 'Address Skill Gap First' | 'High Friction - Caution';
  calculatedAt: string;
  evidenceConfidence: 'High' | 'Moderate' | 'Low' | 'Insufficient';
  /** Percentage of the ten factors with evidence; this is evidence coverage, not a role-fit score. */
  evidenceCoverage: number;
  /** Human-readable recommendation label derived from the decision score and evidence confidence. */
  decisionLabel: JobDecisionLabel;
  decisionSummary: string;
  decisionRationale: string[];
  nextActions: string[];
  /** A role-specific action route, separate from capability fit and hiring probability. */
  applicationPathway?: JobApplicationPathway;
  /** Explainable 1–10 assessment; optional for compatibility with older backups. */
  factorAssessment?: JobFitFactorAssessment;
}


export type OpportunityKind = 'Scholarship' | 'Fellowship' | 'Grant' | 'Startup Funding' | 'Accelerator' | 'Competition' | 'Research Funding' | 'Other';
export type OpportunityStage = 'discovered' | 'shortlisted' | 'preparing' | 'submitted' | 'awarded' | 'closed';
export type OpportunityAction = 'Eligibility Review' | 'Research Provider' | 'Prepare Application' | 'Draft Essay / Proposal' | 'Request Recommendation' | 'Submit Application' | 'Follow Up';
export type FundingCoverage = 'Fully funded' | 'Tuition only' | 'Partial funding' | 'Living stipend' | 'Fixed award' | 'Equity investment' | 'In-kind support' | 'Not stated';
export interface Opportunity {
  id: string;
  title: string;
  provider: string;
  kind: OpportunityKind;
  country: string;
  deliveryMode: 'Online' | 'On-site' | 'Hybrid' | 'Not stated';
  eligibleCountries: string[];
  eligibleCountriesBasis?: 'Citizenship' | 'Residency' | 'Unclear';
  targetFields: string[];
  targetLevels: string[];
  eligibilityCriteria: string[];
  applicationRequirements: string[];
  benefits: string[];
  awardAmountMin?: number;
  awardAmountMax?: number;
  awardCurrency?: string;
  awardAmountRaw?: string;
  awardPeriod?: string;
  fundingCoverage: FundingCoverage;
  deadline?: string;
  duration?: string;
  applicationUrl?: string;
  sourceUrl?: string;
  description: string;
  stage: OpportunityStage;
  scheduledData?: { appointedDate: string; action: OpportunityAction };
  addedAt: string;
  evidence?: { provider?: 'Stated' | 'Not stated'; deadline?: 'Stated' | 'Not stated'; award?: 'Stated' | 'Not stated'; eligibility?: 'Stated' | 'Not stated'; source?: 'URL' | 'Pasted text' | 'File' | 'Manual' };
}
export interface OpportunityScoreComponent {
  name: 'Eligibility alignment' | 'Background relevance' | 'Funding coverage' | 'Deadline feasibility' | 'Application readiness';
  score: number | null;
  weight: number;
  /** Share of this component that is supported by comparable, supplied evidence. */
  evidenceCoverage: number;
  explanation: string;
  matchedEvidence: string[];
  missingEvidence: string[];
}
export interface OpportunityAssessment {
  opportunityId: string;
  score: number | null;
  confidence: 'High' | 'Moderate' | 'Low' | 'Insufficient';
  coverage: number;
  components: OpportunityScoreComponent[];
  strengths: string[];
  risks: string[];
  nextActions: string[];
  daysToDeadline: number | null;
  assessedAt: string;
}
