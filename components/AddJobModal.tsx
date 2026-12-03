'use client';

import React, { useState, useEffect } from 'react';
import { Job, JobIndustry } from '@/lib/types';
import { INDUSTRY_VISUALS } from '@/lib/industry-meta';
import { mergeParsedJobFacts, parseJobFromText } from '@/lib/job-parser';
import { buildJobExtractionAudit } from '@/lib/job-extraction';
import { prepareImageForOcr, saveBrowserImage } from '@/lib/browser-image-store';
import StoredImage from './StoredImage';
import { normalizeExternalUrl } from '@/lib/job-links';
import { X, Link2, FileText, SlidersHorizontal, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';

interface AddJobModalProps {
  isOpen: boolean;
  defaultStage: Job['stage'];
  onClose: () => void;
  onAddJob: (partialJob: Partial<Job>) => void;
}

type IngestionMode = 'url' | 'paste' | 'image' | 'manual';

function AddJobModalContent({
  defaultStage,
  onClose,
  onAddJob
}: Omit<AddJobModalProps, 'isOpen'>) {
  const [mode, setMode] = useState<IngestionMode>('url');
  const [jobUrl, setJobUrl] = useState('');
  const [rawJdText, setRawJdText] = useState('');
  const [isFetching, setIsFetching] = useState(false);
  const [fetchFeedback, setFetchFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [extraction, setExtraction] = useState<Job['extraction']>();

  const [company, setCompany] = useState('');
  const [title, setTitle] = useState('');
  const [industry, setIndustry] = useState<JobIndustry>('Unclassified');
  const [salaryRange, setSalaryRange] = useState('N/A');
  const [salaryCurrency, setSalaryCurrency] = useState('');
  const [equity, setEquity] = useState('N/A');
  const [department, setDepartment] = useState('Not stated');
  const [deadline, setDeadline] = useState('');
  const [postedAt, setPostedAt] = useState('');
  const [applicantsCount, setApplicantsCount] = useState<number | undefined>(undefined);
  const [salaryPayPeriod, setSalaryPayPeriod] = useState<NonNullable<Job['salaryPayPeriod']>>('Not stated');
  const [requiredSkills, setRequiredSkills] = useState<string[]>([]);
  const [preferredSkills, setPreferredSkills] = useState<string[]>([]);
  const [requiredEducation, setRequiredEducation] = useState<string[]>([]);
  const [minimumYearsExperience, setMinimumYearsExperience] = useState<number | undefined>(undefined);
  const [metadataEvidence, setMetadataEvidence] = useState<Job['metadataEvidence']>({});
  const [location, setLocation] = useState('Not stated');
  const [workStyle, setWorkStyle] = useState<Job['workStyle']>('Not stated');
  const [experienceLevel, setExperienceLevel] = useState<Job['experienceLevel']>('Not stated');
  const [visaSponsorship, setVisaSponsorship] = useState<Job['visaSponsorship']>('Not stated');
  const [employmentType, setEmploymentType] = useState<Job['type']>('Not stated');
  const [tagsInput, setTagsInput] = useState('');
  const [stage, setStage] = useState<Job['stage']>(defaultStage);
  const [applyUrl, setApplyUrl] = useState('');
  const [companyUrl, setCompanyUrl] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState<string[]>([]);
  const [responsibilities, setResponsibilities] = useState<string[]>([]);
  const [perks, setPerks] = useState<string[]>([]);
  const [applicationEmail, setApplicationEmail] = useState('');
  const [companyLogoUrl, setCompanyLogoUrl] = useState('');
  const [employerPostImageRef, setEmployerPostImageRef] = useState('');
  const [employerPostCaption, setEmployerPostCaption] = useState('');
  const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const applyParsedPreview = (parsed: Partial<Job>) => {
    setExtraction(parsed.extraction);
    setCompany(parsed.company || ''); setTitle(parsed.title || '');
    setIndustry(parsed.industry || 'Unclassified'); setSalaryRange(parsed.salaryRange || 'N/A'); setSalaryCurrency(parsed.salaryCurrency || ''); setEquity(parsed.equity || 'N/A'); setDepartment(parsed.department || 'Not stated'); setDeadline(parsed.deadline || ''); setPostedAt(parsed.postedAt || (typeof parsed.postedDaysAgo === 'number' ? `${parsed.postedDaysAgo} days ago` : '')); setApplicantsCount(parsed.applicantsCount); setSalaryPayPeriod(parsed.salaryPayPeriod || 'Not stated'); setRequiredSkills(parsed.requiredSkills || []); setPreferredSkills(parsed.preferredSkills || []); setRequiredEducation(parsed.requiredEducation || []); setMinimumYearsExperience(parsed.minimumYearsExperience); setMetadataEvidence(parsed.metadataEvidence || {});
    setLocation(parsed.location || 'Not stated'); setWorkStyle(parsed.workStyle || 'Not stated');
    setExperienceLevel(parsed.experienceLevel || 'Not stated'); setVisaSponsorship(parsed.visaSponsorship || 'Not stated');
    setEmploymentType(parsed.type || 'Not stated'); setTagsInput((parsed.tags || []).join(', '));
    setApplyUrl(parsed.applyUrl || ''); setCompanyUrl(parsed.companyUrl || ''); setDescription(parsed.description || ''); setRequirements(parsed.requirements || []);
    setApplicationEmail(parsed.applicationEmail || ''); setCompanyLogoUrl(parsed.companyLogoUrl || ''); setEmployerPostCaption(parsed.employerPostCaption || ''); setResponsibilities(parsed.responsibilities || []); setPerks(parsed.perks || []);
  };

  const handleFetchUrl = async (targetUrl = jobUrl) => {
    const requestedUrl = targetUrl.trim();
    if (!requestedUrl) return;
    setIsFetching(true);
    setFetchFeedback(null);
    const controller = new AbortController();
    const fetchTimeout = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch('/api/fetch-job', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: requestedUrl }),
        signal: controller.signal
      });
      const data = await res.json();
      if (!res.ok) {
        setFetchFeedback({ type: 'error', message: data.error || 'Could not fetch URL.' });
      } else {
        const suppliedText = rawJdText.trim().length >= 30 ? parseJobFromText(rawJdText, { sourceUrl: requestedUrl }) : {};
        const merged = mergeParsedJobFacts(suppliedText, data.job || {});
        const serverAudit = data.extraction || merged.extraction;
        const auditSourceText = [rawJdText.trim(), String(data.job?.description || '')].filter(Boolean).join('\n');
        const audit = serverAudit && rawJdText.trim().length >= 30
          ? buildJobExtractionAudit({ job: merged, sourceText: auditSourceText, provider: serverAudit.provider, method: serverAudit.method, sourceReadable: serverAudit.fieldsUnableToVerify < serverAudit.fields.length || rawJdText.trim().length >= 30, warnings: serverAudit.warnings })
          : serverAudit;
        const mergedWithAudit = { ...merged, extraction: audit };
        applyParsedPreview(mergedWithAudit);
        const summary = audit
          ? `${audit.provider}: ${audit.fieldsFound} fields found, ${audit.fieldsNotMentioned} marked Not Mentioned, ${audit.fieldsNeedReview} need review${audit.fieldsUnableToVerify ? `, ${audit.fieldsUnableToVerify} unable to verify` : ''}.`
          : 'The page was read. Review the extracted fields before saving.';
        const coreMissing = !merged.title || merged.title === 'Untitled role' || !merged.company || merged.company === 'Company not identified';
        setFetchFeedback({
          type: data.status === 'fetched_url' && audit?.outcome === 'Strong extraction' && !coreMissing ? 'success' : 'warning',
          message: `${summary} ${coreMissing ? 'Company or role title still needs confirmation.' : 'Check the source evidence and correct any uncertain values before saving.'} ${data.warning || ''}`.trim()
        });
      }
    } catch {
      setFetchFeedback({
        type: 'error',
        message: controller.signal.aborted
          ? 'This source took longer than 10 seconds. IndexJob stopped waiting so the workspace stays responsive. Paste the job description or try the employer’s direct posting URL.'
          : 'Network error fetching URL. Switch to Paste JD Text or fill manually.'
      });
    } finally {
      window.clearTimeout(fetchTimeout);
      setIsFetching(false);
    }
  };

  const handleParseText = (textOverride?: string) => {
    const targetText = textOverride ?? rawJdText;
    if (!targetText.trim()) return;
    const parsed = parseJobFromText(targetText, { sourceUrl: jobUrl.trim() || undefined });
    const audit = buildJobExtractionAudit({ job: parsed, sourceText: targetText, provider: 'Pasted job description', method: 'Pasted text', sourceReadable: true });
    applyParsedPreview({ ...parsed, extraction: audit });
    setFetchFeedback({
      type: audit.fieldsNeedReview > 0 || audit.fieldsFound < 8 ? 'warning' : 'success',
      message: `Parsed pasted posting. ${audit.fieldsFound} fields found; ${audit.fieldsNotMentioned} marked Not Mentioned; ${audit.fieldsNeedReview} need review. Review every flagged field before saving.`
    });
  };

  const handleJdPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageItem = Array.from(e.clipboardData.items || []).find(item => item.kind === 'file' && item.type.startsWith('image/'));
    const pastedImage = imageItem?.getAsFile();
    if (pastedImage) { e.preventDefault(); setMode('image'); void handlePostImage(pastedImage); return; }
    const pasted = e.clipboardData.getData('text');
    if (pasted && pasted.trim().length >= 30) {
      setTimeout(() => {
        handleParseText(pasted);
      }, 0);
    }
  };

  const handlePostImage = async (file?: File) => {
    if (!file) return;
    setImageBusy(true); setFetchFeedback(null);
    try {
      const imageRef = await saveBrowserImage(file, 'post');
      setEmployerPostImageRef(imageRef);
      const form = new FormData(); form.append('file', await prepareImageForOcr(file));
      const response = await fetch('/api/parse-job-image', { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not read this image.');
      applyParsedPreview(data.job || {});
      setRawJdText(data.job?.description || '');
      setMode('image');
      const audit = data.extraction || data.job?.extraction;
      setFetchFeedback({ type: audit?.outcome === 'Strong extraction' ? 'success' : 'warning', message: audit ? `Image read: ${audit.fieldsFound} fields found, ${audit.fieldsNotMentioned} not mentioned, ${audit.fieldsNeedReview} need review, ${audit.fieldsUnableToVerify} unable to verify. Review the original screenshot and all flagged fields before saving.` : 'Image read. Extracted fields are populated for review; verify every contact detail and destination before saving.' });
    } catch (error) {
      setFetchFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Image upload or reading failed.' });
    } finally { setImageBusy(false); }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const safeApplyUrl = normalizeExternalUrl(applyUrl);
    const safeCompanyUrl = normalizeExternalUrl(companyUrl);
    const safeSourceUrl = normalizeExternalUrl(jobUrl);
    const safeLogoUrl = companyLogoUrl.startsWith('idb://') ? companyLogoUrl : normalizeExternalUrl(companyLogoUrl);
    const safeEmail = applicationEmail.trim();
    if ((applyUrl.trim() && !safeApplyUrl) || (companyUrl.trim() && !safeCompanyUrl) || (jobUrl.trim() && !safeSourceUrl) || (companyLogoUrl.trim() && !safeLogoUrl) || (safeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail))) {
      setFetchFeedback({ type: 'error', message: 'One of the links is invalid. Use a normal http:// or https:// web address.' });
      return;
    }

    onAddJob({
      company: company.trim(),
      title: title.trim(),
      industry,
      industryEvidence: industry === 'Unclassified' ? 'Unclassified' : (metadataEvidence?.industry || 'Stated'),
      metadataEvidence: { ...metadataEvidence, industry: industry === 'Unclassified' ? 'Unclassified' : (metadataEvidence?.industry || 'Stated'), salary: salaryRange.trim() && salaryRange !== 'N/A' ? 'Stated' : 'Not stated' },
      salaryRange: salaryRange.trim() || 'N/A',
      salaryPayPeriod, salaryCurrency: salaryCurrency || undefined, equity, department, deadline: deadline.trim() || undefined, postedAt: postedAt.trim() || undefined, applicantsCount,
      requiredSkills, preferredSkills, requiredEducation, minimumYearsExperience,
      location: location.trim() || 'Not stated',
      workStyle,
      type: employmentType,
      experienceLevel,
      visaSponsorship,
      tags,
      applyUrl: safeApplyUrl,
      companyUrl: safeCompanyUrl,
      companyLogoUrl: safeLogoUrl,
      applicationEmail: safeEmail || undefined,
      employerPostImageRef: employerPostImageRef || undefined,
      employerPostCaption: employerPostCaption.trim() || undefined,
      sourceUrl: safeSourceUrl,
      fetchMethod: mode === 'url' ? 'fetched_url' : (mode === 'paste' || mode === 'image') ? 'parsed_text' : 'manual',
      extraction,
      description: description.trim(),
      requirements, responsibilities, perks,
      stage
    });
  };

  const industries = Object.keys(INDUSTRY_VISUALS) as JobIndustry[];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/45 px-4 py-[6vh] backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-job-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[580px] rounded-2xl border border-[#dce2ec] bg-white/95 backdrop-blur-xl p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <p className="label-mono text-[#5b6475]">Intake & Auto-Assessment</p>
            <h2 id="add-job-modal-title" className="mt-1 text-lg font-bold text-[#0b0f17]">
              Fetch or Add Opportunity
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full text-[#5b6475] hover:text-[#0b0f17] hover:bg-slate-100 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100/80 border border-[#dce2ec]">
          {[
            { id: 'url' as const, label: 'Fetch from URL', icon: <Link2 className="w-3.5 h-3.5" /> },
            { id: 'paste' as const, label: 'Paste JD Text', icon: <FileText className="w-3.5 h-3.5" /> },
            { id: 'image' as const, label: 'Post Image', icon: <FileText className="w-3.5 h-3.5" /> },
            { id: 'manual' as const, label: 'Manual Spec', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> }
          ].map((m) => (
            <button
              type="button"
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                mode === m.id
                  ? 'bg-[#0b0f17] text-white shadow-2xs'
                  : 'text-[#5b6475] hover:text-[#0b0f17]'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {mode === 'url' && (
          <div className="space-y-2 p-3.5 rounded-xl bg-slate-50/85 border border-[#dce2ec]">
            <label className="label-mono text-[#5b6475] block">
              Public Job Posting URL (Ashby, Greenhouse, Lever, Company Careers)
            </label>
            <div className="flex gap-2">
              <input
                type="text" inputMode="url"
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                onPaste={(e) => { const pasted = e.clipboardData.getData('text').trim(); if (/^(https?:\/\/|www\.)/i.test(pasted)) { e.preventDefault(); const value = pasted.startsWith('www.') ? `https://${pasted}` : pasted; setJobUrl(value); setTimeout(() => void handleFetchUrl(value), 0); } }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleFetchUrl();
                  }
                }}
                placeholder="https://boards.greenhouse.io/company/jobs/12345"
                className="flex-1 px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => { void handleFetchUrl(jobUrl); }}
                disabled={isFetching || !jobUrl.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b0f17] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {isFetching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isFetching ? 'Fetching...' : 'Fetch & Parse'}</span>
              </button>
            </div>
          </div>
        )}

        {mode === 'image' && (
          <div onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void handlePostImage(e.dataTransfer.files?.[0]);}} className="space-y-2 p-3.5 rounded-xl bg-slate-50/85 border border-dashed border-[#aab7ca]">
            <label className="label-mono text-[#5b6475] block">Employer post image · JPG, PNG, WEBP or GIF (GIF is converted for reading)</label>
            <p className="text-[11px] text-[#5b6475]">Drop, paste or choose a screenshot (15 MB maximum). Large images are compressed before reading; extracted fields remain editable for review.</p>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0b0f17] px-3 py-2 text-xs font-semibold text-white">{imageBusy?<Loader2 className="h-3.5 w-3.5 animate-spin"/>:<FileText className="h-3.5 w-3.5"/>}{imageBusy?'Reading post…':'Choose post image'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" disabled={imageBusy} onChange={e=>{void handlePostImage(e.target.files?.[0]);e.target.value='';}}/></label>
            {employerPostImageRef&&<StoredImage src={employerPostImageRef} alt="Employer job post" className="max-h-52 max-w-full rounded-lg border border-[#dce2ec] object-contain"/>}
            <textarea value={employerPostCaption} onChange={e=>setEmployerPostCaption(e.target.value)} rows={2} placeholder="Post caption / context (optional)" className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
          </div>
        )}

        {mode === 'paste' && (
          <div className="space-y-2 p-3.5 rounded-xl bg-slate-50/85 border border-[#dce2ec]">
            <label className="label-mono text-[#5b6475] block">
              Paste Job Description Text (auto-extracts on paste; &quot;Role @ Company&quot; on line 1)
            </label>
            <textarea
              rows={4}
              value={rawJdText}
              onChange={(e) => setRawJdText(e.target.value)}
              onPaste={handleJdPaste}
              placeholder="Senior Frontend Engineer @ Linear&#10;Location: Remote · $180,000 - $220,000&#10;- TypeScript, React, local-first sync systems..."
              className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleParseText()}
                disabled={!rawJdText.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-[#0b0f17] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                Extract Details into Fields
              </button>
            </div>
          </div>
        )}

        {fetchFeedback && (
          <div
            className={`flex items-start gap-2 p-3 rounded-xl border text-xs ${
              fetchFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : fetchFeedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {fetchFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{fetchFeedback.message}</span>
          </div>
        )}

        {extraction && (
          <section className="rounded-xl border border-[#dce2ec] bg-white p-3.5 space-y-3" aria-label="Job extraction audit">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="label-mono text-[#5b6475]">SOURCE EXTRACTION AUDIT</p>
                <p className="mt-1 text-xs font-semibold text-[#0b0f17]">{extraction.provider} · {extraction.outcome}</p>
                <p className="mt-1 text-[10px] text-[#5b6475]">{extraction.method} · {new Date(extraction.fetchedAt).toLocaleString()}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${extraction.outcome === 'Strong extraction' ? 'bg-emerald-50 text-emerald-800' : extraction.outcome === 'Partial extraction' ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-800'}`}>{extraction.outcome}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[{label:'Found',value:extraction.fieldsFound},{label:'Not mentioned',value:extraction.fieldsNotMentioned},{label:'Review',value:extraction.fieldsNeedReview},{label:'Unverified',value:extraction.fieldsUnableToVerify}].map(item=>(
                <div key={item.label} className="rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-2">
                  <p className="text-[9px] uppercase tracking-wider text-[#778195]">{item.label}</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-[#0b0f17]">{item.value}</p>
                </div>
              ))}
            </div>
            <details className="group">
              <summary className="cursor-pointer text-[11px] font-semibold text-[#334155]">Inspect all {extraction.fields.length} field checks</summary>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {extraction.fields.map(field=>(
                  <div key={field.key} className="flex items-start justify-between gap-2 rounded-md border border-slate-100 px-2.5 py-2">
                    <div className="min-w-0"><p className="text-[10px] font-medium text-[#263244]">{field.label}</p>{field.value&&<p className="mt-0.5 break-words text-[10px] text-[#667085]">{field.value}</p>}{field.evidence&&<p className="mt-0.5 text-[9px] text-[#8993a4]">{field.evidence}</p>}</div>
                    <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${field.status === 'Found' ? 'bg-emerald-50 text-emerald-800' : field.status === 'Not Mentioned' ? 'bg-slate-100 text-slate-600' : field.status === 'Inferred' ? 'bg-blue-50 text-blue-800' : field.status === 'Needs Review' ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-800'}`}>{field.status}</span>
                  </div>
                ))}
              </div>
              {extraction.warnings.length>0&&<ul className="mt-2 list-disc space-y-1 pl-4 text-[10px] text-amber-800">{extraction.warnings.map((warning,index)=><li key={`${index}-${warning}`}>{warning}</li>)}</ul>}
            </details>
            <p className="text-[10px] leading-4 text-[#7a8495]">Not Mentioned means no matching disclosure was found in the readable source. Needs Review means related wording exists but could not be mapped safely. Unable to Verify means the source could not be read. These are extraction checks, not facts about the employer beyond the accessible posting.</p>
          </section>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Company *</label>
              <input
                name="company"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Linear, Stripe, Anthropic"
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Role Title *</label>
              <input
                name="role"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Frontend Engineer"
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Industry Vertical</label>
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value as JobIndustry)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                {industries.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Compensation</label>
              <input
                name="comp"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Salary Period</label>
              <select value={salaryPayPeriod} onChange={e=>setSalaryPayPeriod(e.target.value as NonNullable<Job['salaryPayPeriod']>)} className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600">
                {['Not stated','Hourly','Weekly','Monthly','Annual'].map(x=><option key={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Pipeline Stage</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as Job['stage'])}
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="shortlist">Shortlist</option>
                <option value="applied">Applied</option>
                <option value="interview">Interview</option>
                <option value="offer">Offer</option>
              </select>
            </div>
          </div>

          <details className="rounded-xl border border-[#dce2ec] bg-slate-50/60 p-3">
            <summary className="cursor-pointer text-xs font-semibold text-[#334155]">Role specification · team, criteria, benefits and dates</summary>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><label className="label-mono text-[#5b6475] block mb-1">Department / team</label><input value={department} onChange={e=>setDepartment(e.target.value)} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div><label className="label-mono text-[#5b6475] block mb-1">Equity / stock compensation</label><input value={equity} onChange={e=>setEquity(e.target.value)} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div><label className="label-mono text-[#5b6475] block mb-1">Minimum years of experience</label><input type="number" min="0" max="60" value={minimumYearsExperience ?? ''} onChange={e=>setMinimumYearsExperience(e.target.value===''?undefined:Math.max(0,Math.min(60,Number(e.target.value))))} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div><label className="label-mono text-[#5b6475] block mb-1">Application deadline</label><input value={deadline} onChange={e=>setDeadline(e.target.value)} placeholder="Not stated" className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div><label className="label-mono text-[#5b6475] block mb-1">Posting date / age</label><input value={postedAt} onChange={e=>setPostedAt(e.target.value)} placeholder="Not mentioned" className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div><label className="label-mono text-[#5b6475] block mb-1">Applicant count</label><input type="number" min="0" value={applicantsCount ?? ''} onChange={e=>setApplicantsCount(e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)))} placeholder="Not mentioned" className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div className="sm:col-span-2"><label className="label-mono text-[#5b6475] block mb-1">Required skills</label><input value={requiredSkills.join(', ')} onChange={e=>setRequiredSkills(e.target.value.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean))} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div className="sm:col-span-2"><label className="label-mono text-[#5b6475] block mb-1">Preferred skills</label><input value={preferredSkills.join(', ')} onChange={e=>setPreferredSkills(e.target.value.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean))} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div className="sm:col-span-2"><label className="label-mono text-[#5b6475] block mb-1">Required education</label><input value={requiredEducation.join(', ')} onChange={e=>setRequiredEducation(e.target.value.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean))} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div className="sm:col-span-2"><label className="label-mono text-[#5b6475] block mb-1">Requirements / qualifications · one per line</label><textarea rows={3} value={requirements.join('\n')} onChange={e=>setRequirements(e.target.value.split(/\n/).map(x=>x.trim()).filter(Boolean))} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div className="sm:col-span-2"><label className="label-mono text-[#5b6475] block mb-1">Responsibilities · one per line</label><textarea rows={3} value={responsibilities.join('\n')} onChange={e=>setResponsibilities(e.target.value.split(/\n/).map(x=>x.trim()).filter(Boolean))} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div className="sm:col-span-2"><label className="label-mono text-[#5b6475] block mb-1">Benefits / perks · one per line</label><textarea rows={2} value={perks.join('\n')} onChange={e=>setPerks(e.target.value.split(/\n/).map(x=>x.trim()).filter(Boolean))} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
              <div className="sm:col-span-2"><label className="label-mono text-[#5b6475] block mb-1">Full job description / source text</label><textarea rows={5} value={description} onChange={e=>setDescription(e.target.value)} className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs" /></div>
            </div>
          </details>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Work Style</label>
              <select
                value={workStyle}
                onChange={(e) => setWorkStyle(e.target.value as Job['workStyle'])}
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="Not stated">Not stated</option>
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
              </select>
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Employment Type</label>
              <select value={employmentType} onChange={e=>setEmploymentType(e.target.value as Job['type'])} className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600">
                {['Not stated','Full-time','Part-time','Contract','Internship','Temporary'].map(x=><option key={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Level</label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as Job['experienceLevel'])}
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="Not stated">Not stated</option>
                <option value="Internship">Internship</option>
                <option value="Entry-Level">Entry-Level</option>
                <option value="Mid-Level">Mid-Level</option>
                <option value="Senior">Senior</option>
                <option value="Staff/Lead">Staff/Lead</option>
              </select>
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Visa Policy</label>
              <select
                value={visaSponsorship}
                onChange={(e) => setVisaSponsorship(e.target.value as Job['visaSponsorship'])}
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="Not stated">Not stated</option>
                <option value="Available">Available</option>
                <option value="STEM OPT Friendly">STEM OPT Friendly</option>
                <option value="Transfers Only">Transfers Only</option>
                <option value="Not Sponsored">Not Sponsored</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Location</label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Direct application URL</label>
              <input
                type="text" inputMode="url"
                value={applyUrl}
                onChange={(e) => setApplyUrl(e.target.value)}
                placeholder="https://company.com/apply/..."
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Company website</label>
              <input
                type="text" inputMode="url"
                value={companyUrl}
                onChange={(e) => setCompanyUrl(e.target.value)}
                placeholder="https://company.com"
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Email application address</label>
              <input type="email" value={applicationEmail} onChange={e=>setApplicationEmail(e.target.value)} placeholder="hiring@company.com" className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs"/>
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Company logo / image URL or stored image reference</label>
              <input value={companyLogoUrl} onChange={e=>setCompanyLogoUrl(e.target.value)} placeholder="https://company.com/logo.png" className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs"/>
              <label className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[10px] text-blue-700">Upload company image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(f){try{setCompanyLogoUrl(await saveBrowserImage(f,'logo'));setFetchFeedback({type:'success',message:'Company image saved. It will remain attached to this job in this browser.'});}catch(error){setFetchFeedback({type:'error',message:error instanceof Error?error.message:'Could not store company image.'});}}}}/></label>
            </div>
            <div>
              <label className="label-mono text-[#5b6475] block mb-1">Original job posting URL</label>
              <input
                type="text" inputMode="url"
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                placeholder="https://jobs.company.com/role/..."
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="label-mono text-[#5b6475] block mb-1">Extracted skills (comma-separated)</label>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs text-[#5b6475] hover:text-[#0b0f17]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#0b0f17] text-[#f4f6f9] rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              Assess & Add to Board
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export default function AddJobModal({ isOpen, ...rest }: AddJobModalProps) {
  if (!isOpen) return null;
  return <AddJobModalContent key={rest.defaultStage} {...rest} />;
}
