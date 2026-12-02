'use client';

import React, { useMemo } from 'react';
import { Job, JobAssessmentResult, UserProfileAssessment, LinkedInConnection } from '@/lib/types';
import { getProfileEvidenceGaps } from '@/lib/assessment-engine';
import { AlertCircle, ArrowRight, CheckCircle2, Compass, Crosshair, Network, ShieldCheck, Target, TrendingUp, BriefcaseBusiness, Layers3 } from 'lucide-react';

interface ImpactDashboardProps {
  jobs: Job[];
  connections: LinkedInConnection[];
  assessments: Record<string, JobAssessmentResult>;
  profile: UserProfileAssessment;
  onNavigateToSchedule: () => void;
  onNavigateToNetwork: () => void;
  onSelectJob: (job: Job) => void;
}

const confidenceRank: Record<JobAssessmentResult['evidenceConfidence'], number> = { High: 3, Moderate: 2, Low: 1, Insufficient: 0 };
const confidenceStyle: Record<JobAssessmentResult['evidenceConfidence'], string> = {
  High: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Moderate: 'border-blue-200 bg-blue-50 text-blue-800',
  Low: 'border-amber-200 bg-amber-50 text-amber-800',
  Insufficient: 'border-slate-200 bg-slate-100 text-slate-600'
};

