'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, CircleHelp, FileSearch, Sparkles } from 'lucide-react';
import { Job, JobClarificationAnswer, UserProfileAssessment, JobFitFactorAssessment } from '@/lib/types';
import { getJobClarificationQuestions } from '@/lib/assessment-engine';

const ratingLabel = (rating: number) => rating >= 9 ? 'Exceptional' : rating >= 7 ? 'Strong' : rating >= 5 ? 'Partial' : rating >= 3 ? 'Limited' : 'Very weak';
const ratingTone = (rating: number | null) => rating === null
  ? 'border-slate-200 bg-slate-50 text-slate-500'
  : rating >= 8 ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : rating >= 6 ? 'border-blue-200 bg-blue-50 text-blue-800'
      : rating >= 4 ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-rose-200 bg-rose-50 text-rose-800';

type Props = {
  assessment: JobFitFactorAssessment;
  job: Job;
  profile: UserProfileAssessment;
  onAnswer: (jobId: string, key: string, category: import('@/lib/types').JobClarificationCategory, label: string, answer: JobClarificationAnswer) => void;
};

export default function FactorAssessmentPanel({ assessment, job, profile, onAnswer }: Props) {
  const questions = getJobClarificationQuestions(job, profile);
  const answered = (profile.jobClarifications || []).filter(item => item.jobId === job.id);
  const gateDecision = assessment.eligibility.assessmentDecision || (assessment.eligibility.blockers?.length ? 'No' : 'Yes');
  const gateReasons = assessment.eligibility.decisionReasons || assessment.eligibility.blockers || [];
  const gateCaveats = assessment.eligibility.caveats || assessment.eligibility.uncertainties || [];
  return <div className="space-y-4">
    {(questions.length > 0 || answered.length > 0) && <section className="rounded-2xl border border-indigo-200 bg-indigo-50/55 p-4 space-y-3" aria-label="Job-specific missing information">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-mono text-[9px] uppercase tracking-[.15em] text-indigo-700">Your input needed</p><h3 className="mt-1 text-sm font-semibold text-slate-900">Confirm the missing facts for this job</h3><p className="mt-1 max-w-xl text-[10px] leading-4 text-slate-600">These details are not in your current profile. Answer each one to refine this job only. Your answers are marked as self-reported until supporting evidence is added.</p></div><span className="rounded-full border border-indigo-200 bg-white px-2.5 py-1 text-[9px] font-semibold text-indigo-800">{questions.length} unanswered</span></div>
      {questions.map(question=><div key={question.key} className="rounded-xl border border-indigo-100 bg-white p-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><div className="flex flex-wrap items-center gap-1.5"><span className="text-[8px] font-mono uppercase tracking-wide text-indigo-600">{question.category}</span>{question.required&&<span className="rounded bg-rose-50 px-1.5 py-0.5 text-[8px] text-rose-700">Required</span>}</div><p className="mt-1 text-[11px] font-semibold text-slate-900">{question.label}</p><p className="mt-1 text-[10px] leading-4 text-slate-600">{question.prompt}</p></div></div><div className="mt-2 flex flex-wrap gap-1.5">{(['Yes','No','Not sure'] as JobClarificationAnswer[]).map(answer=><button key={answer} type="button" onClick={()=>onAnswer(job.id,question.key,question.category,question.label,answer)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[9px] font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50">{answer==='Yes'?(question.category==='Skill'?'I can do this':'Yes, applies to me'):answer==='No'?(question.category==='Skill'?'Not currently':'No, does not apply'):'Not sure'}</button>)}</div></div>)}
      {answered.length>0&&<details className="rounded-lg border border-indigo-100 bg-white p-3"><summary className="cursor-pointer text-[10px] font-semibold text-slate-700">Review previous answers ({answered.length})</summary><div className="mt-2 space-y-1.5">{answered.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-1.5"><span className="text-[10px] text-slate-700">{item.label}</span><div className="flex items-center gap-2"><span className="text-[9px] font-semibold text-indigo-700">{item.answer}</span>{(['Yes','No','Not sure'] as JobClarificationAnswer[]).map(answer=><button key={answer} type="button" onClick={()=>onAnswer(job.id,item.key,item.category,item.label,answer)} className="text-[8px] text-slate-500 underline">{answer}</button>)}</div></div>)}</div></details>}
    </section>}
    <div className="rounded-2xl border border-[#dce2ec] bg-[#0b0f17] p-4 text-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">Overall role alignment</p>
          <h3 className="mt-1 text-lg font-semibold">{assessment.overallLabel}</h3>
          <p className="mt-1 max-w-xl text-[11px] leading-5 text-slate-300">A structured reading of your recorded evidence against this specific posting. It is not a hiring probability or a measure of personal worth.</p>
        </div>
        <div className="min-w-[82px] rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-center">
          <div className="font-mono text-3xl font-bold tabular-nums">{assessment.overallRating === null ? 'N/A' : assessment.overallRating}<span className="text-sm text-slate-400">{assessment.overallRating === null ? '' : '/10'}</span></div>
          <div className="mt-1 text-[9px] uppercase tracking-wider text-slate-400">{assessment.confidence} evidence</div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] text-slate-300">
        <span className="rounded-full border border-white/15 px-2.5 py-1">{assessment.ratedFactorCount} of {assessment.totalFactors} factors have evidence</span>
        <span className="rounded-full border border-white/15 px-2.5 py-1">{assessment.weightedFactorCount ?? assessment.ratedFactorCount} factors contribute to the rating</span>
        <span className="rounded-full border border-white/15 px-2.5 py-1">Whole-number scale</span>
        <span className="rounded-full border border-white/15 px-2.5 py-1">Weighted by your settings</span>
      </div>
    </div>

    <div className="grid gap-2 sm:grid-cols-2">
      {assessment.factors.map((factor, index) => <article key={factor.id} className="rounded-xl border border-[#dce2ec] bg-white p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-mono text-[9px] uppercase tracking-wider text-[#8892a2]">{String(index + 1).padStart(2, '0')} · Priority ×{factor.weight}</div>
            <h4 className="mt-1 text-xs font-semibold text-[#0b0f17]">{factor.label}</h4>
          </div>
          <span className={`shrink-0 rounded-lg border px-2 py-1 font-mono text-xs font-bold tabular-nums ${ratingTone(factor.rating)}`}>{factor.rating === null ? 'N/R' : `${factor.rating}/10`}</span>
        </div>
        <p className="mt-2 text-[10px] leading-4 text-[#5b6475]">{factor.explanation}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full border px-2 py-0.5 text-[9px] ${ratingTone(factor.rating)}`}>{factor.rating === null ? 'Not enough evidence' : ratingLabel(factor.rating)}</span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9px] text-slate-600">{factor.evidenceQuality} evidence</span>
        </div>
        {factor.supportingEvidence.length > 0 && <div className="mt-2 space-y-1"><p className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-emerald-800"><CheckCircle2 size={10}/> Evidence found</p>{factor.supportingEvidence.slice(0,3).map(item=><p key={item} className="text-[10px] leading-4 text-slate-600">· {item}</p>)}</div>}
        {factor.gaps.length > 0 && <div className="mt-2 space-y-1"><p className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-amber-800"><FileSearch size={10}/> Missing or uncertain</p>{factor.gaps.slice(0,3).map(item=><p key={item} className="text-[10px] leading-4 text-slate-600">· {item}</p>)}</div>}
      </article>)}
    </div>

    <section className={`rounded-xl border p-4 space-y-3 ${gateDecision==='No'?'border-rose-300 bg-rose-50/70':'border-emerald-300 bg-emerald-50/60'}`}>
      <div className="flex items-start justify-between gap-3">
        <div><p className="font-mono text-[9px] uppercase tracking-[.14em] text-slate-500">Pre-assessment decision</p><h4 className="mt-1 text-xs font-semibold text-[#0b0f17]">Work & Eligibility Fit</h4><p className="mt-1 text-[10px] leading-4 text-[#5b6475]">This gate runs before capability scoring. Unknown facts stay as caveats, not automatic rejection.</p></div>
        <span className={`rounded-lg border px-3 py-1.5 font-mono text-sm font-bold ${assessment.eligibility.assessmentDecision==='No'?'border-rose-300 bg-rose-100 text-rose-900':'border-emerald-300 bg-emerald-100 text-emerald-900'}`}>{gateDecision.toUpperCase()}</span>
      </div>
      {gateReasons.length > 0 && <div className="space-y-1"><p className="flex items-center gap-1 text-[10px] font-semibold text-rose-800"><AlertTriangle size={11}/> Why assessment is paused</p>{gateReasons.map(item=><p key={item} className="text-[11px] leading-4 text-[#5b6475]">· {item}</p>)}</div>}
      {gateCaveats.length > 0 && <div className="space-y-1"><p className="flex items-center gap-1 text-[10px] font-semibold text-amber-800"><CircleHelp size={11}/> Caveats to verify</p>{gateCaveats.map(item=><p key={item} className="text-[11px] leading-4 text-[#5b6475]">· {item}</p>)}</div>}
      <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-slate-200 bg-white/70 px-2.5 py-1 text-[10px] font-semibold text-slate-700">{assessment.eligibility.status}</span></div>
      <p className="text-[10px] leading-4 text-[#5b6475]">{assessment.eligibility.explanation}</p>
    </section>

    <div className="grid gap-3 sm:grid-cols-2">
      <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5"><h4 className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-900"><Sparkles size={12}/> Strongest evidence</h4>{assessment.strengths.length ? <ul className="mt-2 space-y-1">{assessment.strengths.map(item=><li key={item} className="text-[10px] leading-4 text-emerald-950">· {item}</li>)}</ul> : <p className="mt-2 text-[10px] text-emerald-900">No factor currently has strong evidence.</p>}</section>
      <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5"><h4 className="text-[11px] font-semibold text-amber-950">Priority gaps & next actions</h4>{assessment.priorityGaps.length > 0 && <ul className="mt-2 space-y-1">{assessment.priorityGaps.map(item=><li key={item} className="text-[10px] leading-4 text-amber-950">· {item}</li>)}</ul>}<ul className="mt-2 space-y-1">{assessment.nextActions.slice(0,4).map(item=><li key={item} className="text-[10px] leading-4 text-amber-950">→ {item}</li>)}</ul></section>
    </div>

    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
      <h4 className="text-[10px] font-semibold uppercase tracking-wide text-[#5b6475]">How to read the 1–10 scale</h4>
      <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[9px]">
        {['1–2\nVery weak','3–4\nLimited','5–6\nPartial','7–8\nStrong','9–10\nExceptional'].map(item=><div key={item} className="rounded-md border border-slate-200 bg-white px-1.5 py-2 whitespace-pre-line text-slate-600">{item}</div>)}
      </div>
      <p className="mt-2 text-[10px] leading-4 text-[#5b6475]">{assessment.methodologyNote}</p>
    </div>
  </div>;
}
