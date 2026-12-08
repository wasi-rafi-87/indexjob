'use client';

import React, { useEffect, useState } from 'react';
import {
  Job,
  JobAssessmentResult,
  JobIndustry,
  LinkedInConnection,
  UserProfileAssessment,
  JobClarificationAnswer,
  JobClarificationCategory
} from '@/lib/types';
import { getIndustryVisual, STATUS_ASSURANCE_META } from '@/lib/industry-meta';
import {
  X,
  ExternalLink,
  Calendar,
  MapPin,
  Briefcase,
  DollarSign,
  Clock,
  CheckCircle2
} from 'lucide-react';
import { motion } from 'motion/react';
import FactorAssessmentPanel from './FactorAssessmentPanel';
import StoredImage from './StoredImage';
import { saveBrowserImage } from '@/lib/browser-image-store';
import { normalizeExternalUrl } from '@/lib/job-links';

interface JobDetailModalProps {
  job: Job | null;
  assessment?: JobAssessmentResult;
  profile: UserProfileAssessment;
  onUpdateClarification: (jobId: string, key: string, category: JobClarificationCategory, label: string, answer: JobClarificationAnswer) => void;
  matchingConnections: LinkedInConnection[];
  onClose: () => void;
  onScheduleClick: (job: Job) => void;
  onUnschedule: (jobId: string) => void;
  onStageChange: (jobId: string, stage: Job['stage']) => void;
  onSaveLinks: (jobId: string, companyUrl?: string, applyUrl?: string, applicationEmail?: string, companyLogoUrl?: string) => void;
  onGoToNetwork: () => void;
  onQuickAddConnection: (company: string, industry: JobIndustry) => void;
}

