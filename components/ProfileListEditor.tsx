'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';

export default function ProfileListEditor({ title, values, onChange, placeholder, helper }: { title: string; values?: string[]; onChange: (values: string[]) => void; placeholder: string; helper?: string }) {
  const [draft, setDraft] = useState('');
  const items = values || [];
  const add = () => {
    const value = draft.trim();
    if (!value || items.some(item => item.toLowerCase() === value.toLowerCase())) return;
    onChange([...items, value]);
    setDraft('');
  };
  return <div className="rounded-xl border border-[#dce2ec] bg-white p-3 space-y-2">
    <div><h4 className="text-[11px] font-semibold text-[#0b0f17]">{title} <span className="font-mono text-[9px] text-[#8892a2]">({items.length})</span></h4>{helper && <p className="mt-0.5 text-[10px] leading-4 text-[#8892a2]">{helper}</p>}</div>
    <div className="flex gap-2"><input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add();}}} placeholder={placeholder} className="min-w-0 flex-1 rounded-lg border border-[#dce2ec] bg-slate-50 px-2.5 py-2 text-[11px] outline-none focus:border-blue-500"/><button type="button" onClick={add} disabled={!draft.trim()} className="inline-flex items-center gap-1 rounded-lg bg-[#0b0f17] px-2.5 text-[10px] font-semibold text-white disabled:opacity-40"><Plus size={12}/> Add</button></div>
    {items.length>0 ? <div className="flex flex-wrap gap-1.5">{items.map(item=><span key={item} className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-700"><span className="break-words">{item}</span><button type="button" onClick={()=>onChange(items.filter(value=>value!==item))} aria-label={`Remove ${item}`} className="shrink-0 text-slate-400 hover:text-rose-600"><X size={11}/></button></span>)}</div> : <p className="text-[10px] text-slate-400">Nothing added yet.</p>}
  </div>;
}
