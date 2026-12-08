'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  LinkedInConnection, Job, JobIndustry, ConnectionAction, ConnectionActionStatus
} from '@/lib/types';
import { CONNECTION_STATUSES, getIndustryVisual } from '@/lib/industry-meta';
import {
  extractLinkedInProfileUrl,
  nameFromLinkedInProfileUrl,
  parseLinkedInProfileContent
} from '@/lib/linkedin-utils';
import { getImageMimeType, saveBrowserImage } from '@/lib/browser-image-store';
import { findJobsForConnection } from '@/lib/assessment-engine';
import { normalizeExternalUrl } from '@/lib/job-links';
import StoredImage from './StoredImage';
import {
  Users, Plus, ExternalLink, Trash2, Search, FileUp, LoaderCircle,
  Copy, LayoutGrid, Rows3, List, X, ImagePlus, ArrowUpRight, BriefcaseBusiness
} from 'lucide-react';

interface Props {
  connections: LinkedInConnection[];
  jobs: Job[];
  prefillDraft?: { company: string; industry: JobIndustry } | null;
  onClearPrefill?: () => void;
  onAddConnection: (c: Omit<LinkedInConnection, 'id' | 'addedAt'>) => void;
  onUpdateStatus: (id: string, s: ConnectionActionStatus) => void;
  onUpdateAction: (id: string, a: ConnectionAction) => void;
  onUpdateNotes: (id: string, n: string) => void;
  onUpdateProfileImage: (id: string, image: string) => void;
  onDeleteConnection: (id: string) => void;
  onSelectJob: (j: Job) => void;
}

const ACTIONS: ConnectionAction[] = [
  'Investigate', 'Project Proposal', 'Pitch Solution', 'Podcast', 'Contact Warmly'
];
const INDUSTRIES: JobIndustry[] = [
  'Consulting & Advisory', 'Financial Services', 'Marketing & Growth', 'People & HR',
  'Business & Operations', 'Healthcare & Life Sciences', 'Education', 'AI & Models',
  'Developer Tools', 'Fintech & Payments', 'Cloud & Infra', 'SaaS & Enterprise',
  'Robotics & Hardware', 'Real Estate & Construction', 'FMCG & Consumer Goods',
  'Telecom & Connectivity', 'Logistics & Supply Chain', 'Retail & E-commerce',
  'Manufacturing', 'NGO & Development', 'Media & Communications',
  'Travel & Hospitality', 'Legal & Compliance', 'Public Sector', 'Unclassified'
];

function utilityFor(action: ConnectionAction): LinkedInConnection['utility'] {
  return action;
}

