'use client';

import React, { useMemo, useState } from 'react';
import { Job, JobAssessmentResult, UserProfileAssessment, LinkedInConnection } from '@/lib/types';
import { findJobsForConnection } from '@/lib/assessment-engine';
import { AlertTriangle, ArrowUpRight, BarChart3, BriefcaseBusiness, CircleHelp, Layers3, Network, Target, TrendingUp } from 'lucide-react';

interface ImpactDashboardProps {
  jobs: Job[];
  connections: LinkedInConnection[];
  assessments: Record<string, JobAssessmentResult>;
  profile: UserProfileAssessment;
  onNavigateToSchedule: () => void;
  onNavigateToNetwork: () => void;
  onSelectJob: (job: Job) => void;
}

type DecisionFilter = 'all' | 'priority' | 'validate' | 'caution' | 'unrated';
type StageFilter = 'all' | Job['stage'];
type RankedRow = { job: Job; assessment: JobAssessmentResult };

const confidenceRank: Record<JobAssessmentResult['evidenceConfidence'], number> = { High: 3, Moderate: 2, Low: 1, Insufficient: 0 };

function isCaution(row: RankedRow): boolean {
  return row.assessment.decisionLabel === 'High practical friction' ||
    row.assessment.factorAssessment?.eligibility.status === 'Potential blocker';
}
function isValidate(row: RankedRow): boolean {
  return row.assessment.decisionLabel === 'Validate before prioritizing' ||
    row.assessment.factorAssessment?.eligibility.status === 'Needs verification' ||
    row.assessment.evidenceConfidence === 'Low' || row.assessment.evidenceConfidence === 'Insufficient';
}
function isPriority(row: RankedRow): boolean {
  return row.assessment.decisionLabel === 'Priority application' || row.assessment.decisionLabel === 'Credible stretch';
}
function tone(row: RankedRow): string {
  if (isCaution(row)) return 'border-rose-200 bg-rose-50 text-rose-800';
  if (row.assessment.decisionLabel === 'Priority application') return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  if (row.assessment.decisionLabel === 'Credible stretch') return 'border-blue-200 bg-blue-50 text-blue-800';
  if (isValidate(row)) return 'border-amber-200 bg-amber-50 text-amber-900';
  return 'border-slate-200 bg-slate-50 text-slate-700';
}
function stageLabel(stage: Job['stage']): string {
  return stage === 'shortlist' ? 'Shortlist' : stage === 'applied' ? 'Applied' : stage === 'interview' ? 'Interview' : 'Offer';
}

