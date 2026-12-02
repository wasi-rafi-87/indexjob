'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CVWorkHistoryEntry } from '@/lib/types';

const emptyEntry = (): CVWorkHistoryEntry => ({
  role: '', employer: '', dateRange: '', location: '', description: '', achievements: []
});

export default function WorkHistoryEditor({
  entries,
  onChange
}: {
  entries?: CVWorkHistoryEntry[];
  onChange: (entries: CVWorkHistoryEntry[]) => void;
}) {
  const [draft, setDraft] = useState<CVWorkHistoryEntry>(emptyEntry);
  const current = entries || [];
  const update = (index: number, patch: Partial<CVWorkHistoryEntry>) => {
    onChange(current.map((entry, i) => i === index ? { ...entry, ...patch } : entry));
  };
  const add = () => {
    if (!draft.role.trim() && !draft.description.trim()) return;
    onChange([...current, {
      ...draft,
      role: draft.role.trim() || 'Role not specified',
      employer: draft.employer?.trim() || undefined,
      dateRange: draft.dateRange?.trim() || undefined,
      location: draft.location?.trim() || undefined,
      achievements: draft.achievements.filter(Boolean)
    }]);
    setDraft(emptyEntry());
  };

  const fields = (entry: CVWorkHistoryEntry, setter: (patch: Partial<CVWorkHistoryEntry>) => void) => <>
    <div className="grid gap-2 sm:grid-cols-2">
      <input value={entry.role} onChange={e=>setter({ role: e.target.value })} placeholder="Role / title" aria-label="Role or job title" className="rounded-lg border border-[#dce2ec] bg-white px-2.5 py-2 text-[11px]" />
      <input value={entry.employer || ''} onChange={e=>setter({ employer: e.target.value })} placeholder="Employer / organisation" aria-label="Employer" className="rounded-lg border border-[#dce2ec] bg-white px-2.5 py-2 text-[11px]" />
      <input value={entry.dateRange || ''} onChange={e=>setter({ dateRange: e.target.value })} placeholder="Dates, e.g. Oct 2026 – Present" aria-label="Employment dates" className="rounded-lg border border-[#dce2ec] bg-white px-2.5 py-2 text-[11px]" />
      <input value={entry.location || ''} onChange={e=>setter({ location: e.target.value })} placeholder="Location (optional)" aria-label="Employment location" className="rounded-lg border border-[#dce2ec] bg-white px-2.5 py-2 text-[11px]" />
    </div>
    <textarea value={entry.description} onChange={e=>setter({ description: e.target.value })} rows={3} placeholder="Responsibilities, scope, stakeholders, tools and deliverables" aria-label="Role description" className="w-full rounded-lg border border-[#dce2ec] bg-white px-2.5 py-2 text-[11px] leading-5" />
    <textarea value={(entry.achievements || []).join('\n')} onChange={e=>setter({ achievements: e.target.value.split(/\n+/).map(value=>value.trim()).filter(Boolean) })} rows={2} placeholder="Achievements, one per line; include real measures where available" aria-label="Role achievements" className="w-full rounded-lg border border-[#dce2ec] bg-white px-2.5 py-2 text-[11px] leading-5" />
  </>;

  return <section className="space-y-3 rounded-xl border border-[#dce2ec] bg-slate-50/60 p-3" aria-label="Structured work history editor">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-[11px] font-bold uppercase tracking-wider text-[#0b0f17]">Structured work history <span className="font-mono text-slate-400">({current.length})</span></h4><p className="mt-1 text-[10px] text-slate-500">Edit CV-extracted roles or add missing positions. Separate each role so assessment can distinguish duties, employers and outcomes.</p></div></div>
    {current.map((entry, index) => <article key={`${entry.role}-${entry.employer || ''}-${index}`} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-semibold text-[#0b0f17]">Role {index + 1}</p><button type="button" onClick={()=>onChange(current.filter((_,i)=>i!==index))} aria-label={`Remove work history entry ${index + 1}`} className="inline-flex items-center gap-1 text-[10px] text-rose-600 hover:underline"><Trash2 size={11}/> Remove</button></div>
      {fields(entry, patch=>update(index,patch))}
    </article>)}
    <article className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-white p-3">
      <p className="text-[10px] font-semibold text-slate-600">Add a role</p>
      {fields(draft, patch=>setDraft(prev=>({...prev,...patch})))}
      <div className="flex justify-end"><button type="button" onClick={add} disabled={!draft.role.trim()&&!draft.description.trim()} className="inline-flex items-center gap-1 rounded-lg bg-[#0b0f17] px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40"><Plus size={12}/> Add work entry</button></div>
    </article>
  </section>;
}