export default function ImpactDashboard({ jobs, connections, assessments, profile, onNavigateToSchedule, onNavigateToNetwork, onSelectJob }: ImpactDashboardProps) {
  const ranked = useMemo(() => jobs.map(job => ({ job, assessment: assessments[job.id] })).filter(row => row.assessment)
    .sort((a, b) => {
      const scoreA = a.assessment.factorAssessment?.overallRating ?? -1;
      const scoreB = b.assessment.factorAssessment?.overallRating ?? -1;
      return scoreB - scoreA || confidenceRank[b.assessment.evidenceConfidence] - confidenceRank[a.assessment.evidenceConfidence];
    }), [jobs, assessments]);
  const scored = ranked.filter(row => row.assessment.factorAssessment?.overallRating !== null && row.assessment.factorAssessment?.overallRating !== undefined);
  const averageRating = scored.length ? Math.round(scored.reduce((sum, row) => sum + (row.assessment.factorAssessment?.overallRating || 0), 0) / scored.length) : null;
  const strongRoles = scored.filter(row => (row.assessment.factorAssessment?.overallRating || 0) >= 8).length;
  const evidenceLeader = [...ranked].sort((a,b) => (b.assessment.factorAssessment?.ratedFactorCount || 0) - (a.assessment.factorAssessment?.ratedFactorCount || 0))[0];
  const capabilityLeader = [...scored].sort((a,b) => (b.assessment.factorAssessment?.factors.find(f=>f.id==='skills')?.rating || 0) - (a.assessment.factorAssessment?.factors.find(f=>f.id==='skills')?.rating || 0))[0];
  const practicalLeader = [...scored].sort((a,b) => {
    const aa = a.assessment.factorAssessment?.factors.filter(f=>f.id==='workEligibility'||f.id==='careerAlignment').map(f=>f.rating).filter((v):v is number=>v!==null) || [];
    const bb = b.assessment.factorAssessment?.factors.filter(f=>f.id==='workEligibility'||f.id==='careerAlignment').map(f=>f.rating).filter((v):v is number=>v!==null) || [];
    return (bb.length ? bb.reduce((x,y)=>x+y,0)/bb.length : 0) - (aa.length ? aa.reduce((x,y)=>x+y,0)/aa.length : 0);
  })[0];
  const gaps = getProfileEvidenceGaps(profile);
  const warmCompanyRoles = jobs.filter(job => connections.some(connection => connection.company.trim().toLowerCase() === job.company.trim().toLowerCase())).length;
  const priority = ranked.find(row => row.assessment.factorAssessment?.overallRating !== null && row.assessment.factorAssessment?.overallRating !== undefined && !row.job.scheduledData && row.job.stage === 'shortlist');

  return <div className="space-y-5">
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Roles assessed" value={String(ranked.length)} detail="Saved opportunities with current analysis" icon={<Crosshair size={17}/>}/>
      <Metric label="Strong alignment" value={String(strongRoles)} detail="Roles rated 8–10, with evidence available" icon={<TrendingUp size={17}/>}/>
      <Metric label="Average role fit" value={averageRating === null ? 'N/A' : `${averageRating}/10`} detail="Whole-number average across rated roles" icon={<Target size={17}/>}/>
      <Metric label="Evidence base" value={`${scored.length}/${ranked.length || 0}`} detail="Roles with at least four rated factors" icon={<Layers3 size={17}/>}/>
    </section>

    <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="label-mono text-[var(--muted-foreground)]">Role comparison</p><h2 className="mt-1 text-lg font-semibold">What deserves your attention?</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">Ranked by the explainable 1–10 model. Eligibility and evidence confidence remain visible beside fit.</p></div><span className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[10px] text-[var(--muted-foreground)]">No percentage match scores</span></div>
      {ranked.length === 0 ? <EmptyState text="Add or import a job to see its role-specific assessment here."/> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs"><thead><tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]"><th className="pb-2 pr-3">Opportunity</th><th className="pb-2 pr-3">Fit</th><th className="pb-2 pr-3">Evidence</th><th className="pb-2 pr-3">Eligibility</th><th className="pb-2">Next move</th></tr></thead><tbody>
        {ranked.map(({job,assessment}, index) => {
          const factors = assessment.factorAssessment;
          return <tr key={job.id} className="border-b border-[var(--border)]/70 align-top last:border-0"><td className="py-3 pr-3"><button onClick={()=>onSelectJob(job)} className="text-left font-semibold text-[var(--foreground)] hover:underline">{index+1}. {job.title}</button><p className="mt-0.5 text-[var(--muted-foreground)]">{job.company} · {job.industry}</p></td><td className="py-3 pr-3"><span className="font-mono text-base font-semibold">{factors?.overallRating === null || !factors ? 'N/R' : `${factors.overallRating}/10`}</span><p className="mt-0.5 max-w-[160px] text-[10px] text-[var(--muted-foreground)]">{factors?.overallLabel || 'Not enough evidence'}</p><p className="text-[10px] text-[var(--muted-foreground)]">{factors?.ratedFactorCount || 0}/10 factors</p></td><td className="py-3 pr-3"><span className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-medium ${confidenceStyle[assessment.evidenceConfidence]}`}>{assessment.evidenceConfidence}</span></td><td className="py-3 pr-3"><span className="text-[10px]">{factors?.eligibility.status || 'Needs review'}</span></td><td className="py-3"><button onClick={()=>onSelectJob(job)} className="max-w-[240px] text-left leading-4 text-[var(--muted-foreground)] hover:text-[var(--foreground)]">{factors?.nextActions[0] || assessment.nextActions[0] || 'Open analysis'} <span className="ml-1 inline-block align-middle"><ArrowRight size={11}/></span></button></td></tr>;
        })}
      </tbody></table></div>}
    </section>

    <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 space-y-4">
      <div><p className="label-mono text-[var(--muted-foreground)]">Profile quality gate</p><h2 className="mt-1 text-lg font-semibold">Strengthen the evidence, not the score</h2><p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">The model needs examples of what you did, how you did it and what changed. Missing information stays unrated.</p></div>
      {gaps.length ? <div className="space-y-2">{gaps.map((gap,index)=><div key={gap} className="flex gap-2 rounded-xl border border-amber-200/70 bg-amber-50/60 p-2.5 text-xs leading-5 text-amber-950"><span className="font-mono text-[10px]">{String(index+1).padStart(2,'0')}</span><span>{gap}</span></div>)}</div> : <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"><CheckCircle2 size={15} className="mb-1"/>Core profile dimensions are populated. Add role-specific examples and outcomes to improve evidence quality.</div>}
      <div className="border-t border-[var(--border)] pt-3 space-y-2"><p className="text-xs font-semibold">Better evidence has four parts</p><div className="grid gap-2 sm:grid-cols-3 text-xs text-[var(--muted-foreground)]"><p className="flex gap-2"><BriefcaseBusiness size={13} className="mt-0.5 shrink-0"/>Work: responsibility, scope, stakeholders and deliverables.</p><p className="flex gap-2"><Layers3 size={13} className="mt-0.5 shrink-0"/>Projects: problem, contribution, method and outcome.</p><p className="flex gap-2"><ShieldCheck size={13} className="mt-0.5 shrink-0"/>Eligibility: actual work authorization and accepted locations.</p></div></div>
    </section>

    <section className="space-y-3">
      <div><p className="label-mono text-[var(--muted-foreground)]">Cross-role trade-offs</p><h2 className="mt-1 text-lg font-semibold">Different leaders, different reasons</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">A strong skills match, practical compatibility and complete evidence are distinct signals.</p></div>
      <div className="grid gap-3 md:grid-cols-3">
        <TradeoffCard title="Skills leader" score={capabilityLeader?.assessment.factorAssessment?.factors.find(f=>f.id==='skills')?.rating ?? null} job={capabilityLeader?.job || null} detail="Highest supported alignment with the required and preferred capabilities." onSelect={onSelectJob}/>
        <TradeoffCard title="Practical-fit leader" score={practicalLeader?.assessment.factorAssessment?.overallRating ?? null} job={practicalLeader?.job || null} detail="Strongest overall role match among the rated opportunities. Check eligibility details before applying." onSelect={onSelectJob}/>
        <TradeoffCard title="Best-evidenced role" score={evidenceLeader?.assessment.factorAssessment?.ratedFactorCount ?? null} job={evidenceLeader?.job || null} detail="Most factors supported by usable profile and job-posting information." onSelect={onSelectJob} suffix="factors"/>
      </div>
    </section>

    <section className="grid gap-3 md:grid-cols-3">
      <ActionCard icon={<Target size={17}/>} title="Best unscheduled opportunity" body={priority ? `${priority.job.title} at ${priority.job.company}: ${priority.assessment.decisionSummary}` : 'No shortlisted role currently has enough evidence for a recommendation.'} action={priority ? 'Open role analysis' : 'Review opportunity board'} onClick={priority ? ()=>onSelectJob(priority.job) : onNavigateToSchedule}/>
      <ActionCard icon={<Compass size={17}/>} title="Convert analysis into action" body={`${jobs.filter(job=>job.scheduledData).length} scheduled commitments are recorded. Define the next step: research, tailor your CV, prepare a cover letter or apply.`} action="Open schedule" onClick={onNavigateToSchedule}/>
      <ActionCard icon={<Network size={17}/>} title="Build a warmer route" body={`${warmCompanyRoles} roles share a company name with a saved contact. Confirm the person's remit and relationship before treating this as a warm referral.`} action="Open Network" onClick={onNavigateToNetwork}/>
    </section>

    <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 space-y-2"><h2 className="text-sm font-semibold">Assessment method</h2><div className="grid gap-3 text-xs leading-5 text-[var(--muted-foreground)] md:grid-cols-3"><p><strong className="text-[var(--foreground)]">Ten factors</strong><br/>Responsibilities, skills, experience, achievements, education, industry, seniority, transferability, work eligibility and career alignment.</p><p><strong className="text-[var(--foreground)]">Whole-number ratings</strong><br/>1–2 very weak, 3–4 limited, 5–6 partial, 7–8 strong and 9–10 exceptional alignment.</p><p><strong className="text-[var(--foreground)]">Evidence confidence</strong><br/>Tells you how much information supports the assessment. It is not added to the fit rating. Missing information is not guessed.</p></div></section>
  </div>;
}

function Metric({label,value,detail,icon}:{label:string;value:string;detail:string;icon:React.ReactNode}) { return <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5"><div className="flex items-center justify-between text-[var(--muted-foreground)]"><span className="text-[10px] uppercase tracking-wide">{label}</span>{icon}</div><p className="mt-2 font-mono text-2xl font-semibold text-[var(--foreground)]">{value}</p><p className="mt-1 text-[10px] leading-4 text-[var(--muted-foreground)]">{detail}</p></div>; }
function ActionCard({icon,title,body,action,onClick}:{icon:React.ReactNode;title:string;body:string;action:string;onClick:()=>void}) { return <div className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"><div className="flex items-center gap-2 text-[var(--muted-foreground)]">{icon}<h3 className="text-xs font-semibold text-[var(--foreground)]">{title}</h3></div><p className="mt-2 flex-1 text-xs leading-5 text-[var(--muted-foreground)]">{body}</p><button onClick={onClick} className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2 text-left text-xs font-medium text-[var(--foreground)]">{action}<ArrowRight size={13}/></button></div>; }
function EmptyState({text}:{text:string}) { return <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted-foreground)]">{text}</div>; }
function TradeoffCard({title,score,job,detail,onSelect,suffix=''}:{title:string;score:number|null;job:Job|null;detail:string;onSelect:(job:Job)=>void;suffix?:string}) { return <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5 space-y-2"><div className="flex items-center justify-between gap-2"><h3 className="text-xs font-semibold">{title}</h3><span className="font-mono text-lg font-semibold">{score===null?'N/A':`${score}${suffix==='factors'?' factors':'/10'}`}</span></div>{job?<button onClick={()=>onSelect(job)} className="text-left text-sm font-semibold text-[var(--foreground)] hover:underline">{job.title}<span className="block text-[10px] font-normal text-[var(--muted-foreground)]">{job.company}</span></button>:<p className="text-xs text-[var(--muted-foreground)]">No comparable roles yet.</p>}<p className="text-[11px] leading-4 text-[var(--muted-foreground)]">{detail}</p></div>; }
