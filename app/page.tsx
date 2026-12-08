'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'motion/react';
import {
  Job,
  JobIndustry,
  UserProfileAssessment,
  JobClarificationAnswer,
  JobClarificationCategory,
  JobAssessmentResult,
  LinkedInConnection,
  ConnectionActionStatus,
  ScheduledAction,
  WorkStyle,
  Opportunity,
  OpportunityAction
} from '@/lib/types';
import { INITIAL_JOBS, INITIAL_CONNECTIONS } from '@/lib/mock-jobs';
import {
  DEFAULT_USER_PROFILE,
  assessJob,
  applyStageTransition,
  applyScheduleUpdate,
  clearJobSchedule,
  buildConnectionsByJobMap,
  syncJobLifecycle,
  VaultBackupPayload
} from '@/lib/assessment-engine';
import { mergeParsedJobFacts, parseJobFromText } from '@/lib/job-parser';
import { getImageMimeType, prepareImageForOcr, saveBrowserImage } from '@/lib/browser-image-store';
import { mergeCvProfile } from '@/lib/profile-merge';
import { extractLinkedInProfileUrl } from '@/lib/linkedin-utils';
import { normalizeExternalUrl } from '@/lib/job-links';
import { normalizeOpportunityList, normalizeOpportunityRecord } from '@/lib/opportunity-utils';
import GlacialAmbientField from '@/components/GlacialAmbientField';
import LiveClock from '@/components/LiveClock';
import FloatingDock, { ActiveTab } from '@/components/FloatingDock';
import JobCard from '@/components/JobCard';
const JobDetailModal = dynamic(() => import('@/components/JobDetailModal'), { ssr: false, loading: () => null });
const preloadJobDetailModal = () => import('@/components/JobDetailModal');
const ScheduleModal = dynamic(() => import('@/components/ScheduleModal'), { ssr: false, loading: () => null });
const ScheduleView = dynamic(() => import('@/components/ScheduleView'), { ssr: false, loading: () => null });
const AssessmentModal = dynamic(() => import('@/components/AssessmentModal'), { ssr: false, loading: () => null });
const ImpactDashboard = dynamic(() => import('@/components/ImpactDashboard'), { ssr: false, loading: () => null });
const LinkedInNetworkView = dynamic(() => import('@/components/LinkedInNetworkView'), { ssr: false, loading: () => null });
const ProfileVaultView = dynamic(() => import('@/components/ProfileVaultView'), { ssr: false, loading: () => null });
const ArtifactsView = dynamic(() => import('@/components/ArtifactsView'), { ssr: false, loading: () => null });
const AddJobModal = dynamic(() => import('@/components/AddJobModal'), { ssr: false, loading: () => null });
const OpportunitiesView = dynamic(() => import('@/components/OpportunitiesView'), { ssr: false, loading: () => null });
const OpportunityScheduleModal = dynamic(() => import('@/components/OpportunityScheduleModal'), { ssr: false, loading: () => null });
import { Plus, CheckCircle2, ArrowRight, Sun, Moon, CalendarDays, X, Target, Scale, Columns3 } from 'lucide-react';

const STAGES: { id: Job['stage']; label: string }[] = [
  { id: 'shortlist', label: 'Shortlist' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' }
];

type JobViewMode = 'focus' | 'compare' | 'pipeline';
const JOB_VIEW_MODES: Array<{ id: JobViewMode; label: string; hint: string }> = [
  { id: 'focus', label: 'Focus', hint: 'Choose what matters next' },
  { id: 'compare', label: 'Compare', hint: 'Inspect the evidence' },
  { id: 'pipeline', label: 'Pipeline', hint: 'Move work forward' }
];

function getJobNextMove(job: Job, assessment: JobAssessmentResult) {
  switch (job.stage) {
    case 'applied':
      return { label: 'Application follow-up', text: 'Submitted. Check the employer’s stated response window and follow up only after it has passed.' };
    case 'interview':
      return { label: 'Interview preparation', text: 'Prepare 2–3 evidence-backed examples for the role’s main responsibilities; confirm the time and format from the employer’s message.' };
    case 'offer':
      return { label: 'Offer review', text: 'Review the written terms, total compensation and response deadline against your saved priorities before deciding.' };
    default:
      return {
        label: assessment.applicationPathway?.applicationReadiness || 'Review role detail',
        text: assessment.applicationPathway?.steps?.[0] || assessment.nextActions?.[0] || assessment.decisionSummary
      };
  }
}

const STORAGE_KEYS = {
  jobs: 'career-workbench.v3.jobs',
  connections: 'career-workbench.v3.connections',
  profile: 'career-workbench.v3.profile',
  theme: 'career-workbench.v3.theme',
  jobView: 'career-workbench.v3.job-view',
  opportunities: 'career-workbench.v1.opportunities'
};

const STORAGE_WRITE_DELAY_MS = 250;

/** Persist one changed collection after the UI has had time to complete the interaction. */
function useDebouncedLocalStorage<T>(
  key: string,
  value: T,
  enabled: boolean,
  readyRef: { current: boolean }
) {
  useEffect(() => {
    if (!enabled || !readyRef.current) return;

    let active = true;
    let persisted = false;
    const persist = () => {
      if (!active || persisted) return;
      persisted = true;
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Preserve the app's existing best-effort local backup behaviour.
      }
    };

    const persistenceWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const idleHandle = persistenceWindow.requestIdleCallback?.(persist, { timeout: 2000 });
    const timerHandle = idleHandle === undefined
      ? window.setTimeout(persist, STORAGE_WRITE_DELAY_MS)
      : undefined;
    window.addEventListener('pagehide', persist);
    return () => {
      active = false;
      if (timerHandle !== undefined) window.clearTimeout(timerHandle);
      if (idleHandle !== undefined) persistenceWindow.cancelIdleCallback?.(idleHandle);
      window.removeEventListener('pagehide', persist);
    };
  }, [key, value, enabled, readyRef]);
}

function subscribeNoop() {
  return () => {};
}

function readStoredJobs(): Job[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.jobs);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.map((j: Job) => syncJobLifecycle({ ...j, applyUrl: normalizeExternalUrl(j.applyUrl), companyUrl: normalizeExternalUrl(j.companyUrl), sourceUrl: normalizeExternalUrl(j.sourceUrl), scheduledData: j.scheduledData ? { ...j.scheduledData, action: j.scheduledData.action || 'Apply' } : undefined }));
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_JOBS;
}

function readStoredConnections(): LinkedInConnection[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.connections);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_CONNECTIONS;
}

function readStoredProfile(): UserProfileAssessment {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.profile);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed.fullName === 'string') {
        const profile = { ...DEFAULT_USER_PROFILE, ...parsed } as UserProfileAssessment;
        // Migrate only genuinely unset legacy values. Existing explicit preferences stay untouched.
        if (!Number.isFinite(parsed.minSalaryExpectation) || parsed.minSalaryExpectation <= 0) profile.minSalaryExpectation = 40000;
        if (!parsed.salaryCurrency || parsed.salaryCurrency === 'Not specified') profile.salaryCurrency = 'BDT';
        if (!parsed.salaryPayPeriod || parsed.salaryPayPeriod === 'Not stated') profile.salaryPayPeriod = 'Monthly';
        if (!parsed.profileLocation?.trim()) profile.profileLocation = 'Dhaka, Bangladesh';
        if (!Array.isArray(parsed.preferredLocations)) profile.preferredLocations = ['Dhaka, Bangladesh'];
        if (!Array.isArray(parsed.preferredWorkStyles)) profile.preferredWorkStyles = ['Remote', 'Hybrid', 'On-site'];
        if (!Array.isArray(parsed.personalWorkPriorities)) profile.personalWorkPriorities = [
          'Quick hiring / immediate start', 'Meaningful impact', 'Compensation growth', 'Work-life boundaries', 'Autonomy'
        ];
        if (!Array.isArray(parsed.excludedRoleKeywords)) profile.excludedRoleKeywords = [
          'commission-only', 'performance-only', 'cold calling', 'outbound sales', 'aggressive targets'
        ];
        if (!Array.isArray(parsed.shiftPreference)) profile.shiftPreference = [
          'Standard business hours', 'Flexible hours', 'Evening shift', 'Night shift'
        ];
        if (!parsed.pressurePreference || parsed.pressurePreference === 'Not specified') profile.pressurePreference = 'Predictable';
        if (!parsed.relocationPreference || parsed.relocationPreference === 'Not specified') profile.relocationPreference = 'Conditional';
        return profile;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_USER_PROFILE;
}