function imageUrlFromDrag(data: DataTransfer): string {
  const html = data.getData('text/html');
  const match = html.match(/<img\b[^>]*\bsrc\s*=\s*(['"])(.*?)\1/i);
  const raw = match?.[2] || data.getData('text/uri-list').split(/\r?\n/).find(line => line && !line.startsWith('#')) || '';
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return '';
    if (/(^|\.)licdn\.com$/i.test(url.hostname) || /\.(?:png|jpe?g|webp|gif)(?:$|\?)/i.test(url.href)) {
      return normalizeExternalUrl(url.href) || '';
    }
  } catch { /* Ignore non-image drag payloads. */ }
  return '';
}

function AddForm({
  initial, onSave, onCancel
}: {
  initial: { company: string; industry: JobIndustry };
  onSave: (x: Omit<LinkedInConnection, 'id' | 'addedAt'>) => void;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [company, setCompany] = useState(initial.company || '');
  const [industry, setIndustry] = useState<JobIndustry>(initial.industry);
  const [action, setAction] = useState<ConnectionAction>('Investigate');
  const [status, setStatus] = useState<ConnectionActionStatus>('To Investigate');
  const [notes, setNotes] = useState('');
  const [headline, setHeadline] = useState('');
  const [profileImageUrl, setProfileImageUrl] = useState('');
  const [pasteValue, setPasteValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState<'neutral' | 'success' | 'warning'>('neutral');
  const requestSequence = useRef(0);
  const lastProcessedUrl = useRef('');

  const setFeedback = (value: string, tone: 'neutral' | 'success' | 'warning' = 'neutral') => {
    setMessage(value);
    setMessageTone(tone);
  };

  const fetchProfile = async (candidate = url, preserveInput = false) => {
    const canonicalUrl = extractLinkedInProfileUrl(candidate.trim());
    if (!canonicalUrl) {
      setFeedback('Paste or drop a LinkedIn person-profile URL, or paste the visible profile details.');
      return;
    }
    setUrl(canonicalUrl);
    const fallbackName = nameFromLinkedInProfileUrl(canonicalUrl);
    if (!preserveInput && lastProcessedUrl.current && lastProcessedUrl.current !== canonicalUrl) {
      setName(fallbackName);
      setRole('');
      setHeadline('');
      setProfileImageUrl('');
      setCompany(initial.company || '');
    } else if (fallbackName && !name.trim()) {
      setName(fallbackName);
    }
    lastProcessedUrl.current = canonicalUrl;
    const requestId = ++requestSequence.current;
    if (!/^https:\/\/(?:[a-z0-9-]+\.)?linkedin\.com\/(?:in|pub)\//i.test(canonicalUrl)) {
      setFeedback('The Sales Navigator link is saved. LinkedIn requires your signed-in session for lead details; paste the visible card text to fill the fields.', 'warning');
      return;
    }
    setBusy(true);
    setFeedback('Checking publicly visible profile details…');
    try {
      const response = await fetch('/api/fetch-linkedin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: canonicalUrl })
      });
      const data = await response.json();
      if (requestId !== requestSequence.current) return;
      if (data.name) setName((current) => current || data.name);
      if (data.role) setRole(data.role);
      if (data.company) setCompany(data.company);
      if (data.headline) setHeadline(data.headline);
      if (data.profileImageUrl) setProfileImageUrl(data.profileImageUrl);
      if (response.ok) {
        setFeedback(data.source || 'Profile link captured. Review the imported details before saving.', data.fieldsFound?.length > 1 ? 'success' : 'warning');
      } else {
        setFeedback(data.error || 'The profile URL is saved, but LinkedIn did not expose public details. Add the visible information below.', 'warning');
      }
    } catch {
      if (requestId === requestSequence.current) {
        setFeedback('The profile URL is captured. LinkedIn may block automated previews; paste the visible profile card to import its details.', 'warning');
      }
    } finally {
      if (requestId === requestSequence.current) setBusy(false);
    }
  };

  const importContent = async (text: string, html = '') => {
    const parsed = parseLinkedInProfileContent(text, html);
    const parsedUrl = parsed.profileUrl || extractLinkedInProfileUrl(text + '\n' + html);
    const inferredName = parsed.name || (parsedUrl ? nameFromLinkedInProfileUrl(parsedUrl) : '');
    if (parsedUrl) setUrl(parsedUrl);
    if (inferredName) setName(inferredName);
    if (parsed.role) setRole(parsed.role);
    if (parsed.company) setCompany(parsed.company);
    if (parsed.headline) setHeadline(parsed.headline);
    if (parsed.profileImageUrl) setProfileImageUrl(parsed.profileImageUrl);

    if (inferredName || parsed.role || parsed.company || parsedUrl) {
      setFeedback('Profile information imported. Check the fields and save; anything missing stays marked for your review.', 'success');
      if (parsedUrl && /^https:\/\/(?:[a-z0-9-]+\.)?linkedin\.com\/(?:in|pub)\//i.test(parsedUrl)) {
        await fetchProfile(parsedUrl, true);
      }
      return;
    }
    setFeedback('I could not identify a LinkedIn profile or person details in that content. Try copying the visible profile card, including its name and headline.', 'warning');
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text/plain');
    const html = event.clipboardData.getData('text/html');
    const uri = event.clipboardData.getData('text/uri-list');
    const combined = text || uri || '';
    if (extractLinkedInProfileUrl([combined, html].join('\n')) || html || combined) {
      event.preventDefault();
      void importContent(combined, html);
    }
  };

  const handleDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const file = Array.from(event.dataTransfer.files || [])[0];
    if (file) {
      if (getImageMimeType(file)) {
        try {
          setProfileImageUrl(await saveBrowserImage(file, 'profile'));
          setFeedback('Profile photo attached to this new contact.', 'success');
        } catch (error) {
          setFeedback(error instanceof Error ? error.message : 'Could not store that image.', 'warning');
        }
        return;
      }
      try {
        await importContent(await file.text());
      } catch {
        setFeedback('Could not read that file. Paste the profile details instead.', 'warning');
      }
      return;
    }
    await importContent(
      event.dataTransfer.getData('text/plain') || event.dataTransfer.getData('text/uri-list'),
      event.dataTransfer.getData('text/html')
    );
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFeedback('Profile export files must be 2 MB or smaller.', 'warning');
      return;
    }
    try { await importContent(await file.text()); }
    catch { setFeedback('Could not read this profile export.', 'warning'); }
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const canonicalUrl = extractLinkedInProfileUrl(url);
    const safeImage = profileImageUrl.startsWith('idb://')
      ? profileImageUrl
      : normalizeExternalUrl(profileImageUrl);
    if (!name.trim() || !canonicalUrl) {
      setFeedback('A person name and a valid LinkedIn profile URL are required. Company and role can be added later.', 'warning');
      return;
    }
    if (profileImageUrl.trim() && !safeImage) {
      setFeedback('Use a secure public image URL or upload/drop the photo.', 'warning');
      return;
    }
    onSave({
      name: name.trim(),
      role: role.trim() || 'Not stated',
      company: company.trim() || 'Not stated',
      industry,
      linkedinUrl: canonicalUrl,
      profileUrl: canonicalUrl,
      profileImageUrl: safeImage,
      headline: headline.trim(),
      utility: utilityFor(action),
      selectedAction: action,
      actionStatus: status,
      notes: notes.trim()
    });
  };

  return (
    <form onSubmit={save} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--muted-foreground)]">New connection</p>
          <h2 className="mt-1 text-lg font-semibold">Add a person</h2>
        </div>
        <button type="button" onClick={onCancel} className="rounded-full p-2 hover:bg-[var(--muted)]" aria-label="Close add person"><X size={17}/></button>
      </div>

      <div
        onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); }}
        onDrop={(event) => { void handleDrop(event); }}
        className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--background)] p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-medium"><Copy size={15}/> Import from LinkedIn</div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              const parsed = extractLinkedInProfileUrl(event.target.value);
              const inferred = parsed ? nameFromLinkedInProfileUrl(parsed) : '';
              if (inferred && !name.trim()) setName(inferred);
            }}
            onPaste={handlePaste}
            onBlur={() => {
              const canonical = extractLinkedInProfileUrl(url);
              if (canonical) {
                setUrl(canonical);
                if (!name.trim()) setName(nameFromLinkedInProfileUrl(canonical));
              }
            }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void fetchProfile(); } }}
            aria-label="LinkedIn profile URL"
            placeholder="Paste a LinkedIn profile URL"
            className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--primary)]/20"
          />
          <button type="button" disabled={busy || !url.trim()} onClick={() => void fetchProfile()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--primary-foreground)] disabled:opacity-50">
            {busy ? <LoaderCircle size={14} className="animate-spin"/> : <ExternalLink size={14}/>} Import
          </button>
        </div>
        <textarea
          value={pasteValue}
          onChange={(event) => setPasteValue(event.target.value)}
          onPaste={(event) => {
            const text = event.clipboardData.getData('text/plain');
            const html = event.clipboardData.getData('text/html');
            if (text || html) {
              event.preventDefault();
              setPasteValue(text);
              void importContent(text, html);
            }
          }}
          rows={3}
          placeholder="Or paste the copied LinkedIn profile card here. Name, headline, role, company and profile photo are extracted where available."
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm leading-5 outline-none focus:ring-2 focus:ring-[var(--primary)]/20"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
            <FileUp size={13}/> Import .txt / .html / .url
            <input type="file" accept=".txt,.url,.html,.htm,text/plain,text/html" className="hidden" onChange={handleFile}/>
          </label>
          <span className="text-[11px] text-[var(--muted-foreground)]">You can also drop a profile image here.</span>
        </div>
        <p className="text-[11px] leading-5 text-[var(--muted-foreground)]">
          LinkedIn may restrict public-page previews. URL-only imports use the profile slug for a provisional name; role and employer are never guessed.
        </p>
      </div>

      {message && (
        <p role="status" className={'rounded-lg px-3 py-2 text-xs leading-5 ' + (messageTone === 'success' ? 'bg-emerald-50 text-emerald-800' : messageTone === 'warning' ? 'bg-amber-50 text-amber-900' : 'bg-[var(--muted)] text-[var(--muted-foreground)]')}>
          {message}
        </p>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <input required value={name} onChange={(event) => setName(event.target.value)} placeholder="Person's name" aria-label="Person's name" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm"/>
        <input value={role} onChange={(event) => setRole(event.target.value)} placeholder="Current role (optional)" aria-label="Current role" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm"/>
        <input value={company} onChange={(event) => setCompany(event.target.value)} placeholder="Company (optional)" aria-label="Company" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm"/>
        <select value={industry} onChange={(event) => setIndustry(event.target.value as JobIndustry)} aria-label="Industry" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm">
          {INDUSTRIES.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select value={action} onChange={(event) => setAction(event.target.value as ConnectionAction)} aria-label="Engagement objective" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm">
          {ACTIONS.map((item) => <option key={item}>{item}</option>)}
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value as ConnectionActionStatus)} aria-label="Relationship progress" className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm">
          {CONNECTION_STATUSES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>

      {headline && <p className="rounded-lg bg-[var(--muted)] px-3 py-2 text-xs leading-5">{headline}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <StoredImage src={profileImageUrl} alt="New contact profile" className="h-12 w-12 rounded-full border border-[var(--border)] object-cover" fallback={<div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--muted)]"><ImagePlus size={17}/></div>}/>
        <div className="min-w-0 flex-1">
          <label className="text-xs text-[var(--muted-foreground)]">Image URL (optional)
            <input value={profileImageUrl.startsWith('idb://') ? '' : profileImageUrl} onChange={(event) => setProfileImageUrl(event.target.value)} placeholder="https://…" className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs"/>
          </label>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs">
          <FileUp size={13}/> Upload photo
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={async (event) => {
            const file = event.target.files?.[0]; event.target.value = '';
            if (file) {
              try { setProfileImageUrl(await saveBrowserImage(file, 'profile')); setFeedback('Photo attached.', 'success'); }
              catch (error) { setFeedback(error instanceof Error ? error.message : 'Could not store photo.', 'warning'); }
            }
          }}/>
        </label>
      </div>

      <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder="Private context or a useful note (optional)" className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm"/>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 text-sm text-[var(--muted-foreground)]">Cancel</button>
        <button type="submit" disabled={!name.trim() || !extractLinkedInProfileUrl(url)} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-[var(--primary-foreground)] disabled:opacity-40">Save contact</button>
      </div>
    </form>
  );
}

