'use client';

import React, { useState, useRef } from 'react';
import {
  UserProfileAssessment,
  Job,
  JobAssessmentResult,
  LinkedInConnection,
  Opportunity
} from '@/lib/types';
import { CvParseAudit } from '@/lib/cv-parser';
import { CV_UPLOAD_MAX_BYTES } from '@/lib/upload-limits';
import { takeFileInputFiles } from '@/lib/file-input';
import { validateVaultBackup, VaultBackupPayload, DEFAULT_USER_PROFILE } from '@/lib/assessment-engine';
import { mergeCvProfile } from '@/lib/profile-merge';
import { selectCvProfileSections } from '@/lib/cv-import-groups';
import { saveBrowserImage, saveBrowserFile, downloadBrowserFile } from '@/lib/browser-image-store';
import StoredImage from './StoredImage';
import {
  User,
  Download,
  Upload,
  FileText,
  CheckCircle2,
  RotateCcw,
  Sliders,
  AlertCircle
} from 'lucide-react';

interface ProfileVaultViewProps {
  profile: UserProfileAssessment;
  jobs: Job[];
  connections: LinkedInConnection[];
  opportunities: Opportunity[];
  assessments: Record<string, JobAssessmentResult>;
  onOpenCalibration: () => void;
  onImportCvProfile: (profile: Partial<UserProfileAssessment>) => void;
  onImportVault: (payload: VaultBackupPayload) => void;
  onResetWorkspace: () => void;
}

