'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Opportunity, OpportunityStage, UserProfileAssessment } from '@/lib/types';
import { OPPORTUNITY_UPLOAD_MAX_BYTES } from '@/lib/upload-limits';
import { parseOpportunityFromText } from '@/lib/opportunity-parser';
import { ExternalLink, FileUp, GripVertical, Link2, LoaderCircle, Pencil, Plus, Search, Trash2, X } from 'lucide-react';

interface Props {
  opportunities: Opportunity[];
  profile: UserProfileAssessment;
  onAddOpportunity: (data: Partial<Opportunity>) => Opportunity;
  onUpdateOpportunity: (opportunity: Opportunity) => void;
  onDeleteOpportunity: (id: string) => void;
  onScheduleOpportunity: (opportunity: Opportunity) => void;
  onUnscheduleOpportunity: (id: string) => void;
  openOpportunityId?: string | null;
  onClearOpenOpportunity?: () => void;
}
const STAGES: { id: OpportunityStage; label: string }[] = [
  { id: 'discovered', label: 'Inbox' },
  { id: 'shortlisted', label: 'Saved' },
  { id: 'preparing', label: 'In progress' },
  { id: 'submitted', label: 'Submitted' }
];
const today = () => new Date().toISOString().slice(0, 10);
const blankDraft = (): Partial<Opportunity> => ({
  title: '', provider: 'Not identified', kind: 'Other', country: 'Not stated', deliveryMode: 'Not stated',
  eligibleCountries: [], eligibleCountriesBasis: 'Unclear', targetFields: [], targetLevels: [],
  eligibilityCriteria: [], applicationRequirements: [], benefits: [], fundingCoverage: 'Not stated',
  description: '', stage: 'discovered'
});
const normalizeUrl = (value: string) => {
  const raw = value.trim();
  if (!raw) return '';
  const candidate = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
  try {
    const parsed = new URL(candidate);
    return ['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.toString() : '';
  } catch { return ''; }
};
const shortSource = (value?: string) => {
  if (!value) return '';
  try { return new URL(value).hostname.replace(/^www\./, ''); } catch { return value; }
};

const OpportunityCard = React.memo(function OpportunityCard({ opportunity, onEdit, onDelete, onSchedule, onMove, onDragStart }: {
  opportunity: Opportunity;
  onEdit: (item: Opportunity) => void;
  onDelete: (id: string) => void;
  onSchedule: (item: Opportunity) => void;
  onMove: (item: Opportunity, stage: OpportunityStage) => void;
  onDragStart: (event: React.DragEvent, id: string) => void;
}) {
  return <article draggable onDragStart={event => onDragStart(event, opportunity.id)} className="group rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 shadow-sm transition hover:border-[var(--primary)]/50">
    <div className="flex items-start gap-2">
      <GripVertical size={15} className="mt-1 shrink-0 cursor-grab text-[var(--muted-foreground)] opacity-50" />
      <div className="min-w-0 flex-1">
        <h3 className="break-words text-sm font-semibold leading-5">{opportunity.title || 'Untitled opportunity'}</h3>
        <p className="mt-1 truncate text-xs text-[var(--muted-foreground)]">{opportunity.provider && opportunity.provider !== 'Provider not identified' ? opportunity.provider : 'Company / organisation not identified'}</p>
      </div>
      <button onClick={() => onEdit(opportunity)} aria-label="Edit opportunity" className="rounded-md p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--muted)]"><Pencil size={14}/></button>
      <button onClick={() => onDelete(opportunity.id)} aria-label="Delete opportunity" className="rounded-md p-1.5 text-[var(--muted-foreground)] hover:bg-red-500/10 hover:text-red-500"><Trash2 size={14}/></button>
    </div>
    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
      {opportunity.country && opportunity.country !== 'Not stated' && <span className="rounded-md bg-[var(--muted)] px-2 py-1">{opportunity.country}</span>}
      {opportunity.deliveryMode && opportunity.deliveryMode !== 'Not stated' && <span className="rounded-md bg-[var(--muted)] px-2 py-1">{opportunity.deliveryMode}</span>}
      {opportunity.employmentType && <span className="rounded-md bg-[var(--muted)] px-2 py-1">{opportunity.employmentType}</span>}
      {opportunity.salaryRange && <span className="rounded-md bg-[var(--muted)] px-2 py-1">{opportunity.salaryRange}</span>}
      {opportunity.deadline && <span className="rounded-md bg-[var(--muted)] px-2 py-1">Deadline {opportunity.deadline}</span>}
    </div>
    {opportunity.experienceRequirement && <p className="mt-2 text-xs text-[var(--muted-foreground)]">Experience: {opportunity.experienceRequirement}</p>}
    {opportunity.description && <p className="mt-3 line-clamp-3 whitespace-pre-line text-xs leading-5 text-[var(--muted-foreground)]">{opportunity.description}</p>}
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
      <div className="flex min-w-0 gap-3">
        {opportunity.sourceUrl && <a href={opportunity.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 truncate text-xs text-[var(--primary)] hover:underline"><Link2 size={12}/>Source</a>}
        {opportunity.applicationUrl && <a href={opportunity.applicationUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 truncate text-xs text-[var(--primary)] hover:underline"><ExternalLink size={12}/>Apply</a>}
      </div>
      <button onClick={() => onSchedule(opportunity)} className="text-[11px] text-[var(--muted-foreground)] hover:text-[var(--foreground)]">Schedule</button>
    </div>
    <div className="mt-2 flex items-center justify-between">
      <span className="truncate text-[10px] text-[var(--muted-foreground)]">{shortSource(opportunity.sourceUrl) || 'Source not attached'}</span>
      <select aria-label="Move opportunity" value={opportunity.stage} onChange={event => onMove(opportunity, event.target.value as OpportunityStage)} className="max-w-[125px] rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1 text-[10px]">
        {STAGES.map(stage => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
        <option value="awarded">Completed</option><option value="closed">Closed</option>
      </select>
    </div>
  </article>;
});

const OpportunitiesView = React.memo(function OpportunitiesView({
  opportunities, onAddOpportunity, onUpdateOpportunity, onDeleteOpportunity, onScheduleOpportunity,
  openOpportunityId, onClearOpenOpportunity
}: Props) {
  const [query, setQuery] = useState('');
  const [url, setUrl] = useState('');
  const [paste, setPaste] = useState('');
  const [draft, setDraft] = useState<Partial<Opportunity>>(blankDraft());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [message, setMessage] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => opportunities.filter(item =>
    [item.title, item.provider, item.country, item.description, item.sourceUrl].join(' ').toLowerCase().includes(query.toLowerCase())
  ), [opportunities, query]);
  const grouped = useMemo(() => {
    const result: Record<string, Opportunity[]> = { discovered: [], shortlisted: [], preparing: [], submitted: [], completed: [] };
    filtered.forEach(item => {
      const key = item.stage === 'awarded' || item.stage === 'closed' ? 'completed' : item.stage;
      result[key]?.push(item);
    });
    return result;
  }, [filtered]);

  const openNew = () => {
    setEditingId(null); setDraft(blankDraft()); setUrl(''); setPaste('');
    setMessage(''); setEditorOpen(true);
  };
  const openEdit = (item: Opportunity) => {
    setEditingId(item.id); setDraft({ ...item }); setUrl(item.sourceUrl || '');
    setPaste(item.description || ''); setMessage(''); setEditorOpen(true);
  };
  const update = (key: keyof Opportunity, value: unknown) => setDraft(previous => ({ ...previous, [key]: value }));
  useEffect(() => {
    if (!openOpportunityId) return;
    const target = opportunities.find(item => item.id === openOpportunityId);
    if (target) openEdit(target);
    onClearOpenOpportunity?.();
  }, [openOpportunityId, opportunities, onClearOpenOpportunity]);

  const fetchUrl = async (raw: string, targetStage?: OpportunityStage) => {
    const source = normalizeUrl(raw);
    if (!source) { setMessage('Enter a valid public http:// or https:// URL.'); return; }
    setBusy(true); setMessage('Reading the source webpage…');
    try {
      const response = await fetch('/api/fetch-opportunity', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: source })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The source could not be read.');
      const preserved = editingId ? { id: draft.id, addedAt: draft.addedAt, stage: draft.stage, scheduledData: draft.scheduledData } : {};
      setDraft({ ...blankDraft(), ...preserved, ...(data.opportunity || {}), stage: targetStage || preserved.stage || draft.stage || 'discovered', sourceUrl: data.opportunity?.sourceUrl || source });
      setUrl(source);
      setMessage(data.status === 'fetched_url'
        ? 'Page retrieved. Check the extracted role, company and source details before saving.'
        : (data.warning || 'The page could not be fully read. Paste its visible text or upload the original document.'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not fetch this URL.');
    } finally { setBusy(false); }
  };

  const parsePastedText = () => {
    if (!paste.trim()) { setMessage('Paste the webpage text or opportunity description first.'); return; }
    const parsed = parseOpportunityFromText(paste, { sourceUrl: normalizeUrl(url) || undefined, source: 'Pasted text' });
    setDraft(previous => ({ ...previous, ...parsed, sourceUrl: normalizeUrl(url) || parsed.sourceUrl, description: paste }));
    setMessage('Text organised into a draft. Unidentified fields are deliberately left unidentified.');
  };

  const save = () => {
    const title = String(draft.title || '').trim();
    if (!title) { setMessage('Add the opportunity or role title before saving.'); return; }
    const source = normalizeUrl(url || draft.sourceUrl || '');
    const application = normalizeUrl(draft.applicationUrl || '');
    if ((url || draft.sourceUrl) && !source) { setMessage('The source URL is invalid.'); return; }
    if (draft.applicationUrl && !application) { setMessage('The application URL is invalid.'); return; }
    const data: Partial<Opportunity> = {
      ...draft, title, provider: String(draft.provider || 'Provider not identified').trim(),
      sourceUrl: source || undefined, applicationUrl: application || undefined,
      description: String(draft.description || '').slice(0, 100000),
      stage: (draft.stage || 'discovered') as OpportunityStage,
      addedAt: draft.addedAt || today(), kind: draft.kind || 'Other',
      country: draft.country || 'Not stated', deliveryMode: draft.deliveryMode || 'Not stated',
      eligibleCountries: draft.eligibleCountries || [], targetFields: draft.targetFields || [],
      targetLevels: draft.targetLevels || [], eligibilityCriteria: draft.eligibilityCriteria || [],
      applicationRequirements: draft.applicationRequirements || [], benefits: draft.benefits || [],
      fundingCoverage: draft.fundingCoverage || 'Not stated'
    };
    if (editingId) {
      const current = opportunities.find(item => item.id === editingId);
      if (current) onUpdateOpportunity({ ...current, ...data, id: current.id, addedAt: current.addedAt });
    } else onAddOpportunity(data);
    setEditorOpen(false); setMessage('');
  };

  const ingestFile = async (file: File, targetStage: OpportunityStage = 'discovered') => {
    const extensionOk = /\.(pdf|docx|txt|md|html?|csv)$/i.test(file.name);
    if (!extensionOk) { setMessage('Supported files: PDF, DOCX, TXT, MD, HTML and CSV.'); return; }
    if (!file.size) { setMessage('The selected file is empty.'); return; }
    if (file.size > OPPORTUNITY_UPLOAD_MAX_BYTES) { setMessage('Files must be 4 MB or smaller.'); return; }
    setBusy(true); setMessage('Reading the document…');
    try {
      const form = new FormData(); form.append('file', file);
      const response = await fetch('/api/parse-opportunity', { method: 'POST', body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Document parsing failed.');
      const saved = onAddOpportunity({ ...data.opportunity, stage: targetStage, evidence: { ...data.opportunity?.evidence, source: 'File' } });
      setMessage('Document imported. Open the new record to verify its extracted facts.');
      setDraft({ ...blankDraft(), ...data.opportunity, id: saved.id }); setEditorOpen(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not read this file.');
    } finally { setBusy(false); }
  };

  const dragStart = (event: React.DragEvent, id: string) => {
    event.dataTransfer.setData('application/x-opportunity-id', id);
    event.dataTransfer.setData('text/plain', id);
    event.dataTransfer.effectAllowed = 'move';
  };
  const handleDrop = async (event: React.DragEvent, stage: OpportunityStage) => {
    event.preventDefault(); event.stopPropagation(); setDragOver(false);
    const files = Array.from(event.dataTransfer.files || []);
    if (files.length) { for (const file of files) await ingestFile(file, stage); return; }
    const plain = event.dataTransfer.getData('text/plain').trim();
    const uri = event.dataTransfer.getData('text/uri-list').split(/\r?\n/).map(value => value.trim()).find(value => value && !value.startsWith('#')) || '';
    const html = event.dataTransfer.getData('text/html');
    const internalId = event.dataTransfer.getData('application/x-opportunity-id') || (/^opp[-_]/i.test(plain) ? plain : '');
    if (internalId) {
      const item = opportunities.find(opportunity => opportunity.id === internalId);
      if (item) onUpdateOpportunity({ ...item, stage });
      return;
    }
    const anchor = html.match(/<a\b[^>]*href=["'](https?:\/\/[^"']+)["']/i)?.[1] || '';
    const plainUrl = plain.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[),.;]+$/g, '') || '';
    const droppedUrl = normalizeUrl(uri || plainUrl || anchor);
    if (droppedUrl) {
      setUrl(droppedUrl); setEditorOpen(true); setEditingId(null); setDraft({ ...blankDraft(), stage });
      await fetchUrl(droppedUrl, stage); return;
    }
    const droppedText = plain.length > 20 ? plain : html.length > 40 ? html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
    if (droppedText.length > 20) {
      const parsed = parseOpportunityFromText(droppedText, { source: 'Pasted text' });
      const saved = onAddOpportunity({ ...parsed, stage });
      setMessage('Dropped text imported. Review the company and role fields for accuracy.');
      setDraft({ ...blankDraft(), ...parsed, id: saved.id }); setEditorOpen(false); return;
    }
    setMessage('Drop a webpage link, selected text, or a PDF/DOCX/TXT/HTML document.');
  };

  const dragProps = {
    onDragOver: (event: React.DragEvent) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setDragOver(true); },
    onDragLeave: (event: React.DragEvent) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false); },
    onDrop: (event: React.DragEvent) => { void handleDrop(event, 'discovered'); }
  };

  return <div className="mx-auto w-full max-w-[1380px] space-y-5 py-4">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <p className="label-mono text-[var(--muted-foreground)]">Opportunity library</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Opportunity Inbox</h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--muted-foreground)]">Capture a source once. Keep the role, company and original information organised without fit scores or ranking.</p>
      </div>
      <button onClick={openNew} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--primary-foreground)]"><Plus size={15}/> Add opportunity</button>
    </header>

    <section {...dragProps} className={'rounded-2xl border-2 border-dashed p-6 text-center transition ' + (dragOver ? 'border-[var(--primary)] bg-[var(--primary)]/10' : 'border-[var(--border)] bg-[var(--card)]')}>
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-2">
        <div className="rounded-full bg-[var(--muted)] p-3"><FileUp size={20}/></div>
        <h2 className="text-sm font-semibold">Drop links, text or documents here</h2>
        <p className="text-xs leading-5 text-[var(--muted-foreground)]">Drop a webpage URL, highlighted webpage text, or a PDF, DOCX, TXT, MD or HTML file. A source link is preserved with the extracted record.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button onClick={() => fileInput.current?.click()} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Choose document</button>
          <button onClick={openNew} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Enter URL / paste text</button>
        </div>
        <input ref={fileInput} type="file" accept=".pdf,.docx,.txt,.md,.html,.htm,.csv" className="hidden" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void ingestFile(file); }}/>
      </div>
    </section>

    {message && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-xs"><span>{message}</span><button onClick={() => setMessage('')} aria-label="Dismiss message"><X size={14}/></button></div>}

    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="relative min-w-0 flex-1"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search role, company or source…" className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] py-2.5 pl-9 pr-3 text-sm"/></div>
      <span className="self-center text-xs text-[var(--muted-foreground)]">{filtered.length} records</span>
    </div>

    <div className="grid gap-4 xl:grid-cols-4">
      {STAGES.map(stage => <section key={stage.id} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; }} onDrop={event => { void handleDrop(event, stage.id); }} className="min-w-0">
        <div className="mb-2 flex items-center justify-between"><h2 className="label-mono text-[var(--muted-foreground)]">{stage.label}</h2><span className="font-mono text-xs">{grouped[stage.id]?.length || 0}</span></div>
        <div className="min-h-[180px] space-y-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--background)]/50 p-2">
          {(grouped[stage.id] || []).map(item => <OpportunityCard key={item.id} opportunity={item} onEdit={openEdit} onDelete={onDeleteOpportunity} onSchedule={onScheduleOpportunity} onMove={(op, nextStage) => onUpdateOpportunity({ ...op, stage: nextStage })} onDragStart={dragStart}/>)}
          {(grouped[stage.id] || []).length === 0 && <div className="flex min-h-[130px] items-center justify-center text-center text-xs text-[var(--muted-foreground)]">Drop an opportunity here</div>}
        </div>
      </section>)}
    </div>

    {grouped.completed.length > 0 && <section className="space-y-2"><h2 className="label-mono text-[var(--muted-foreground)]">Completed / closed · {grouped.completed.length}</h2><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{grouped.completed.map(item => <OpportunityCard key={item.id} opportunity={item} onEdit={openEdit} onDelete={onDeleteOpportunity} onSchedule={onScheduleOpportunity} onMove={(op, nextStage) => onUpdateOpportunity({ ...op, stage: nextStage })} onDragStart={dragStart}/>)}</div></section>}

    {editorOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setEditorOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="opportunity-editor-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><p className="label-mono text-[var(--muted-foreground)]">{editingId ? 'Edit record' : 'New record'}</p><h2 id="opportunity-editor-title" className="mt-1 text-lg font-semibold">Capture opportunity details</h2></div><button onClick={() => setEditorOpen(false)} disabled={busy} aria-label="Close editor" className="rounded-lg p-2 hover:bg-[var(--muted)]"><X size={17}/></button></div>
        <div className="mt-5 space-y-4">
          <div className="space-y-2"><label className="text-xs font-medium">Original webpage URL</label><div className="flex gap-2"><input value={url} onChange={event => setUrl(event.target.value)} placeholder="https://company.com/careers/role" className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/><button onClick={() => void fetchUrl(url)} disabled={busy || !url.trim()} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs font-medium text-[var(--primary-foreground)] disabled:opacity-50">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <Link2 size={14}/>} Fetch</button></div></div>
          <div className="space-y-2"><label className="text-xs font-medium">Paste webpage text (fallback)</label><textarea value={paste} onChange={event => setPaste(event.target.value)} rows={4} placeholder="Paste the visible job / opportunity description here…" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/><button onClick={parsePastedText} className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs">Organise pasted text</button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><label className="text-xs font-medium">Role / opportunity title</label><input value={String(draft.title || '')} onChange={event => update('title', event.target.value)} placeholder="Exact title from source" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Company / organisation</label><input value={String(draft.provider || '')} onChange={event => update('provider', event.target.value)} placeholder="Only if identified in source" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Location</label><input value={String(draft.country || '')} onChange={event => update('country', event.target.value)} placeholder="City, country or remote" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Application URL</label><input value={String(draft.applicationUrl || '')} onChange={event => update('applicationUrl', event.target.value)} placeholder="Direct application link, if found" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Employment type</label><input value={String(draft.employmentType || '')} onChange={event => update('employmentType', event.target.value)} placeholder="Full-time, contract, internship…" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Experience requirement</label><input value={String(draft.experienceRequirement || '')} onChange={event => update('experienceRequirement', event.target.value)} placeholder="As explicitly stated in the source" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Salary / compensation</label><input value={String(draft.salaryRange || '')} onChange={event => update('salaryRange', event.target.value)} placeholder="Only if published" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Deadline</label><input type="date" value={String(draft.deadline || '')} onChange={event => update('deadline', event.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"/></div>
            <div className="space-y-1"><label className="text-xs font-medium">Work / delivery mode</label><select value={String(draft.deliveryMode || 'Not stated')} onChange={event => update('deliveryMode', event.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm"><option>Not stated</option><option>Online</option><option>Hybrid</option><option>On-site</option></select></div>
          </div>
          <div className="space-y-1"><label className="text-xs font-medium">Description / responsibilities / requirements</label><textarea value={String(draft.description || '')} onChange={event => update('description', event.target.value)} rows={8} placeholder="Preserve the useful source text. Correct or add details as needed." className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm leading-5"/></div>
          <div className="rounded-lg bg-[var(--muted)]/60 p-3 text-xs leading-5 text-[var(--muted-foreground)]">Extraction rule: a field is only populated when the page provides evidence. If the source cannot be read or a field is ambiguous, it stays blank or marked as not identified. The original URL remains attached.</div>
          {message && <p role="status" className="text-xs text-[var(--muted-foreground)]">{message}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border)] pt-4"><button onClick={() => setEditorOpen(false)} disabled={busy} className="rounded-lg border border-[var(--border)] px-4 py-2.5 text-sm">Cancel</button><button onClick={save} disabled={busy} className="rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--primary-foreground)]">Save opportunity</button></div>
        </div>
      </section>
    </div>}
  </div>;
});

export default OpportunitiesView;
