'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Job, JobAssessmentResult } from '@/lib/types';
import { getIndustryVisual, STATUS_ASSURANCE_META } from '@/lib/industry-meta';
import StoredImage from './StoredImage';
import { X, Users, CalendarCheck2, ExternalLink, Building2, Briefcase } from 'lucide-react';
import { normalizeExternalUrl } from '@/lib/job-links';

interface JobCardProps {
  job: Job;
  assessment: JobAssessmentResult;
  matchingConnectionsCount?: number;
  onSelect: (job: Job) => void;
  onRemove?: (jobId: string) => void;
  onDragStart?: (e: React.DragEvent, job: Job) => void;
  onDragEnd?: (e: React.DragEvent) => void;
}

function JobCard({
  job,
  assessment,
  matchingConnectionsCount = 0,
  onSelect,
  onRemove,
  onDragStart,
  onDragEnd
}: JobCardProps) {
  const industryToken = getIndustryVisual(job.industry);
  const statusMeta = STATUS_ASSURANCE_META[job.statusAssurance || 'unscheduled'];
  const directApplyUrl = normalizeExternalUrl(job.applyUrl);
  const postingUrl = normalizeExternalUrl(job.sourceUrl);
  const applicationUrl = directApplyUrl || (!job.applicationEmail ? postingUrl : undefined);
  const companyUrl = normalizeExternalUrl(job.companyUrl);
  const applicationLabel = directApplyUrl ? 'Apply now' : applicationUrl ? 'View posting' : job.applicationEmail ? 'Apply by email' : 'Add application link';
  const emailHref = job.applicationEmail ? `mailto:${job.applicationEmail}?subject=${encodeURIComponent(`Application: ${job.title} at ${job.company}`)}` : undefined;

  const getDeadlineMeta = (deadline?: string) => {
    if (!deadline) return { label: 'No deadline stated', color: 'text-slate-400' };
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const d = new Date(deadline);
    if (isNaN(d.getTime())) return { label: deadline, color: 'text-slate-500' };
    d.setHours(0, 0, 0, 0);
    const diffDays = Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return { label: 'Past due', color: 'text-rose-600 font-semibold' };
    if (diffDays === 0) return { label: 'Due today', color: 'text-blue-600 font-semibold' };
    if (diffDays === 1) return { label: 'Tomorrow', color: 'text-blue-600' };
    if (diffDays <= 4) return { label: `${diffDays}d left`, color: 'text-blue-600' };
    return { label: `${diffDays}d`, color: 'text-slate-500' };
  };

  const deadlineMeta = getDeadlineMeta(job.scheduledData?.appointedDate || job.deadline);
  const eligibility = assessment.factorAssessment?.eligibility;
  const gateDecision = eligibility?.assessmentDecision || (eligibility?.blockers?.length ? 'No' : 'Yes');
  const gateReason = eligibility?.decisionReasons?.[0] || eligibility?.blockers?.[0] || eligibility?.caveats?.[0] || eligibility?.uncertainties?.[0] || 'No known hard work or eligibility conflict recorded.';
  const detailsList = [
    { label: 'Salary', value: `${job.salaryRange || 'N/A'}${job.salaryPayPeriod && job.salaryPayPeriod !== 'Not stated' ? ` / ${job.salaryPayPeriod.toLowerCase()}` : ''}` },
    { label: 'Location', value: job.location || 'Not stated' },
    { label: 'Work arrangement', value: job.workStyle || 'Not stated' },
    { label: 'Seniority', value: job.experienceLevel || 'Not stated' },
    { label: 'Employment', value: job.type || 'Not stated' },
    { label: 'Industry', value: `${job.industry || 'Unclassified'}${job.industryEvidence === 'Inferred' ? ' (inferred)' : job.industryEvidence === 'Stated' ? ' (stated)' : ''}` }
  ];

  return (
    <motion.article
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      draggable
      onDragStart={(e) => onDragStart && onDragStart(e as unknown as React.DragEvent, job)}
      onDragEnd={onDragEnd as unknown as () => void}
      onClick={() => onSelect(job)}
      className={`group/card relative rounded-xl border border-[#dce2ec] ${industryToken.railClass} bg-white/88 backdrop-blur-md px-3.5 py-3 transition-all duration-150 hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_14px_28px_-16px_rgba(11,15,23,0.18)] hover:z-30 cursor-pointer select-none`}
    >
      {onRemove && (
        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove(job.id);
          }}
          aria-label={`Remove ${job.company} ${job.title}`}
          className="absolute -right-2 -top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-[#dce2ec] bg-white text-slate-400 opacity-0 transition-opacity duration-150 hover:text-rose-600 hover:border-rose-200 group-hover/card:opacity-100 shadow-xs"
        >
          <X className="w-3 h-3" />
        </button>
      )}

      {/* Employer identity and primary role are the first visual anchor. */}
      <div className="flex items-start gap-2.5">
        <StoredImage src={job.companyLogoUrl} alt={`${job.company} logo`} className="h-10 w-10 shrink-0 rounded-lg border border-[#e2e8f0] bg-white object-contain p-1" fallback={<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e2e8f0] bg-slate-50 text-[11px] font-bold text-slate-500">{job.company.slice(0,2).toUpperCase()}</div>} />
        <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 font-mono text-[10px]">
          <span className="truncate uppercase tracking-[0.11em] text-[#0b0f17] font-semibold">
            {job.company}
          </span>
          <span className="text-slate-300 shrink-0" aria-hidden="true">·</span>
          <span className={`truncate font-medium ${industryToken.textClass}`}>
            {industryToken.shortLabel}
          </span>
        </div>

        <span className={`shrink-0 font-mono text-[10px] tabular-nums ${deadlineMeta.color}`}>
          {job.scheduledData?.appointedDate
            ? `Lock ${job.scheduledData.appointedDate.slice(5)}`
            : deadlineMeta.label}
        </span>
      </div>
      <h3 className="mt-1.5 text-[14px] font-semibold leading-snug tracking-[-0.014em] text-[#0b0f17] group-hover/card:text-blue-700 transition-colors">{job.title}</h3>
        </div>
      </div>

      {/* Clean Unboxed Metadata Line */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10.5px] leading-none text-[#5b6475]">
        {detailsList.map((d, idx) => (
          <span key={idx} className="flex items-center gap-1" title={d.label}>
            {idx > 0 && <span className="text-slate-300" aria-hidden="true">·</span>}
            <span className="max-w-[160px] truncate"><span className="text-[#8892a2]">{d.label}: </span>{d.value}</span>
          </span>
        ))}
      </div>

      {/* Direct job destinations stay available without opening the detail modal. */}
      <div className="mt-2 flex flex-wrap items-center gap-2" onClick={(event) => event.stopPropagation()}>
        {applicationUrl ? (
          <a href={applicationUrl} target="_blank" rel="noopener noreferrer" aria-label={`${applicationLabel}: ${job.title} at ${job.company}`} className="inline-flex items-center gap-1.5 rounded-md bg-[#0b0f17] px-2.5 py-1.5 text-[10px] font-semibold text-white transition-colors hover:bg-blue-700">
            <Briefcase className="h-3 w-3" /> {applicationLabel} <ExternalLink className="h-3 w-3" />
          </a>
        ) : emailHref ? (
          <a href={emailHref} onClick={event=>event.stopPropagation()} aria-label={`Email ${job.company} about ${job.title}`} className="inline-flex items-center gap-1.5 rounded-md bg-[#0b0f17] px-2.5 py-1.5 text-[10px] font-semibold text-white hover:bg-blue-700"><Briefcase className="h-3 w-3"/> Apply by email</a>
        ) : (
          <button type="button" onClick={() => onSelect(job)} className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-blue-300 px-2.5 py-1.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50">
            <Briefcase className="h-3 w-3" /> {applicationLabel}
          </button>
        )}
        {job.applicationEmail && directApplyUrl && <a href={emailHref} onClick={event=>event.stopPropagation()} className="inline-flex items-center gap-1.5 rounded-md border border-[#dce2ec] px-2.5 py-1.5 text-[10px] font-semibold text-[#43506a] hover:bg-slate-50">Email employer</a>}
        {job.applicationEmail && postingUrl && !directApplyUrl && <a href={postingUrl} target="_blank" rel="noopener noreferrer" onClick={event=>event.stopPropagation()} className="inline-flex items-center gap-1.5 rounded-md border border-[#dce2ec] px-2.5 py-1.5 text-[10px] font-semibold text-[#43506a] hover:bg-slate-50">View post <ExternalLink className="h-3 w-3"/></a>}
        {companyUrl ? (
          <a href={companyUrl} target="_blank" rel="noopener noreferrer" aria-label={`Company website: ${job.company}`} className="inline-flex items-center gap-1.5 rounded-md border border-[#dce2ec] px-2.5 py-1.5 text-[10px] font-semibold text-[#43506a] hover:border-slate-400 hover:bg-slate-50">
            <Building2 className="h-3 w-3" /> Company <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <button type="button" onClick={() => onSelect(job)} className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-2.5 py-1.5 text-[10px] font-semibold text-slate-500 hover:border-slate-500 hover:text-slate-700">
            <Building2 className="h-3 w-3" /> Add company link
          </button>
        )}
      </div>

      {/* Binary work-fit prerequisite is visible before any capability score. */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2">
        <span className={`rounded-md px-2 py-1 font-mono text-[9px] font-bold ${gateDecision==='No'?'bg-rose-100 text-rose-900':'bg-emerald-100 text-emerald-900'}`}>WORK FIT · {gateDecision.toUpperCase()}</span>
        <span className="min-w-0 flex-1 text-[9px] leading-4 text-slate-600">{gateReason}</span>
      </div>
      {/* Explainable 1–10 fit. Unknown factors remain unrated. */}
      <div className="mt-3 pt-2.5 border-t border-slate-100">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0"><p className="text-[9px] font-mono uppercase tracking-wider text-[#8892a2]">Role alignment</p><p className="mt-0.5 truncate text-[11px] font-semibold text-[#0b0f17]">{gateDecision==='No'?'Assessment paused by Work Fit gate':assessment.factorAssessment?.overallLabel || 'Assessment unavailable'}</p></div>
          <div className="shrink-0 text-right"><span className="font-mono text-xl font-bold tabular-nums text-[#0b0f17]">{gateDecision==='No'?'PAUSED':assessment.factorAssessment?.overallRating ?? 'N/A'}<span className="text-[10px] font-medium text-[#8892a2]">{assessment.factorAssessment?.overallRating == null ? '' : '/10'}</span></span><p className="text-[9px] text-[#8892a2]">{assessment.factorAssessment?.ratedFactorCount ?? 0}/8 factors</p></div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]"><span className="font-medium text-[#5b6475]">{assessment.decisionLabel}</span><span className={`rounded-full border px-2 py-0.5 ${assessment.evidenceConfidence==='High'?'border-emerald-200 bg-emerald-50 text-emerald-800':assessment.evidenceConfidence==='Moderate'?'border-blue-200 bg-blue-50 text-blue-800':assessment.evidenceConfidence==='Low'?'border-amber-200 bg-amber-50 text-amber-800':'border-slate-200 bg-slate-100 text-slate-600'}`}>{assessment.evidenceConfidence} confidence</span></div>
      </div>

      {/* Work-Done Milestones + Unboxed Status Footer */}
      <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono">
          <span className="text-[#5b6475] tabular-nums">
            Work ({assessment.workProgress.completedSteps}/{assessment.workProgress.totalSteps})
          </span>
          <span className="font-semibold text-[#0b0f17]">{assessment.workProgress.tierLabel}</span>
        </div>
        <div
          className="grid grid-cols-6 gap-1"
          aria-label={`Work progress ${assessment.workProgress.completedSteps} of ${assessment.workProgress.totalSteps}`}
        >
          {Array.from({ length: assessment.workProgress.totalSteps }).map((_, idx) => {
            const isFilled = idx < assessment.workProgress.completedSteps;
            return (
              <div
                key={idx}
                className={`h-1 rounded-full transition-all duration-300 ${
                  isFilled ? industryToken.dotClass : 'bg-slate-200/75'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-1 font-mono text-[10px]">
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 ${statusMeta.className}`}>
              {job.scheduledData && <CalendarCheck2 className="w-2.5 h-2.5" />}
              {statusMeta.label}
            </span>
            {matchingConnectionsCount > 0 && (
              <>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-blue-700 font-medium tabular-nums">
                  <Users className="w-2.5 h-2.5" />
                  {matchingConnectionsCount}
                </span>
              </>
            )}
          </div>

          <span className="text-[10.5px] font-semibold text-[#0b0f17] tabular-nums">
            {assessment.factorAssessment?.overallRating === null || !assessment.factorAssessment ? 'Decision N/A' : `Decision ${assessment.factorAssessment.overallRating}/10`}
          </span>
        </div>
      </div>
    </motion.article>
  );
}

export default React.memo(JobCard);
