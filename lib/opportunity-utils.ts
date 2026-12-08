import type { Opportunity, OpportunityAction, OpportunityKind, OpportunityStage, FundingCoverage } from './types';

const KINDS: OpportunityKind[] = ['Scholarship', 'Fellowship', 'Grant', 'Startup Funding', 'Accelerator', 'Competition', 'Research Funding', 'Other'];
const STAGES: OpportunityStage[] = ['discovered', 'shortlisted', 'preparing', 'submitted', 'awarded', 'closed'];
const ACTIONS: OpportunityAction[] = ['Eligibility Review', 'Research Provider', 'Prepare Application', 'Draft Essay / Proposal', 'Request Recommendation', 'Submit Application', 'Follow Up'];
const COVERAGE: FundingCoverage[] = ['Fully funded', 'Tuition only', 'Partial funding', 'Living stipend', 'Fixed award', 'Equity investment', 'In-kind support', 'Not stated'];
const DELIVERY = ['Online', 'On-site', 'Hybrid', 'Not stated'] as const;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function string(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}
function stringList(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean))].slice(0, 50) : [];
}
function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function safeUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}
function nonNegativeNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** Defensive migration boundary for locally stored or imported opportunity data. */
export function normalizeOpportunityRecord(value: unknown): Opportunity | null {
  const item = record(value);
  if (!item) return null;
  const id = string(item.id);
  const title = string(item.title);
  if (!id || !title) return null;

  const amountMin = nonNegativeNumber(item.awardAmountMin);
  const rawMax = nonNegativeNumber(item.awardAmountMax);
  const amountMax = rawMax !== undefined && amountMin !== undefined && rawMax < amountMin ? undefined : rawMax;
  const scheduled = record(item.scheduledData);
  const scheduledAction = scheduled && ACTIONS.includes(scheduled.action as OpportunityAction) ? scheduled.action as OpportunityAction : null;
  const scheduledData = scheduled && validDate(scheduled.appointedDate) && scheduledAction
    ? { appointedDate: scheduled.appointedDate, action: scheduledAction }
    : undefined;
  const evidence = record(item.evidence);
  const evidenceSource = evidence && ['URL', 'Pasted text', 'File', 'Manual'].includes(String(evidence.source))
    ? evidence.source as 'URL' | 'Pasted text' | 'File' | 'Manual'
    : undefined;

  return {
    id: id.slice(0, 160),
    title: title.slice(0, 240),
    provider: string(item.provider, 'Provider not identified').slice(0, 180) || 'Provider not identified',
    employmentType: string(item.employmentType).slice(0, 100) || undefined,
    experienceRequirement: string(item.experienceRequirement).slice(0, 240) || undefined,
    salaryRange: string(item.salaryRange).slice(0, 160) || undefined,
    kind: KINDS.includes(item.kind as OpportunityKind) ? item.kind as OpportunityKind : 'Other',
    country: string(item.country, 'Not stated').slice(0, 120) || 'Not stated',
    deliveryMode: DELIVERY.includes(item.deliveryMode as typeof DELIVERY[number]) ? item.deliveryMode as Opportunity['deliveryMode'] : 'Not stated',
    eligibleCountries: stringList(item.eligibleCountries),
    eligibleCountriesBasis: ['Citizenship', 'Residency', 'Unclear'].includes(String(item.eligibleCountriesBasis)) ? item.eligibleCountriesBasis as Opportunity['eligibleCountriesBasis'] : 'Unclear',
    targetFields: stringList(item.targetFields),
    targetLevels: stringList(item.targetLevels),
    eligibilityCriteria: stringList(item.eligibilityCriteria),
    applicationRequirements: stringList(item.applicationRequirements),
    benefits: stringList(item.benefits),
    awardAmountMin: amountMin,
    awardAmountMax: amountMax,
    awardCurrency: string(item.awardCurrency).slice(0, 12) || undefined,
    awardAmountRaw: string(item.awardAmountRaw).slice(0, 100) || undefined,
    awardPeriod: string(item.awardPeriod).slice(0, 40) || undefined,
    fundingCoverage: COVERAGE.includes(item.fundingCoverage as FundingCoverage) ? item.fundingCoverage as FundingCoverage : 'Not stated',
    deadline: validDate(item.deadline) ? item.deadline : undefined,
    duration: string(item.duration).slice(0, 120) || undefined,
    applicationUrl: safeUrl(item.applicationUrl),
    sourceUrl: safeUrl(item.sourceUrl),
    description: string(item.description).slice(0, 12_000),
    stage: STAGES.includes(item.stage as OpportunityStage) ? item.stage as OpportunityStage : 'discovered',
    scheduledData,
    addedAt: validDate(item.addedAt) ? item.addedAt : new Date().toISOString().slice(0, 10),
    evidence: evidence ? {
      provider: evidence.provider === 'Stated' || evidence.provider === 'Not stated' ? evidence.provider : undefined,
      deadline: evidence.deadline === 'Stated' || evidence.deadline === 'Not stated' ? evidence.deadline : undefined,
      award: evidence.award === 'Stated' || evidence.award === 'Not stated' ? evidence.award : undefined,
      eligibility: evidence.eligibility === 'Stated' || evidence.eligibility === 'Not stated' ? evidence.eligibility : undefined,
      source: evidenceSource
    } : undefined
  };
}

export function normalizeOpportunityList(value: unknown): Opportunity[] {
  if (!Array.isArray(value)) return [];
  return value.map(normalizeOpportunityRecord).filter((item): item is Opportunity => Boolean(item));
}
