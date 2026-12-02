'use client';
import React, { useEffect, useState } from 'react';
import { CalendarClock, X } from 'lucide-react';
import { Opportunity, OpportunityAction } from '@/lib/types';
import { motion } from 'motion/react';
const ACTIONS: OpportunityAction[] = ['Eligibility Review','Research Provider','Prepare Application','Draft Essay / Proposal','Request Recommendation','Submit Application','Follow Up'];
function nextDate(){const d=new Date();d.setDate(d.getDate()+1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
interface Props { opportunity: Opportunity | null; onClose:()=>void; onConfirm:(id:string,data:{appointedDate:string;action:OpportunityAction})=>void }
export default function OpportunityScheduleModal({opportunity,onClose,onConfirm}:Props){
 const [date,setDate]=useState(opportunity?.scheduledData?.appointedDate||nextDate());
 const [action,setAction]=useState<OpportunityAction>(opportunity?.scheduledData?.action||'Eligibility Review');
 useEffect(()=>{setDate(opportunity?.scheduledData?.appointedDate||nextDate());setAction(opportunity?.scheduledData?.action||'Eligibility Review')},[opportunity]);
 useEffect(()=>{const h=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h)},[onClose]);
 if(!opportunity)return null;
 return <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm" onMouseDown={onClose}>
  <motion.form initial={{opacity:0,y:8,scale:.98}} animate={{opacity:1,y:0,scale:1}} onMouseDown={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();onConfirm(opportunity.id,{appointedDate:date,action});onClose()}} className="w-full max-w-md space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--popover)] p-5 shadow-2xl">
   <div className="flex justify-between gap-3"><div><p className="label-mono text-[var(--muted-foreground)]">Opportunity commitment</p><h2 className="text-lg font-semibold">{opportunity.title}</h2><p className="text-sm text-[var(--muted-foreground)]">{opportunity.provider}</p></div><button type="button" onClick={onClose} aria-label="Close schedule"><X size={18}/></button></div>
   <label className="block space-y-1.5 text-sm font-medium"><span className="flex items-center gap-2"><CalendarClock size={15}/> Date</span><input type="date" required value={date} onChange={e=>setDate(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm"/></label>
   <label className="block space-y-1.5 text-sm font-medium"><span>Work to schedule</span><select value={action} onChange={e=>setAction(e.target.value as OpportunityAction)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm">{ACTIONS.map(a=><option key={a}>{a}</option>)}</select></label>
   <p className="text-xs text-[var(--muted-foreground)]">Only a date and action are required. The task will also appear in the main Schedule and today's clock panel.</p>
   <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm">Cancel</button><button className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">Save schedule</button></div>
  </motion.form>
 </motion.div>
}
