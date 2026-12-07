'use client';
import React,{useMemo,useRef,useState} from 'react';
import {LinkedInConnection,Job,JobIndustry,ConnectionAction,ConnectionActionStatus} from '@/lib/types';
import {CONNECTION_STATUSES,CONNECTION_STATUS_PROGRESS,getIndustryVisual} from '@/lib/industry-meta';
import { extractLinkedInProfileUrl, extractLinkedInProfileUrlFromClipboard, isPublicLinkedInProfileUrl, parseLinkedInProfileContent } from '@/lib/linkedin-utils';
import { getImageMimeType, saveBrowserImage } from '@/lib/browser-image-store';
import { findJobsForConnection } from '@/lib/assessment-engine';
import { normalizeExternalUrl } from '@/lib/job-links';
import StoredImage from './StoredImage';
import {Users,Plus,ExternalLink,Trash2,Building2,Filter,Search,FileUp,LoaderCircle,Copy} from 'lucide-react';
interface Props{connections:LinkedInConnection[];jobs:Job[];prefillDraft?:{company:string;industry:JobIndustry}|null;onClearPrefill?:()=>void;onAddConnection:(c:Omit<LinkedInConnection,'id'|'addedAt'>)=>void;onUpdateStatus:(id:string,s:ConnectionActionStatus)=>void;onUpdateAction:(id:string,a:ConnectionAction)=>void;onUpdateNotes:(id:string,n:string)=>void;onUpdateBrief:(id:string,brief:NonNullable<LinkedInConnection['generatedBrief']>)=>void;onDeleteConnection:(id:string)=>void;onSelectJob:(j:Job)=>void}
const ACTIONS:ConnectionAction[]=['Investigate','Project Proposal','Pitch Solution','Podcast','Contact Warmly'];
function isLinkedInProfileUrl(value:string){return Boolean(extractLinkedInProfileUrl(value))}
function utilityFor(action:ConnectionAction):LinkedInConnection['utility']{return action}
function actionGuidance(action:ConnectionAction,person:LinkedInConnection){const who=person.name||'this person';switch(action){case 'Investigate':return `Review ${who}’s recent public work, current remit, and credible areas of overlap before reaching out.`;case 'Project Proposal':return `Prepare a small, scoped proposal tied to a verified company priority. Use ${person.role} and the company context to keep it relevant.`;case 'Pitch Solution':return `Identify one concrete problem the company may be solving, then lead with evidence and a measurable outcome. Do not assume a pain point.`;case 'Podcast':return `Develop one specific conversation angle grounded in ${who}’s public work, then send a short invitation with the audience and format.`;case 'Contact Warmly':return `Open with a genuine shared context or a thoughtful reference to ${who}’s work. Keep the first message low-pressure.`}}
const INDUSTRIES:JobIndustry[]=['Consulting & Advisory','Financial Services','Marketing & Growth','People & HR','Business & Operations','Healthcare & Life Sciences','Education','AI & Models','Developer Tools','Fintech & Payments','Cloud & Infra','SaaS & Enterprise','Robotics & Hardware','Real Estate & Construction','FMCG & Consumer Goods','Telecom & Connectivity','Logistics & Supply Chain','Retail & E-commerce','Manufacturing','NGO & Development','Media & Communications','Travel & Hospitality','Legal & Compliance','Public Sector','Unclassified'];
function AddForm({initial,onSave,onCancel}:{initial:{company:string;industry:JobIndustry};onSave:(x:Omit<LinkedInConnection,'id'|'addedAt'>)=>void;onCancel:()=>void}){
 const [url,setUrl]=useState('');
 const [name,setName]=useState('');
 const [role,setRole]=useState('');
 const [company,setCompany]=useState(initial.company);
 const [industry,setIndustry]=useState<JobIndustry>(initial.industry);
 const [action,setAction]=useState<ConnectionAction>('Investigate');
 const [status,setStatus]=useState<ConnectionActionStatus>('To Investigate');
 const [notes,setNotes]=useState('');
 const [busy,setBusy]=useState(false);
 const [err,setErr]=useState('');
 const [headline,setHeadline]=useState('');
 const [profileSource,setProfileSource]=useState('');
 const [profileImageUrl,setProfileImageUrl]=useState('');
 const [lastFetchedUrl,setLastFetchedUrl]=useState('');
 const [profilePaste,setProfilePaste]=useState('');
 const fetchSequence=useRef(0);

 const fetchProfile=async(u=url,options:{preserveInput?:boolean}={})=>{
  const canonicalUrl=extractLinkedInProfileUrl(u.trim());
  if(!canonicalUrl){setErr('Paste a LinkedIn profile or Sales Navigator lead URL, or paste the copied profile details below.');return;}
  if(!isPublicLinkedInProfileUrl(canonicalUrl)){
   setUrl(canonicalUrl);
   setProfileSource('Sales Navigator collection link · user-provided');
   setErr('Sales Navigator collection link captured. LinkedIn requires a signed-in session for these lead pages, so the link is saved and you can paste the visible profile details below.');
   return;
  }
  const requestId=++fetchSequence.current;
  const sameProfile=lastFetchedUrl===canonicalUrl;
  if(!sameProfile&&!options.preserveInput){setName('');setRole('');setHeadline('');setProfileSource('');setProfileImageUrl('');setCompany(initial.company||'');}
  setUrl(canonicalUrl);
  setLastFetchedUrl(canonicalUrl);
  setBusy(true);
  setErr('');
  try{
   const r=await fetch('/api/fetch-linkedin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:canonicalUrl})});
   const d=await r.json();
   if(requestId!==fetchSequence.current)return;
   if(!r.ok)throw new Error(d.error||'LinkedIn did not provide public profile details.');
   setName((current)=>d.name||current);
   setRole((current)=>d.role||current);
   setHeadline((current)=>d.headline||current);
   setProfileSource(d.source||'Public LinkedIn page metadata');
   setUrl(d.linkedinUrl||canonicalUrl);
   setCompany((current)=>d.company||current);
   setProfileImageUrl((current)=>d.profileImageUrl||current);
  }catch(e){
   if(requestId===fetchSequence.current){
    setErr(`${e instanceof Error?e.message:'Could not fetch public profile data.'} The URL and any pasted details are retained. Complete the fields manually, then save.`);
   }
  }finally{if(requestId===fetchSequence.current)setBusy(false)}
 };

 const importLinkContent=async(content:string,html='')=>{
  const parsed=parseLinkedInProfileContent(content,html);
  if(parsed.profileUrl)setUrl(parsed.profileUrl);
  if(parsed.name)setName(parsed.name);
  if(parsed.role)setRole(parsed.role);
  if(parsed.company)setCompany(parsed.company);
  if(parsed.headline)setHeadline(parsed.headline);
  if(parsed.profileImageUrl)setProfileImageUrl(parsed.profileImageUrl);
  if(parsed.name||parsed.role||parsed.company||parsed.profileUrl){
   setProfileSource('Pasted LinkedIn profile / collection content · verify details');
   setErr(parsed.profileUrl&&!isPublicLinkedInProfileUrl(parsed.profileUrl)
    ? 'Sales Navigator lead captured. Public auto-fetch is unavailable for collection lead pages; review the imported details and complete any missing fields.'
    : 'Pasted details imported. Review the fields below before saving.');
   if(parsed.profileUrl&&isPublicLinkedInProfileUrl(parsed.profileUrl))await fetchProfile(parsed.profileUrl,{preserveInput:true});
   return;
  }
  setErr('I could not identify a profile link or person details in that paste. Copy the profile card again, or enter the LinkedIn URL and details manually.');
 };

 const handlePaste=(e:React.ClipboardEvent<HTMLInputElement>)=>{
  const text=e.clipboardData.getData('text/plain');
  const uriList=e.clipboardData.getData('text/uri-list');
  const html=e.clipboardData.getData('text/html');
  const found=extractLinkedInProfileUrlFromClipboard({text,uriList,html});
  const parsed=parseLinkedInProfileContent(text,html);
  if(found||parsed.name||parsed.role||parsed.company){
   e.preventDefault();
   void importLinkContent(text||uriList||'',html);
  }
 };
 const normalizeInput=()=>{const found=extractLinkedInProfileUrl(url);if(found)setUrl(found);};
 const handleDrop=(e:React.DragEvent)=>{
  e.preventDefault();e.stopPropagation();
  const file=e.dataTransfer.files?.[0];
  if(file){if(getImageMimeType(file)){void saveBrowserImage(file,'profile').then(setProfileImageUrl).then(()=>setErr('Profile image attached.')).catch(error=>setErr(error instanceof Error?error.message:'Could not store the dropped image.'));return;}void file.text().then(content=>importLinkContent(content)).catch(()=>setErr('Could not read the dropped file.'));return;}
  const text=e.dataTransfer.getData('text/plain');
  const uriList=e.dataTransfer.getData('text/uri-list');
  const html=e.dataTransfer.getData('text/html');
  if(text||uriList||html)void importLinkContent(text||uriList||'',html);
 };
 const handleFile=async(e:React.ChangeEvent<HTMLInputElement>)=>{
  const f=e.target.files?.[0];e.target.value='';if(!f)return;
  if(f.size>2*1024*1024){setErr('Profile link file must be 2 MB or smaller.');return;}
  try{await importLinkContent(await f.text())}catch{setErr('Could not read the selected file.')}
 };
 const save=(e:React.FormEvent)=>{
  e.preventDefault();
  const canonicalUrl=extractLinkedInProfileUrl(url);
  const safeImage = profileImageUrl.startsWith('idb://') ? profileImageUrl : normalizeExternalUrl(profileImageUrl);
  if(!name.trim()||!company.trim()||!canonicalUrl){setErr('Add the person name, company and a valid LinkedIn profile or Sales Navigator lead URL. You can paste the profile details above.');return;}
  if(profileImageUrl.trim()&&!safeImage){setErr('Use a valid public http:// or https:// profile-image URL, or upload the photo.');return;}
  onSave({name:name.trim(),role:role.trim()||'Not stated',company:company.trim(),industry,linkedinUrl:canonicalUrl,profileUrl:canonicalUrl,profileImageUrl:safeImage,headline,utility:utilityFor(action),selectedAction:action,actionStatus:status,notes:notes.trim()});
 };
 const parsePasteBox=()=>void importLinkContent(profilePaste);
 return <form onSubmit={save} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
  <div className="flex justify-between"><div><p className="label-mono text-[var(--muted-foreground)]">Add a connection</p><h2 className="font-semibold">Import LinkedIn profile</h2></div><button type="button" onClick={onCancel} className="text-xs text-[var(--muted-foreground)]">Close</button></div>
  <div onDragOver={e=>{e.preventDefault();e.stopPropagation()}} onDrop={e=>{e.stopPropagation();handleDrop(e)}} className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--background)] p-3 space-y-2">
   <label className="text-xs font-medium">LinkedIn profile or Sales Navigator collection link</label>
   <div className="flex gap-2"><input value={url} onChange={e=>{const next=e.target.value;const nextCanonical=extractLinkedInProfileUrl(next);if(nextCanonical&&nextCanonical!==lastFetchedUrl){fetchSequence.current+=1;setBusy(false);setLastFetchedUrl('');setName('');setRole('');setHeadline('');setProfileSource('');setCompany(initial.company||'');}setUrl(next)}} onPaste={handlePaste} onBlur={normalizeInput} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(extractLinkedInProfileUrl(url))void fetchProfile();}}} autoComplete="url" inputMode="url" aria-label="LinkedIn profile or lead URL" placeholder="Paste a linkedin.com/in or /sales/lead link" className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"/><button type="button" disabled={busy||!url} onClick={()=>void fetchProfile()} className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs text-[var(--primary-foreground)] disabled:opacity-50">{busy?<LoaderCircle size={13} className="animate-spin"/>:'Fetch'}</button></div>
   <div className="space-y-1"><label htmlFor="linkedin-collection-paste" className="text-xs font-medium">Or paste copied profile / collection details</label><textarea id="linkedin-collection-paste" value={profilePaste} onChange={e=>setProfilePaste(e.target.value)} onPaste={e=>{const text=e.clipboardData.getData('text/plain');const html=e.clipboardData.getData('text/html');if(text||html){e.preventDefault();setProfilePaste(text||html);void importLinkContent(text||'',html);}}} rows={3} placeholder="Paste the copied LinkedIn profile card or Sales Navigator collection entry here. Name, role, company and links will be extracted where possible." className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm leading-5"/><button type="button" onClick={parsePasteBox} disabled={!profilePaste.trim()} className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs disabled:opacity-40">Use pasted details</button></div>
   <label className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)] cursor-pointer"><FileUp size={13}/> Upload a .txt, .url, .html or .htm profile export<input type="file" accept=".txt,.url,.html,.htm,text/plain,text/html" className="hidden" onChange={handleFile}/></label>
  </div>
  {err&&<p role="status" className="rounded-lg bg-[var(--muted)] p-2 text-xs text-[var(--muted-foreground)]">{err}</p>}
  {headline&&<div className="rounded-lg bg-[var(--muted)] p-2 space-y-1"><p className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]">{profileSource||'Pasted profile details'} · verify before saving</p><p className="text-xs">{headline}</p></div>}
  <div className="grid sm:grid-cols-2 gap-2"><input required value={name} onChange={e=>setName(e.target.value)} placeholder="Full name" aria-label="Full name" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"/><input required value={company} onChange={e=>setCompany(e.target.value)} placeholder="Company" aria-label="Company" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"/><input value={role} onChange={e=>setRole(e.target.value)} placeholder="Role / headline" aria-label="Role or headline" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"/><select value={industry} onChange={e=>setIndustry(e.target.value as JobIndustry)} aria-label="Industry" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm">{INDUSTRIES.map(x=><option key={x}>{x}</option>)}</select><select value={action} onChange={e=>setAction(e.target.value as ConnectionAction)} aria-label="Desired engagement" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm">{ACTIONS.map(x=><option key={x}>{x}</option>)}</select><select value={status} onChange={e=>setStatus(e.target.value as ConnectionActionStatus)} aria-label="Connection status" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm">{CONNECTION_STATUSES.map(x=><option key={x}>{x}</option>)}</select></div>
  <div className="flex items-center gap-3 rounded-lg border border-[var(--border)] p-2.5">
   <StoredImage src={profileImageUrl} alt={`${name || 'Connection'} profile`} className="h-12 w-12 rounded-full border border-[var(--border)] object-cover" fallback={<div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--muted)] text-sm font-semibold">{name.trim().slice(0,1).toUpperCase() || '?'}</div>}/>
   <div className="min-w-0 flex-1 space-y-1"><label className="block text-[11px] font-medium">Profile image URL (public) <input value={profileImageUrl.startsWith('idb://')?'':profileImageUrl} onChange={e=>setProfileImageUrl(e.target.value)} placeholder="https://…/profile-photo.jpg" className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-xs"/></label>
   <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[var(--muted-foreground)]"><FileUp size={12}/> Upload profile photo<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(file){try{setProfileImageUrl(await saveBrowserImage(file,'profile'));setErr('Profile image saved locally and will appear on this connection.');}catch(error){setErr(error instanceof Error?error.message:'Could not store profile image.');}}}}/></label></div>
  </div>
  <textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} placeholder="Context or a verified detail to remember (optional)" className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"/>
  <div className="flex justify-end gap-2"><button type="button" onClick={onCancel} className="px-3 py-2 text-xs">Cancel</button><button disabled={!name.trim()||!company.trim()||!url.trim()} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs text-[var(--primary-foreground)] disabled:opacity-40">Save connection</button></div>
  <p className="text-[11px] text-[var(--muted-foreground)]">Public LinkedIn previews may be blocked. Saved details remain editable. Sales Navigator collection links are retained and can be opened from LinkedIn when signed in.</p>
 </form>
}
export default function LinkedInNetworkView({connections,jobs,prefillDraft,onClearPrefill,onAddConnection,onUpdateStatus,onUpdateAction,onUpdateNotes,onUpdateBrief,onDeleteConnection,onSelectJob}:Props){
 const [form,setForm]=useState(false);const [q,setQ]=useState('');const [actionFilters,setActionFilters]=useState<ConnectionAction[]>([]);const [statusFilters,setStatusFilters]=useState<ConnectionActionStatus[]>([]);const [briefLoadingId,setBriefLoadingId]=useState<string|null>(null);const [briefErrors,setBriefErrors]=useState<Record<string,string>>({});
 const toggle=<T extends string>(a:T[],v:T,fn:(x:T[])=>void)=>fn(a.includes(v)?a.filter(x=>x!==v):[...a,v]);
 const createBrief=async(person:LinkedInConnection)=>{setBriefLoadingId(person.id);setBriefErrors(prev=>({...prev,[person.id]:''}));try{const response=await fetch('/api/generate-connection-brief',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:person.selectedAction||'Investigate',person})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not create action brief');onUpdateBrief(person.id,{action:person.selectedAction||'Investigate',content:data.content||'',generatedAt:data.generatedAt||new Date().toISOString(),source:data.source||'Structured brief',groundingSources:Array.isArray(data.groundingSources)?data.groundingSources:[],searchQueries:Array.isArray(data.searchQueries)?data.searchQueries:[],searchSuggestionsHtml:typeof data.searchSuggestionsHtml==='string'?data.searchSuggestionsHtml:undefined});}catch(error){setBriefErrors(prev=>({...prev,[person.id]:error instanceof Error?error.message:'Could not create action brief.'}));}finally{setBriefLoadingId(null)}};
 const filtered=useMemo<LinkedInConnection[]>(()=>connections.filter(c=>(!actionFilters.length||actionFilters.includes(c.selectedAction||'Investigate'))&&(!statusFilters.length||statusFilters.includes(c.actionStatus))&&(!q||`${c.name} ${c.company} ${c.role} ${c.notes}`.toLowerCase().includes(q.toLowerCase()))),[connections,actionFilters,statusFilters,q]);
 return <div className="mx-auto max-w-5xl space-y-4 py-4"><header className="flex flex-wrap items-end justify-between gap-3"><div><p className="label-mono text-[var(--muted-foreground)]">People intelligence</p><h1 className="text-2xl font-semibold">Network</h1><p className="text-sm text-[var(--muted-foreground)]">Import a public profile URL, then choose the reason you want to engage.</p></div><div className="flex flex-wrap gap-2"><a href="/network-share" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium hover:bg-[var(--muted)]"><Copy size={14}/> Share Networks for Research</a><button onClick={()=>setForm(v=>!v)} className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs text-[var(--primary-foreground)]"><Plus size={14}/> Add person</button></div></header>
 {(form||prefillDraft)&&<AddForm initial={prefillDraft||{company:'',industry:'Unclassified'}} onCancel={()=>{setForm(false);onClearPrefill?.()}} onSave={c=>{onAddConnection(c);setForm(false);onClearPrefill?.()}}/>}
 <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 space-y-3"><div className="flex items-center gap-2"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search people, companies, roles…" className="min-w-0 flex-1 bg-transparent text-sm outline-none"/><span className="text-xs text-[var(--muted-foreground)]">{filtered.length}/{connections.length}</span></div><div className="space-y-1"><span className="label-mono text-[var(--muted-foreground)]">Action filters · multi-select</span><div className="flex flex-wrap gap-2">{ACTIONS.map(a=><label key={a} className="text-xs flex gap-1.5 items-center rounded-full border border-[var(--border)] px-2.5 py-1"><input type="checkbox" checked={actionFilters.includes(a)} onChange={()=>toggle(actionFilters,a,setActionFilters)}/>{a}</label>)}</div></div><div className="space-y-1"><span className="label-mono text-[var(--muted-foreground)]">Progress filters · multi-select</span><div className="flex flex-wrap gap-2">{CONNECTION_STATUSES.map(a=><label key={a} className="text-xs flex gap-1.5 items-center rounded-full border border-[var(--border)] px-2.5 py-1"><input type="checkbox" checked={statusFilters.includes(a)} onChange={()=>toggle(statusFilters,a,setStatusFilters)}/>{a}</label>)}</div></div>{(actionFilters.length||statusFilters.length)&&<button className="text-xs underline" onClick={()=>{setActionFilters([]);setStatusFilters([])}}>Clear filters</button>}</div>
 {filtered.length===0?<div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] p-10 text-center"><Users className="mx-auto mb-2 text-[var(--muted-foreground)]"/><p className="font-medium">No connections found</p><p className="text-xs text-[var(--muted-foreground)] mt-1">Import someone from a LinkedIn URL to begin your network.</p></div>:<div className="grid md:grid-cols-2 gap-3">{filtered.map(c=>{const token=getIndustryVisual(c.industry);const related=findJobsForConnection(c,jobs);return <article key={c.id} className={`rounded-xl border border-[var(--border)] ${token.railClass} bg-[var(--card)] p-4 space-y-3`}><div className="flex items-start justify-between gap-2"><div className="flex min-w-0 items-start gap-3"><StoredImage src={c.profileImageUrl} alt={`${c.name} profile`} className="h-12 w-12 shrink-0 rounded-full border border-[var(--border)] object-cover" fallback={<div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--muted)] text-sm font-semibold">{c.name.slice(0,1).toUpperCase()}</div>}/><div className="min-w-0"><p className={`text-[11px] font-mono ${token.textClass}`}>{c.industry}</p><h2 className="font-semibold mt-1">{c.name}</h2><p className="text-xs text-[var(--muted-foreground)]">{c.role} · {c.company}</p>{c.headline&&<p className="mt-1 text-[11px] text-[var(--muted-foreground)]">{c.headline}</p>}</div></div><div className="flex gap-1"><a href={c.linkedinUrl} target="_blank" rel="noreferrer" className="rounded-md border border-[var(--border)] p-2" aria-label="Open LinkedIn"><ExternalLink size={14}/></a><button onClick={()=>onDeleteConnection(c.id)} className="rounded-md border border-[var(--border)] p-2" aria-label="Delete connection"><Trash2 size={14}/></button></div></div><div className="flex flex-wrap gap-2 items-center"><select aria-label={`Action for ${c.name}`} value={c.selectedAction||'Investigate'} onChange={e=>onUpdateAction(c.id,e.target.value as ConnectionAction)} className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-xs">{ACTIONS.map(x=><option key={x}>{x}</option>)}</select><select value={c.actionStatus} onChange={e=>onUpdateStatus(c.id,e.target.value as ConnectionActionStatus)} className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 py-1.5 text-xs">{CONNECTION_STATUSES.map(x=><option key={x}>{x}</option>)}</select></div><p className="rounded-lg bg-[var(--muted)] p-2 text-xs leading-5 text-[var(--muted-foreground)]">{actionGuidance(c.selectedAction||'Investigate',c)}</p><div className="flex flex-wrap items-center gap-2"><button disabled={briefLoadingId===c.id} onClick={()=>void createBrief(c)} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-2 text-xs text-[var(--primary-foreground)] disabled:opacity-50">{briefLoadingId===c.id?<LoaderCircle size={13} className="animate-spin"/>:<Copy size={13}/>} {c.generatedBrief?.action=== (c.selectedAction||'Investigate')?'Refresh action brief':'Build action brief'}</button>{c.generatedBrief?.action===(c.selectedAction||'Investigate')&&<span className="text-[10px] text-[var(--muted-foreground)]">{c.generatedBrief.source}</span>}</div>{briefErrors[c.id]&&<p className="text-xs text-rose-600">{briefErrors[c.id]}</p>}{c.generatedBrief?.action===(c.selectedAction||'Investigate')&&<div className="rounded-xl border border-[var(--border)] p-3 space-y-2"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold">{c.generatedBrief.action} brief</p><button onClick={()=>void navigator.clipboard.writeText(c.generatedBrief!.content)} className="text-xs underline">Copy</button></div><textarea value={c.generatedBrief.content} onChange={e=>onUpdateBrief(c.id,{...c.generatedBrief!,content:e.target.value})} rows={10} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] p-2 text-xs leading-5"/>{(c.generatedBrief.groundingSources?.length||0)>0&&<div className="space-y-1 border-t border-[var(--border)] pt-2"><p className="text-[11px] font-semibold">Sources used</p><div className="flex flex-wrap gap-2">{c.generatedBrief.groundingSources!.map((source,index)=><a key={`${source.uri}-${index}`} href={source.uri} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] underline"><ExternalLink size={10}/><span className="truncate">{source.title}</span></a>)}</div></div>}{(c.generatedBrief.searchQueries?.length||0)>0&&<details className="text-[11px]"><summary className="cursor-pointer text-[var(--muted-foreground)]">Search queries used</summary><ul className="mt-1 list-disc space-y-1 pl-4">{c.generatedBrief.searchQueries!.map((query,index)=><li key={`${query}-${index}`}>{query}</li>)}</ul></details>}{c.generatedBrief.searchSuggestionsHtml&&<iframe title="Google Search suggestions" srcDoc={c.generatedBrief.searchSuggestionsHtml} sandbox="" loading="lazy" className="h-16 w-full rounded-lg border border-[var(--border)] bg-white"/>}<p className="text-[10px] text-[var(--muted-foreground)]">Review the verification prompts and source links, then personalize the brief before using it. The brief is saved in this browser workspace.</p></div>}<div className="h-1.5 rounded-full bg-[var(--muted)] overflow-hidden"><div className="h-full bg-[var(--primary)]" style={{width:`${CONNECTION_STATUS_PROGRESS[c.actionStatus as ConnectionActionStatus]||0}%`}}/></div><textarea value={c.notes} onChange={e=>onUpdateNotes(c.id,e.target.value)} rows={2} placeholder="Notes…" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] p-2 text-xs"/>{related.length>0&&<div className="border-t border-[var(--border)] pt-2 space-y-1"><p className="text-[11px] text-[var(--muted-foreground)]">Related roles</p>{related.map(j=><button key={j.id} onClick={()=>onSelectJob(j)} className="block text-xs underline">{j.title}</button>)}</div>}</article>})}</div>}
 </div>
}
