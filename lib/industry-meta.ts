import {
  JobIndustry,
  ConnectionActionStatus,
  ConnectionUtility,
  StatusAssurance
} from './types';

export interface IndustryVisualToken {
  industry: JobIndustry;
  shortLabel: string;
  hex: string;
  bgTintClass: string;
  textClass: string;
  borderClass: string;
  barGradientClass: string;
  compatBarClass: string;
  dotClass: string;
  railClass: string;
}

export const INDUSTRY_VISUALS: Record<JobIndustry, IndustryVisualToken> = {
  'AI & Models': {
    industry: 'AI & Models',
    shortLabel: 'AI & Models',
    hex: '#2563eb',
    bgTintClass: 'bg-blue-50/75',
    textClass: 'text-blue-700',
    borderClass: 'border-blue-200/80',
    barGradientClass: 'bg-gradient-to-r from-blue-600 to-indigo-600',
    compatBarClass: 'bg-gradient-to-r from-sky-500 to-blue-600',
    dotClass: 'bg-blue-600',
    railClass: 'hover:border-blue-300/80'
  },
  'Developer Tools': {
    industry: 'Developer Tools',
    shortLabel: 'Dev Tools',
    hex: '#4f46e5',
    bgTintClass: 'bg-indigo-50/75',
    textClass: 'text-indigo-700',
    borderClass: 'border-indigo-200/80',
    barGradientClass: 'bg-gradient-to-r from-indigo-600 to-violet-600',
    compatBarClass: 'bg-gradient-to-r from-slate-600 to-indigo-500',
    dotClass: 'bg-indigo-600',
    railClass: 'hover:border-indigo-300/80'
  },
  'Fintech & Payments': {
    industry: 'Fintech & Payments',
    shortLabel: 'Fintech',
    hex: '#0d9488',
    bgTintClass: 'bg-teal-50/75',
    textClass: 'text-teal-700',
    borderClass: 'border-teal-200/80',
    barGradientClass: 'bg-gradient-to-r from-teal-600 to-emerald-600',
    compatBarClass: 'bg-gradient-to-r from-cyan-500 to-teal-600',
    dotClass: 'bg-teal-600',
    railClass: 'hover:border-teal-300/80'
  },
  'Cloud & Infra': {
    industry: 'Cloud & Infra',
    shortLabel: 'Cloud & Infra',
    hex: '#0284c7',
    bgTintClass: 'bg-sky-50/75',
    textClass: 'text-sky-700',
    borderClass: 'border-sky-200/80',
    barGradientClass: 'bg-gradient-to-r from-sky-500 to-cyan-600',
    compatBarClass: 'bg-gradient-to-r from-slate-500 to-sky-500',
    dotClass: 'bg-sky-600',
    railClass: 'hover:border-sky-300/80'
  },
  'SaaS & Enterprise': {
    industry: 'SaaS & Enterprise',
    shortLabel: 'SaaS',
    hex: '#6d28d9',
    bgTintClass: 'bg-violet-50/75',
    textClass: 'text-violet-700',
    borderClass: 'border-violet-200/80',
    barGradientClass: 'bg-gradient-to-r from-violet-600 to-purple-600',
    compatBarClass: 'bg-gradient-to-r from-indigo-400 to-violet-500',
    dotClass: 'bg-violet-600',
    railClass: 'hover:border-violet-300/80'
  },
  'Robotics & Hardware': {
    industry: 'Robotics & Hardware',
    shortLabel: 'Robotics',
    hex: '#475569',
    bgTintClass: 'bg-slate-100/80',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-300/80',
    barGradientClass: 'bg-gradient-to-r from-slate-700 to-slate-900',
    compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700',
    dotClass: 'bg-slate-700',
    railClass: 'hover:border-slate-400/80'
  }
,
  'Consulting & Advisory': { industry: 'Consulting & Advisory', shortLabel: 'Consulting', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'Financial Services': { industry: 'Financial Services', shortLabel: 'Financial Svcs', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'Marketing & Growth': { industry: 'Marketing & Growth', shortLabel: 'Marketing', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'People & HR': { industry: 'People & HR', shortLabel: 'People & HR', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'Business & Operations': { industry: 'Business & Operations', shortLabel: 'Operations', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'Healthcare & Life Sciences': { industry: 'Healthcare & Life Sciences', shortLabel: 'Healthcare', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'Education': { industry: 'Education', shortLabel: 'Education', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'Real Estate & Construction': { industry: 'Real Estate & Construction', shortLabel: 'Real Estate', hex: '#a16207', bgTintClass: 'bg-amber-50/80', textClass: 'text-amber-800', borderClass: 'border-amber-200/80', barGradientClass: 'bg-gradient-to-r from-amber-600 to-orange-600', compatBarClass: 'bg-gradient-to-r from-amber-500 to-orange-600', dotClass: 'bg-amber-700', railClass: 'hover:border-amber-300/80' },
  'FMCG & Consumer Goods': { industry: 'FMCG & Consumer Goods', shortLabel: 'FMCG', hex: '#ca8a04', bgTintClass: 'bg-yellow-50/80', textClass: 'text-yellow-800', borderClass: 'border-yellow-200/80', barGradientClass: 'bg-gradient-to-r from-yellow-600 to-amber-600', compatBarClass: 'bg-gradient-to-r from-yellow-500 to-orange-500', dotClass: 'bg-yellow-700', railClass: 'hover:border-yellow-300/80' },
  'Telecom & Connectivity': { industry: 'Telecom & Connectivity', shortLabel: 'Telecom', hex: '#2563eb', bgTintClass: 'bg-blue-50/80', textClass: 'text-blue-800', borderClass: 'border-blue-200/80', barGradientClass: 'bg-gradient-to-r from-blue-600 to-cyan-600', compatBarClass: 'bg-gradient-to-r from-blue-500 to-cyan-600', dotClass: 'bg-blue-700', railClass: 'hover:border-blue-300/80' },
  'Logistics & Supply Chain': { industry: 'Logistics & Supply Chain', shortLabel: 'Logistics', hex: '#0f766e', bgTintClass: 'bg-teal-50/80', textClass: 'text-teal-800', borderClass: 'border-teal-200/80', barGradientClass: 'bg-gradient-to-r from-teal-600 to-emerald-600', compatBarClass: 'bg-gradient-to-r from-teal-500 to-cyan-600', dotClass: 'bg-teal-700', railClass: 'hover:border-teal-300/80' },
  'Retail & E-commerce': { industry: 'Retail & E-commerce', shortLabel: 'Retail / E-com', hex: '#7c3aed', bgTintClass: 'bg-violet-50/80', textClass: 'text-violet-800', borderClass: 'border-violet-200/80', barGradientClass: 'bg-gradient-to-r from-violet-600 to-fuchsia-600', compatBarClass: 'bg-gradient-to-r from-violet-500 to-purple-600', dotClass: 'bg-violet-700', railClass: 'hover:border-violet-300/80' },
  'Manufacturing': { industry: 'Manufacturing', shortLabel: 'Manufacturing', hex: '#475569', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-700 to-slate-900', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' },
  'NGO & Development': { industry: 'NGO & Development', shortLabel: 'NGO / Development', hex: '#15803d', bgTintClass: 'bg-green-50/80', textClass: 'text-green-800', borderClass: 'border-green-200/80', barGradientClass: 'bg-gradient-to-r from-green-600 to-emerald-600', compatBarClass: 'bg-gradient-to-r from-green-500 to-teal-600', dotClass: 'bg-green-700', railClass: 'hover:border-green-300/80' },
  'Media & Communications': { industry: 'Media & Communications', shortLabel: 'Media', hex: '#db2777', bgTintClass: 'bg-pink-50/80', textClass: 'text-pink-800', borderClass: 'border-pink-200/80', barGradientClass: 'bg-gradient-to-r from-pink-600 to-rose-600', compatBarClass: 'bg-gradient-to-r from-pink-500 to-fuchsia-600', dotClass: 'bg-pink-700', railClass: 'hover:border-pink-300/80' },
  'Travel & Hospitality': { industry: 'Travel & Hospitality', shortLabel: 'Travel / Hospitality', hex: '#0891b2', bgTintClass: 'bg-cyan-50/80', textClass: 'text-cyan-800', borderClass: 'border-cyan-200/80', barGradientClass: 'bg-gradient-to-r from-cyan-600 to-sky-600', compatBarClass: 'bg-gradient-to-r from-cyan-500 to-blue-600', dotClass: 'bg-cyan-700', railClass: 'hover:border-cyan-300/80' },
  'Legal & Compliance': { industry: 'Legal & Compliance', shortLabel: 'Legal', hex: '#44403c', bgTintClass: 'bg-stone-100/80', textClass: 'text-stone-800', borderClass: 'border-stone-300/80', barGradientClass: 'bg-gradient-to-r from-stone-600 to-zinc-800', compatBarClass: 'bg-gradient-to-r from-stone-500 to-slate-700', dotClass: 'bg-stone-700', railClass: 'hover:border-stone-400/80' },
  'Public Sector': { industry: 'Public Sector', shortLabel: 'Public Sector', hex: '#4f46e5', bgTintClass: 'bg-indigo-50/80', textClass: 'text-indigo-800', borderClass: 'border-indigo-200/80', barGradientClass: 'bg-gradient-to-r from-indigo-600 to-blue-700', compatBarClass: 'bg-gradient-to-r from-indigo-500 to-blue-600', dotClass: 'bg-indigo-700', railClass: 'hover:border-indigo-300/80' },
  'Unclassified': { industry: 'Unclassified', shortLabel: 'Unclassified', hex: '#64748b', bgTintClass: 'bg-slate-100/80', textClass: 'text-slate-700', borderClass: 'border-slate-300/80', barGradientClass: 'bg-gradient-to-r from-slate-600 to-slate-800', compatBarClass: 'bg-gradient-to-r from-slate-500 to-slate-700', dotClass: 'bg-slate-700', railClass: 'hover:border-slate-400/80' }
};

export function getIndustryVisual(industry?: JobIndustry): IndustryVisualToken {
  return INDUSTRY_VISUALS[industry || 'Developer Tools'] || INDUSTRY_VISUALS['Developer Tools'];
}

export const CONNECTION_UTILITIES: ConnectionUtility[] = [
  'Podcast', 'Project Proposal', 'Pitch Solution', 'Warm Referral', 'Employment Opportunity'
];

export const CONNECTION_STATUSES: ConnectionActionStatus[] = [
  'To Investigate',
  'Make Project Proposal',
  'Invite for Warm Session',
  'Warm Intro Active',
  'Connected / Engaged'
];

export const CONNECTION_STATUS_PROGRESS: Record<ConnectionActionStatus, number> = {
  'To Investigate': 20,
  'Make Project Proposal': 45,
  'Invite for Warm Session': 65,
  'Warm Intro Active': 85,
  'Connected / Engaged': 100
};

export const STATUS_ASSURANCE_META: Record<
  StatusAssurance,
  { label: string; className: string }
> = {
  unscheduled: {
    label: 'Queued',
    className: 'text-slate-500'
  },
  scheduled: {
    label: 'Scheduled',
    className: 'text-sky-700 font-semibold'
  },
  applied: {
    label: 'Applied',
    className: 'text-emerald-700 font-semibold'
  },
  interviewing: {
    label: 'Interviewing',
    className: 'text-indigo-700 font-semibold'
  },
  offer_received: {
    label: 'Offer Stage',
    className: 'text-blue-700 font-semibold'
  }
};