function buildJobFromPartial(partialJob: Partial<Job>, defaultStage: Job['stage']): Job {
  const now = Date.now();
  return syncJobLifecycle({
    id: `job-${now}-${Math.random().toString(36).slice(2,7)}`,
    title: partialJob.title || 'Untitled role',
    company: partialJob.company || 'Company not identified',
    industry: partialJob.industry || 'Unclassified',
    industryEvidence: partialJob.industryEvidence || 'Unclassified',
    location: partialJob.location || 'Not stated',
    type: partialJob.type || 'Not stated',
    workStyle: partialJob.workStyle || 'Not stated',
    experienceLevel: partialJob.experienceLevel || 'Not stated',
    visaSponsorship: partialJob.visaSponsorship || 'Not stated',
    competitionLevel: partialJob.competitionLevel || 'Not stated',
    postedDaysAgo: partialJob.postedDaysAgo,
    postedAt: partialJob.postedAt,
    applicantsCount: partialJob.applicantsCount,
    salaryRange: partialJob.salaryRange || 'N/A',
    salaryCurrency: partialJob.salaryCurrency,
    salaryPayPeriod: partialJob.salaryPayPeriod,
    requiredSkills: partialJob.requiredSkills || [],
    preferredSkills: partialJob.preferredSkills || [],
    requiredEducation: partialJob.requiredEducation || [],
    minimumYearsExperience: partialJob.minimumYearsExperience,
    metadataEvidence: partialJob.metadataEvidence,
    equity: partialJob.equity || 'N/A',
    applyUrl: normalizeExternalUrl(partialJob.applyUrl),
    companyUrl: normalizeExternalUrl(partialJob.companyUrl),
    companyLogoUrl: partialJob.companyLogoUrl?.startsWith('idb://') ? partialJob.companyLogoUrl : normalizeExternalUrl(partialJob.companyLogoUrl),
    employerPostImageRef: partialJob.employerPostImageRef,
    employerPostCaption: partialJob.employerPostCaption,
    applicationEmail: partialJob.applicationEmail,
    sourceUrl: normalizeExternalUrl(partialJob.sourceUrl),
    fetchMethod: partialJob.fetchMethod || 'manual',
    tags: partialJob.tags || [],
    department: partialJob.department || partialJob.industry || 'Not stated',
    description: partialJob.description || '',
    requirements: partialJob.requirements || [],
    responsibilities: partialJob.responsibilities || [],
    perks: partialJob.perks || [],
    stage: partialJob.stage || defaultStage || 'shortlist',
    deadline: partialJob.deadline,
    details: partialJob.details || []
  });
}


function readStoredOpportunities(): Opportunity[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.opportunities);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return normalizeOpportunityList(parsed);
    }
  } catch { /* ignore malformed local backup */ }
  return [];
}

function buildOpportunityFromPartial(partial: Partial<Opportunity>): Opportunity {
  const now = new Date().toISOString();
  const candidate: Opportunity = {
    id: `opp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: partial.title?.trim() || 'Untitled opportunity',
    provider: partial.provider?.trim() || 'Provider not identified',
    kind: partial.kind || 'Other',
    country: partial.country || 'Not stated',
    deliveryMode: partial.deliveryMode || 'Not stated',
    eligibleCountries: partial.eligibleCountries || [],
    eligibleCountriesBasis: partial.eligibleCountriesBasis || 'Unclear',
    targetFields: partial.targetFields || [],
    targetLevels: partial.targetLevels || [],
    eligibilityCriteria: partial.eligibilityCriteria || [],
    applicationRequirements: partial.applicationRequirements || [],
    benefits: partial.benefits || [],
    awardAmountMin: partial.awardAmountMin,
    awardAmountMax: partial.awardAmountMax,
    awardCurrency: partial.awardCurrency,
    awardAmountRaw: partial.awardAmountRaw,
    awardPeriod: partial.awardPeriod,
    fundingCoverage: partial.fundingCoverage || 'Not stated',
    deadline: partial.deadline,
    duration: partial.duration,
    applicationUrl: partial.applicationUrl,
    sourceUrl: partial.sourceUrl,
    description: partial.description || '',
    stage: partial.stage || 'discovered',
    scheduledData: partial.scheduledData,
    addedAt: partial.addedAt || now.slice(0, 10),
    evidence: partial.evidence || { source: 'Manual' }
  };
  return normalizeOpportunityRecord(candidate) || candidate;
}

function buildConnectionRecord(
  connData: Omit<LinkedInConnection, 'id' | 'addedAt'>
): LinkedInConnection {
  return {
    ...connData,
    id: `conn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    addedAt: new Date().toISOString().slice(0, 10)
  };
}