export default function JobDetailModal({
  job,
  assessment,
  profile,
  onUpdateClarification,
  matchingConnections,
  onClose,
  onScheduleClick,
  onUnschedule,
  onStageChange,
  onSaveLinks,
  onGoToNetwork,
  onQuickAddConnection
}: JobDetailModalProps) {
  const [activeSection, setActiveSection] = useState<'Fit' | 'Role' | 'Network'>('Fit');
  const [isEditingLinks, setIsEditingLinks] = useState(false);
  const [companyUrlDraft, setCompanyUrlDraft] = useState('');
  const [applyUrlDraft, setApplyUrlDraft] = useState('');
  const [applicationEmailDraft, setApplicationEmailDraft] = useState('');
  const [companyLogoDraft, setCompanyLogoDraft] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  useEffect(() => {
    setActiveSection('Fit');
    setIsEditingLinks(false);
    setCompanyUrlDraft(job?.companyUrl || '');
    setApplyUrlDraft(job?.applyUrl || '');
    setApplicationEmailDraft(job?.applicationEmail || '');
    setCompanyLogoDraft(job?.companyLogoUrl || '');
    setLinkError(null);
  }, [job?.id, job?.companyUrl, job?.applyUrl, job?.applicationEmail, job?.companyLogoUrl]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!job) return null;

  const industryToken = getIndustryVisual(job.industry);
  const statusMeta = STATUS_ASSURANCE_META[job.statusAssurance || 'unscheduled'];
  const isScheduled = Boolean(job.scheduledData) || job.status === 'scheduled';
  const directApplyUrl = normalizeExternalUrl(job.applyUrl);
  const postingUrl = normalizeExternalUrl(job.sourceUrl);
  const applicationUrl = directApplyUrl || (!job.applicationEmail ? postingUrl : undefined);
  const companySiteUrl = normalizeExternalUrl(job.companyUrl);
  const applicationLinkLabel = directApplyUrl ? 'Apply now' : applicationUrl ? 'View posting' : job.applicationEmail ? 'Apply by email' : 'Add application link';
  const emailHref = job.applicationEmail ? `mailto:${job.applicationEmail}?subject=${encodeURIComponent(`Application: ${job.title} at ${job.company}`)}` : undefined;

  const saveLinks = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const company = normalizeExternalUrl(companyUrlDraft);
    const application = normalizeExternalUrl(applyUrlDraft);
    const email = applicationEmailDraft.trim();
    const logo = companyLogoDraft.startsWith('idb://') ? companyLogoDraft : normalizeExternalUrl(companyLogoDraft);
    if ((companyUrlDraft.trim() && !company) || (applyUrlDraft.trim() && !application) || (companyLogoDraft.trim() && !logo) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      setLinkError('Use a valid http:// or https:// address.');
      return;
    }
    onSaveLinks(job.id, company, application, email || undefined, logo);
    setLinkError(null);
    setIsEditingLinks(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-detail-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-2xl max-h-[90vh] bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-[#dce2ec] overflow-hidden flex flex-col pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-4 bg-slate-50/75">
          <div className="flex items-start gap-3">
            <StoredImage src={job.companyLogoUrl} alt={`${job.company} logo`} className="mt-1 h-12 w-12 shrink-0 rounded-lg border border-[#dce2ec] bg-white object-contain p-1" fallback={<div className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#dce2ec] bg-white text-sm font-bold text-slate-500">{job.company.slice(0,2).toUpperCase()}</div>}/>
            <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1.5 font-mono text-[11px]">
              <span className={`font-medium ${industryToken.textClass}`}>
                {industryToken.shortLabel}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="uppercase font-semibold text-[#5b6475] tracking-wider">
                {job.company}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className={`font-medium ${statusMeta.className}`}>
                {statusMeta.label}
              </span>
            </div>
            <h2 id="job-detail-title" className="text-xl font-bold text-[#0b0f17]">
              {job.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-[#5b6475]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {job.location || 'Not stated'} ({job.workStyle || 'Not stated'}) · {job.type || 'Not stated'}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                {job.experienceLevel || 'Not stated'}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 tabular-nums">
                <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                {job.salaryRange || 'N/A'}{job.salaryPayPeriod && job.salaryPayPeriod !== 'Not stated' ? ` / ${job.salaryPayPeriod}` : ''}
              </span>
            </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-1.5 rounded-full text-slate-400 hover:text-[#0b0f17] hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {job.scheduledData && <div className="mx-6 mt-3 flex items-center justify-end gap-2 text-xs"><span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-medium text-blue-800">{job.scheduledData.action}</span><span className="font-mono text-[var(--muted-foreground)]">{job.scheduledData.appointedDate}</span><button type="button" onClick={()=>onUnschedule(job.id)} className="ml-1 underline text-[var(--muted-foreground)]">Remove</button></div>}

        {/* Action & Status Assurance Bar */}
        <div className="px-6 py-3 bg-[#0b0f17] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            {assessment && (
              <span className="font-mono text-slate-300 tabular-nums">
                Role alignment: <strong className="text-white text-sm">{assessment.factorAssessment?.overallRating == null ? 'N/A' : `${assessment.factorAssessment.overallRating}/10`}</strong>
              </span>
            )}
            <label className="flex items-center gap-1.5 text-[11px] font-mono text-slate-300">
              <span>Stage:</span>
              <select
                value={job.stage}
                onChange={(e) => onStageChange(job.id, e.target.value as Job['stage'])}
                className="bg-slate-800 text-white border border-slate-700 rounded px-2 py-1 text-[11px] font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="shortlist">Shortlist</option>
                <option value="applied">Applied</option>
                <option value="interview">Interview</option>
                <option value="offer">Offer</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onScheduleClick(job)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#0b0f17] bg-white hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{isScheduled ? 'Reschedule' : 'Schedule'}</span>
            </button>

            {applicationUrl && <a
              href={applicationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              <span>{applicationLinkLabel}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>}
            {job.applicationEmail && <a href={emailHref} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors">Email employer</a>}
            {job.applicationEmail && postingUrl && !directApplyUrl && <a href={postingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white/90 border border-white/25 hover:bg-white/10 rounded-lg">View original post <ExternalLink className="h-3.5 w-3.5"/></a>}
            {companySiteUrl && <a href={companySiteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white/90 border border-white/25 hover:bg-white/10 rounded-lg transition-colors">Company <ExternalLink className="w-3.5 h-3.5" /></a>}
            <button type="button" onClick={() => { setCompanyUrlDraft(job.companyUrl || ''); setApplyUrlDraft(job.applyUrl || ''); setApplicationEmailDraft(job.applicationEmail || ''); setCompanyLogoDraft(job.companyLogoUrl || ''); setLinkError(null); setIsEditingLinks(value => !value); }} className="rounded-lg border border-white/25 px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10">{isEditingLinks ? 'Close link editor' : 'Manage links'}</button>
          </div>
        </div>

        {isEditingLinks && <form onSubmit={saveLinks} className="border-b border-slate-100 bg-blue-50/50 px-5 py-3 space-y-2.5">
          <div><p className="text-xs font-semibold text-[#0b0f17]">Job destinations</p><p className="text-[10px] text-[#5b6475]">Use the direct application form where available. The posting link remains a one-click fallback.</p></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block text-[10px] font-semibold text-[#5b6475]">Direct application URL<input type="text" inputMode="url" value={applyUrlDraft} onChange={event => setApplyUrlDraft(event.target.value)} placeholder="https://company.com/apply/..." className="mt-1 w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs font-normal text-[#0b0f17] outline-none focus:border-blue-500" /></label>
            <label className="block text-[10px] font-semibold text-[#5b6475]">Company website<input type="text" inputMode="url" value={companyUrlDraft} onChange={event => setCompanyUrlDraft(event.target.value)} placeholder="https://company.com" className="mt-1 w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs font-normal text-[#0b0f17] outline-none focus:border-blue-500" /></label>
            <label className="block text-[10px] font-semibold text-[#5b6475]">Email application address<input type="email" value={applicationEmailDraft} onChange={event => setApplicationEmailDraft(event.target.value)} placeholder="hiring@company.com" className="mt-1 w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs font-normal text-[#0b0f17] outline-none focus:border-blue-500" /></label>
            <label className="block text-[10px] font-semibold text-[#5b6475]">Company logo / image URL<input type="text" value={companyLogoDraft.startsWith('idb://') ? '' : companyLogoDraft} onChange={event => setCompanyLogoDraft(event.target.value)} placeholder="https://company.com/logo.png" className="mt-1 w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs font-normal text-[#0b0f17] outline-none focus:border-blue-500" /></label>
            <label className="flex cursor-pointer items-center gap-1 self-end text-[11px] text-blue-700">Upload company image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={async event => { const file=event.target.files?.[0]; event.target.value=''; if(file){ try { setCompanyLogoDraft(await saveBrowserImage(file,'logo')); } catch(error) { setLinkError(error instanceof Error?error.message:'Could not store the company image.'); } } }} /></label>
          </div>
          {linkError && <p role="alert" className="text-[11px] font-medium text-rose-700">{linkError}</p>}
          <div className="flex items-center gap-2"><button type="submit" className="rounded-lg bg-[#0b0f17] px-3.5 py-2 text-[11px] font-semibold text-white hover:bg-blue-700">Save links</button><button type="button" onClick={() => { setIsEditingLinks(false); setLinkError(null); }} className="rounded-lg border border-[#dce2ec] bg-white px-3.5 py-2 text-[11px] font-medium text-[#5b6475]">Cancel</button></div>
        </form>}

        <div role="tablist" aria-label="Job details" className="flex gap-1 border-b border-slate-100 bg-white px-5 pt-2">
          {(['Fit', 'Role', 'Network'] as const).map(section => (
            <button key={section} type="button" role="tab" aria-selected={activeSection === section}
              onClick={() => setActiveSection(section)}
              className={`rounded-t-lg px-4 py-2 text-xs font-semibold transition-colors ${activeSection === section ? 'border-b-2 border-[#0b0f17] text-[#0b0f17]' : 'text-slate-500 hover:text-slate-900'}`}>
              {section === 'Fit' ? 'Fit analysis' : section === 'Role' ? 'Role details' : `Network (${matchingConnections.length})`}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm text-slate-700">
          {activeSection === 'Fit' && <>
            {assessment?.applicationPathway && <section className="rounded-xl border border-[#dce2ec] bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="text-[9px] font-mono uppercase tracking-[0.15em] text-[#5b6475]">Role-specific execution route</p><h3 className="mt-1 text-sm font-semibold text-[#0b0f17]">{assessment.applicationPathway.summary}</h3></div>
                <span className="rounded-full border border-[#dce2ec] bg-white px-2.5 py-1 text-[9px] font-semibold text-[#5b6475]">{assessment.applicationPathway.applicationReadiness}</span>
              </div>
              <ol className="grid gap-2 sm:grid-cols-3">
                {assessment.applicationPathway.steps.map((step,index)=><li key={step} className="flex gap-2 rounded-lg border border-[#dce2ec] bg-white p-2.5 text-[10px] leading-4 text-[#5b6475]"><span className="font-mono font-semibold text-[#0b0f17]">{index+1}.</span><span>{step}</span></li>)}
              </ol>
              <p className="text-[9px] leading-4 text-[#8892a2]">This pathway is an evidence-based action plan, not a prediction of selection or hiring speed.</p>
            </section>}
            {assessment?.factorAssessment ? <FactorAssessmentPanel assessment={assessment.factorAssessment} job={job} profile={profile} onAnswer={onUpdateClarification} /> : <section className="rounded-xl border border-blue-100 bg-blue-50/60 p-4"><h3 className="text-xs font-bold uppercase tracking-wider text-blue-800">Assessment in progress</h3><p className="mt-2 text-xs leading-5 text-slate-600">Your role details are ready. The evidence-based eligibility and fit assessment is calculating in the background, so you can keep using the workspace while it finishes.</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-blue-100"><div className="h-full w-2/5 animate-pulse rounded-full bg-blue-500" /></div></section>}
            <section className="rounded-xl border border-[#dce2ec] p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5b6475]">Posting facts used in this comparison</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div><span className="block text-[#8892a2]">Industry</span><strong>{job.industry}</strong><span className="block text-[10px] text-[#5b6475]">{job.industryEvidence || 'Not stated'}</span></div>
                <div><span className="block text-[#8892a2]">Work arrangement</span><strong>{job.workStyle}</strong><span className="block text-[10px] text-[#5b6475]">{job.metadataEvidence?.workStyle || 'Not stated'}</span></div>
                <div><span className="block text-[#8892a2]">Employment</span><strong>{job.type}</strong><span className="block text-[10px] text-[#5b6475]">{job.metadataEvidence?.employmentType || 'Not stated'}</span></div>
                <div><span className="block text-[#8892a2]">Seniority</span><strong>{job.experienceLevel}</strong><span className="block text-[10px] text-[#5b6475]">{job.metadataEvidence?.seniority || 'Not stated'}</span></div>
                <div><span className="block text-[#8892a2]">Salary</span><strong>{job.salaryRange}{job.salaryPayPeriod && job.salaryPayPeriod !== 'Not stated' ? ` / ${job.salaryPayPeriod}` : ''}</strong><span className="block text-[10px] text-[#5b6475]">{job.metadataEvidence?.salary || 'Not stated'}</span></div>
                <div><span className="block text-[#8892a2]">Minimum experience</span><strong>{job.minimumYearsExperience ? `${job.minimumYearsExperience} years` : 'Not stated'}</strong></div>
              </div>
              <p className="text-[10px] leading-4 text-[#8892a2]">The 1–10 rating describes alignment with the facts currently recorded. It does not predict hiring success; verify requirements in the employer’s original posting.</p>
            </section>
          </>}
          {activeSection === 'Role' && <>
            {job.extraction && <section className="rounded-xl border border-[#dce2ec] bg-slate-50/70 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-3"><div><h3 className="text-xs font-bold uppercase tracking-wider text-[#5b6475]">Source extraction audit</h3><p className="mt-1 text-[10px] text-[#667085]">{job.extraction.provider} · {job.extraction.method} · {new Date(job.extraction.fetchedAt).toLocaleString()}</p></div><span className="rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-[#334155]">{job.extraction.outcome}</span></div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">{[{label:'Found',value:job.extraction.fieldsFound},{label:'Not mentioned',value:job.extraction.fieldsNotMentioned},{label:'Review',value:job.extraction.fieldsNeedReview},{label:'Unverified',value:job.extraction.fieldsUnableToVerify}].map(item=><div key={item.label} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2"><p className="text-[9px] uppercase tracking-wider text-[#7a8495]">{item.label}</p><p className="text-base font-semibold tabular-nums text-[#0b0f17]">{item.value}</p></div>)}</div>
              <details><summary className="cursor-pointer text-[11px] font-semibold text-blue-700">Show complete field-by-field evidence</summary><div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">{job.extraction.fields.map(field=><div key={field.key} className="flex items-start justify-between gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5"><div className="min-w-0"><p className="text-[10px] font-medium">{field.label}</p>{field.value&&<p className="break-words text-[10px] text-[#667085]">{field.value}</p>}{field.evidence&&<p className="text-[9px] text-[#8993a4]">{field.evidence}</p>}</div><span className="shrink-0 text-[9px] font-semibold text-[#667085]">{field.status}</span></div>)}</div></details>
              {job.extraction.warnings.length>0&&<ul className="list-disc pl-4 text-[10px] text-amber-800">{job.extraction.warnings.map((warning,index)=><li key={`${index}-${warning}`}>{warning}</li>)}</ul>}
              <p className="text-[9px] leading-4 text-[#8993a4]">The audit describes the accessible source at import time. Re-check the employer page before relying on any application-critical field.</p>
            </section>}
            {job.employerPostImageRef && <section className="space-y-2 rounded-xl border border-[#dce2ec] p-3"><h3 className="text-xs font-bold uppercase tracking-wider text-[#5b6475]">Original employer post</h3><StoredImage src={job.employerPostImageRef} alt={`Original job post from ${job.company}`} className="max-h-80 max-w-full rounded-lg object-contain"/><p className="whitespace-pre-line text-xs leading-5 text-[#5b6475]">{job.employerPostCaption || 'No caption added.'}</p></section>}
            {job.description && <section className="space-y-1.5"><h3 className="text-xs font-bold uppercase tracking-wider text-[#5b6475]">Posting description</h3><p className="text-xs leading-6 whitespace-pre-line">{job.description}</p></section>}
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5b6475]">Extracted role signals</h3>
              <p className="text-[11px] text-[#5b6475]">Required skills</p>
              {job.requiredSkills?.length ? <div className="flex flex-wrap gap-1.5">{job.requiredSkills.map(tag=><span key={tag} className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-mono text-emerald-900">{tag}</span>)}</div> : <p className="text-xs text-[#5b6475]">Not confidently extracted as a separate list.</p>}
              {job.preferredSkills?.length ? <><p className="text-[11px] text-[#5b6475]">Preferred / additional skills</p><div className="flex flex-wrap gap-1.5">{job.preferredSkills.map(tag=><span key={tag} className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-mono text-blue-900">{tag}</span>)}</div></> : null}
              <p className="text-[11px] text-[#5b6475]">Other extracted skills</p>
              {job.tags.length ? <div className="flex flex-wrap gap-1.5">{job.tags.map(tag=><span key={tag} className="rounded-md border border-[#dce2ec] bg-slate-100 px-2 py-1 text-[11px] font-mono text-[#0b0f17]">{tag}</span>)}</div> : <p className="text-xs text-[#5b6475]">No skills confidently extracted.</p>}
              <p className="text-[11px] text-[#5b6475]">Education criteria</p>
              {job.requiredEducation?.length ? <ul className="list-disc pl-5 space-y-1 text-xs leading-5">{job.requiredEducation.map((item,i)=><li key={`${i}-${item}`}>{item}</li>)}</ul> : <p className="text-xs text-[#5b6475]">No explicit education requirement extracted.</p>}
              <p className="text-[11px] text-[#5b6475]">Requirements</p>
              {job.requirements.length ? <ul className="list-disc pl-5 space-y-1 text-xs leading-5">{job.requirements.map((req,i)=><li key={`${i}-${req}`}>{req}</li>)}</ul> : <p className="text-xs text-[#5b6475]">No separate requirements section confidently extracted.</p>}
            </section>
            {job.responsibilities.length > 0 && <section className="space-y-1.5"><h3 className="text-xs font-bold uppercase tracking-wider text-[#5b6475]">Responsibilities found</h3><ul className="list-disc pl-5 space-y-1 text-xs leading-5">{job.responsibilities.map((item,i)=><li key={`${i}-${item}`}>{item}</li>)}</ul></section>}
            {job.applicationEmail && <a className="inline-flex items-center gap-1 rounded-lg bg-[#0b0f17] px-3 py-2 text-xs font-semibold text-white" href={emailHref}>Email application to {job.applicationEmail}</a>}
            {normalizeExternalUrl(job.sourceUrl) && <a className="inline-flex items-center gap-1 text-xs text-blue-700 underline" href={normalizeExternalUrl(job.sourceUrl)} target="_blank" rel="noopener noreferrer">Open original posting <ExternalLink className="h-3 w-3"/></a>}
          </>}

          {activeSection === 'Network' && <section className="rounded-xl border border-[#dce2ec] p-3 space-y-3">
            <div className="flex items-center justify-between gap-3"><h3 className="text-xs font-bold uppercase tracking-wider text-[#5b6475]">Known contacts at {job.company}</h3><button type="button" onClick={()=>{onClose();onQuickAddConnection(job.company,job.industry)}} className="text-xs underline">Add contact</button></div>
            {matchingConnections.length === 0 ? <p className="text-xs text-[#5b6475]">No saved contacts are linked to this company yet. Add a contact only when you have a real LinkedIn profile URL.</p> : matchingConnections.map(conn=><div key={conn.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-xs"><span className="min-w-0"><strong>{conn.name}</strong><span className="text-[#5b6475]"> · {conn.role} · {conn.selectedAction || conn.utility}</span></span><a href={conn.linkedinUrl} target="_blank" rel="noreferrer" className="shrink-0 inline-flex items-center gap-1 underline">Profile <ExternalLink className="h-3 w-3"/></a></div>)}
            <button type="button" onClick={()=>{onClose();onGoToNetwork()}} className="text-xs text-blue-700 underline">Open Network workspace</button>
          </section>}
        </div>
        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between text-xs text-[#5b6475]">
          <span className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
            <Clock className="w-3.5 h-3.5" /> Posted: {job.postedAt || (typeof job.postedDaysAgo === 'number' ? `${job.postedDaysAgo} days ago` : 'Not stated')} · Applicants: {job.applicantsCount ?? 'Not stated'} · Sponsorship: {job.visaSponsorship || 'Not stated'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#e8edf3] hover:bg-slate-200 font-medium text-[#0b0f17] transition-colors"
          >
            Done
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
