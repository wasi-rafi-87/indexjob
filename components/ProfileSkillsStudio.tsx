'use client';

import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Search, Sparkles, X } from 'lucide-react';
import { ProfileSkillRecord, UserProfileAssessment } from '@/lib/types';
import { INDUSTRY_OPTIONS, SKILL_CATALOG } from '@/lib/profile-catalog';

type Props = { profile: UserProfileAssessment; onChange: (profile: UserProfileAssessment) => void };
const makeId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `skill-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
const unique = (items: string[]) => [...new Map(items.map(item => [item.trim().toLowerCase(), item.trim()])).values()].filter(Boolean);

export default function ProfileSkillsStudio({ profile, onChange }: Props) {
  const [group, setGroup] = useState(SKILL_CATALOG[0].label);
  const [search, setSearch] = useState('');
  const [customSkill, setCustomSkill] = useState('');
  const [industryMode, setIndustryMode] = useState<'experience'|'interest'|'exclude'>('experience');
  const [showAllIndustries, setShowAllIndustries] = useState(false);
  const groupData = SKILL_CATALOG.find(item => item.label === group) || SKILL_CATALOG[0];
  const storedRecords = profile.skillRecords || [];
  // Backward compatibility: migrate skills stored in the older primary/secondary arrays
  // into editable records at render time, without changing their evidence basis.
  const storedNames = new Set(storedRecords.map(item => item.name.trim().toLowerCase()));
  const legacyRecords: ProfileSkillRecord[] = [
    ...(profile.primarySkills || []).map((name, index) => ({
      id: `legacy-core-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name, category: 'Legacy profile skill', proficiency: 'Not rated' as const,
      evidenceBasis: 'Self-confirmed' as const, priority: 'Core' as const, rank: index + 1
    })),
    ...(profile.secondarySkills || []).map(name => ({
      id: `legacy-support-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name, category: 'Legacy profile skill', proficiency: 'Not rated' as const,
      evidenceBasis: 'Self-confirmed' as const, priority: 'Supporting' as const
    }))
  ].filter(item => !storedNames.has(item.name.trim().toLowerCase()));
  const records = [...storedRecords, ...legacyRecords];
  const filteredSkills = useMemo(() => groupData.skills.filter(skill => skill.toLowerCase().includes(search.toLowerCase())), [groupData, search]);
  const selected = (name: string) => records.some(item => item.name.toLowerCase() === name.toLowerCase());

  const commitRecord = (next: ProfileSkillRecord[]) => {
    const orderedCore = next.filter(item => item.priority === 'Core')
      .sort((a,b) => (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER));
    const rankById = new Map(orderedCore.map((item,index) => [item.id,index + 1]));
    const normalized = next.map(item => item.priority === 'Core'
      ? { ...item, rank: rankById.get(item.id) }
      : { ...item, rank: undefined });
    const primary = [...normalized].filter(item=>item.priority==='Core').sort((a,b)=>(a.rank||999)-(b.rank||999)).map(item=>item.name);
    const secondary = normalized.filter(item=>item.priority==='Supporting').map(item=>item.name);
    onChange({...profile,skillRecords:normalized,primarySkills:unique(primary),secondarySkills:unique(secondary)});
  };
  const toggle = (name: string, category: string) => {
    const current = records.find(item=>item.name.toLowerCase()===name.toLowerCase());
    if (current) commitRecord(records.filter(item=>item.id!==current.id));
    else commitRecord([...records,{id:makeId(),name,category,proficiency:'Not rated',evidenceBasis:'Self-confirmed',priority:'Supporting',wantsToUse:false}]);
  };
  const patch = (id: string, changes: Partial<ProfileSkillRecord>) => commitRecord(records.map(item=>item.id===id?{...item,...changes}:item));
  const moveCore = (id:string,direction:-1|1) => {
    const core = records.filter(item=>item.priority==='Core').sort((a,b)=>(a.rank||999)-(b.rank||999));
    const index = core.findIndex(item=>item.id===id); const target=index+direction;
    if(index<0 || target<0 || target>=core.length) return;
    [core[index],core[target]]=[core[target],core[index]];
    const rank = new Map(core.map((item,i)=>[item.id,i+1]));
    commitRecord(records.map(item=>rank.has(item.id)?{...item,rank:rank.get(item.id)}:item));
  };
  const addCustom = () => {
    const value=customSkill.trim();
    if(!value || selected(value)) return;
    toggle(value,groupData.label); setCustomSkill('');
  };
  const chosenIndustries = industryMode==='experience' ? profile.industryExperience||[] : industryMode==='interest' ? profile.preferredIndustries||[] : profile.excludedIndustries||[];
  const updateIndustries = (values:string[]) => onChange({...profile,[industryMode==='experience'?'industryExperience':industryMode==='interest'?'preferredIndustries':'excludedIndustries']:values});

  return <section className="rounded-2xl border border-[#dce2ec] bg-white p-4 sm:p-5 space-y-4" aria-label="Skills and industry profile">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-[9px] font-mono uppercase tracking-[.16em] text-slate-500">Capability inventory</p><h3 className="mt-1 text-sm font-bold text-[#0b0f17]">Skills, depth & evidence</h3><p className="mt-1 text-[10px] leading-4 text-slate-500">Selecting a skill does not make it expert-level. Record depth and the basis for each one.</p></div><div className="rounded-lg bg-slate-900 px-3 py-2 text-white"><strong className="font-mono text-xl">{records.filter(item=>item.priority!=='Interested').length}</strong><span className="ml-2 text-[9px] text-slate-300">scoring skills</span></div></div>

    <div className="flex flex-wrap gap-1.5">{SKILL_CATALOG.map(item=><button key={item.label} type="button" onClick={()=>{setGroup(item.label);setSearch('')}} className={`rounded-lg border px-2.5 py-2 text-[10px] transition ${group===item.label?'border-slate-900 bg-slate-900 text-white':'border-slate-200 bg-white text-slate-600 hover:border-slate-400'}`}>{item.label}<span className="ml-1 opacity-60">{item.skills.length}</span></button>)}</div>
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><Search size={14} className="text-slate-400"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder={`Find a skill in ${groupData.label}…`} className="min-w-0 flex-1 text-xs outline-none"/><span className="text-[9px] text-slate-400">{filteredSkills.length} options</span></div>
    <div className="flex flex-wrap gap-1.5">{filteredSkills.map(skill=><button key={skill} type="button" aria-pressed={selected(skill)} onClick={()=>toggle(skill,groupData.label)} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10px] transition ${selected(skill)?'border-blue-700 bg-blue-50 text-blue-900':'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300'}`}>{selected(skill)?<Check size={11}/>:<span className="text-slate-300">+</span>}{skill}</button>)}</div>
    <div className="flex gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-2"><input value={customSkill} onChange={event=>setCustomSkill(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();addCustom()}}} placeholder="Add a skill not listed above" className="min-w-0 flex-1 bg-transparent px-2 text-xs outline-none"/><button type="button" disabled={!customSkill.trim()} onClick={addCustom} className="rounded-lg bg-slate-900 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">Add skill</button></div>

    <div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-[11px] font-bold text-slate-800">Your selected skills <span className="text-slate-400">({records.length})</span></h4><span className="text-[9px] text-slate-500">Rank core skills with ↑ / ↓</span></div>
      {records.length===0?<p className="rounded-lg bg-slate-50 p-3 text-[10px] text-slate-500">No skills selected yet. Pick from a category or add a custom skill.</p>:<div className="space-y-2">{[...records].sort((a,b)=>(a.priority==='Core'?0:a.priority==='Supporting'?1:2)-(b.priority==='Core'?0:b.priority==='Supporting'?1:2)||(a.rank||999)-(b.rank||999)||a.name.localeCompare(b.name)).map(item=><article key={item.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="text-xs font-semibold text-slate-900">{item.name}</p><p className="text-[9px] text-slate-500">{item.category} {item.priority==='Core'&&item.rank?`· Core rank ${item.rank}`:''}</p></div><div className="flex items-center gap-1">{item.priority==='Core'&&<><button title="Move skill up" aria-label={`Move ${item.name} up`} type="button" onClick={()=>moveCore(item.id,-1)} className="rounded border border-slate-200 p-1.5 text-slate-600"><ChevronUp size={13}/></button><button title="Move skill down" aria-label={`Move ${item.name} down`} type="button" onClick={()=>moveCore(item.id,1)} className="rounded border border-slate-200 p-1.5 text-slate-600"><ChevronDown size={13}/></button></>}<button type="button" aria-label={`Remove ${item.name}`} onClick={()=>commitRecord(records.filter(record=>record.id!==item.id))} className="rounded border border-slate-200 p-1.5 text-rose-600"><X size={13}/></button></div></div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <label className="text-[9px] text-slate-500">Proficiency<select value={item.proficiency} onChange={event=>patch(item.id,{proficiency:event.target.value as ProfileSkillRecord['proficiency']})} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-[10px] text-slate-800"><option>Not rated</option><option>Learning</option><option>Basic</option><option>Working</option><option>Advanced</option><option>Expert</option></select></label>
          <label className="text-[9px] text-slate-500">Evidence basis<select value={item.evidenceBasis} onChange={event=>patch(item.id,{evidenceBasis:event.target.value as ProfileSkillRecord['evidenceBasis']})} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-[10px] text-slate-800"><option>CV-listed</option><option>Self-confirmed</option><option>Work example</option><option>Project example</option><option>Certification</option><option>Course / training</option><option>Not yet evidenced</option></select></label>
          <label className="text-[9px] text-slate-500">Profile priority<select value={item.priority} onChange={event=>patch(item.id,{priority:event.target.value as ProfileSkillRecord['priority']})} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-[10px] text-slate-800"><option>Core</option><option>Supporting</option><option>Interested</option></select></label>
          <label className="text-[9px] text-slate-500">Years used<input type="number" min="0" max="50" step="0.5" value={item.yearsUsed??''} onChange={event=>patch(item.id,{yearsUsed:event.target.value===''?undefined:Math.max(0,Math.min(50,Number(event.target.value)))})} placeholder="Not stated" className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-[10px] text-slate-800"/></label>
          <label className="col-span-2 text-[9px] text-slate-500">Last used<select value={item.lastUsed||'Never'} onChange={event=>patch(item.id,{lastUsed:event.target.value as ProfileSkillRecord['lastUsed']})} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-[10px] text-slate-800"><option>Current</option><option>Within 1 year</option><option>1–3 years ago</option><option>Over 3 years ago</option><option>Never</option></select></label>
          <label className="col-span-2 flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-2 text-[10px] text-slate-600"><input type="checkbox" checked={Boolean(item.wantsToUse)} onChange={event=>patch(item.id,{wantsToUse:event.target.checked})}/> Prefer using this skill in future roles</label>
          <label className="col-span-2 md:col-span-4 text-[9px] text-slate-500">Evidence note / example<textarea rows={2} value={item.evidenceNote||''} onChange={event=>patch(item.id,{evidenceNote:event.target.value})} placeholder="Where did you use it? What did you produce? What was the result?" className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-[10px] text-slate-800"/></label>
        </div>
      </article>)}</div>}
    </div>

    <div className="border-t border-slate-100 pt-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-[11px] font-bold text-slate-800">Industry map</h4><p className="text-[9px] text-slate-500">Separate proven exposure, target sectors and sectors you want excluded.</p></div><div className="flex rounded-lg bg-slate-100 p-1">{(['experience','interest','exclude'] as const).map(mode=><button key={mode} type="button" onClick={()=>setIndustryMode(mode)} className={`rounded-md px-2.5 py-1.5 text-[9px] font-semibold capitalize ${industryMode===mode?'bg-white text-slate-900 shadow-sm':'text-slate-500'}`}>{mode==='experience'?'Worked in':mode==='interest'?'Interested in':'Exclude'}</button>)}</div></div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">{INDUSTRY_OPTIONS.slice(0,showAllIndustries?INDUSTRY_OPTIONS.length:15).map(industry=>{const active=chosenIndustries.includes(industry);return <button key={industry} type="button" aria-pressed={active} onClick={()=>updateIndustries(active?chosenIndustries.filter(value=>value!==industry):[...chosenIndustries,industry])} className={`rounded-lg border px-2.5 py-2 text-left text-[10px] ${active?'border-indigo-600 bg-indigo-50 text-indigo-900':'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'}`}><span className="mr-1.5">{active?'●':'○'}</span>{industry}</button>})}</div>
      <button type="button" onClick={()=>setShowAllIndustries(!showAllIndustries)} className="text-[10px] font-semibold text-indigo-700">{showAllIndustries?'Show fewer industries':'Show all industries'} · {INDUSTRY_OPTIONS.length} curated sectors</button>
    </div>
  </section>;
}
