'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { ProfileSkillRecord, SkillProficiency, UserProfileAssessment } from '@/lib/types';
import { INDUSTRY_OPTIONS, SKILL_CATALOG } from '@/lib/profile-catalog';

type Props = { profile: UserProfileAssessment; onChange: (profile: UserProfileAssessment) => void };
const makeId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `skill-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
const unique = (items: string[]) => [...new Map(items.map(item => [item.trim().toLowerCase(), item.trim()])).values()].filter(Boolean);
const levels: SkillProficiency[] = ['Efficient', 'Learning', 'Basic'];
const normalizeLevel = (value: unknown): SkillProficiency => {
  if (value === 'Efficient' || value === 'Expert' || value === 'Advanced') return 'Efficient';
  if (value === 'Basic' || value === 'Working') return 'Basic';
  return 'Learning';
};

export default function ProfileSkillsStudio({ profile, onChange }: Props) {
  const [group, setGroup] = useState(SKILL_CATALOG[0].label);
  const [search, setSearch] = useState('');
  const [customSkill, setCustomSkill] = useState('');
  const [industryMode, setIndustryMode] = useState<'experience'|'interest'|'exclude'>('experience');
  const [showAllIndustries, setShowAllIndustries] = useState(false);
  const groupData = SKILL_CATALOG.find(item => item.label === group) || SKILL_CATALOG[0];
  const storedRecords = profile.skillRecords || [];
  const storedNames = new Set(storedRecords.map(item => item.name.trim().toLowerCase()));
  const legacyRecords: ProfileSkillRecord[] = [
    ...(profile.primarySkills || []).map((name, index) => ({
      id: `legacy-core-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${index}`,
      name, category: 'Previous profile skill', proficiency: 'Learning' as const
    })),
    ...(profile.secondarySkills || []).map((name, index) => ({
      id: `legacy-support-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${index}`,
      name, category: 'Previous profile skill', proficiency: 'Learning' as const
    }))
  ].filter(item => !storedNames.has(item.name.trim().toLowerCase()));
  const records: ProfileSkillRecord[] = [
    ...storedRecords.map(item => ({
      id: item.id, name: item.name, category: item.category || 'Profile skill',
      proficiency: normalizeLevel((item as ProfileSkillRecord & { proficiency: string }).proficiency)
    })),
    ...legacyRecords
  ];
  const needsMigration = legacyRecords.length > 0 || storedRecords.some(item =>
    !levels.includes(String((item as ProfileSkillRecord).proficiency) as SkillProficiency) || Object.keys(item).length > 4
  );
  const filteredSkills = useMemo(() => groupData.skills.filter(skill => skill.toLowerCase().includes(search.toLowerCase())), [groupData, search]);
  const selected = (name: string) => records.some(item => item.name.toLowerCase() === name.toLowerCase());

  const commitRecord = (next: ProfileSkillRecord[]) => {
    const normalized = next.map(item => ({
      id: item.id, name: item.name.trim(), category: item.category || 'Profile skill',
      proficiency: normalizeLevel(item.proficiency)
    })).filter(item => item.name);
    onChange({...profile, skillRecords:normalized, primarySkills:unique(normalized.map(item=>item.name)), secondarySkills:[]});
  };
  useEffect(() => {
    if (needsMigration) {
      const normalized = records.map(item => ({id:item.id,name:item.name,category:item.category,proficiency:normalizeLevel(item.proficiency)}));
      onChange({...profile,skillRecords:normalized,primarySkills:unique(normalized.map(item=>item.name)),secondarySkills:[]});
    }
    // Migration runs only while legacy skill data remains.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsMigration]);
  const toggle = (name: string, category: string) => {
    const current = records.find(item=>item.name.toLowerCase()===name.toLowerCase());
    if (current) commitRecord(records.filter(item=>item.id!==current.id));
    else commitRecord([...records,{id:makeId(),name,category,proficiency:'Learning'}]);
  };
  const setLevel = (id: string, proficiency: SkillProficiency) =>
    commitRecord(records.map(item=>item.id===id?{...item,proficiency}:item));
  const addCustom = () => {
    const value=customSkill.trim();
    if(!value || selected(value)) return;
    toggle(value,groupData.label); setCustomSkill('');
  };
  const chosenIndustries = industryMode==='experience' ? profile.industryExperience||[] : industryMode==='interest' ? profile.preferredIndustries||[] : profile.excludedIndustries||[];
  const updateIndustries = (values:string[]) => onChange({...profile,[industryMode==='experience'?'industryExperience':industryMode==='interest'?'preferredIndustries':'excludedIndustries']:values});

  return <section className="rounded-2xl border border-[#dce2ec] bg-white p-4 sm:p-5 space-y-4" aria-label="Skills and industry profile">
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div><p className="text-[9px] font-mono uppercase tracking-[.16em] text-slate-500">Capability inventory</p><h3 className="mt-1 text-sm font-bold text-[#0b0f17]">Selected skills</h3><p className="mt-1 max-w-2xl text-[10px] leading-4 text-slate-500">Choose only skills you can stand behind. Your level is self-reported and is matched against each job’s stated requirements and your CV evidence.</p></div>
      <div className="rounded-lg bg-slate-900 px-3 py-2 text-white"><strong className="font-mono text-xl">{records.length}</strong><span className="ml-2 text-[9px] text-slate-300">selected skills</span></div>
    </div>
    <div className="flex flex-wrap gap-1.5">{SKILL_CATALOG.map(item=><button key={item.label} type="button" onClick={()=>{setGroup(item.label);setSearch('')}} className={`rounded-lg border px-2.5 py-2 text-[10px] transition ${group===item.label?'border-slate-900 bg-slate-900 text-white':'border-slate-200 bg-white text-slate-600 hover:border-slate-400'}`}>{item.label}<span className="ml-1 opacity-60">{item.skills.length}</span></button>)}</div>
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><Search size={14} className="text-slate-400"/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder={`Find a skill in ${groupData.label}…`} className="min-w-0 flex-1 text-xs outline-none"/><span className="text-[9px] text-slate-400">{filteredSkills.length} options</span></div>
    <div className="flex flex-wrap gap-1.5">{filteredSkills.map(skill=><button key={skill} type="button" aria-pressed={selected(skill)} onClick={()=>toggle(skill,groupData.label)} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[10px] transition ${selected(skill)?'border-blue-700 bg-blue-50 text-blue-900':'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300'}`}>{selected(skill)?<Check size={11}/>:<span className="text-slate-300">+</span>}{skill}</button>)}</div>
    <div className="flex gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-2"><input value={customSkill} onChange={event=>setCustomSkill(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();addCustom()}}} placeholder="Add a skill not listed above" className="min-w-0 flex-1 bg-transparent px-2 text-xs outline-none"/><button type="button" disabled={!customSkill.trim()} onClick={addCustom} className="rounded-lg bg-slate-900 px-3 py-2 text-[10px] font-semibold text-white disabled:opacity-40">Add skill</button></div>

    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-[11px] font-bold text-slate-800">Your selected skills <span className="text-slate-400">({records.length})</span></h4><span className="text-[9px] text-slate-500">Set one level for each skill</span></div>
      {records.length===0 ? <p className="rounded-lg bg-slate-50 p-3 text-[10px] text-slate-500">No skills selected yet. Pick from a category or add a custom skill.</p> : <div className="space-y-2">{[...records].sort((a,b)=>a.name.localeCompare(b.name)).map(item=><article key={item.id} className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-slate-200 p-3">
        <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-slate-900">{item.name}</p><p className="text-[9px] text-slate-500">{item.category}</p></div>
        <div role="group" aria-label={`${item.name} skill level`} className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 sm:w-[300px] shrink-0">{levels.map(level=><button key={level} type="button" aria-pressed={item.proficiency===level} onClick={()=>setLevel(item.id,level)} className={`rounded-md px-2.5 py-2 text-[10px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${item.proficiency===level?'bg-slate-900 text-white shadow-sm':'text-slate-600 hover:bg-white'}`}>{level}</button>)}</div>
        <button type="button" aria-label={`Remove ${item.name}`} onClick={()=>commitRecord(records.filter(record=>record.id!==item.id))} className="self-end sm:self-auto rounded border border-slate-200 p-2 text-rose-600 hover:bg-rose-50"><X size={13}/></button>
      </article>)}</div>}
    </div>

    <div className="border-t border-slate-100 pt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-[11px] font-bold text-slate-800">Industry map</h4><p className="text-[9px] text-slate-500">Separate proven exposure, target sectors and sectors you want excluded.</p></div><div className="flex rounded-lg bg-slate-100 p-1">{(['experience','interest','exclude'] as const).map(mode=><button key={mode} type="button" onClick={()=>setIndustryMode(mode)} className={`rounded-md px-2.5 py-1.5 text-[9px] font-semibold capitalize ${industryMode===mode?'bg-white text-slate-900 shadow-sm':'text-slate-500'}`}>{mode==='experience'?'Worked in':mode==='interest'?'Interested in':'Exclude'}</button>)}</div></div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">{INDUSTRY_OPTIONS.slice(0,showAllIndustries?INDUSTRY_OPTIONS.length:15).map(industry=>{const active=chosenIndustries.includes(industry);return <button key={industry} type="button" aria-pressed={active} onClick={()=>updateIndustries(active?chosenIndustries.filter(value=>value!==industry):[...chosenIndustries,industry])} className={`rounded-lg border px-2.5 py-2 text-left text-[10px] ${active?'border-indigo-600 bg-indigo-50 text-indigo-900':'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'}`}><span className="mr-1.5">{active?'●':'○'}</span>{industry}</button>})}</div>
      <button type="button" onClick={()=>setShowAllIndustries(!showAllIndustries)} className="text-[10px] font-semibold text-indigo-700">{showAllIndustries?'Show fewer industries':'Show all industries'} · {INDUSTRY_OPTIONS.length} curated sectors</button>
    </div>
  </section>;
}