function ImpactDashboard({ jobs, connections, assessments, profile, onNavigateToSchedule, onNavigateToNetwork, onSelectJob }: ImpactDashboardProps) {
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [decisionFilter, setDecisionFilter] = useState<DecisionFilter>('all');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');

  const ranked = useMemo(() => jobs
    .map(job => ({ job, assessment: assessments[job.id] }))
    .filter((row): row is RankedRow => Boolean(row.assessment))
    .sort((a, b) => {
      const scoreA = a.assessment.factorAssessment?.overallRating ?? -1;
      const scoreB = b.assessment.factorAssessment?.overallRating ?? -1;
      return scoreB - scoreA ||
        confidenceRank[b.assessment.evidenceConfidence] - confidenceRank[a.assessment.evidenceConfidence] ||
        a.job.title.localeCompare(b.job.title);
    }), [jobs, assessments]);

  const filtered = useMemo(() => ranked.filter(row => {
    if (stageFilter !== 'all' && row.job.stage !== stageFilter) return false;
    if (decisionFilter === 'priority' && !isPriority(row)) return false;
    if (decisionFilter === 'validate' && !isValidate(row)) return false;
    if (decisionFilter === 'caution' && !isCaution(row)) return false;
    if (decisionFilter === 'unrated' && row.assessment.factorAssessment?.overallRating !== null) return false;
    return true;
  }), [ranked, decisionFilter, stageFilter]);

  const selected = ranked.find(row => row.job.id === selectedJobId) || filtered[0] || ranked[0] || null;
  const selectedFit = selected?.assessment.factorAssessment;
  const selectedPath = selected?.assessment.applicationPathway;

  const portfolio = useMemo(() => {
    const scored = ranked.filter(row => row.assessment.factorAssessment?.overallRating !== null && row.assessment.factorAssessment?.overallRating !== undefined);
    const mean = scored.length
      ? Math.round(scored.reduce((sum, row) => sum + (row.assessment.factorAssessment?.overallRating || 0), 0) / scored.length * 10) / 10
      : null;
    return {
      scored: scored.length,
      mean,
      priority: ranked.filter(isPriority).length,
      needsVerification: ranked.filter(isValidate).length,
      blocked: ranked.filter(isCaution).length
    };
  }, [ranked]);

  const stages = useMemo(() => ([
    { id: 'shortlist' as const, label: 'Shortlist', count: jobs.filter(job => job.stage === 'shortlist').length },
    { id: 'applied' as const, label: 'Applied', count: jobs.filter(job => job.stage === 'applied').length },
    { id: 'interview' as const, label: 'Interview', count: jobs.filter(job => job.stage === 'interview').length },
    { id: 'offer' as const, label: 'Offer', count: jobs.filter(job => job.stage === 'offer').length }
  ]), [jobs]);
  const stageMax = Math.max(1, ...stages.map(stage => stage.count));

  const networkRows = useMemo(() => connections
    .map(person => ({ person, relatedJobs: findJobsForConnection(person, jobs) }))
    .filter(row => row.relatedJobs.length > 0)
    .sort((a, b) => {
      const statusRank = (status: LinkedInConnection['actionStatus']) =>
        status === 'Connected / Engaged' ? 5 :
          status === 'Warm Intro Active' ? 4 :
            status === 'Invite for Warm Session' ? 3 :
              status === 'Make Project Proposal' ? 2 : 1;
      return statusRank(b.person.actionStatus) - statusRank(a.person.actionStatus) ||
        b.relatedJobs.length - a.relatedJobs.length ||
        a.person.name.localeCompare(b.person.name);
    }), [connections, jobs]);

  const linkedRoleCount = useMemo(
    () => new Set(networkRows.flatMap(row => row.relatedJobs.map(job => job.id))).size,
    [networkRows]
  );
  const engagedContactCount = networkRows.filter(row =>
    row.person.actionStatus === 'Connected / Engaged' || row.person.actionStatus === 'Warm Intro Active'
  ).length;

  const selectJob = (job: Job) => setSelectedJobId(job.id);

  return (
    <div className="mx-auto max-w-7xl space-y-5 py-4 sm:py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--muted-foreground)]">Decision intelligence</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Analysis</h1>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            {ranked.length} roles · {portfolio.scored} scoreable · evidence, execution and access kept separate
          </p>
        </div>
        <button type="button" onClick={onNavigateToSchedule} className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium hover:bg-[var(--muted)]">
          <BriefcaseBusiness size={14}/> Open action schedule <ArrowUpRight size={13}/>
        </button>
      </header>

      {/* 1. Portfolio ranking */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2"><Target size={16} className="text-[var(--muted-foreground)]"/><p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--muted-foreground)]">01 · Portfolio ranking</p></div>
            <h2 className="mt-1 text-base font-semibold">Which roles merit your next hour?</h2>
            <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">Ranked by evidence-adjusted role fit, then confidence. A high score is not a hiring probability.</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', 'All'],
              ['priority', 'Priority / stretch'],
              ['validate', 'Needs validation'],
              ['caution', 'Caution'],
              ['unrated', 'Not scored']
            ] as [DecisionFilter, string][]).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setDecisionFilter(value)} aria-pressed={decisionFilter === value}
                className={'rounded-full border px-2.5 py-1.5 text-[10px] ' + (decisionFilter === value ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]' : 'border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--muted)]')}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 pt-3 sm:px-5">
          <span className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">Stage</span>
          {(['all', 'shortlist', 'applied', 'interview', 'offer'] as StageFilter[]).map(stage => (
            <button key={stage} type="button" onClick={() => setStageFilter(stage)} aria-pressed={stageFilter === stage}
              className={'rounded-md px-2 py-1 text-[10px] ' + (stageFilter === stage ? 'bg-[var(--muted)] font-semibold text-[var(--foreground)]' : 'text-[var(--muted-foreground)] hover:bg-[var(--muted)]')}>
              {stage === 'all' ? 'All stages' : stageLabel(stage)}
            </button>
          ))}
          {(decisionFilter !== 'all' || stageFilter !== 'all') && <button type="button" onClick={() => { setDecisionFilter('all'); setStageFilter('all'); }} className="ml-auto text-[10px] underline text-[var(--muted-foreground)]">Reset</button>}
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--muted-foreground)]">No jobs match these filters. Reset the view to see the full portfolio.</div>
        ) : (
          <div className="max-h-[430px] overflow-y-auto p-2 sm:p-3">
            {filtered.map((row, index) => {
              const fit = row.assessment.factorAssessment;
              const score = fit?.overallRating;
              const active = selected?.job.id === row.job.id;
              return (
                <button key={row.job.id} type="button" onClick={() => selectJob(row.job)} aria-pressed={active}
                  className={'grid w-full grid-cols-[minmax(0,1fr)_62px] items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors sm:grid-cols-[minmax(0,1fr)_88px_145px] ' + (active ? 'bg-[var(--muted)] ring-1 ring-inset ring-[var(--primary)]/25' : 'hover:bg-[var(--muted)]/60')}>
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="font-mono text-[10px] text-[var(--muted-foreground)]">{String(index + 1).padStart(2, '0')}</span>
                      <span className="truncate text-xs font-semibold text-[var(--foreground)]">{row.job.title}</span>
                    </span>
                    <span className="mt-1 block truncate pl-6 text-[10px] text-[var(--muted-foreground)]">{row.job.company} · {row.job.location || 'Location not stated'}</span>
                    <span className="mt-1 block truncate pl-6 text-[10px] text-[var(--muted-foreground)] sm:hidden">{row.assessment.decisionLabel}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-mono text-lg font-semibold tabular-nums">{score == null ? 'N/R' : score}<span className="text-[10px] text-[var(--muted-foreground)]">{score == null ? '' : '/10'}</span></span>
                    <span className="block text-[9px] text-[var(--muted-foreground)]">{fit?.ratedFactorCount || 0}/10 factors</span>
                  </span>
                  <span className="hidden min-w-0 sm:block">
                    <span className={'inline-flex max-w-full truncate rounded-full border px-2 py-1 text-[9px] font-medium ' + tone(row)}>{row.assessment.decisionLabel}</span>
                    <span className="mt-1 block text-[9px] text-[var(--muted-foreground)]">{row.assessment.evidenceConfidence} evidence confidence</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
        {/* 2. Selected-job factor profile and application pathway */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2"><Layers3 size={16} className="text-[var(--muted-foreground)]"/><p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--muted-foreground)]">02 · Score anatomy</p></div>
              <h2 className="mt-1 text-base font-semibold">{selected ? selected.job.title : 'Select a role'}</h2>
              <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">{selected ? selected.job.company : 'Choose a job from the ranking above.'}</p>
            </div>
            {selected && <div className="text-right"><p className="font-mono text-2xl font-semibold tabular-nums">{selectedFit?.overallRating == null ? 'N/R' : selectedFit.overallRating + '/10'}</p><p className="text-[9px] text-[var(--muted-foreground)]">{selected.assessment.evidenceConfidence} confidence</p></div>}
          </div>
          {selected && selectedFit ? (
            <>
              <div className="mt-4 space-y-2.5">
                {selectedFit.factors.slice().sort((a, b) => b.weight - a.weight).map(factor => (
                  <div key={factor.id} className="grid grid-cols-[minmax(105px,.82fr)_minmax(90px,1.2fr)_42px] items-center gap-2">
                    <div className="min-w-0"><p className="truncate text-[10px] font-medium">{factor.label}</p><p className="text-[9px] text-[var(--muted-foreground)]">Weight {factor.weight}</p></div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--muted)]">
                      {factor.rating !== null && <div className="h-full rounded-full bg-[var(--primary)]" style={{ width: (factor.rating * 10) + '%' }}/>}
                    </div>
                    <p className="text-right font-mono text-[10px] tabular-nums">{factor.rating === null ? 'N/R' : factor.rating + '/10'}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3 text-[10px]">
                <span className={'rounded-full border px-2 py-1 ' + (selectedFit.eligibility.status === 'Potential blocker' ? 'border-rose-200 bg-rose-50 text-rose-800' : selectedFit.eligibility.status === 'Needs verification' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-[var(--border)] text-[var(--muted-foreground)]')}>{selectedFit.eligibility.status}</span>
                <span className="text-[var(--muted-foreground)]">{selectedFit.ratedFactorCount}/10 factors evidenced · {selectedFit.confidence} confidence</span>
              </div>
              {selectedPath && (
                <div className="mt-4 rounded-xl bg-[var(--background)] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">Role-specific pathway</p>
                    <span className="text-[9px] font-semibold text-[var(--muted-foreground)]">{selectedPath.applicationReadiness}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold">{selectedPath.summary}</p>
                  <ol className="mt-2 space-y-2">
                    {selectedPath.steps.map((step, index) => <li key={step} className="flex gap-2 text-[10px] leading-4 text-[var(--muted-foreground)]"><span className="font-mono text-[var(--foreground)]">{index + 1}.</span><span>{step}</span></li>)}
                  </ol>
                </div>
              )}
              <button type="button" onClick={() => onSelectJob(selected.job)} className="mt-3 inline-flex items-center gap-1.5 text-[10px] font-semibold text-[var(--foreground)] underline underline-offset-4">Open full evidence and job-specific questions <ArrowUpRight size={12}/></button>
            </>
          ) : (
            <p className="mt-5 text-xs text-[var(--muted-foreground)]">This job does not yet have enough information for a factor-level assessment.</p>
          )}
        </section>

        {/* 3. Fit and confidence matrix */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
          <div className="flex items-center gap-2"><BarChart3 size={16} className="text-[var(--muted-foreground)]"/><p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--muted-foreground)]">03 · Decision matrix</p></div>
          <h2 className="mt-1 text-base font-semibold">Fit is not confidence</h2>
          <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">Higher is better on both axes. Select a dot to inspect that role. Practical blockers remain separate.</p>
          <div className="relative mt-4 h-[250px] rounded-xl border border-[var(--border)] bg-[var(--background)]"
            style={{ backgroundImage: 'linear-gradient(to right, transparent 49.7%, var(--border) 50%, transparent 50.3%), linear-gradient(to bottom, transparent 49.7%, var(--border) 50%, transparent 50.3%)' }}>
            <span className="absolute left-2 top-2 text-[9px] text-[var(--muted-foreground)]">High evidence</span>
            <span className="absolute bottom-2 left-2 text-[9px] text-[var(--muted-foreground)]">Low evidence</span>
            <span className="absolute bottom-2 right-2 text-[9px] text-[var(--muted-foreground)]">High fit →</span>
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[8px] text-[var(--muted-foreground)]">1/10</span>
            {ranked.filter(row => row.assessment.factorAssessment?.overallRating !== null && row.assessment.factorAssessment?.overallRating !== undefined && row.assessment.evidenceConfidence !== 'Insufficient').map(row => {
              const score = row.assessment.factorAssessment?.overallRating || 1;
              const confidenceLevel = row.assessment.evidenceConfidence === 'High' ? 82 : row.assessment.evidenceConfidence === 'Moderate' ? 54 : 25;
              const risky = isCaution(row);
              const active = selected?.job.id === row.job.id;
              const x = Math.max(5, Math.min(95, ((score - 1) / 9) * 90 + 5));
              return (
                <button key={row.job.id} type="button" onClick={() => selectJob(row.job)} title={row.job.title + ' · ' + score + '/10 · ' + row.assessment.evidenceConfidence + ' confidence'}
                  aria-label={'Select ' + row.job.title + ', fit ' + score + ' out of 10, ' + row.assessment.evidenceConfidence + ' confidence'}
                  className={'absolute flex h-7 min-w-7 -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border-2 px-1 text-[9px] font-bold shadow-sm transition-transform hover:z-10 hover:scale-125 ' + (risky ? 'border-rose-500 bg-rose-100 text-rose-900' : active ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]' : 'border-slate-500 bg-white text-slate-800')}
                  style={{ left: x + '%', bottom: confidenceLevel + '%' }}>
                  {score}
                </button>
              );
            })}
            {ranked.filter(row => row.assessment.factorAssessment?.overallRating == null || row.assessment.evidenceConfidence === 'Insufficient').length > 0 && (
              <div className="absolute right-2 top-2 rounded-md border border-[var(--border)] bg-[var(--card)]/90 px-2 py-1 text-[9px] text-[var(--muted-foreground)]">
                {ranked.filter(row => row.assessment.factorAssessment?.overallRating == null || row.assessment.evidenceConfidence === 'Insufficient').length} role(s) outside matrix: not yet scoreable
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[9px] text-[var(--muted-foreground)]">
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full border border-slate-500 bg-white"/> Standard assessment</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full border border-rose-500 bg-rose-100"/> Practical blocker / hard conflict</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full border border-[var(--primary)] bg-[var(--primary)]"/> Selected role</span>
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* 4. Application pipeline */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
          <div className="flex items-center gap-2"><TrendingUp size={16} className="text-[var(--muted-foreground)]"/><p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--muted-foreground)]">04 · Application pipeline</p></div>
          <h2 className="mt-1 text-base font-semibold">Where effort is currently allocated</h2>
          <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">Current stage counts, not conversion rates. Select a stage to filter the portfolio ranking.</p>
          <div className="mt-4 space-y-3">
            {stages.map(stage => (
              <button key={stage.id} type="button" onClick={() => { setStageFilter(stageFilter === stage.id ? 'all' : stage.id); setDecisionFilter('all'); }} aria-pressed={stageFilter === stage.id}
                className="grid w-full grid-cols-[76px_minmax(0,1fr)_32px] items-center gap-3 text-left">
                <span className="text-[10px] font-medium">{stage.label}</span>
                <span className="h-3 overflow-hidden rounded-full bg-[var(--muted)]">
                  <span className={'block h-full rounded-full transition-all ' + (stageFilter === stage.id ? 'bg-[var(--primary)]' : 'bg-slate-400')} style={{ width: (stage.count / stageMax * 100) + '%' }}/>
                </span>
                <span className="text-right font-mono text-xs tabular-nums">{stage.count}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
            <div><p className="font-mono text-lg font-semibold">{portfolio.priority}</p><p className="text-[9px] text-[var(--muted-foreground)]">Priority / stretch</p></div>
            <div><p className="font-mono text-lg font-semibold">{portfolio.needsVerification}</p><p className="text-[9px] text-[var(--muted-foreground)]">Need validation</p></div>
            <div><p className="font-mono text-lg font-semibold">{portfolio.blocked}</p><p className="text-[9px] text-[var(--muted-foreground)]">Caution</p></div>
          </div>
        </section>

        {/* 5. Contact-to-job coverage */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2"><Network size={16} className="text-[var(--muted-foreground)]"/><p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--muted-foreground)]">05 · Network leverage</p></div>
              <h2 className="mt-1 text-base font-semibold">Where your contacts overlap with jobs</h2>
              <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">Employer-name matches only. These are potential research routes, not confirmed referrals.</p>
            </div>
            <button type="button" onClick={onNavigateToNetwork} className="inline-flex items-center gap-1 text-[10px] font-semibold underline underline-offset-4">Open Network <ArrowUpRight size={12}/></button>
          </div>
          <div className="mt-3 flex flex-wrap gap-4 border-b border-[var(--border)] pb-3">
            <div><p className="font-mono text-xl font-semibold">{networkRows.length}</p><p className="text-[9px] text-[var(--muted-foreground)]">Contacts linked to jobs</p></div>
            <div><p className="font-mono text-xl font-semibold">{linkedRoleCount}</p><p className="text-[9px] text-[var(--muted-foreground)]">Distinct roles covered</p></div>
            <div><p className="font-mono text-xl font-semibold">{engagedContactCount}</p><p className="text-[9px] text-[var(--muted-foreground)]">Warm / engaged status</p></div>
          </div>
          {networkRows.length ? (
            <div className="mt-2 divide-y divide-[var(--border)]">
              {networkRows.slice(0, 4).map(({ person, relatedJobs }) => (
                <div key={person.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{person.name}</p>
                    <p className="truncate text-[10px] text-[var(--muted-foreground)]">{person.role} · {person.company}</p>
                    <p className="mt-1 line-clamp-2 text-[10px] text-[var(--muted-foreground)]">{relatedJobs.slice(0, 2).map(job => job.title).join(' · ')}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-semibold">{relatedJobs.length} role{relatedJobs.length === 1 ? '' : 's'}</p>
                    <p className="max-w-28 truncate text-[9px] text-[var(--muted-foreground)]">{person.actionStatus}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center"><CircleHelp size={18} className="mx-auto text-[var(--muted-foreground)]"/><p className="mt-2 text-xs font-medium">No current employer matches</p><p className="mt-1 text-[10px] text-[var(--muted-foreground)]">Add a contact at an employer already represented in your job portfolio to create a research route.</p></div>
          )}
          <p className="mt-2 text-[9px] leading-4 text-[var(--muted-foreground)]">Relationship status changes execution progress only. A contact match never increases a job’s role-fit rating.</p>
        </section>
      </div>

      <p className="px-1 text-[10px] leading-4 text-[var(--muted-foreground)]">
        Assessment integrity: ten weighted factors, whole-number 1–10 alignment, and separate evidence confidence. Unknown facts remain unscored. Employer access, hiring probability and application success are not inferred from these data.
      </p>
    </div>
  );
}

export default React.memo(ImpactDashboard);
