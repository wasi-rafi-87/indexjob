'use client';
import React,{useEffect,useState} from 'react';
import {Job,ScheduledAction} from '@/lib/types';
import {CalendarClock,X} from 'lucide-react';
import {motion} from 'motion/react';

const ACTIONS:ScheduledAction[]=['CV Update','Apply','Research','Similar Job Search','Cover Letter'];
function localDate(d:Date){const y=d.getFullYear();const m=String(d.getMonth()+1).padStart(2,'0');const day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`}
function defaultDate(){const d=new Date();d.setDate(d.getDate()+1);return localDate(d)}
interface Props{job:Job|null;onClose:()=>void;onConfirmSchedule:(jobId:string,data:{appointedDate:string;action:ScheduledAction})=>void}
export default function ScheduleModal({job,onClose,onConfirmSchedule}:Props){
 const [date,setDate]=useState(job?.scheduledData?.appointedDate||defaultDate());
 const [action,setAction]=useState<ScheduledAction>(job?.scheduledData?.action||'Apply');
 useEffect(()=>{if(job){setDate(job.scheduledData?.appointedDate||defaultDate());setAction(job.scheduledData?.action||'Apply')}},[job]);
 useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f)},[onClose]);
 if(!job)return null;
 return <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm" onMouseDown={onClose}>
  <motion.form initial={{opacity:0,y:8,scale:.98}} animate={{opacity:1,y:0,scale:1}} onSubmit={e=>{e.preventDefault();onConfirmSchedule(job.id,{appointedDate:date,action});onClose()}} onMouseDown={e=>e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--popover)] p-5 shadow-2xl space-y-5">
   <div className="flex justify-between gap-3"><div><p className="label-mono text-[var(--muted-foreground)]">Schedule task</p><h2 className="text-lg font-semibold">{job.title}</h2><p className="text-sm text-[var(--muted-foreground)]">{job.company}</p></div><button type="button" onClick={onClose} aria-label="Close"><X size={19}/></button></div>
   <div className="space-y-1.5"><label className="text-sm font-medium flex items-center gap-2"><CalendarClock size={15}/> Date</label><input required type="date" value={date} onChange={e=>setDate(e.target.value)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm"/></div>
   <div className="space-y-1.5"><label className="text-sm font-medium">What are you scheduling?</label><select value={action} onChange={e=>setAction(e.target.value as ScheduledAction)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm">{ACTIONS.map(x=><option key={x}>{x}</option>)}</select></div>
   <p className="text-xs text-[var(--muted-foreground)]">Only the date and action are stored. You can change either at any time.</p>
   <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-[var(--muted-foreground)]">Cancel</button><button className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)]">Save schedule</button></div>
  </motion.form>
 </motion.div>
}