export default function LinkedInNetworkView({
  connections, jobs, prefillDraft, onClearPrefill, onAddConnection,
  onUpdateStatus, onUpdateAction, onUpdateNotes, onUpdateProfileImage,
  onDeleteConnection, onSelectJob
}: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilters, setStatusFilters] = useState<ConnectionActionStatus[]>([]);
  const [view, setView] = useState<'cards' | 'blocks' | 'list'>('cards');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [noticeTimer, setNoticeTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  const toggleStatus = (status: ConnectionActionStatus) => {
    setStatusFilters((current) => current.includes(status) ? current.filter((item) => item !== status) : [...current, status]);
  };

  const filtered = useMemo(() => connections.filter((person) => {
    const needle = query.trim().toLowerCase();
    const matchesSearch = !needle || [person.name, person.role, person.company]
      .some((value) => String(value || '').toLowerCase().includes(needle));
    const matchesStatus = !statusFilters.length || statusFilters.includes(person.actionStatus);
    return matchesSearch && matchesStatus;
  }), [connections, query, statusFilters]);

  const selected = selectedId ? connections.find((person) => person.id === selectedId) || null : null;

  const showNotice = (text: string) => {
    setNotice(text);
    if (noticeTimer) clearTimeout(noticeTimer);
    const timer = setTimeout(() => setNotice(''), 2600);
    setNoticeTimer(timer);
  };

  const attachImageFromDrop = async (id: string, data: DataTransfer) => {
    const files = Array.from(data.files || []);
    const imageFile = files.find((file) => Boolean(getImageMimeType(file)));
    if (imageFile) {
      try {
        const ref = await saveBrowserImage(imageFile, 'profile');
        onUpdateProfileImage(id, ref);
        showNotice('Profile photo saved to this contact.');
      } catch (error) {
        showNotice(error instanceof Error ? error.message : 'Could not save the dropped image.');
      }
      return true;
    }
    const imageUrl = imageUrlFromDrag(data);
    if (imageUrl) {
      onUpdateProfileImage(id, imageUrl);
      showNotice('Profile image linked to this contact.');
      return true;
    }
    return false;
  };

  const handleCardDrop = async (event: React.DragEvent, id: string) => {
    event.preventDefault();
    event.stopPropagation();
    setDraggingId(null);
    const handled = await attachImageFromDrop(id, event.dataTransfer);
    if (!handled) showNotice('Drop an image file or drag an image directly from a webpage.');
  };

  const handlePhotoPick = async (event: React.ChangeEvent<HTMLInputElement>, id: string) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !getImageMimeType(file)) return;
    try {
      onUpdateProfileImage(id, await saveBrowserImage(file, 'profile'));
      showNotice('Profile photo saved.');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not save photo.');
    }
  };

  const openPerson = (id: string) => setSelectedId(id);

  const renderAvatar = (person: LinkedInConnection, size = 'h-14 w-14') => (
    <StoredImage
      src={person.profileImageUrl}
      alt={person.name + ' profile'}
      className={size + ' shrink-0 rounded-full border border-[var(--border)] bg-[var(--muted)] object-cover'}
      fallback={<div className={size + ' shrink-0 flex items-center justify-center rounded-full bg-[var(--muted)] text-base font-semibold text-[var(--muted-foreground)]'}>{person.name.slice(0, 1).toUpperCase()}</div>}
    />
  );

  const cardClass = 'group relative w-full cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--primary)]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40';
  const dragHandlers = (id: string) => ({
    onDragOver: (event: React.DragEvent<HTMLElement>) => { event.preventDefault(); setDraggingId(id); },
    onDragLeave: (event: React.DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingId(null);
    },
    onDrop: (event: React.DragEvent<HTMLElement>) => { void handleCardDrop(event, id); }
  });

  return (
    <div className="mx-auto max-w-7xl space-y-5 py-4 sm:py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--muted-foreground)]">Relationship workspace</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Network</h1>
            <span className="text-sm text-[var(--muted-foreground)]">{connections.length} {connections.length === 1 ? 'person' : 'people'}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/network-share" className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium hover:bg-[var(--muted)]">
            <Copy size={14}/> Export
          </a>
          <button type="button" onClick={() => setFormOpen((value) => !value)} className="inline-flex items-center gap-2 rounded-lg bg-[var(--primary)] px-3.5 py-2 text-xs font-medium text-[var(--primary-foreground)]">
            <Plus size={14}/> Add person
          </button>
        </div>
      </header>

      {(formOpen || prefillDraft) && (
        <AddForm
          initial={prefillDraft || { company: '', industry: 'Unclassified' }}
          onCancel={() => { setFormOpen(false); onClearPrefill?.(); }}
          onSave={(person) => {
            onAddConnection(person);
            setFormOpen(false);
            onClearPrefill?.();
            showNotice('Contact added to your network.');
          }}
        />
      )}

      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 sm:p-4 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-[var(--background)] px-3 py-2.5">
            <Search size={16} className="shrink-0 text-[var(--muted-foreground)]"/>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, role or company"
              aria-label="Search network"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--muted-foreground)]"
            />
            <span className="text-[11px] tabular-nums text-[var(--muted-foreground)]">{filtered.length}/{connections.length}</span>
          </label>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--background)] p-1" aria-label="Network view">
              <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')} title="Card view" className={'rounded-lg p-2 ' + (view === 'cards' ? 'bg-[var(--card)] shadow-sm' : 'text-[var(--muted-foreground)] hover:bg-[var(--muted)]')}><LayoutGrid size={16}/></button>
              <button type="button" aria-pressed={view === 'blocks'} onClick={() => setView('blocks')} title="Block view" className={'rounded-lg p-2 ' + (view === 'blocks' ? 'bg-[var(--card)] shadow-sm' : 'text-[var(--muted-foreground)] hover:bg-[var(--muted)]')}><Rows3 size={16}/></button>
              <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} title="List view" className={'rounded-lg p-2 ' + (view === 'list' ? 'bg-[var(--card)] shadow-sm' : 'text-[var(--muted-foreground)] hover:bg-[var(--muted)]')}><List size={16}/></button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
          <span className="mr-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--muted-foreground)]">Relationship progress</span>
          {CONNECTION_STATUSES.map((status) => (
            <label key={status} className={'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] ' + (statusFilters.includes(status) ? 'border-[var(--primary)] bg-[var(--muted)] text-[var(--foreground)]' : 'border-[var(--border)] text-[var(--muted-foreground)]')}>
              <input type="checkbox" checked={statusFilters.includes(status)} onChange={() => toggleStatus(status)} className="accent-[var(--primary)]"/>
              {status}
            </label>
          ))}
          {statusFilters.length > 0 && <button type="button" onClick={() => setStatusFilters([])} className="text-[11px] underline text-[var(--muted-foreground)]">Clear</button>}
        </div>
      </section>

      {notice && <p role="status" className="rounded-lg bg-[var(--muted)] px-3 py-2 text-xs text-[var(--muted-foreground)]">{notice}</p>}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] px-6 py-14 text-center">
          <Users size={24} className="mx-auto mb-3 text-[var(--muted-foreground)]"/>
          <p className="font-medium">{connections.length ? 'No matching people' : 'Your network starts here'}</p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">{connections.length ? 'Try another name, role, company or progress filter.' : 'Add a person or import a LinkedIn profile to begin.'}</p>
          {connections.length === 0 && <button type="button" onClick={() => setFormOpen(true)} className="mt-4 rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)]">Add your first person</button>}
        </div>
      ) : view === 'list' ? (
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] divide-y divide-[var(--border)]">
          {filtered.map((person) => {
            const token = getIndustryVisual(person.industry);
            return (
              <div key={person.id} role="button" tabIndex={0} onClick={() => openPerson(person.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') openPerson(person.id); }} {...dragHandlers(person.id)} className={'flex cursor-pointer items-center gap-3 px-3 py-3 sm:px-4 hover:bg-[var(--muted)]/50 ' + (draggingId === person.id ? 'ring-2 ring-inset ring-[var(--primary)] bg-[var(--muted)]' : '')}>
                {renderAvatar(person, 'h-10 w-10')}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{person.name}</p>
                  <p className="truncate text-xs text-[var(--muted-foreground)]">{person.role} · {person.company}</p>
                </div>
                <span className={'hidden rounded-full px-2 py-1 text-[10px] sm:inline-flex ' + token.bgTintClass + ' ' + token.textClass}>{person.industry}</span>
                <span className="hidden max-w-40 truncate text-[11px] text-[var(--muted-foreground)] md:block">{person.actionStatus}</span>
                <ArrowUpRight size={15} className="shrink-0 text-[var(--muted-foreground)]"/>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={view === 'cards' ? 'grid gap-3 sm:grid-cols-2' : 'grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4'}>
          {filtered.map((person) => {
            const token = getIndustryVisual(person.industry);
            return (
              <button
                key={person.id}
                type="button"
                onClick={() => openPerson(person.id)}
                {...dragHandlers(person.id)}
                className={cardClass + ' ' + (view === 'blocks' ? 'min-h-44 p-3 sm:p-4' : 'min-h-36')}
              >
                {draggingId === person.id && <span className="absolute inset-1 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-[var(--primary)] bg-[var(--card)]/95 text-xs font-medium"><ImagePlus size={16} className="mr-2"/> Drop photo to update</span>}
                <div className="flex items-center gap-3">
                  {renderAvatar(person, view === 'blocks' ? 'h-12 w-12' : 'h-14 w-14')}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{person.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-4 text-[var(--muted-foreground)]">{person.role}</p>
                    <p className="mt-0.5 truncate text-xs font-medium">{person.company}</p>
                  </div>
                  <ArrowUpRight size={14} className="shrink-0 text-[var(--muted-foreground)] opacity-0 transition group-hover:opacity-100"/>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className={'rounded-full px-2 py-1 text-[10px] ' + token.bgTintClass + ' ' + token.textClass}>{token.shortLabel}</span>
                  <span className="rounded-full bg-[var(--muted)] px-2 py-1 text-[10px] text-[var(--muted-foreground)]">{person.actionStatus}</span>
                </div>
                {view === 'cards' && person.headline && <p className="mt-3 line-clamp-2 text-xs leading-5 text-[var(--muted-foreground)]">{person.headline}</p>}
                <span className="sr-only">Open contact details. Drop an image here to update profile photo.</span>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="network-person-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-2xl sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {renderAvatar(selected, 'h-16 w-16')}
                <div className="min-w-0">
                  <h2 id="network-person-title" className="truncate text-xl font-semibold">{selected.name}</h2>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">{selected.role} · {selected.company}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} aria-label="Close contact details" className="rounded-full p-2 hover:bg-[var(--muted)]"><X size={18}/></button>
            </div>

            <div
              {...dragHandlers(selected.id)}
              className={'mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-dashed px-3 py-2 ' + (draggingId === selected.id ? 'border-[var(--primary)] bg-[var(--muted)]' : 'border-[var(--border)]')}
            >
              <ImagePlus size={15} className="text-[var(--muted-foreground)]"/>
              <span className="flex-1 text-xs text-[var(--muted-foreground)]">Drop a photo here to update this contact</span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs">
                <FileUp size={12}/> Choose photo
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(event) => void handlePhotoPick(event, selected.id)}/>
              </label>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[var(--background)] p-3">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">Sector</p>
                <p className="mt-1 text-sm font-medium">{selected.industry}</p>
              </div>
              <div className="rounded-xl bg-[var(--background)] p-3">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">Added</p>
                <p className="mt-1 text-sm font-medium">{selected.addedAt || 'Date not recorded'}</p>
              </div>
            </div>

            {selected.headline && (
              <div className="mt-3 rounded-xl border border-[var(--border)] p-3">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">Profile headline</p>
                <p className="mt-1 text-sm leading-6">{selected.headline}</p>
              </div>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--muted-foreground)]">Relationship objective</span>
                <select value={selected.selectedAction || 'Investigate'} onChange={(event) => onUpdateAction(selected.id, event.target.value as ConnectionAction)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm">
                  {ACTIONS.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-[var(--muted-foreground)]">Relationship progress</span>
                <select value={selected.actionStatus} onChange={(event) => onUpdateStatus(selected.id, event.target.value as ConnectionActionStatus)} className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm">
                  {CONNECTION_STATUSES.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            </div>

            <label className="mt-4 block space-y-1">
              <span className="text-xs font-medium text-[var(--muted-foreground)]">Private relationship notes</span>
              <textarea value={selected.notes || ''} onChange={(event) => onUpdateNotes(selected.id, event.target.value)} rows={4} placeholder="Capture useful context, shared interests, a potential introduction or the next conversation angle…" className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 text-sm leading-5"/>
            </label>

            <div className="mt-4 border-t border-[var(--border)] pt-4">
              <div className="flex items-center gap-2 text-xs font-semibold"><BriefcaseBusiness size={14}/> Potentially relevant roles in your canvas</div>
              {(() => {
                const related = findJobsForConnection(selected, jobs);
                return related.length ? (
                  <div className="mt-2 space-y-1.5">
                    {related.map((job) => <button key={job.id} type="button" onClick={() => { setSelectedId(null); onSelectJob(job); }} className="flex w-full items-center justify-between rounded-lg bg-[var(--background)] px-3 py-2 text-left text-xs hover:bg-[var(--muted)]"><span>{job.title} · {job.company}</span><ArrowUpRight size={13}/></button>)}
                  </div>
                ) : <p className="mt-2 text-xs text-[var(--muted-foreground)]">No current canvas roles match this person’s company. This is only a company-level link, not an endorsement or referral signal.</p>;
              })()}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
              <button type="button" onClick={() => { onDeleteConnection(selected.id); setSelectedId(null); }} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs text-rose-600 hover:bg-rose-50"><Trash2 size={13}/> Remove contact</button>
              <div className="flex gap-2">
                <a href={selected.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs"><ExternalLink size={13}/> LinkedIn profile</a>
                <button type="button" onClick={() => setSelectedId(null)} className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-medium text-[var(--primary-foreground)]">Done</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