function WorkspaceClient() {
  // Preload job details on mount, including touch devices where hover never fires.
  useEffect(() => { void preloadJobDetailModal(); }, []);
  const [jobs, setJobs] = useState<Job[]>(INITIAL_JOBS);
  const [connections, setConnections] = useState<LinkedInConnection[]>(INITIAL_CONNECTIONS);
  const [profile, setProfile] = useState<UserProfileAssessment>(DEFAULT_USER_PROFILE);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [storageHydrated, setStorageHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('canvas');
  const [theme, setTheme] = useState<'light'|'dark'>('light');
  const [clockPanelOpen, setClockPanelOpen] = useState(false);
  const [industryFilter, setIndustryFilter] = useState<JobIndustry | 'All'>('All');
  const [workStyleFilter, setWorkStyleFilter] = useState<WorkStyle | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [jobView, setJobView] = useState<JobViewMode>('focus');

  const [selectedJobIdForDetail, setSelectedJobIdForDetail] = useState<string | null>(null);
  const [selectedJobIdForSchedule, setSelectedJobIdForSchedule] = useState<string | null>(null);
  const [selectedOpportunityIdForSchedule, setSelectedOpportunityIdForSchedule] = useState<string | null>(null);
  const [opportunityToOpenId, setOpportunityToOpenId] = useState<string | null>(null);
  const [isAssessmentOpen, setIsAssessmentOpen] = useState<boolean>(false);
  const [isNewJobOpen, setIsNewJobOpen] = useState<boolean>(false);
  const [newJobStage, setNewJobStage] = useState<Job['stage']>('shortlist');
  const [networkPrefill, setNetworkPrefill] = useState<{
    company: string;
    industry: JobIndustry;
  } | null>(null);

  const draggedJobIdRef = useRef<string | null>(null);
  const [activeOverStage, setActiveOverStage] = useState<Job['stage'] | null>(null);
  const [isDraggingFileOver, setIsDraggingFileOver] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    setJobs(readStoredJobs());
    setConnections(readStoredConnections());
    setProfile(readStoredProfile());
    setOpportunities(readStoredOpportunities());
    setStorageHydrated(true);
    const storedTheme = localStorage.getItem(STORAGE_KEYS.theme);
    if (storedTheme === 'dark' || storedTheme === 'light') setTheme(storedTheme);
    const storedJobView = localStorage.getItem(STORAGE_KEYS.jobView);
    if (storedJobView === 'focus' || storedJobView === 'compare' || storedJobView === 'pipeline') setJobView(storedJobView);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(STORAGE_KEYS.theme, theme);
  }, [theme]);

  const storagePersistenceReadyRef = useRef(false);
  useDebouncedLocalStorage(STORAGE_KEYS.jobs, jobs, storageHydrated, storagePersistenceReadyRef);
  useDebouncedLocalStorage(STORAGE_KEYS.connections, connections, storageHydrated, storagePersistenceReadyRef);
  useDebouncedLocalStorage(STORAGE_KEYS.profile, profile, storageHydrated, storagePersistenceReadyRef);
  useDebouncedLocalStorage(STORAGE_KEYS.opportunities, opportunities, storageHydrated, storagePersistenceReadyRef);
  useEffect(() => {
    if (storageHydrated) localStorage.setItem(STORAGE_KEYS.jobView, jobView);
  }, [storageHydrated, jobView]);
  useEffect(() => {
    if (storageHydrated) storagePersistenceReadyRef.current = true;
  }, [storageHydrated]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(activeTag)) return;

      if (e.key === '1' || e.key === '2' || e.key === '3') {
        e.preventDefault();
        setActiveTab('canvas');
        setJobView(e.key === '1' ? 'focus' : e.key === '2' ? 'compare' : 'pipeline');
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        setActiveTab('canvas');
        searchInputRef.current?.focus();
      }
      if (e.key === 'n') {
        e.preventDefault();
        setNewJobStage('shortlist');
        setIsNewJobOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const selectedJobForDetail = useMemo(
    () => jobs.find((j) => j.id === selectedJobIdForDetail) || null,
    [jobs, selectedJobIdForDetail]
  );

  const selectedJobForSchedule = useMemo(
    () => jobs.find((j) => j.id === selectedJobIdForSchedule) || null,
    [jobs, selectedJobIdForSchedule]
  );
  const selectedOpportunityForSchedule = useMemo(() => opportunities.find(o => o.id === selectedOpportunityIdForSchedule) || null, [opportunities, selectedOpportunityIdForSchedule]);

  const connectionMatchCacheRef = useRef(new WeakMap<Job, {
    connections: LinkedInConnection[];
    matches: LinkedInConnection[];
  }>());

  const connectionsByJobId = useMemo(() => {
    const map: Record<string, LinkedInConnection[]> = {};
    jobs.forEach((job) => {
      const cached = connectionMatchCacheRef.current.get(job);
      if (cached && cached.connections === connections) {
        map[job.id] = cached.matches;
        return;
      }
      const matches = buildConnectionsByJobMap([job], connections)[job.id] || [];
      connectionMatchCacheRef.current.set(job, { connections, matches });
      map[job.id] = matches;
    });
    return map;
  }, [jobs, connections]);

  // Compute the shared candidate-evidence fingerprint once per profile update.
  // Job-specific clarifications are keyed separately so answering one job does not
  // force every other saved role through the full assessment engine again.
  const assessmentProfileKey = useMemo(() => JSON.stringify({
    achievements: profile.achievements,
    additionalInformation: profile.additionalInformation,
    assessmentWeights: profile.assessmentWeights,
    awards: profile.awards,
    certifications: profile.certifications,
    currentSeniority: profile.currentSeniority,
    customFields: profile.customFields,
    cvAdditionalSections: profile.cvAdditionalSections,
    cvRawText: profile.cvRawText,
    cvSummary: profile.cvSummary,
    educationBackground: profile.educationBackground,
    excludedIndustries: profile.excludedIndustries,
    excludedRoleKeywords: profile.excludedRoleKeywords,
    experienceEvidence: profile.experienceEvidence,
    industryExperience: profile.industryExperience,
    languageProficiency: profile.languageProficiency,
    languages: profile.languages,
    managementPreference: profile.managementPreference,
    minSalaryExpectation: profile.minSalaryExpectation,
    nationality: profile.nationality,
    notableProjects: profile.notableProjects,
    personalWorkPriorities: profile.personalWorkPriorities,
    preferredCompanyStages: profile.preferredCompanyStages,
    preferredEmploymentTypes: profile.preferredEmploymentTypes,
    preferredIndustries: profile.preferredIndustries,
    preferredLocations: profile.preferredLocations,
    preferredRoleFamilies: profile.preferredRoleFamilies,
    preferredTeamEnvironments: profile.preferredTeamEnvironments,
    preferredWorkStyles: profile.preferredWorkStyles,
    preferredWorkType: profile.preferredWorkType,
    pressurePreference: profile.pressurePreference,
    primarySkills: profile.primarySkills,
    profileLocation: profile.profileLocation,
    publications: profile.publications,
    relocationPreference: profile.relocationPreference,
    salaryCurrency: profile.salaryCurrency,
    salaryPayPeriod: profile.salaryPayPeriod,
    secondarySkills: profile.secondarySkills,
    shiftPreference: profile.shiftPreference,
    skillRecords: profile.skillRecords,
    targetRole: profile.targetRole,
    tools: profile.tools,
    training: profile.training,
    travelPreference: profile.travelPreference,
    volunteering: profile.volunteering,
    workAuthorizationCountries: profile.workAuthorizationCountries,
    workAuthorizationDetails: profile.workAuthorizationDetails,
    workExperience: profile.workExperience,
    workHistory: profile.workHistory,
    yearsOfExperience: profile.yearsOfExperience
  }), [profile]);

  const jobClarificationKeys = useMemo(() => {
    const grouped: Record<string, string[]> = {};
    (profile.jobClarifications || []).forEach(item => {
      (grouped[item.jobId] ||= []).push([item.key, item.category, item.label, item.answer].join(':'));
    });
    const keys: Record<string, string> = {};
    Object.entries(grouped).forEach(([jobId, values]) => { keys[jobId] = values.join('|'); });
    return keys;
  }, [profile.jobClarifications]);

  const jobAssessmentCacheRef = useRef(new WeakMap<Job, {
    profileKey: string;
    jobClarificationKey: string;
    matchingConnectionsCount: number;
    result: JobAssessmentResult;
  }>());

  const [assessments, setAssessments] = useState<Record<string, JobAssessmentResult>>({});

  // Run expensive role assessments off the UI thread. A worker keeps uploads,
  // navigation, scrolling and opening job details responsive while preserving
  // the exact same assessment engine and cache invalidation rules.
  useEffect(() => {
    let cancelled = false;
    const next: Record<string, JobAssessmentResult> = {};
    const pending: Array<{ job: Job; matchingConnectionsCount: number; jobClarificationKey: string }> = [];

    jobs.forEach((job) => {
      const matchingConnectionsCount = (connectionsByJobId[job.id] || []).length;
      const jobClarificationKey = jobClarificationKeys[job.id] || '';
      const cached = jobAssessmentCacheRef.current.get(job);
      if (cached &&
        cached.profileKey === assessmentProfileKey &&
        cached.jobClarificationKey === jobClarificationKey &&
        cached.matchingConnectionsCount === matchingConnectionsCount) {
        next[job.id] = cached.result;
      } else {
        pending.push({ job, matchingConnectionsCount, jobClarificationKey });
      }
    });

    setAssessments(next);
    if (!pending.length) return () => { cancelled = true; };

    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('./job-assessment.worker.ts', import.meta.url));
      worker.onmessage = (event: MessageEvent<{ results: Array<{ id: string; result: JobAssessmentResult }> }>) => {
        if (cancelled) return;
        const pendingById = new Map(pending.map(item => [item.job.id, item]));
        const completed: Record<string, JobAssessmentResult> = {};
        for (const assessment of event.data.results) {
          const item = pendingById.get(assessment.id);
          if (item) {
            jobAssessmentCacheRef.current.set(item.job, {
              profileKey: assessmentProfileKey,
              jobClarificationKey: item.jobClarificationKey,
              matchingConnectionsCount: item.matchingConnectionsCount,
              result: assessment.result
            });
          }
          completed[assessment.id] = assessment.result;
        }
        // Merge the whole run at once instead of forcing one render per job.
        setAssessments(current => ({ ...current, ...completed }));
      };
      worker.onerror = () => {
        worker?.terminate();
        worker = null;
        // Defensive fallback for browsers that cannot initialize module workers.
        // Yield between records so the workspace remains interactive.
        let index = 0;
        const runNext = () => {
          if (cancelled || index >= pending.length) return;
          const item = pending[index++];
          const result = assessJob(item.job, profile, item.matchingConnectionsCount);
          jobAssessmentCacheRef.current.set(item.job, {
            profileKey: assessmentProfileKey,
            jobClarificationKey: item.jobClarificationKey,
            matchingConnectionsCount: item.matchingConnectionsCount,
            result
          });
          setAssessments(current => ({ ...current, [item.job.id]: result }));
          window.setTimeout(runNext, 0);
        };
        window.setTimeout(runNext, 0);
      };
      worker.postMessage({
        items: pending.map(({ job, matchingConnectionsCount }) => ({ job, matchingConnectionsCount })),
        profile
      });
    } catch {
      let index = 0;
      const runNext = () => {
        if (cancelled || index >= pending.length) return;
        const item = pending[index++];
        const result = assessJob(item.job, profile, item.matchingConnectionsCount);
        jobAssessmentCacheRef.current.set(item.job, {
          profileKey: assessmentProfileKey,
          jobClarificationKey: item.jobClarificationKey,
          matchingConnectionsCount: item.matchingConnectionsCount,
          result
        });
        setAssessments(current => ({ ...current, [item.job.id]: result }));
        window.setTimeout(runNext, 0);
      };
      window.setTimeout(runNext, 0);
    }

    return () => {
      cancelled = true;
      worker?.terminate();
    };
  }, [jobs, connectionsByJobId, profile, assessmentProfileKey, jobClarificationKeys]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobs.filter((j) => {
      if (industryFilter !== 'All' && j.industry !== industryFilter) return false;
      if (workStyleFilter !== 'All' && j.workStyle !== workStyleFilter) return false;
      if (!q) return true;
      return (
        j.title.toLowerCase().includes(q) ||
        j.company.toLowerCase().includes(q) ||
        j.industry.toLowerCase().includes(q) ||
        j.tags.some((t) => t.toLowerCase().includes(q)) ||
        j.location.toLowerCase().includes(q)
      );
    });
  }, [jobs, searchQuery, industryFilter, workStyleFilter]);

  const shortlistJobs = useMemo(() => filteredJobs.filter(job => job.stage === 'shortlist'), [filteredJobs]);
  const activeStageCounts = useMemo(() => filteredJobs.reduce((counts, job) => {
    if (job.stage === 'applied') counts.applied += 1;
    else if (job.stage === 'interview') counts.interview += 1;
    else if (job.stage === 'offer') counts.offer += 1;
    return counts;
  }, { applied: 0, interview: 0, offer: 0 }), [filteredJobs]);

  const rankedJobs = useMemo(() => {
    const decisionOrder: Record<string, number> = {
      'Priority application': 0,
      'Credible stretch': 1,
      'Selective opportunity': 2,
      'Validate before prioritizing': 3,
      'Build capability evidence first': 4,
      'Insufficient evidence': 5,
      'High practical friction': 6
    };
    const confidenceOrder: Record<string, number> = { High: 0, Moderate: 1, Low: 2, Insufficient: 3 };
    return [...shortlistJobs].sort((a, b) => {
      const aAssessment = assessments[a.id];
      const bAssessment = assessments[b.id];
      const verdictDifference = (decisionOrder[aAssessment?.decisionLabel || ''] ?? 7) - (decisionOrder[bAssessment?.decisionLabel || ''] ?? 7);
      if (verdictDifference !== 0) return verdictDifference;
      const confidenceDifference = (confidenceOrder[aAssessment?.evidenceConfidence || 'Insufficient'] ?? 3) - (confidenceOrder[bAssessment?.evidenceConfidence || 'Insufficient'] ?? 3);
      if (confidenceDifference !== 0) return confidenceDifference;
      return (bAssessment?.factorAssessment?.overallRating ?? -1) - (aAssessment?.factorAssessment?.overallRating ?? -1);
    });
  }, [shortlistJobs, assessments]);

  const comparedJobs = useMemo(() => {
    const decisionOrder: Record<string, number> = {
      'Priority application': 0,
      'Credible stretch': 1,
      'Selective opportunity': 2,
      'Validate before prioritizing': 3,
      'Build capability evidence first': 4,
      'Insufficient evidence': 5,
      'High practical friction': 6
    };
    const confidenceOrder: Record<string, number> = { High: 0, Moderate: 1, Low: 2, Insufficient: 3 };
    return [...filteredJobs].sort((a, b) => {
      const aAssessment = assessments[a.id];
      const bAssessment = assessments[b.id];
      const verdictDifference = (decisionOrder[aAssessment?.decisionLabel || ''] ?? 7) - (decisionOrder[bAssessment?.decisionLabel || ''] ?? 7);
      if (verdictDifference !== 0) return verdictDifference;
      const confidenceDifference = (confidenceOrder[aAssessment?.evidenceConfidence || 'Insufficient'] ?? 3) - (confidenceOrder[bAssessment?.evidenceConfidence || 'Insufficient'] ?? 3);
      if (confidenceDifference !== 0) return confidenceDifference;
      return (bAssessment?.factorAssessment?.overallRating ?? -1) - (aAssessment?.factorAssessment?.overallRating ?? -1);
    });
  }, [filteredJobs, assessments]);

  const scheduledJobs = useMemo(
    () => jobs.filter((j) => Boolean(j.scheduledData) || j.status === 'scheduled'),
    [jobs]
  );

  const todayScheduledOpportunities = useMemo(() => {
    const now = new Date(); const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    return opportunities.filter(o => o.scheduledData?.appointedDate === today).sort((a,b) => a.title.localeCompare(b.title));
  }, [opportunities]);

  const todayScheduledJobs = useMemo(() => {
    const now = new Date(); const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    return scheduledJobs.filter(j => j.scheduledData?.appointedDate === today).sort((a,b) => (a.company||'').localeCompare(b.company||''));
  }, [scheduledJobs]);

  const unscheduledShortlistJobs = useMemo(
    () => jobs.filter((j) => j.stage === 'shortlist' && !j.scheduledData),
    [jobs]
  );



  const handleSelectJob = useCallback((job: Job) => {
    setSelectedJobIdForDetail(job.id);
  }, []);

  const handleDragStart = useCallback((e: React.DragEvent, job: Job) => {
    draggedJobIdRef.current = job.id;
    e.dataTransfer.setData('text/plain', job.id);
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDragEnd = useCallback(() => {
    draggedJobIdRef.current = null;
    setActiveOverStage(null);
    setIsDraggingFileOver(false);
  }, []);

  const handleStageDragOver = (e: React.DragEvent, stageId: Job['stage']) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (activeOverStage !== stageId) {
      setActiveOverStage(stageId);
    }
  };

  const handleAddJob = (partialJob: Partial<Job>) => {
    const builtJob = buildJobFromPartial(partialJob, newJobStage);
    setJobs((prev) => [builtJob, ...prev]);
    setIsNewJobOpen(false);
    showToast(`Assessed & added ${builtJob.company} to ${builtJob.stage}`);
  };

  const handleSaveJobLinks = (jobId: string, companyUrl?: string, applyUrl?: string, applicationEmail?: string, companyLogoUrl?: string) => {
    setJobs((prev) => prev.map((job) => job.id === jobId
      ? { ...job, companyUrl: normalizeExternalUrl(companyUrl), applyUrl: normalizeExternalUrl(applyUrl), applicationEmail: applicationEmail?.trim() || undefined, companyLogoUrl: companyLogoUrl?.startsWith('idb://') ? companyLogoUrl : normalizeExternalUrl(companyLogoUrl) }
      : job));
    showToast('Company and application links saved.');
  };

  const handleStageChange = (jobId: string, targetStage: Job['stage']) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? applyStageTransition(j, targetStage) : j))
    );
    const targetJob = jobs.find((j) => j.id === jobId);
    if (targetJob) {
      showToast(`Moved ${targetJob.company} to ${targetStage}`);
    }
  };

  const handleStageDrop = (e: React.DragEvent, targetStage: Job['stage']) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveOverStage(null);
    setIsDraggingFileOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      if (e.dataTransfer.files.length > 1) {
        showToast('Drop one job posting at a time so each document can be checked and assessed separately.');
        return;
      }
      const file = e.dataTransfer.files[0];
      if (getImageMimeType(file)) {
        void (async () => {
          try {
            const imageRef = await saveBrowserImage(file, 'post');
            const form = new FormData(); form.append('file', await prepareImageForOcr(file));
            const response = await fetch('/api/parse-job-image', { method: 'POST', body: form });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Image could not be read.');
            handleAddJob({ ...(data.job || {}), employerPostImageRef: imageRef, stage: targetStage, fetchMethod: 'parsed_text' });
          } catch (error) {
            showToast(error instanceof Error ? error.message : 'Could not import this image.');
          }
        })();
        return;
      }
      const supportedDocument = /\.(pdf|docx|odt|txt|md|rtf|html?)$/i.test(file.name);
      if (!supportedDocument) {
        showToast('Unsupported posting file. Use PDF, DOCX, ODT, TXT, MD, RTF, HTML or a JPG/PNG/WEBP post image.');
        return;
      }
      void (async () => {
        try {
          const form = new FormData();
          form.append('file', file);
          const response = await fetch('/api/parse-job-file', { method: 'POST', body: form });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Could not read this job-posting file.');
          if (!data.job || !data.job.title || data.job.title === 'Untitled role') {
            throw new Error('The file was readable, but a reliable job title could not be identified. Paste the job description or add it through Fetch / Add.');
          }
          handleAddJob({ ...data.job, stage: targetStage, fetchMethod: 'parsed_text' });
          if (data.warning) showToast(data.warning);
        } catch (error) {
          showToast(error instanceof Error ? error.message : 'Could not read the dropped job file.');
        }
      })();
      return;
    }

    const droppedUri = e.dataTransfer.getData('text/uri-list')?.trim();
    const droppedText = e.dataTransfer.getData('text/plain')?.trim();
    const droppedHtml = e.dataTransfer.getData('text/html') || '';
    const htmlHref = droppedHtml.match(/\bhref\s*=\s*([\"'])(https?:\/\/[^\"']+)\1/i)?.[2];
    const jobId = draggedJobIdRef.current || (droppedText && jobs.some((j) => j.id === droppedText) ? droppedText : null);

    if (jobId) {
      handleStageChange(jobId, targetStage);
      draggedJobIdRef.current = null;
      return;
    }

    const candidates = [
      ...(droppedUri || '').split(/\r?\n/).map(value => value.trim()).filter(value => value && !value.startsWith('#')),
      htmlHref || '',
      ...((droppedText || '').match(/https?:\/\/[^\s<>"']+/gi) || [])
    ];
    const externalUrl = candidates.map(value => normalizeExternalUrl(value)).find(Boolean) || null;

    if (externalUrl) {
      showToast('Fetching dropped job URL...');
      const pastedDetails = (droppedText || '').length >= 30 ? parseJobFromText(droppedText || '', { sourceUrl: externalUrl }) : {};
      fetch('/api/fetch-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: externalUrl })
      })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || 'The job page could not be fetched.');
          return data;
        })
        .then((data) => {
          const fetched = { ...(data?.job || {}), sourceUrl: externalUrl } as Partial<Job>;
          const hasReliableRole = Boolean(fetched.title && fetched.title !== 'Untitled role');
          const hasPastedSource = Boolean((pastedDetails.title && pastedDetails.title !== 'Untitled role') || (pastedDetails.description && pastedDetails.description.trim().length >= 100));
          if (!hasReliableRole && !hasPastedSource) {
            showToast(data?.warning || 'The page did not expose a reliable job title or readable posting text. Nothing was added. Paste the description or try another source URL.');
            return;
          }
          handleAddJob({ ...mergeParsedJobFacts(pastedDetails, fetched), stage: targetStage });
          if (data?.status === 'fallback_needed') showToast(data.warning || 'Some posting details need manual review before relying on the assessment.');
        })
        .catch((error) => {
          const hasUsablePastedDetails = Boolean(
            (pastedDetails.title && pastedDetails.title !== 'Untitled role') ||
            (pastedDetails.description && pastedDetails.description.trim().length >= 100)
          );
          if (hasUsablePastedDetails) {
            handleAddJob({ ...pastedDetails, sourceUrl: externalUrl, stage: targetStage });
            showToast('The URL could not be fetched, so only the job details included in your pasted content were imported.');
          } else {
            showToast(error instanceof Error ? error.message : 'Could not fetch this job URL. Nothing was added. Try Paste JD Text or check the link.');
          }
        });
      return;
    }

    if (droppedText && droppedText.length >= 24) {
      const parsed = parseJobFromText(droppedText);
      handleAddJob({ ...parsed, stage: targetStage });
    }
  };

  const handleRemoveJob = useCallback((jobId: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
    setSelectedJobIdForDetail((current) => current === jobId ? null : current);
    showToast('Removed opportunity from pipeline.');
  }, [showToast]);

  const handleScheduleDrop = (itemId: string) => {
    const job = jobs.find(j => j.id === itemId);
    if (job) { setSelectedJobIdForSchedule(job.id); showToast(`Choose a date and action for ${job.company}.`); return; }
    const opportunity = opportunities.find(o => o.id === itemId);
    if (opportunity) { setSelectedOpportunityIdForSchedule(opportunity.id); setActiveTab('opportunities'); showToast(`Choose a date and action for ${opportunity.title}.`); }
  };

  const handleConfirmSchedule = (
    jobId: string,
    scheduleData: NonNullable<Job['scheduledData']>
  ) => {
    setJobs((prev) =>
      prev.map((j) => (j.id === jobId ? applyScheduleUpdate(j, scheduleData) : j))
    );
    showToast('Execution commitment locked in Schedule tab.');
  };

  const handleUnscheduleJob = (jobId: string) => {
    setJobs((prev) => prev.map((j) => (j.id === jobId ? clearJobSchedule(j) : j)));
    showToast('Removed schedule lock.');
  };

  const handleAddOpportunity = useCallback((partial: Partial<Opportunity>) => {
    const opportunity = buildOpportunityFromPartial(partial);
    setOpportunities(prev => [opportunity, ...prev]);
    showToast(`Added ${opportunity.title} to Opportunities.`);
    return opportunity;
  }, [showToast]);
  const handleUpdateOpportunity = useCallback((opportunity: Opportunity) => {
    const normalized = normalizeOpportunityRecord(opportunity);
    if (!normalized) { showToast('That opportunity record could not be saved safely. Check its title and details.'); return; }
    setOpportunities(prev => prev.map(item => item.id === normalized.id ? normalized : item));
  }, [showToast]);
  const handleDeleteOpportunity = useCallback((id: string) => {
    setOpportunities(prev => prev.filter(item => item.id !== id));
    showToast('Removed opportunity.');
  }, [showToast]);
  const handleConfirmOpportunitySchedule = useCallback((id: string, data: { appointedDate: string; action: OpportunityAction }) => {
    setOpportunities(prev => prev.map(item => item.id === id ? { ...item, scheduledData: { appointedDate: data.appointedDate, action: data.action } } : item));
    showToast('Opportunity task added to the shared Schedule.');
  }, [showToast]);
  const handleUnscheduleOpportunity = useCallback((id: string) => {
    setOpportunities(prev => prev.map(item => item.id === id ? { ...item, scheduledData: undefined } : item));
    showToast('Removed opportunity schedule.');
  }, [showToast]);
  const handleScheduleOpportunity = useCallback((opportunity: Opportunity) => {
    setSelectedOpportunityIdForSchedule(opportunity.id);
  }, []);
  const handleClearOpenOpportunity = useCallback(() => {
    setOpportunityToOpenId(null);
  }, []);



  const handleAddConnection = (connData: Omit<LinkedInConnection, 'id' | 'addedAt'>) => {
    const normalizedUrl = extractLinkedInProfileUrl(connData.linkedinUrl) || connData.linkedinUrl;
    const duplicate = connections.find(connection => (extractLinkedInProfileUrl(connection.linkedinUrl) || connection.linkedinUrl) === normalizedUrl);
    if (duplicate) { showToast(`${duplicate.name} is already in your LinkedIn Network.`); return; }
    const newConn = buildConnectionRecord({ ...connData, linkedinUrl: normalizedUrl, profileUrl: normalizedUrl });
    setConnections((prev) => [newConn, ...prev]);
    showToast(`Added ${newConn.name} (${newConn.company}) to LinkedIn Network`);
  };

  const handleUpdateConnectionStatus = (id: string, status: ConnectionActionStatus) => {
    setConnections((prev) =>
      prev.map((c) => (c.id === id ? { ...c, actionStatus: status } : c))
    );
    showToast(`Updated outreach status to "${status}"`);
  };

  const handleUpdateConnectionAction = (id: string, selectedAction: import('@/lib/types').ConnectionAction) => {
    const utility = selectedAction;
    setConnections((prev) => prev.map((c) => c.id === id ? { ...c, selectedAction, utility, generatedBrief: c.generatedBrief?.action === selectedAction ? c.generatedBrief : undefined } : c));
    showToast(`Updated engagement action to "${selectedAction}"`);
  };

  const handleUpdateConnectionProfileImage = (id: string, profileImageUrl: string) => {
    setConnections((prev) => prev.map((c) => c.id === id ? { ...c, profileImageUrl } : c));
  };

  const handleUpdateConnectionNotes = (id: string, notes: string) => {
    setConnections((prev) =>
      prev.map((c) => (c.id === id ? { ...c, notes } : c))
    );
    showToast('Updated connection note.');
  };

  const handleDeleteConnection = (id: string) => {
    setConnections((prev) => prev.filter((c) => c.id !== id));
    showToast('Removed connection from network.');
  };

  const handleQuickAddConnection = (company: string, industry: JobIndustry) => {
    setNetworkPrefill({ company, industry });
    setActiveTab('network');
  };

  const handleJobClarification = (jobId: string, key: string, category: JobClarificationCategory, label: string, answer: JobClarificationAnswer) => {
    setProfile(prev => {
      const id = `${jobId}:${key}`;
      const next = { id, jobId, key, category, label, answer, updatedAt: new Date().toISOString() };
      return { ...prev, jobClarifications: [...(prev.jobClarifications || []).filter(item => item.id !== id), next] };
    });
    showToast('Job-specific answer saved. This role assessment is recalculating.');
  };

  const handleImportCvProfile = (partial: Partial<UserProfileAssessment>) => {
    setProfile(prev => mergeCvProfile(prev, partial));
    setIsAssessmentOpen(true);
    showToast('CV extracted. Existing profile details were preserved where the new file had no clear evidence. Review before saving.');
  };

  const handleImportVault = (payload: VaultBackupPayload) => {
    setJobs(payload.jobs);
    setConnections(payload.connections);
    setProfile(payload.profile);
    setOpportunities(normalizeOpportunityList(payload.opportunities || []));
    showToast(`Restored ${payload.jobs.length} roles, ${payload.opportunities?.length || 0} funding opportunities & ${payload.connections.length} contacts.`);
  };

  const handleResetWorkspace = () => {
    setJobs(INITIAL_JOBS);
    setConnections(INITIAL_CONNECTIONS);
    setProfile(DEFAULT_USER_PROFILE);
    setOpportunities([]);
    localStorage.removeItem(STORAGE_KEYS.opportunities);
    localStorage.removeItem(STORAGE_KEYS.jobs);
    localStorage.removeItem(STORAGE_KEYS.connections);
    localStorage.removeItem(STORAGE_KEYS.profile);
    showToast('Workspace reset to clean baseline.');
  };

  const scheduledOpportunities = opportunities.filter(o => Boolean(o.scheduledData));
  const unscheduledOpportunities = opportunities.filter(o => !o.scheduledData && !['awarded','closed'].includes(o.stage));

  return (
    <div
      className="relative min-h-screen bg-[#f4f6f9] text-[#0b0f17] selection:bg-[#0b0f17] selection:text-[#f4f6f9]"
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
          e.preventDefault();
          setIsDraggingFileOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingFileOver(false);
        }
      }}
      onDrop={(e) => {
        if (e.dataTransfer?.files?.length) {
          e.preventDefault();
          setIsDraggingFileOver(false);
          if (activeTab !== 'opportunities') handleStageDrop(e, 'shortlist');
        }
      }}
    >
      <GlacialAmbientField />

      <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-end px-4 sm:px-7">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)]/90 px-3 py-2 shadow-lg backdrop-blur-xl">
          <button type="button" onClick={() => setClockPanelOpen(v => !v)} className="inline-flex items-center gap-2 rounded-full px-2 py-1 text-xs font-mono" aria-expanded={clockPanelOpen} aria-label="Open today's schedule">
            <LiveClock />
            <CalendarDays size={14}/>
          </button>
          <button type="button" onClick={() => {setNewJobStage('shortlist');setIsNewJobOpen(true)}} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3 py-1.5 text-xs text-[var(--primary-foreground)]"><Plus size={13}/> Add / Fetch</button>
          <button type="button" onClick={() => setTheme(t => t === 'light' ? 'dark':'light')} aria-label={`Switch to ${theme==='light'?'dark':'light'} mode`} className="rounded-full border border-[var(--border)] p-2">{theme==='light'?<Moon size={14}/>:<Sun size={14}/>}</button>
        </div>
      </div>
      <AnimatePresence>
        {clockPanelOpen && <motion.aside initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} className="fixed right-4 top-[4.5rem] z-[60] w-[min(420px,calc(100vw-2rem))] max-h-[72vh] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--popover)] p-4 shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between"><div><p className="label-mono text-[var(--muted-foreground)]">Today</p><h2 className="font-semibold">Scheduled tasks · {todayScheduledJobs.length + todayScheduledOpportunities.length}</h2></div><button onClick={()=>setClockPanelOpen(false)} aria-label="Close today's schedule"><X size={17}/></button></div>
          {todayScheduledJobs.length===0 && todayScheduledOpportunities.length===0?<p className="rounded-xl border border-dashed border-[var(--border)] p-5 text-sm text-[var(--muted-foreground)]">Nothing scheduled for today. Your calendar is clear.</p>:<div className="space-y-2">{todayScheduledJobs.map(j=><button key={j.id} onClick={()=>{setSelectedJobIdForDetail(j.id);setClockPanelOpen(false)}} className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-left"><span className="block text-sm font-semibold">{j.title}</span><span className="block text-xs text-[var(--muted-foreground)]">{j.company} · {j.scheduledData?.action}</span></button>)}{todayScheduledOpportunities.map(o=><button key={o.id} onClick={()=>{setOpportunityToOpenId(o.id);setActiveTab('opportunities');setClockPanelOpen(false)}} className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 text-left"><span className="block text-sm font-semibold">{o.title}</span><span className="block text-xs text-[var(--muted-foreground)]">{o.provider} · {o.scheduledData?.action} · Funding opportunity</span></button>)}</div>}
          <button onClick={()=>{setActiveTab('schedule');setClockPanelOpen(false)}} className="mt-3 text-xs font-medium underline">Open full Schedule</button>
        </motion.aside>}
      </AnimatePresence>

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50"
          >
            <div className="flex items-center gap-2 rounded-full border border-[#dce2ec] bg-white/95 backdrop-blur-md px-4 py-1.5 shadow-lg text-[11px] font-mono text-[#0b0f17]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{toastMessage}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main onMouseEnter={preloadJobDetailModal} className="relative z-10 mx-auto max-w-[1400px] px-5 pb-32 pt-20 sm:px-8">
        <AnimatePresence mode="wait">
          {activeTab === 'canvas' && (
            <motion.div
              key="canvas"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5"
            >
              <div className="space-y-4">
                <header className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
                  <div className="min-w-0">
                    <p className="label-mono text-[var(--muted-foreground)]">Job workspace · decision desk</p>
                    <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--foreground)]">Choose the next best move.</h1>
                    <p className="mt-1 max-w-2xl text-sm text-[var(--muted-foreground)]">Separate role selection, evidence comparison and application execution. Your saved roles and assessments stay shared across all three views.</p>
                  </div>
                  <div role="group" aria-label="Job workspace views" className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-sm">
                    {JOB_VIEW_MODES.map((view, index) => (
                      <button key={view.id} id={'job-view-tab-' + view.id} type="button" aria-pressed={jobView === view.id} onClick={() => setJobView(view.id)} className={'flex min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ' + (jobView === view.id ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm' : 'text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]')}>
                        <span className="shrink-0">{view.id === 'focus' ? <Target size={16}/> : view.id === 'compare' ? <Scale size={16}/> : <Columns3 size={16}/>}</span>
                        <span className="min-w-0"><span className="block text-xs font-semibold">{view.label}</span><span className={'hidden 2xl:block text-[9px] truncate ' + (jobView === view.id ? 'opacity-75' : 'opacity-70')}>{view.hint}</span></span>
                        <kbd className={'hidden sm:inline rounded-md px-1.5 py-0.5 text-[9px] font-mono ' + (jobView === view.id ? 'bg-white/15' : 'bg-[var(--muted)]')}>{index + 1}</kbd>
                      </button>
                    ))}
                  </div>
                </header>
                <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center rounded-xl border border-[var(--border)] bg-[var(--card)] p-3">
                  <input ref={searchInputRef} value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} aria-label="Search saved job roles" placeholder="Search roles, companies, skills…  /" className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]"/>
                  <select aria-label="Filter by industry" value={industryFilter} onChange={e=>setIndustryFilter(e.target.value as JobIndustry|'All')} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="All">All industries</option>{[...new Set(jobs.map(j=>j.industry))].sort().map(i=><option key={i}>{i}</option>)}</select>
                  <select aria-label="Filter by work style" value={workStyleFilter} onChange={e=>setWorkStyleFilter(e.target.value as WorkStyle|'All')} className="rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm text-[var(--foreground)]"><option value="All">All work styles</option>{[...new Set(jobs.map(j=>j.workStyle))].sort().map(w=><option key={w}>{w}</option>)}</select>
                  {(searchQuery||industryFilter!=='All'||workStyleFilter!=='All')&&<button onClick={()=>{setSearchQuery('');setIndustryFilter('All');setWorkStyleFilter('All')}} className="shrink-0 px-2 text-xs font-medium text-[var(--muted-foreground)] underline underline-offset-4">Clear filters</button>}
                </div>
                {jobView === 'focus' && (
                  <section id="job-view-focus" aria-labelledby="job-view-tab-focus" tabIndex={0} className="space-y-4 outline-none">
                    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
                      {[
                        { label: 'Shortlist roles', value: shortlistJobs.length, note: 'Not yet submitted' },
                        { label: 'Fit scored', value: shortlistJobs.filter(job => assessments[job.id]?.factorAssessment?.overallRating != null).length, note: 'A 1–10 role-fit score' },
                        { label: 'Priority applications', value: shortlistJobs.filter(job => assessments[job.id]?.decisionLabel === 'Priority application').length, note: 'Highest current decision tier' },
                        { label: 'Needs validation', value: shortlistJobs.filter(job => {
                          const label = assessments[job.id]?.decisionLabel;
                          return label === 'Validate before prioritizing' || label === 'Insufficient evidence';
                        }).length, note: 'Unclear eligibility or evidence' }
                      ].map(metric => (
                        <div key={metric.label} className="rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-3">
                          <p className="label-mono text-[var(--muted-foreground)]">{metric.label}</p><p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--foreground)]">{metric.value}</p><p className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">{metric.note}</p>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">
                      <div className="min-w-0"><p className="text-xs font-semibold text-[var(--foreground)]">Your decision order</p><p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">{profile.personalWorkPriorities?.slice(0, 3).filter(Boolean).join('  →  ') || 'Role fit → evidence confidence → readiness'}.</p><p className="mt-1 text-[10px] text-[var(--muted-foreground)]">Queue order: decision tier, then evidence confidence, then fit score. This is an ordering rule, not a new composite score.</p></div>
                      <button type="button" onClick={() => setJobView('compare')} className="shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]">Compare all {filteredJobs.length} roles <ArrowRight size={14}/></button>
                    </div>
                    {(activeStageCounts.applied + activeStageCounts.interview + activeStageCounts.offer) > 0 && (
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3">
                        <div className="min-w-0"><p className="text-xs font-semibold text-[var(--foreground)]">Already in motion</p><p className="mt-1 text-[11px] text-[var(--muted-foreground)]">Applied <strong className="text-[var(--foreground)]">{activeStageCounts.applied}</strong><span className="mx-2">·</span>Interview <strong className="text-[var(--foreground)]">{activeStageCounts.interview}</strong><span className="mx-2">·</span>Offer <strong className="text-[var(--foreground)]">{activeStageCounts.offer}</strong></p><p className="mt-1 text-[10px] text-[var(--muted-foreground)]">These roles stay out of the application queue. Their next steps live in Pipeline.</p></div>
                        <button type="button" onClick={() => setJobView('pipeline')} className="shrink-0 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]">Review Pipeline <ArrowRight size={13} className="ml-1 inline"/></button>
                      </div>
                    )}
                    {rankedJobs.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] p-10 text-center"><Target className="mx-auto h-7 w-7 text-[var(--muted-foreground)]"/><h2 className="mt-3 font-semibold text-[var(--foreground)]">{filteredJobs.length > 0 ? 'Nothing is waiting in Shortlist.' : 'No roles match this lens.'}</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">{filteredJobs.length > 0 ? 'Your matching roles are already Applied, at Interview or at Offer. Track their next move in Pipeline, or compare all records.' : 'Clear the filters or add a role to build your decision queue.'}</p><div className="mt-4 flex flex-wrap items-center justify-center gap-2">{filteredJobs.length > 0 && <button type="button" onClick={() => setJobView('pipeline')} className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs font-semibold text-[var(--foreground)]">View Pipeline</button>}<button type="button" onClick={() => {setNewJobStage('shortlist');setIsNewJobOpen(true)}} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-foreground)]">Add or fetch a role</button></div></div>
                    ) : (
                      <>
                        <div className="flex items-end justify-between gap-3"><div><h2 className="text-sm font-semibold text-[var(--foreground)]">Roles to consider first</h2><p className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">Top {Math.min(6, rankedJobs.length)} of {rankedJobs.length} shortlisted roles</p></div><span className="hidden sm:inline text-[10px] font-mono text-[var(--muted-foreground)]">FIT ≠ HIRING PROBABILITY</span></div>
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                          {rankedJobs.slice(0, 6).map((job, index) => {
                            const assessment = assessments[job.id];
                            if (!assessment) return null;
                            const fit = assessment.factorAssessment?.overallRating ?? null;
                            const ratedFactors = (assessment.factorAssessment?.factors || []).filter(factor => factor.rating !== null);
                            const strongest = [...ratedFactors].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
                            const gap = assessment.factorAssessment?.priorityGaps?.[0];
                            const nextMove = getJobNextMove(job, assessment);
                            const applicationHref = normalizeExternalUrl(job.applyUrl) || (!job.applicationEmail ? normalizeExternalUrl(job.sourceUrl) : undefined);
                            const emailHref = job.applicationEmail ? 'mailto:' + job.applicationEmail + '?subject=' + encodeURIComponent('Application: ' + job.title + ' at ' + job.company) : undefined;
                            const stageLabel = STAGES.find(stage => stage.id === job.stage)?.label || job.stage;
                            return (
                              <article key={job.id} className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-500/50 hover:shadow-lg">
                                <div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--muted-foreground)]">{index + 1}. {job.company} · {job.industry}</p><h3 className="mt-1 text-base font-semibold leading-snug text-[var(--foreground)]">{job.title}</h3><p className="mt-1 text-[10px] text-[var(--muted-foreground)]">{job.location} · {job.workStyle} · {stageLabel}</p></div><div className="shrink-0 text-right"><p className="label-mono text-[var(--muted-foreground)]">Role fit</p><p className="mt-0.5 text-2xl font-bold font-mono tabular-nums text-[var(--foreground)]">{fit === null ? 'N/A' : fit}<span className="text-xs font-medium text-[var(--muted-foreground)]">{fit === null ? '' : '/10'}</span></p></div></div>
                                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--muted)]" aria-label={fit === null ? 'Role fit not scored' : 'Role fit ' + fit + ' out of 10'}><div className="h-full rounded-full bg-blue-500 transition-all duration-300" style={{width: (fit === null ? 0 : fit * 10) + '%'}}/></div>
                                <div className="mt-3 grid grid-cols-3 gap-2"><div className="rounded-lg bg-[var(--background)] px-2.5 py-2"><p className="label-mono text-[9px] text-[var(--muted-foreground)]">Confidence</p><p className="mt-1 text-[11px] font-semibold text-[var(--foreground)]">{assessment.evidenceConfidence}</p></div><div className="rounded-lg bg-[var(--background)] px-2.5 py-2"><p className="label-mono text-[9px] text-[var(--muted-foreground)]">Evidence</p><p className="mt-1 text-[11px] font-semibold font-mono tabular-nums text-[var(--foreground)]">{Math.round(assessment.evidenceCoverage || 0)}% · {assessment.factorAssessment?.ratedFactorCount ?? 0}/8</p></div><div className="rounded-lg bg-[var(--background)] px-2.5 py-2"><p className="label-mono text-[9px] text-[var(--muted-foreground)]">Eligibility</p><p className="mt-1 text-[10px] font-semibold leading-snug text-[var(--foreground)]">{assessment.factorAssessment?.eligibility.status || 'Needs review'}</p></div></div>
                                <div className="mt-3 grid grid-cols-2 gap-3"><div className="min-w-0"><p className="label-mono text-[9px] text-[var(--muted-foreground)]">Best-supported factor</p><p className="mt-1 truncate text-[11px] font-semibold text-[var(--foreground)]">{strongest ? strongest.label + ' · ' + strongest.rating + '/10' : 'Not enough evidence yet'}</p></div><div className="min-w-0"><p className="label-mono text-[9px] text-[var(--muted-foreground)]">Priority gap</p><p className="mt-1 truncate text-[11px] font-semibold text-[var(--foreground)]" title={gap || 'No specific gap identified'}>{gap || 'No specific gap identified'}</p></div></div>
                                <div className="mt-3 rounded-lg border border-[var(--border)] px-3 py-2.5"><p className="label-mono text-[9px] text-[var(--muted-foreground)]">Next move · {nextMove.label}</p><p className="mt-1 text-xs leading-relaxed text-[var(--foreground)]">{nextMove.text}</p></div>
                                <div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" onClick={() => handleSelectJob(job)} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-2 text-[11px] font-semibold text-[var(--primary-foreground)] hover:opacity-90">Open role plan <ArrowRight size={13}/></button><button type="button" onClick={() => setSelectedJobIdForSchedule(job.id)} className="rounded-lg border border-[var(--border)] px-3 py-2 text-[11px] font-semibold text-[var(--foreground)] hover:bg-[var(--muted)]">Schedule next move</button>{applicationHref ? <a href={applicationHref} target="_blank" rel="noopener noreferrer" onClick={event=>event.stopPropagation()} className="rounded-lg px-2 py-2 text-[11px] font-semibold text-blue-500 hover:underline">{normalizeExternalUrl(job.applyUrl) ? 'Apply ↗' : 'View source ↗'}</a> : emailHref ? <a href={emailHref} onClick={event=>event.stopPropagation()} className="rounded-lg px-2 py-2 text-[11px] font-semibold text-blue-500 hover:underline">Email employer ↗</a> : null}</div>
                              </article>
                            );
                          })}
                        </div>
                        {rankedJobs.length > 6 && <div className="text-center"><button type="button" onClick={() => setJobView('compare')} className="text-xs font-semibold text-blue-500 hover:underline">Inspect the remaining {rankedJobs.length - 6} roles in Compare</button></div>}
                      </>
                    )}
                  </section>
                )}
                {jobView === 'compare' && (
                  <section id="job-view-compare" aria-labelledby="job-view-tab-compare" tabIndex={0} className="space-y-3 outline-none">
                    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-2"><div><h2 className="text-sm font-semibold text-[var(--foreground)]">Evidence comparison</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">Fit is the weighted 1–10 assessment. Evidence coverage and confidence are separate measures. None of these is a hiring-probability estimate.</p></div><span className="shrink-0 font-mono text-[10px] text-[var(--muted-foreground)]">{comparedJobs.length} ROLES · CLICK A TITLE TO OPEN ITS ANALYSIS</span></div>
                    {comparedJobs.length === 0 ? <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--card)] p-8 text-center text-sm text-[var(--muted-foreground)]">No roles match the current filters.</div> : (
                      <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
                        <table className="w-full min-w-[1120px] border-collapse text-left">
                          <thead className="bg-[var(--background)]"><tr className="border-b border-[var(--border)]"><th className="px-4 py-3 label-mono text-[var(--muted-foreground)]">Role</th><th className="px-3 py-3 label-mono text-[var(--muted-foreground)]">Fit /10</th><th className="px-3 py-3 label-mono text-[var(--muted-foreground)]">Evidence</th><th className="px-3 py-3 label-mono text-[var(--muted-foreground)]">Eligibility</th><th className="px-3 py-3 label-mono text-[var(--muted-foreground)]">Stage</th><th className="px-3 py-3 label-mono text-[var(--muted-foreground)]">Compensation</th><th className="px-4 py-3 label-mono text-[var(--muted-foreground)]">Next move</th></tr></thead>
                          <tbody>
                            {comparedJobs.map(job => {
                              const assessment = assessments[job.id];
                              if (!assessment) return null;
                              const fit = assessment.factorAssessment?.overallRating ?? null;
                              const nextMove = getJobNextMove(job, assessment);
                              return (
                                <tr key={job.id} className="border-b border-[var(--border)] last:border-0 align-top hover:bg-[var(--background)] transition-colors">
                                  <td className="px-4 py-3"><button type="button" onClick={() => handleSelectJob(job)} className="max-w-[260px] text-left"><span className="block truncate text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">{job.company}</span><span className="mt-1 block text-sm font-semibold text-[var(--foreground)]">{job.title}</span><span className="mt-1 block truncate text-[10px] text-[var(--muted-foreground)]">{job.location} · {job.workStyle}</span></button></td>
                                  <td className="px-3 py-3"><span className="font-mono text-lg font-bold tabular-nums text-[var(--foreground)]">{fit === null ? 'N/A' : fit}<span className="text-[10px] font-medium text-[var(--muted-foreground)]">{fit === null ? '' : '/10'}</span></span><div className="mt-1 h-1 w-20 overflow-hidden rounded-full bg-[var(--muted)]"><div className="h-full rounded-full bg-blue-500" style={{width: (fit === null ? 0 : fit * 10) + '%'}}/></div><span className="mt-1 block text-[9px] text-[var(--muted-foreground)]">{assessment.factorAssessment?.overallLabel || 'Not enough evidence'}</span></td>
                                  <td className="px-3 py-3"><span className="block text-[11px] font-semibold text-[var(--foreground)]">{assessment.evidenceConfidence}</span><span className="mt-1 block font-mono text-[10px] text-[var(--muted-foreground)]">{Math.round(assessment.evidenceCoverage || 0)}% coverage</span><span className="block text-[9px] text-[var(--muted-foreground)]">{assessment.factorAssessment?.ratedFactorCount ?? 0}/8 factors rated</span></td>
                                  <td className="px-3 py-3"><span className="block max-w-[170px] text-[10px] leading-relaxed text-[var(--foreground)]">{assessment.factorAssessment?.eligibility.status || 'Needs verification'}</span>{assessment.factorAssessment?.eligibility.blockers?.length ? <span className="mt-1 block text-[9px] text-rose-500">{assessment.factorAssessment.eligibility.blockers.length} blocker(s) noted</span> : null}</td>
                                  <td className="px-3 py-3"><span className="inline-flex rounded-full border border-[var(--border)] px-2 py-1 text-[10px] text-[var(--foreground)]">{STAGES.find(stage => stage.id === job.stage)?.label || job.stage}</span></td>
                                  <td className="px-3 py-3"><span className="block text-[11px] font-semibold text-[var(--foreground)]">{job.salaryRange && job.salaryRange !== 'N/A' ? job.salaryRange : 'Not stated'}</span><span className="mt-1 block text-[9px] text-[var(--muted-foreground)]">{job.salaryCurrency || ''}{job.salaryPayPeriod && job.salaryPayPeriod !== 'Not stated' ? ' · ' + job.salaryPayPeriod : ''}</span></td>
                                  <td className="px-4 py-3"><span className="block text-[9px] font-semibold text-[var(--muted-foreground)]">{nextMove.label}</span><span className="mt-1 block max-w-[230px] text-[10px] leading-relaxed text-[var(--foreground)]">{nextMove.text}</span><button type="button" onClick={() => setSelectedJobIdForSchedule(job.id)} className="mt-2 text-[10px] font-semibold text-blue-500 hover:underline">Schedule next move</button></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}
                {jobView === 'pipeline' && (
                  <section id="job-view-pipeline" aria-labelledby="job-view-tab-pipeline" tabIndex={0} className="space-y-4 outline-none">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3"><div><h2 className="text-sm font-semibold text-[var(--foreground)]">Application pipeline</h2><p className="mt-0.5 text-xs text-[var(--muted-foreground)]">Drag roles between stages to update progress. Fit scores do not increase when a role moves stages.</p></div><span className="font-mono text-[10px] text-[var(--muted-foreground)]">{filteredJobs.length} FILTERED ROLES</span></div>
                    <div className="space-y-5">
                      {STAGES.map((stage) => {
                        const stageJobs = filteredJobs.filter((j) => j.stage === stage.id);
                        const isOver = activeOverStage === stage.id;
                        return (
                          <section key={stage.id} onDragOver={(e) => handleStageDragOver(e, stage.id)} onDrop={(e) => handleStageDrop(e, stage.id)} aria-label={stage.label + ' job lane'} className={'min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 transition-colors ' + (isOver ? 'border-blue-400 bg-blue-50/70 ring-2 ring-blue-500/20' : '')}>
                            <div className="flex items-center justify-between gap-3 pb-2"><div className="flex items-center gap-2"><h3 className="label-mono font-semibold tracking-[0.14em] text-[var(--muted-foreground)]">{stage.label}</h3><span className="rounded-full border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[var(--muted-foreground)]">{stageJobs.length}</span></div><span className="hidden sm:block text-[10px] text-[var(--muted-foreground)]">Drag a role here to update its stage</span></div>
                            <div role="region" aria-label={stage.label + ' roles, horizontally scrollable'} tabIndex={0} className="flex min-h-[150px] items-stretch gap-3 overflow-x-auto overscroll-x-contain rounded-xl pt-2 pb-3 scroll-smooth snap-x snap-mandatory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40">
                              {stageJobs.length === 0 ? <button type="button" onClick={() => {setNewJobStage(stage.id);setIsNewJobOpen(true)}} className="flex min-h-[140px] w-[min(340px,84vw)] shrink-0 snap-start flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--background)] p-6 text-center text-xs text-[var(--muted-foreground)] transition-all hover:border-blue-400"><span className="font-mono text-[10px] uppercase tracking-wider">Drop role here or click to add</span></button> : stageJobs.map(job => {
                                const assessment = assessments[job.id];
                                if (!assessment) return (
                                  <div key={job.id} className="w-[min(390px,86vw)] shrink-0 snap-start rounded-xl border border-dashed border-blue-200 bg-white/75 px-4 py-5">
                                    <p className="text-[10px] font-mono uppercase tracking-[0.12em] text-blue-700">Role imported</p>
                                    <p className="mt-2 text-sm font-semibold text-[#0b0f17]">{job.title}</p>
                                    <p className="mt-1 text-xs text-[#5b6475]">Calculating the evidence-based fit score in the background…</p>
                                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-2/5 animate-pulse rounded-full bg-blue-500" /></div>
                                  </div>
                                );
                                const matchingCount = (connectionsByJobId[job.id] || []).length;
                                return <div key={job.id} className="w-[min(390px,86vw)] shrink-0 snap-start"><JobCard job={job} assessment={assessment} matchingConnectionsCount={matchingCount} onSelect={handleSelectJob} onRemove={handleRemoveJob} onDragStart={handleDragStart} onDragEnd={handleDragEnd}/></div>;
                              })}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'opportunities' && (
            <motion.div key="opportunities" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-4}} transition={{duration:0.12}}>
              <OpportunitiesView
                opportunities={opportunities}
                profile={profile}
                onAddOpportunity={handleAddOpportunity}
                onUpdateOpportunity={handleUpdateOpportunity}
                onDeleteOpportunity={handleDeleteOpportunity}
                onScheduleOpportunity={handleScheduleOpportunity}
                onUnscheduleOpportunity={handleUnscheduleOpportunity}
                openOpportunityId={opportunityToOpenId}
                onClearOpenOpportunity={handleClearOpenOpportunity}
              />
            </motion.div>
          )}

          {activeTab === 'schedule' && (
            <motion.div
              key="schedule"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              <ScheduleView
                scheduledJobs={scheduledJobs}
                unscheduledShortlistJobs={unscheduledShortlistJobs}
                scheduledOpportunities={scheduledOpportunities}
                unscheduledOpportunities={unscheduledOpportunities}
                assessments={assessments}
                onSelectJob={(j) => setSelectedJobIdForDetail(j.id)}
                onScheduleJob={(j) => setSelectedJobIdForSchedule(j.id)}
                onUnscheduleJob={handleUnscheduleJob}
                onMarkApplied={(jobId) => handleStageChange(jobId, 'applied')}
                onGoToCanvas={() => setActiveTab('canvas')}
                onDropJob={handleScheduleDrop}
                onSelectOpportunity={(o) => { setOpportunityToOpenId(o.id); setActiveTab('opportunities'); }}
                onScheduleOpportunity={(o) => setSelectedOpportunityIdForSchedule(o.id)}
                onUnscheduleOpportunity={handleUnscheduleOpportunity}
              />
            </motion.div>
          )}

          {activeTab === 'network' && (
            <motion.div
              key="network"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              <LinkedInNetworkView
                connections={connections}
                jobs={jobs}
                prefillDraft={networkPrefill}
                onClearPrefill={() => setNetworkPrefill(null)}
                onAddConnection={handleAddConnection}
                onUpdateStatus={handleUpdateConnectionStatus}
                onUpdateAction={handleUpdateConnectionAction}
                onUpdateNotes={handleUpdateConnectionNotes}
                onUpdateProfileImage={handleUpdateConnectionProfileImage}
                onDeleteConnection={handleDeleteConnection}
                onSelectJob={(j) => setSelectedJobIdForDetail(j.id)}
              />
            </motion.div>
          )}

          {activeTab === 'artifacts' && (
            <motion.div key="artifacts" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-4}} transition={{duration:0.12}}>
              <ArtifactsView jobs={jobs} profile={profile} onSelectJob={j=>setSelectedJobIdForDetail(j.id)}/>
            </motion.div>
          )}

          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              <ImpactDashboard
                jobs={jobs}
                connections={connections}
                assessments={assessments}
                onNavigateToSchedule={() => setActiveTab('schedule')}
                onNavigateToNetwork={() => setActiveTab('network')}
                onSelectJob={(j) => setSelectedJobIdForDetail(j.id)}
              />
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
            >
              <ProfileVaultView
                profile={profile}
                jobs={jobs}
                connections={connections}
                opportunities={opportunities}
                assessments={assessments}
                onOpenCalibration={() => setIsAssessmentOpen(true)}
                onImportCvProfile={handleImportCvProfile}
                onImportVault={handleImportVault}
                onResetWorkspace={handleResetWorkspace}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <FloatingDock
        activeTab={activeTab}
        onTabChange={setActiveTab}
        canvasCount={jobs.length}
        scheduledCount={scheduledJobs.length + scheduledOpportunities.length}
        networkCount={connections.length}
        onDropJob={handleScheduleDrop}
      />

      {isDraggingFileOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#f4f6f9]/90 px-6 backdrop-blur-md">
          <div className="rounded-2xl border border-dashed border-blue-500/50 bg-white/95 px-10 py-9 text-center shadow-xl">
            <p className="text-[16px] font-semibold text-[#0b0f17]">Drop Job Description File</p>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5b6475]">
              .txt · .md · .html — parses role, industry, comp & skills automatically
            </p>
          </div>
        </div>
      )}

      <JobDetailModal
        job={selectedJobForDetail}
        assessment={selectedJobForDetail ? assessments[selectedJobForDetail.id] : undefined}
        profile={profile}
        onUpdateClarification={handleJobClarification}
        matchingConnections={
          selectedJobForDetail ? connectionsByJobId[selectedJobForDetail.id] || [] : []
        }
        onClose={() => setSelectedJobIdForDetail(null)}
        onScheduleClick={(job) => {
          setSelectedJobIdForDetail(null);
          setSelectedJobIdForSchedule(job.id);
        }}
        onUnschedule={handleUnscheduleJob}
        onStageChange={handleStageChange}
        onSaveLinks={handleSaveJobLinks}
        onGoToNetwork={() => setActiveTab('network')}
        onQuickAddConnection={handleQuickAddConnection}
      />

      <ScheduleModal
        job={selectedJobForSchedule}
        onClose={() => setSelectedJobIdForSchedule(null)}
        onConfirmSchedule={handleConfirmSchedule}
      />

      <OpportunityScheduleModal
        opportunity={selectedOpportunityForSchedule}
        onClose={() => setSelectedOpportunityIdForSchedule(null)}
        onConfirm={handleConfirmOpportunitySchedule}
      />

      <AssessmentModal
        currentProfile={profile}
        isOpen={isAssessmentOpen}
        onClose={() => setIsAssessmentOpen(false)}
        onSaveProfile={(updatedProfile) => {
          setProfile(updatedProfile);
          showToast('Career DNA saved & all fit scores recomputed.');
        }}
      />

      <AddJobModal
        isOpen={isNewJobOpen}
        defaultStage={newJobStage}
        onClose={() => setIsNewJobOpen(false)}
        onAddJob={handleAddJob}
      />
    </div>
  );
}

export default function HomePage() {
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  if (!isClient) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] flex items-center justify-center">
        <div className="font-mono text-xs text-[#5b6475]">Loading LetsJob workspace...</div>
      </div>
    );
  }

  return <WorkspaceClient />;
}