export default function ProfileVaultView({
  profile,
  jobs,
  connections,
  opportunities,
  assessments,
  onOpenCalibration,
  onImportCvProfile,
  onImportVault,
  onResetWorkspace
}: ProfileVaultViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [cvStatus, setCvStatus] = useState<string | null>(null);
  const [cvDrag, setCvDrag] = useState(false);
  const [cvPreview, setCvPreview] = useState<{ profile: Partial<UserProfileAssessment>; audit: CvParseAudit } | null>(null);
  const [selectedCvSections, setSelectedCvSections] = useState({ identity: true, education: true, skills: true, work: true, projects: true, achievements: true, certifications: true, languages: true, summary: true, awards: true, publications: true, volunteering: true, training: true, interests: true, additional: true, sourceText: true });
  const cvInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsedJson = JSON.parse(text);
      const valid = validateVaultBackup(parsedJson);
      if (!valid) {
        setImportError('Invalid backup schema. Use a JSON vault exported from LetsJob.');
        return;
      }
      onImportVault(valid);
    } catch {
      setImportError('Could not read backup JSON file.');
    }
  };

  const handleCvFiles = async (incoming?: FileList | File[]) => {
    const files = Array.from(incoming || []);
    if (!files.length) return;
    setImportError(null);
    setCvStatus(null);
    const supported = files.filter(file => /\.(pdf|docx|odt|txt|md|rtf|html?|jpe?g|png|webp)$/i.test(file.name) && file.size > 0 && file.size <= CV_UPLOAD_MAX_BYTES);
    const invalidMessages = files.filter(file => !supported.includes(file)).map(file => {
      if (!file.size) return `${file.name}: file is empty.`;
      if (file.size > CV_UPLOAD_MAX_BYTES) return `${file.name}: exceeds the 4 MB serverless upload limit.`;
      return `${file.name}: unsupported format. Use PDF, DOCX, ODT, TXT, MD, RTF, HTML, JPG, PNG or WEBP.`;
    });
    if (!supported.length) { setImportError(invalidMessages.join(' ')); return; }
    setCvBusy(true);
    try {
      type Outcome = { file: File; parsed?: { profile: Partial<UserProfileAssessment>; audit: CvParseAudit }; storageRef?: string; error?: string; storageError?: string };
      const outcomes: Outcome[] = new Array(supported.length);
      let cursor = 0;
      const worker = async () => {
        while (cursor < supported.length) {
          const index = cursor++;
          const file = supported[index];
          const outcome: Outcome = { file };
          const [storageResult, parseResult] = await Promise.allSettled([
            saveBrowserFile(file),
            (async () => {
              const form = new FormData();
              form.append('file', file);
              const response = await fetch('/api/parse-cv', { method: 'POST', body: form });
              const data = await response.json();
              if (!response.ok) throw new Error(data.error || `Could not extract ${file.name}.`);
              if (!data.profile || !data.audit) throw new Error('Extraction returned an incomplete response.');
              return data as { profile: Partial<UserProfileAssessment>; audit: CvParseAudit };
            })()
          ]);
          if (storageResult.status === 'fulfilled') outcome.storageRef = storageResult.value;
          else outcome.storageError = storageResult.reason instanceof Error ? storageResult.reason.message : 'Original file storage failed.';
          if (parseResult.status === 'fulfilled') outcome.parsed = parseResult.value;
          else outcome.error = parseResult.reason instanceof Error ? `${file.name}: ${parseResult.reason.message}` : `${file.name}: extraction failed.`;
          outcomes[index] = outcome;
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, supported.length) }, () => worker()));

      const successful = outcomes.filter(item => item.parsed);
      const attachments = outcomes.filter(item => item.storageRef).map(item => ({
        id: item.storageRef!.slice('idb://'.length),
        name: item.file.name,
        contentType: item.file.type || `application/${item.file.name.split('.').pop()?.toLowerCase() || 'octet-stream'}`,
        sizeBytes: item.file.size,
        storageRef: item.storageRef!,
        addedAt: new Date().toISOString(),
        parseStatus: item.parsed ? 'Extracted' as const : 'Failed' as const,
        ...(item.error ? { parseNote: item.error } : item.storageError ? { parseNote: item.storageError } : {})
      }));
      const mergedProfile = successful.reduce((acc, item) => mergeCvProfile(acc, item.parsed!.profile), { ...DEFAULT_USER_PROFILE } as UserProfileAssessment);
      mergedProfile.cvAttachments = [...(mergedProfile.cvAttachments || []), ...attachments].filter((item, index, all) => all.findIndex(other => other.id === item.id) === index);
      const allFields = new Map<string, number>();
      successful.forEach(item => item.parsed!.audit.extractedFields.forEach(field => allFields.set(field.field, (allFields.get(field.field) || 0) + field.count)));
      const extractionStrength = successful.length === 0 || successful.some(item => item.parsed!.audit.extractionStrength === 'Weak text extraction')
        ? 'Weak text extraction'
        : successful.some(item => item.parsed!.audit.extractionStrength === 'Partial text extraction') ? 'Partial text extraction' : 'Strong text extraction';
      const outcomeWarnings = [
        ...invalidMessages,
        ...outcomes.flatMap(item => [item.error, item.storageError].filter(Boolean) as string[]),
        ...(outcomes.some(item => item.error) ? ['Some files were preserved but could not be text-extracted. Download and review those originals; do not treat them as parsed.'] : []),
        ...(outcomes.some(item => item.storageError) ? ['Some original CV files could not be stored in browser-local archive. Keep your own original copy.'] : [])
      ];
      const audit: CvParseAudit = {
        fileName: files.map(file => file.name).join(' + '),
        fileType: [...new Set(supported.map(file => file.name.split('.').pop()?.toUpperCase() || 'Unknown'))].join(' / '),
        wordCount: successful.reduce((sum, item) => sum + item.parsed!.audit.wordCount, 0),
        textCharacters: successful.reduce((sum, item) => sum + (item.parsed!.audit.textCharacters || 0), 0),
        pagesDetected: successful.reduce((sum, item) => sum + (item.parsed!.audit.pagesDetected || 0), 0) || null,
        reviewRequired: true,
        sectionsDetected: [...new Set(successful.flatMap(item => item.parsed!.audit.sectionsDetected))],
        extractedFields: [...allFields.entries()].map(([field, count]) => ({ field, count, status: count ? 'Extracted' as const : 'Not found' as const })),
        warnings: [...new Set([...successful.flatMap(item => item.parsed!.audit.warnings), ...outcomeWarnings])],
        unclassifiedTextCharacters: successful.reduce((sum, item) => sum + (item.parsed!.audit.unclassifiedTextCharacters || 0), 0),
        rawTextTruncated: successful.some(item => item.parsed!.audit.rawTextTruncated),
        ocrUsed: successful.some(item => item.parsed!.audit.ocrUsed),
        ocrProvider: successful.some(item => item.parsed!.audit.ocrProvider) ? 'Gemini' : undefined,
        extractionStrength
      };
      if (!successful.length && !attachments.length) {
        setImportError(outcomeWarnings.join(' ') || 'No CV could be extracted or preserved.');
        return;
      }
      setCvPreview({ profile: mergedProfile, audit });
      setCvStatus(successful.length
        ? `${successful.length} of ${supported.length} CV file(s) extracted. Review the draft below before importing.`
        : 'The original file was saved, but readable text could not be extracted. Check the message above; scanned or image CVs need the OCR key in Vercel.');
      setSelectedCvSections({ identity: true, education: true, skills: true, work: true, projects: true, achievements: true, certifications: true, languages: true, summary: true, awards: true, publications: true, volunteering: true, training: true, interests: true, additional: true, sourceText: true });
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'CV import failed.');
    } finally {
      setCvBusy(false);
    }
  };

  const handleProfilePhoto = async (file?: File) => {
    if (!file) return;
    try {
      const ref = await saveBrowserImage(file, 'profile');
      onImportCvProfile({ profilePhotoUrl: ref });
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not save the profile image.');
    }
  };


  const readinessItems = [
    { label: 'Name / identity', complete: Boolean(profile.fullName?.trim()) },
    { label: 'Target role or role family', complete: Boolean(profile.targetRole?.trim() || profile.preferredRoleFamilies?.length) },
    { label: 'Education history', complete: (profile.educationBackground || []).length > 0 },
    { label: 'Work history or internship record', complete: Boolean(profile.workHistory?.length || profile.workExperience?.trim()) },
    { label: 'Skills with proficiency and evidence', complete: Boolean(profile.skillRecords?.some(item => item.proficiency !== 'Not rated' && item.evidenceBasis !== 'Not yet evidenced') || profile.primarySkills?.length) },
    { label: 'Measurable achievements', complete: Boolean(profile.achievements?.length) },
    { label: 'Projects / portfolio evidence', complete: Boolean(profile.notableProjects?.length || profile.portfolioUrl) },
    { label: 'Certifications / training', complete: Boolean(profile.certifications?.length || profile.training?.length) },
    { label: 'Languages and proficiency', complete: Boolean(profile.languageProficiency?.length || profile.languages?.length) },
    { label: 'Industry experience', complete: Boolean(profile.industryExperience?.length) },
    { label: 'Preferred work arrangement', complete: Boolean(profile.preferredWorkStyles?.length || profile.preferredWorkType !== 'Not specified') },
    { label: 'Work authorisation checked', complete: Boolean(profile.workAuthorizationCountries?.length || profile.workAuthorizationDetails?.trim()) },
    { label: 'Compensation floor', complete: profile.minSalaryExpectation > 0 && Boolean(profile.salaryCurrency && profile.salaryCurrency !== 'Not specified' && profile.salaryPayPeriod && profile.salaryPayPeriod !== 'Not stated') },
    { label: 'Personal priorities ranked', complete: Boolean(profile.personalWorkPriorities?.length) },
    { label: 'Contact details', complete: Boolean(profile.contactEmail || profile.contactPhone || profile.linkedinUrl) },
    { label: 'Original CV source archived', complete: Boolean(profile.cvAttachments?.length) }
  ];
  const readinessCount = readinessItems.filter(item => item.complete).length;

  const applyCvPreview = () => {
    if (!cvPreview) return;
    const selected = selectCvProfileSections(cvPreview.profile, selectedCvSections);
    if (!Object.keys(selected).length) { setImportError('Select at least one section to import.'); return; }
    onImportCvProfile(selected);
    setCvStatus('Imported into the profile editor. Review the fields there and choose Save Profile to keep your curated version.');
    setCvPreview(null);
    setImportError(null);
  };

  const handleExportJson = () => {
    const data = {
      profile,
      jobs,
      connections,
      opportunities,
      assessments,
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `letsjob-vault-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportBrief = () => {
    const scheduled = jobs.filter((j) => Boolean(j.scheduledData) || j.status === 'scheduled');
    const lines = [
      `=======================================================`,
      `LETSJOB — CAREER & FUNDING OPPORTUNITY DOSSIER`,
      `=======================================================`,
      `Generated: ${new Date().toLocaleString()}`,
      `Candidate: ${profile.fullName}`,
      `Target Role: ${profile.targetRole} (${profile.currentSeniority}, ${profile.yearsOfExperience} yrs)`,
      `Visa Standing: ${profile.visaStatus}`,
      `Salary Floor: ${profile.minSalaryExpectation ? `${profile.salaryCurrency && profile.salaryCurrency !== 'Not specified' ? profile.salaryCurrency + ' ' : ''}${profile.minSalaryExpectation.toLocaleString()}` : 'Not set'} | Work preference: ${profile.preferredWorkType}`,
      ``,
      `PRIMARY STACK:`,
      profile.primarySkills.map((s) => `  - ${s}`).join('\n'),
      ``,
      `SCHEDULED COMMITMENTS (${scheduled.length}):`,
      scheduled.length === 0
        ? '  None scheduled yet.'
        : scheduled
            .map(
              (j) =>
                `  * ${j.company} — ${j.title} [${j.stage.toUpperCase()}]\n    Scheduled task: ${j.scheduledData?.action || 'Not specified'}\n    Date: ${j.scheduledData?.appointedDate || 'Not specified'}`
            )
            .join('\n\n'),
      ``,
      `LINKEDIN STRATEGIC NETWORK (${connections.length}):`,
      connections
        .map(
          (c) =>
            `  * ${c.name} (${c.role} @ ${c.company})\n    Action: ${c.selectedAction || c.utility} | Status: ${c.actionStatus}\n    URL: ${c.linkedinUrl}`
        )
        .join('\n\n'),
      ``,
      `ALL JOB PIPELINE ITEMS (${jobs.length}):`,
      jobs
        .map((j) => {
          const a = assessments[j.id];
          return `  * ${j.company} — ${j.title} [${j.industry} | ${j.stage}]\n    Role Alignment: ${a?.factorAssessment?.overallRating == null ? 'Not rated' : `${a.factorAssessment.overallRating}/10`} | Factors rated: ${a?.factorAssessment?.ratedFactorCount ?? 0}/10 | Evidence: ${a?.factorAssessment?.confidence ?? 'Insufficient'}\n    Next step: ${a?.nextActions?.[0] || 'Complete profile evidence'} | Work progress: ${a?.workProgress.completedSteps ?? 0}/${a?.workProgress.totalSteps ?? 0}\n    Apply / posting: ${j.applyUrl || j.sourceUrl || 'Not saved'} | Company: ${j.companyUrl || 'Not saved'}`;
        })
        .join('\n\n'),
      `SCHOLARSHIPS & FUNDING (${opportunities.length}):`,
      opportunities.map(o => `  * ${o.title} — ${o.provider} [${o.kind} | ${o.stage}]\n    Award: ${o.awardAmountRaw || o.fundingCoverage} | Deadline: ${o.deadline || 'Not stated'} | Scheduled: ${o.scheduledData?.action || 'No'} ${o.scheduledData?.appointedDate || ''}\n    Source: ${o.sourceUrl || o.applicationUrl || 'Not saved'}`).join('\n\n'),
      `=======================================================`
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `letsjob-brief-${new Date().toISOString().split('T')[0]}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full max-w-4xl mx-auto py-4 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#dce2ec] gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0b0f17] tracking-tight flex items-center gap-2">
            <User className="w-5 h-5 text-[#0b0f17]" />
            Career DNA & Personal Vault
          </h2>
          <p className="text-xs text-[#5b6475] mt-0.5">
            Edit your personal details, add custom skills and qualifications, and manage your saved career profile.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import Vault JSON"
          />
          <button
            type="button"
            onClick={handleExportBrief}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dce2ec] text-xs font-medium text-[#0b0f17] bg-white/90 hover:bg-white transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            <span>Brief (.txt)</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dce2ec] text-xs font-medium text-[#0b0f17] bg-white/90 hover:bg-white transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Backup (.json)</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dce2ec] text-xs font-medium text-[#0b0f17] bg-white/90 hover:bg-white transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-indigo-600" />
            <span>Restore (.json)</span>
          </button>
          <button
            type="button"
            onClick={onOpenCalibration}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0b0f17] text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Edit Profile & Skills</span>
          </button>
        </div>
      </div>

      {importError && (
        <div role="alert" aria-live="assertive" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{importError}</span>
        </div>
      )}
      {cvStatus && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{cvStatus}</span>
        </div>
      )}

      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4" aria-label="Profile photograph"><StoredImage src={profile.profilePhotoUrl} alt="Your profile photograph" className="h-16 w-16 rounded-full border border-slate-200 object-cover" fallback={<div className="grid h-16 w-16 place-items-center rounded-full bg-slate-100 text-lg font-semibold text-slate-500">{profile.fullName?.slice(0,1)||'?'}</div>}/><div className="min-w-0 flex-1"><p className="text-xs font-semibold">Profile image</p><p className="mt-1 text-[10px] text-[var(--muted-foreground)]">Optional PNG, JPG, WEBP or GIF. Stored in this browser and used for your workspace identity.</p></div><input ref={photoInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={e=>{const file=e.target.files?.[0];e.target.value='';void handleProfilePhoto(file)}}/><button type="button" onClick={()=>photoInputRef.current?.click()} className="rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-[10px] font-semibold">{profile.profilePhotoUrl?'Replace image':'Add image'}</button>{profile.profilePhotoUrl&&<button type="button" onClick={()=>onImportCvProfile({profilePhotoUrl:''})} className="text-[10px] text-rose-600">Remove</button>}</section>

      <div onDragOver={e=>{e.preventDefault();e.stopPropagation();setCvDrag(true)}} onDragLeave={e=>{e.stopPropagation();setCvDrag(false)}} onDrop={e=>{e.preventDefault();e.stopPropagation();setCvDrag(false);void handleCvFiles(e.dataTransfer.files)}} className={`rounded-2xl border border-dashed p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cvDrag?'border-blue-500 bg-blue-50/60':'border-[var(--border)] bg-[var(--card)]'}`}>
        <input ref={cvInputRef} type="file" multiple accept=".pdf,.docx,.odt,.txt,.md,.rtf,.html,.htm,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,text/plain,text/markdown,text/rtf,text/html,image/jpeg,image/png,image/webp" className="hidden" onChange={e=>{const files=takeFileInputFiles(e.currentTarget);void handleCvFiles(files)}}/>
        <div><p className="font-semibold text-sm">Drop one or more CVs to build your profile</p><p className="mt-1 text-xs text-[var(--muted-foreground)]">PDF, DOCX, ODT, TXT, MD, RTF, HTML, JPG, PNG or WEBP · maximum 4 MB each. Every extracted section is shown for review; no skill is treated as expert-level. Image CVs and scanned PDFs require GEMINI_API_KEY or GOOGLE_API_KEY in this Vercel project's Environment Variables for OCR. Text-readable PDFs and documents do not require an AI key.</p></div>
        <button type="button" disabled={cvBusy} onClick={()=>cvInputRef.current?.click()} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)] disabled:opacity-50">{cvBusy?'Reading CV…':'Choose CV'}</button>
      </div>

      {cvPreview && <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 space-y-3" aria-label="CV extraction review">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-[9px] uppercase tracking-[0.15em] text-blue-700">CV extraction · review before import</p><h3 className="mt-1 text-sm font-semibold text-[#0b0f17]">{cvPreview.audit.fileName}</h3><p className="mt-1 text-[11px] text-[#5b6475]">{cvPreview.audit.extractionStrength} · {cvPreview.audit.wordCount.toLocaleString()} words · {cvPreview.audit.sectionsDetected.length} sections detected · {(cvPreview.profile.cvAttachments || []).length} originals archived</p></div><button type="button" onClick={()=>setCvPreview(null)} className="rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px]">Discard</button></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{cvPreview.audit.extractedFields.map(field=><div key={field.field} className="flex items-center justify-between rounded-lg border border-blue-100 bg-white/80 px-2.5 py-2 text-[10px]"><span className="text-[#5b6475]">{field.field}</span><strong className={field.count ? 'text-emerald-700' : 'text-slate-400'}>{field.count ? `${field.count} found` : 'Not found'}</strong></div>)}</div>
        <div className="rounded-xl border border-blue-100 bg-white/85 p-3 space-y-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#5b6475]">Extracted data · section-by-section audit</p>{[
          ['Identity & contact',[cvPreview.profile.fullName,cvPreview.profile.contactEmail,cvPreview.profile.contactPhone,cvPreview.profile.profileLocation,cvPreview.profile.linkedinUrl,cvPreview.profile.portfolioUrl].filter(Boolean)],
          ['Education',cvPreview.profile.educationBackground||[]],['Skills',cvPreview.profile.secondarySkills||[]],['Tools',cvPreview.profile.tools||[]],
          ['Employment',(cvPreview.profile.workHistory||[]).map(item=>`${item.role}${item.employer?` · ${item.employer}`:''}${item.dateRange?` · ${item.dateRange}`:''}${item.description?` · ${item.description}`:''}`)],
          ['Projects',cvPreview.profile.notableProjects||[]],['Achievements',cvPreview.profile.achievements||[]],['Certifications',cvPreview.profile.certifications||[]],
          ['Languages & proficiency',(cvPreview.profile.languageProficiency||[]).map(item=>`${item.language} · ${item.level}${item.cefrLevel&&item.cefrLevel!=='Not assessed'?` · CEFR ${item.cefrLevel}`:''} · ${item.evidence}`)],['Awards',cvPreview.profile.awards||[]],['Publications',cvPreview.profile.publications||[]],['Volunteering',cvPreview.profile.volunteering||[]],['Training',cvPreview.profile.training||[]],['Interests',cvPreview.profile.interests||[]],['Additional information',cvPreview.profile.additionalInformation||[]],['Unclassified CV sections',(cvPreview.profile.cvAdditionalSections||[]).map(item=>`${item.heading}: ${item.entries.join(' · ')||item.content}`)]
        ].map(([label,values])=><div key={String(label)} className="grid gap-1 border-b border-slate-100 pb-2 sm:grid-cols-[130px_1fr]"><strong className="text-[10px] text-slate-700">{String(label)}</strong><div className="flex flex-wrap gap-1">{(values as string[]).length?(values as string[]).map((value,index)=><span key={`${label}-${index}`} className="rounded-md bg-slate-100 px-2 py-1 text-[9px] text-slate-700">{value}</span>):<span className="text-[9px] text-slate-400">Not detected</span>}</div></div>)}</div>
        {(cvPreview.profile.cvAttachments || []).length > 0 && <div className="rounded-lg border border-blue-100 bg-white/80 p-3 space-y-1"><p className="text-[10px] font-semibold text-blue-900">Original files preserved in browser storage</p>{cvPreview.profile.cvAttachments!.map(item=><p key={item.id} className="text-[9px] text-slate-600">{item.name} · {item.parseStatus}</p>)}</div>}
        <details className="rounded-lg border border-blue-100 bg-white/80 p-3"><summary className="cursor-pointer text-[10px] font-semibold text-blue-900">Inspect original extracted text ({(cvPreview.profile.cvRawText||'').length.toLocaleString()} characters)</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-4 text-slate-600">{cvPreview.profile.cvRawText||'No raw text preserved.'}</pre></details>
        <div className="space-y-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#5b6475]">Choose the sections to import</p><div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{(Object.keys(selectedCvSections) as Array<keyof typeof selectedCvSections>).map(key=><label key={key} className="flex items-center gap-2 rounded-lg border border-blue-100 bg-white/85 px-2.5 py-2 text-[11px] capitalize"><input type="checkbox" checked={selectedCvSections[key]} onChange={e=>setSelectedCvSections(prev=>({...prev,[key]:e.target.checked}))}/>{key}</label>)}</div></div>
        {cvPreview.audit.warnings.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3"><p className="text-[10px] font-semibold text-amber-900">Review these extraction limitations</p>{cvPreview.audit.warnings.map(warning=><p key={warning} className="mt-1 text-[10px] leading-4 text-amber-900">· {warning}</p>)}</div>}
        <div className="grid gap-2 sm:grid-cols-2 text-[10px] text-[#5b6475]">{cvPreview.profile.educationBackground?.length ? <p><strong>Education:</strong> {cvPreview.profile.educationBackground.slice(0,3).join(' · ')}</p> : null}{cvPreview.profile.secondarySkills?.length ? <p><strong>Recognized skills:</strong> {cvPreview.profile.secondarySkills.slice(0,8).join(' · ')}</p> : null}{cvPreview.profile.workHistory?.length ? <p><strong>Work entries:</strong> {cvPreview.profile.workHistory.slice(0,3).map(item=>`${item.role}${item.employer ? ` at ${item.employer}` : ''}`).join(' · ')}</p> : null}{cvPreview.profile.achievements?.length ? <p><strong>Achievements:</strong> {cvPreview.profile.achievements.slice(0,2).join(' · ')}</p> : null}</div>
        <p className="text-[10px] leading-4 text-[#5b6475]">Extracted information is a draft. Import only what looks correct, then confirm or edit it in Profile Calibration. CV-listed skills are not automatically treated as proven expertise.</p>
        <div className="flex justify-end"><button type="button" onClick={applyCvPreview} className="rounded-lg bg-[#0b0f17] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700">Import selected details <span aria-hidden>→</span></button></div>
      </section>}

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3" aria-label="Profile evidence sections">
        <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold">Profile evidence checklist</h3><p className="mt-1 text-xs text-[var(--muted-foreground)]">Shows which core evidence sections are present. It is not a candidate-quality score.</p></div><span className="font-mono text-lg font-semibold tabular-nums">{readinessCount}/{readinessItems.length}</span></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">{readinessItems.map(item => <div key={item.label} className="flex items-center gap-2 text-xs"><span className={`inline-flex h-4 w-4 items-center justify-center rounded-full ${item.complete ? 'bg-emerald-100 text-emerald-700' : 'bg-[var(--muted)] text-[var(--muted-foreground)]'}`}>{item.complete ? '✓' : '·'}</span><span className={item.complete ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]'}>{item.label}</span></div>)}</div>
        {readinessCount < readinessItems.length && <p className="text-[11px] text-[var(--muted-foreground)]">Still needed: {readinessItems.filter(item => !item.complete).map(item => item.label.toLowerCase()).join(' · ')}. Confirm extracted details and add relevant examples before relying on role comparisons.</p>}
      </section>

      {/* Calibrated Profile Card */}
      <div className="glass-monolith rounded-2xl border border-[#dce2ec] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-bold text-[#0b0f17]">{profile.fullName || 'Your profile is not yet calibrated'}</h3>
            <p className="text-xs text-[#5b6475]">
              {profile.targetRole || 'Add a target role'} · {profile.currentSeniority} ({profile.yearsOfExperience > 0 ? `${profile.yearsOfExperience} yrs · ${profile.experienceEvidence || 'basis not recorded'}` : 'experience not specified'})
            </p>
          </div>
          <span className="font-mono text-[11px] font-medium text-emerald-700 self-start sm:self-auto">
            Synced Locally in Browser
          </span>
        </div>
        {(profile.cvAttachments || []).length > 0 && <section className="rounded-xl border border-slate-200 bg-white p-3 space-y-2" aria-label="Original CV archive"><div className="flex items-center justify-between gap-2"><h4 className="text-[11px] font-semibold text-slate-800">Original CV archive</h4><span className="font-mono text-[9px] text-slate-500">{profile.cvAttachments!.length} file(s)</span></div>{profile.cvAttachments!.map(file=><div key={file.id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2"><FileText size={14} className="text-slate-400"/><div className="min-w-0 flex-1"><p className="truncate text-[10px] font-medium text-slate-800">{file.name}</p><p className="text-[9px] text-slate-500">{(file.sizeBytes / 1024).toFixed(0)} KB · {file.parseStatus}{file.parseNote ? ` · ${file.parseNote}` : ''}</p></div><button type="button" onClick={()=>void downloadBrowserFile(file.storageRef,file.name).catch(error=>setImportError(error instanceof Error?error.message:'Could not download original CV.'))} className="rounded-md border border-slate-200 px-2 py-1 text-[9px] font-semibold">Download original</button></div>)}</section>}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-[#dce2ec]">
            <span className="label-mono text-[#5b6475] block mb-1">Visa & Legal Standing</span>
            <p className="font-semibold text-[#0b0f17]">{profile.visaStatus}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-[#dce2ec]">
            <span className="label-mono text-[#5b6475] block mb-1">Work Model & Floor</span>
            <p className="font-semibold text-[#0b0f17] tabular-nums">
              {profile.preferredWorkType} · {profile.minSalaryExpectation ? `${profile.salaryCurrency && profile.salaryCurrency !== 'Not specified' ? profile.salaryCurrency + ' ' : ''}${profile.minSalaryExpectation.toLocaleString()}${profile.salaryPayPeriod && profile.salaryPayPeriod !== 'Not stated' ? ` / ${profile.salaryPayPeriod.toLowerCase()}` : ''}` : 'Salary floor not set'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50/80 border border-[#dce2ec]">
            <span className="label-mono text-[#5b6475] block mb-1">Shipped Proof of Work</span>
            <p className="font-semibold text-[#0b0f17] tabular-nums">
              {profile.shippedProjectsCount || 0} Projects · {profile.notableProjects.length} Project records
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <span className="label-mono text-[#5b6475] block mb-2">Education & Lineage</span>
            <ul className="space-y-1.5">
              {profile.educationBackground.map((edu, i) => (
                <li key={i} className="text-slate-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{edu}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <span className="label-mono text-[#5b6475] block mb-2">
              Profile Skills ({profile.primarySkills.length + profile.secondarySkills.length})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {profile.primarySkills.map((s, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-md bg-[#0b0f17] text-white font-mono text-[11px]"
                >
                  {s}
                </span>
              ))}
              {profile.secondarySkills.map((s, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-md bg-slate-50 text-[#0b0f17] font-mono text-[11px] border border-[#dce2ec]"
                >
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {(profile.cvSummary || profile.workExperience || profile.contactEmail || profile.contactPhone || profile.profileLocation) && <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 space-y-2"><h3 className="font-semibold text-sm">Imported profile evidence</h3>{profile.cvSummary&&<p className="text-sm leading-6">{profile.cvSummary}</p>}<div className="flex flex-wrap gap-3 text-xs text-[var(--muted-foreground)]">{profile.contactEmail&&<span>{profile.contactEmail}</span>}{profile.contactPhone&&<span>{profile.contactPhone}</span>}{profile.profileLocation&&<span>{profile.profileLocation}</span>}</div>{profile.workExperience&&<details className="text-xs"><summary className="cursor-pointer font-medium">Work history extracted from CV</summary><pre className="whitespace-pre-wrap mt-2 font-sans">{profile.workExperience}</pre></details>}</div>}

      {/* Data Persistence & Reset Zone */}
      <div className="rounded-2xl border border-[#dce2ec] glass-monolith p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0b0f17]">
            Workspace Persistence Controls
          </h4>
          <p className="text-xs text-[#5b6475] mt-0.5">
            All jobs, schedules, checklist steps, LinkedIn connections, and Career DNA save automatically in this browser.
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#dce2ec] text-xs font-mono text-slate-700 hover:border-rose-300 hover:text-rose-700 transition-colors shrink-0 self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Clean Baseline
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onResetWorkspace();
                setConfirmReset(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-600 hover:text-[#0b0f17]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
