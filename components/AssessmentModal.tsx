'use client';

import React, { useState, useEffect } from 'react';
import { UserProfileAssessment, ProfileCustomField } from '@/lib/types';
import { ASSESSMENT_FACTOR_DEFINITIONS, DEFAULT_ASSESSMENT_WEIGHTS, normalizeAssessmentWeights } from '@/lib/assessment-engine';
import ProfileListEditor from './ProfileListEditor';
import WorkHistoryEditor from './WorkHistoryEditor';
import ProfileSkillsStudio from './ProfileSkillsStudio';
import ProfilePreferencesStudio from './ProfilePreferencesStudio';
import {
  X,
  Sparkles,
  Check,
  Brain,
  GraduationCap,
  Layers,
  Rocket,
  Shield,
  Compass,
  DollarSign,
  Save,
  CheckCircle2,
  Plus,
  XCircle
} from 'lucide-react';
import { motion } from 'motion/react';

interface AssessmentModalProps {
  currentProfile: UserProfileAssessment;
  isOpen: boolean;
  onClose: () => void;
  onSaveProfile: (profile: UserProfileAssessment) => void;
}

const AVAILABLE_DEGREES = [
  'BBA / Business Administration', 'B.Com / Commerce', 'Finance / Accounting',
  'Economics', 'Marketing / Communications', 'Human Resources / Psychology',
  'Computer Science / Information Systems', 'Engineering / Technology',
  'Law / Legal Studies', 'Public Administration / Development Studies',
  'Health / Life Sciences', 'Education / Social Sciences', 'MBA / Master’s Degree',
  'Professional qualification (ACCA / CFA / CIMA / CA)', 'Diploma / Professional Training'
];

const AVAILABLE_PRIMARY_SKILLS = [
  'Business Development', 'Market Research', 'Business Analysis', 'Financial Analysis',
  'Financial Modeling', 'Strategy', 'Project Management', 'Marketing Strategy',
  'Digital Marketing', 'Brand Management', 'Partnership Management', 'Operations',
  'Recruitment', 'Talent Acquisition', 'HR Analytics', 'Stakeholder Management',
  'Client Relationship Management', 'Negotiation', 'Data Analysis', 'Excel',
  'Power BI', 'SQL', 'Python', 'Marketing', 'Accounting', 'Compliance'
];

const AVAILABLE_SECONDARY_SKILLS = [
  'PowerPoint', 'Report Writing', 'Presentation Skills', 'Communication',
  'Process Improvement', 'Procurement', 'Supply Chain', 'CRM', 'Salesforce',
  'HubSpot', 'SEO', 'Google Analytics', 'Performance Marketing',
  'Compensation & Benefits', 'Learning & Development', 'Employee Relations',
  'Research', 'Data Visualization', 'Excel Automation', 'Power BI',
  'Python', 'SQL', 'Project Coordination', 'Agile', 'Customer Service'
];

const NOTABLE_PROJECT_OPTIONS = [
  'Business plan / market-entry proposal', 'Financial model / investment analysis',
  'Market research / competitor mapping', 'Marketing campaign / growth experiment',
  'Recruitment or employee-experience improvement', 'Process automation / operations improvement',
  'Client proposal / consulting engagement', 'Research report / policy analysis',
  'Product / software prototype', 'Community or social-impact initiative'
];

function AssessmentModalContent({
  currentProfile,
  onClose,
  onSaveProfile
}: Omit<AssessmentModalProps, 'isOpen'>) {
  const [profile, setProfile] = useState<UserProfileAssessment>(() => ({ ...currentProfile, assessmentWeights: normalizeAssessmentWeights(currentProfile.assessmentWeights) }));
  const [savedToast, setSavedToast] = useState(false);
  const [primarySkillDraft, setPrimarySkillDraft] = useState('');
  const [secondarySkillDraft, setSecondarySkillDraft] = useState('');
  const [educationDraft, setEducationDraft] = useState('');
  const [projectDraft, setProjectDraft] = useState('');
  const [customFieldLabel, setCustomFieldLabel] = useState('');
  const [customFieldValue, setCustomFieldValue] = useState('');
  const [customFieldCategory, setCustomFieldCategory] = useState('Additional evidence');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const addUniqueValue = (values: string[], rawValue: string) => {
    const value = rawValue.trim();
    if (!value || values.some((item) => item.toLowerCase() === value.toLowerCase())) {
      return values;
    }
    return [...values, value];
  };

  const toggleEducation = (degree: string) => {
    const exists = profile.educationBackground.includes(degree);
    const updated = exists
      ? profile.educationBackground.filter((d) => d !== degree)
      : [...profile.educationBackground, degree];
    setProfile({ ...profile, educationBackground: updated });
  };

  const addEducation = () => {
    setProfile((prev) => ({
      ...prev,
      educationBackground: addUniqueValue(prev.educationBackground, educationDraft)
    }));
    setEducationDraft('');
  };

  const removeEducation = (value: string) => {
    setProfile((prev) => ({
      ...prev,
      educationBackground: prev.educationBackground.filter((item) => item !== value)
    }));
  };

  const addPrimarySkill = () => {
    setProfile((prev) => ({
      ...prev,
      primarySkills: addUniqueValue(prev.primarySkills, primarySkillDraft)
    }));
    setPrimarySkillDraft('');
  };

  const removePrimarySkill = (skill: string) => {
    setProfile((prev) => ({
      ...prev,
      primarySkills: prev.primarySkills.filter((item) => item !== skill)
    }));
  };

  const addSecondarySkill = () => {
    setProfile((prev) => ({
      ...prev,
      secondarySkills: addUniqueValue(prev.secondarySkills, secondarySkillDraft)
    }));
    setSecondarySkillDraft('');
  };

  const removeSecondarySkill = (skill: string) => {
    setProfile((prev) => ({
      ...prev,
      secondarySkills: prev.secondarySkills.filter((item) => item !== skill)
    }));
  };

  const togglePrimarySkill = (skill: string) => {
    const exists = profile.primarySkills.includes(skill);
    const updated = exists
      ? profile.primarySkills.filter((s) => s !== skill)
      : [...profile.primarySkills, skill];
    setProfile({ ...profile, primarySkills: updated });
  };

  const toggleSecondarySkill = (skill: string) => {
    const exists = profile.secondarySkills.includes(skill);
    const updated = exists
      ? profile.secondarySkills.filter((s) => s !== skill)
      : [...profile.secondarySkills, skill];
    setProfile({ ...profile, secondarySkills: updated });
  };

  const toggleProject = (proj: string) => {
    const exists = profile.notableProjects.includes(proj);
    const updated = exists
      ? profile.notableProjects.filter((p) => p !== proj)
      : [...profile.notableProjects, proj];
    setProfile({
      ...profile,
      notableProjects: updated,
      shippedProjectsCount: Math.max(updated.length, profile.shippedProjectsCount)
    });
  };

  const addProject = () => {
    setProfile((prev) => {
      const updated = addUniqueValue(prev.notableProjects, projectDraft);
      return {
        ...prev,
        notableProjects: updated,
        shippedProjectsCount: Math.max(updated.length, prev.shippedProjectsCount)
      };
    });
    setProjectDraft('');
  };

  const removeProject = (project: string) => {
    setProfile((prev) => ({
      ...prev,
      notableProjects: prev.notableProjects.filter((item) => item !== project)
    }));
  };

  const saveProfile = () => {
    onSaveProfile(profile);
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 650);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    saveProfile();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="deep-assessment-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-3xl max-h-[90vh] bg-white/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-[#dce2ec] overflow-hidden flex flex-col pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-slate-100 flex items-start justify-between bg-slate-50/75">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-md bg-[#0b0f17] text-white">
                <Brain className="w-3.5 h-3.5" />
              </span>
              <span className="label-mono text-[#5b6475]">Career DNA Calibration</span>
            </div>
            <h2 id="deep-assessment-title" className="text-lg font-bold text-[#0b0f17] mt-1">
              Edit Your Career Profile
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Presets are optional. Add your own skills, qualifications, and proof of work below.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assessment"
            className="p-1.5 rounded-full text-slate-400 hover:text-[#0b0f17] hover:bg-slate-200/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 text-sm text-slate-700">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block label-mono text-[#5b6475] mb-1">Candidate Name</label>
              <input
                type="text"
                value={profile.fullName}
                onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:ring-1 focus:ring-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block label-mono text-[#5b6475] mb-1">Target Role</label>
              <input
                type="text"
                value={profile.targetRole}
                onChange={(e) => setProfile({ ...profile, targetRole: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:ring-1 focus:ring-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[#dce2ec] bg-slate-50/60 p-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0b0f17]">Profile evidence & contact</p>
            <div className="grid sm:grid-cols-2 gap-2">
              <input value={profile.contactEmail||''} onChange={e=>setProfile({...profile,contactEmail:e.target.value})} placeholder="Email" className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
              <input value={profile.contactPhone||''} onChange={e=>setProfile({...profile,contactPhone:e.target.value})} placeholder="Phone" className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
              <input value={profile.linkedinUrl||''} onChange={e=>setProfile({...profile,linkedinUrl:e.target.value})} placeholder="LinkedIn URL" className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
              <input value={profile.profileLocation||''} onChange={e=>setProfile({...profile,profileLocation:e.target.value})} placeholder="Location" className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
              <input value={profile.nationality||''} onChange={e=>setProfile({...profile,nationality:e.target.value})} placeholder="Nationality / citizenship (optional)" className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
              <input type="number" min="0" step="0.01" value={profile.gpa??''} onChange={e=>setProfile({...profile,gpa:e.target.value===''?undefined:Number(e.target.value)})} placeholder="GPA / CGPA (optional)" className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
              <select value={profile.gpaScale||''} onChange={e=>setProfile({...profile,gpaScale:e.target.value})} className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"><option value="">GPA scale not specified</option><option>4.0</option><option>5.0</option><option>10.0</option><option>100</option></select>
              <input type="number" min="0" max="120" step="1" value={profile.ageYears??''} onChange={e=>setProfile({...profile,ageYears:e.target.value===''?undefined:Number(e.target.value)})} placeholder="Age in years (optional)" className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
              <select value={profile.intendedStudyLevel||'Not specified'} onChange={e=>setProfile({...profile,intendedStudyLevel:e.target.value as UserProfileAssessment['intendedStudyLevel']})} className="rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"><option>Not specified</option><option>Undergraduate</option><option>Masters</option><option>Doctoral</option></select>
            </div>
            <textarea rows={3} value={profile.cvSummary||''} onChange={e=>setProfile({...profile,cvSummary:e.target.value})} placeholder="CV summary / professional profile" className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
            <textarea rows={4} value={profile.workExperience||''} onChange={e=>setProfile({...profile,workExperience:e.target.value})} placeholder="Work experience, responsibilities and scope" className="w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs"/>
            <WorkHistoryEditor entries={profile.workHistory} onChange={workHistory=>setProfile(prev=>({...prev,workHistory}))}/>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold uppercase tracking-wider text-[#0b0f17] flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-blue-600" />
              1. Education & Background ({profile.educationBackground.length} selected)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {AVAILABLE_DEGREES.map((deg) => {
                const isSelected = profile.educationBackground.includes(deg);
                return (
                  <button
                    type="button"
                    key={deg}
                    onClick={() => toggleEducation(deg)}
                    className={`p-2.5 rounded-lg border text-xs text-left transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-[#0b0f17] border-[#0b0f17] text-white font-medium'
                        : 'bg-white border-[#dce2ec] text-slate-600 hover:border-blue-300'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'opacity-100' : 'opacity-20'}`} />
                    <span>{deg}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 space-y-2">
              <label className="block text-[11px] font-semibold text-slate-700">
                Add your own qualification or background
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={educationDraft}
                  onChange={(e) => setEducationDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addEducation();
                    }
                  }}
                  placeholder="e.g. BBA in Marketing, MBA, Google UX Certificate"
                  className="min-w-0 flex-1 px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={addEducation}
                  disabled={!educationDraft.trim()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0b0f17] text-white text-xs font-semibold disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {profile.educationBackground.filter((item) => !AVAILABLE_DEGREES.includes(item)).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {profile.educationBackground
                    .filter((item) => !AVAILABLE_DEGREES.includes(item))
                    .map((item) => (
                      <span key={item} className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] text-blue-900">
                        {item}
                        <button type="button" onClick={() => removeEducation(item)} aria-label={`Remove ${item}`} className="text-blue-700 hover:text-rose-600">
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                </div>
              )}
            </div>
          </div>

          <ProfileSkillsStudio profile={profile} onChange={setProfile} />

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold uppercase tracking-wider text-[#0b0f17] flex items-center gap-1.5">
              <Rocket className="w-4 h-4 text-blue-600" />
              3. Shipped Projects ({profile.notableProjects.length})
            </label>
            <div className="max-w-xs">
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Total projects or meaningful work outputs shipped
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={profile.shippedProjectsCount}
                onChange={(e) => setProfile({ ...profile, shippedProjectsCount: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1.5">
              {NOTABLE_PROJECT_OPTIONS.map((proj) => {
                const isSelected = profile.notableProjects.includes(proj);
                return (
                  <button
                    type="button"
                    key={proj}
                    onClick={() => toggleProject(proj)}
                    className={`w-full p-2.5 rounded-lg border text-xs text-left transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-blue-50/75 border-blue-600 text-[#0b0f17] font-medium'
                        : 'bg-white border-[#dce2ec] text-slate-600 hover:border-blue-300'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-600' : 'opacity-20'}`} />
                    <span>{proj}</span>
                  </button>
                );
              })}
            </div>
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 space-y-2">
              <label className="block text-[11px] font-semibold text-slate-700">
                Add a project, portfolio item, or proof of work
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={projectDraft}
                  onChange={(e) => setProjectDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addProject();
                    }
                  }}
                  placeholder="e.g. Built an employee onboarding workflow for 120 staff"
                  className="min-w-0 flex-1 px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
                <button type="button" onClick={addProject} disabled={!projectDraft.trim()} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0b0f17] text-white text-xs font-semibold disabled:opacity-40">
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {profile.notableProjects.filter((item) => !NOTABLE_PROJECT_OPTIONS.includes(item)).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {profile.notableProjects
                    .filter((item) => !NOTABLE_PROJECT_OPTIONS.includes(item))
                    .map((item) => (
                      <span key={item} className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] text-blue-900">
                        {item}
                        <button type="button" onClick={() => removeProject(item)} aria-label={`Remove ${item}`} className="text-blue-700 hover:text-rose-600">
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                </div>
              )}
            </div>
          </div>

          <section className="space-y-3 pt-3 border-t border-slate-100">
            <div><p className="text-xs font-bold uppercase tracking-wider text-[#0b0f17]">4. Rich profile evidence</p><p className="mt-1 text-[10px] leading-4 text-slate-500">Add details that a short CV parser may miss. You can add and remove entries at any time; unverified facts should be left blank.</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <ProfileListEditor title="Optional achievement notes (not scored)" values={profile.achievements} onChange={values=>setProfile({...profile,achievements:values})} placeholder="Optional personal record" helper="Kept as profile notes only; this field does not change job scores or assessment weights."/>
              <ProfileListEditor title="Awards & recognition" values={profile.awards} onChange={values=>setProfile({...profile,awards:values})} placeholder="Award name · issuer · year"/>
              <ProfileListEditor title="Publications & research" values={profile.publications} onChange={values=>setProfile({...profile,publications:values})} placeholder="Title · publisher / journal · year"/>
              <ProfileListEditor title="Volunteering & community work" values={profile.volunteering} onChange={values=>setProfile({...profile,volunteering:values})} placeholder="Organisation · role · contribution"/>
              <ProfileListEditor title="Interests & specialist domains" values={profile.interests} onChange={values=>setProfile({...profile,interests:values})} placeholder="e.g. Financial inclusion, AI governance"/>
              <ProfileListEditor title="Additional CV information" values={profile.additionalInformation} onChange={values=>setProfile({...profile,additionalInformation:values})} placeholder="Any useful detail not captured above"/>
              <ProfileListEditor title="Industry experience" values={profile.industryExperience} onChange={values=>setProfile({...profile,industryExperience:values})} placeholder="e.g. Banking, consulting, real estate"/>
              <ProfileListEditor title="Tools & systems" values={profile.tools} onChange={values=>setProfile({...profile,tools:values})} placeholder="e.g. Excel, Power BI, HubSpot"/>
              <ProfileListEditor title="Languages & proficiency" values={profile.languages} onChange={values=>setProfile({...profile,languages:values})} placeholder="e.g. Bengali (native), English (C1)"/>
              <ProfileListEditor title="Preferred industries" values={profile.preferredIndustries} onChange={values=>setProfile({...profile,preferredIndustries:values})} placeholder="e.g. Strategy consulting, asset management"/>
              <ProfileListEditor title="Preferred locations / eligible markets" values={profile.preferredLocations} onChange={values=>setProfile({...profile,preferredLocations:values})} placeholder="e.g. Dhaka, Bangladesh; Remote worldwide"/>
              <ProfileListEditor title="Role exclusions / avoid keywords" values={profile.excludedRoleKeywords} onChange={values=>setProfile({...profile,excludedRoleKeywords:values})} placeholder="e.g. Direct sales, commission-only" helper="Roles that conflict with your stated preferences."/>
              <ProfileListEditor title="Countries where you have work authorization" values={profile.workAuthorizationCountries} onChange={values=>setProfile({...profile,workAuthorizationCountries:values})} placeholder="e.g. Bangladesh" helper="Enter only countries where you can legally work; never inferred from residence or nationality."/>
            </div>
            {(profile.cvAdditionalSections || []).length > 0 && <div className="space-y-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3"><div><h4 className="text-[11px] font-semibold text-slate-800">Unclassified CV sections retained</h4><p className="text-[9px] text-slate-500">These headings did not safely map to a standard field. Their original text is preserved and editable here.</p></div>{profile.cvAdditionalSections!.map((section,index)=><label key={`${section.heading}-${index}`} className="block text-[10px] font-semibold text-slate-700">{section.heading}<textarea rows={3} value={section.content} onChange={event=>setProfile(prev=>({...prev,cvAdditionalSections:(prev.cvAdditionalSections||[]).map((item,itemIndex)=>itemIndex===index?{...item,content:event.target.value,entries:event.target.value.split(/\r?\n/).map(value=>value.trim()).filter(Boolean)}:item)}))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-[10px] font-normal"/></label>)}</div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[11px] font-semibold text-slate-700">Work authorization details<textarea rows={3} value={profile.workAuthorizationDetails||''} onChange={e=>setProfile({...profile,workAuthorizationDetails:e.target.value})} placeholder="Visa type, expiry, remote contractor limitations, sponsorship needs…" className="mt-1 w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs font-normal"/></label>
              <label className="block text-[11px] font-semibold text-slate-700">Relocation preference<select value={profile.relocationPreference||'Not specified'} onChange={e=>setProfile({...profile,relocationPreference:e.target.value as UserProfileAssessment['relocationPreference']})} className="mt-1 w-full rounded-lg border border-[#dce2ec] bg-white px-3 py-2 text-xs font-normal"><option>Not specified</option><option>Open</option><option>Conditional</option><option>Not open</option></select><span className="mt-1 block text-[10px] font-normal text-slate-500">This preference informs practical alignment; it does not prove visa eligibility.</span></label>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0b0f17]">5. Configure assessment weights</p>
              <p className="mt-1 text-[10px] leading-4 text-slate-600">Work & Eligibility is checked first as a YES / NO gate and is not a score weight. These eight saved priorities then control the influence of each factor for every job. Each selection is an exact multiplier, not a decorative chart.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {ASSESSMENT_FACTOR_DEFINITIONS.map(factor=>{
                const weight = normalizeAssessmentWeights(profile.assessmentWeights)[factor.id];
                const levels = [{value:1,label:'Minimal'},{value:2,label:'Light'},{value:3,label:'Standard'},{value:4,label:'High'},{value:5,label:'Critical'}];
                return <div key={factor.id} className="rounded-lg border border-blue-100 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-[#0b0f17]">{factor.label}</span>
                    <span className="font-mono text-[10px] font-bold tabular-nums text-blue-800">×{weight}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1" role="group" aria-label={`Priority for ${factor.label}`}>
                    {levels.map(level=><button key={level.value} type="button" aria-label={`${factor.label}: ${level.value}, ${level.label}`} aria-pressed={weight===level.value} onClick={()=>setProfile(prev=>({...prev,assessmentWeights:{...normalizeAssessmentWeights(prev.assessmentWeights),[factor.id]:level.value}}))} className={`rounded-md border px-1 py-2 text-[10px] font-semibold transition-colors ${weight===level.value?'border-blue-700 bg-blue-700 text-white':'border-slate-200 bg-white text-slate-600 hover:border-blue-400'}`}>{level.value}</button>)}
                  </div>
                  <div className="mt-1 flex justify-between text-[8px] text-slate-500"><span>Minimal</span><span>Critical</span></div>
                  <p className="mt-2 text-[9px] leading-4 text-slate-600">{factor.definition}</p>
                </div>;
              })}
            </div>
            <button type="button" onClick={()=>setProfile(prev=>({...prev,assessmentWeights:{...DEFAULT_ASSESSMENT_WEIGHTS}}))} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-[10px] font-semibold text-blue-800">Restore recommended weights</button>
          </section>

          <section className="space-y-3 rounded-xl border border-[#dce2ec] p-3">
            <div><p className="text-xs font-bold uppercase tracking-wider text-[#0b0f17]">6. Custom profile fields</p><p className="mt-1 text-[10px] text-slate-500">Add any impactful detail missing from the standard profile. Enabled fields can contribute contextual evidence to role assessments.</p></div>
            <div className="grid gap-2 sm:grid-cols-3"><input value={customFieldLabel} onChange={e=>setCustomFieldLabel(e.target.value)} placeholder="Field name" className="rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"/><input value={customFieldValue} onChange={e=>setCustomFieldValue(e.target.value)} placeholder="Value / evidence" className="rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"/><div className="flex gap-2"><input value={customFieldCategory} onChange={e=>setCustomFieldCategory(e.target.value)} placeholder="Category" className="min-w-0 flex-1 rounded-lg border border-[#dce2ec] px-3 py-2 text-xs"/><button type="button" disabled={!customFieldLabel.trim()||!customFieldValue.trim()} onClick={()=>{const next:ProfileCustomField={id:typeof crypto!=='undefined'&&'randomUUID' in crypto?crypto.randomUUID():`custom-${Date.now()}`,label:customFieldLabel.trim(),value:customFieldValue.trim(),category:customFieldCategory.trim()||'Additional evidence',enabled:true};setProfile(prev=>({...prev,customFields:[...(prev.customFields||[]),next]}));setCustomFieldLabel('');setCustomFieldValue('');}} className="rounded-lg bg-[#0b0f17] px-3 text-[10px] font-semibold text-white disabled:opacity-40">Add</button></div></div>
            {(profile.customFields||[]).length>0 ? <div className="space-y-2">{profile.customFields!.map(field=><div key={field.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"><label className="flex items-center gap-2 text-[10px] text-slate-500"><input type="checkbox" checked={field.enabled!==false} onChange={e=>setProfile(prev=>({...prev,customFields:(prev.customFields||[]).map(item=>item.id===field.id?{...item,enabled:e.target.checked}:item)}))}/>Use</label><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold text-[#0b0f17]">{field.label} <span className="font-normal text-slate-400">· {field.category}</span></p><p className="break-words text-[10px] text-slate-600">{field.value}</p></div><button type="button" onClick={()=>setProfile(prev=>({...prev,customFields:(prev.customFields||[]).filter(item=>item.id!==field.id)}))} className="text-[10px] text-rose-600 hover:underline">Remove</button></div>)}</div> : <p className="text-[10px] text-slate-400">No custom fields added.</p>}
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0b0f17] mb-1">
                7. Current Seniority
              </label>
              <select
                value={profile.currentSeniority}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    currentSeniority: e.target.value as UserProfileAssessment['currentSeniority']
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="Not specified">Not specified</option>
                <option value="Entry-Level">Entry-Level (0-2 years)</option>
                <option value="Mid-Level">Mid-Level (2-5 years)</option>
                <option value="Senior">Senior (5-8 years)</option>
                <option value="Staff/Lead">Staff / Principal / Lead (8+ years)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0b0f17] mb-1">
                Years Experience
              </label>
              <input
                type="number"
                min={0}
                max={25}
                value={profile.yearsOfExperience}
                onChange={(e) =>
                  setProfile({ ...profile, yearsOfExperience: parseFloat(e.target.value) || 0, experienceEvidence: (parseFloat(e.target.value) || 0) > 0 ? 'User-entered' : 'Not stated' })
                }
                className="w-full px-3 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
              <p className="mt-1 text-[10px] text-slate-500">Evidence basis: {profile.experienceEvidence || 'Not stated'}. Edit only if this duration reflects your actual experience.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0b0f17] mb-1 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-emerald-600" />
                Visa Status
              </label>
              <select
                value={profile.visaStatus}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    visaStatus: e.target.value as UserProfileAssessment['visaStatus']
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="Not specified">Not specified</option>
                <option value="US Citizen / Permanent Resident">US Citizen / PR</option>
                <option value="STEM OPT (24-month)">STEM OPT (24-month)</option>
                <option value="H-1B Holder (Transfer Needed)">H-1B Transfer</option>
                <option value="Requires New H-1B / Visa">New H-1B Required</option>
                <option value="EU / Global Remote Citizen">Global Remote</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0b0f17] mb-1 flex items-center gap-1">
                <Compass className="w-3.5 h-3.5 text-blue-600" />
                Work Format
              </label>
              <select
                value={profile.preferredWorkType}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    preferredWorkType: e.target.value as UserProfileAssessment['preferredWorkType']
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="Not specified">Not specified</option>
                <option value="Remote Only">Remote Only</option>
                <option value="Hybrid Flexible">Hybrid Flexible</option>
                <option value="On-site Okay">On-site Okay</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0b0f17] mb-1 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                Salary Floor
              </label>
              <select value={profile.salaryCurrency||'Not specified'} onChange={e=>setProfile({...profile,salaryCurrency:e.target.value})} className="w-full mb-1 px-2.5 py-1.5 rounded-lg border border-[#dce2ec] text-xs bg-white"><option>Not specified</option><option>BDT</option><option>USD</option><option>EUR</option><option>GBP</option></select>
              <select value={profile.salaryPayPeriod||'Not stated'} onChange={e=>setProfile({...profile,salaryPayPeriod:e.target.value as UserProfileAssessment['salaryPayPeriod']})} className="w-full mb-1 px-2.5 py-1.5 rounded-lg border border-[#dce2ec] text-xs bg-white"><option>Not stated</option><option>Monthly</option><option>Annual</option><option>Weekly</option><option>Hourly</option></select>
              <input
                type="number"
                step={1}
                min={0}
                value={profile.minSalaryExpectation}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    minSalaryExpectation: parseInt(e.target.value, 10) || 0
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0b0f17] mb-1">
                Risk & Org Appetite
              </label>
              <select
                value={profile.riskTolerance}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    riskTolerance: e.target.value as UserProfileAssessment['riskTolerance']
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] text-xs bg-white focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="Not specified">Not specified</option>
                <option value="High Growth Startup">High Growth Startup</option>
                <option value="Balanced Mid-Market">Balanced Mid-Market</option>
                <option value="High Stability / Big Tech">High Stability / Big Tech</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#0b0f17] mb-1">
                Weekly Prep Capacity (Hours / Week)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={profile.weeklyPreparationHours}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    weeklyPreparationHours: parseInt(e.target.value, 10) || 0
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-[#dce2ec] bg-white text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>
          </div>

          <ProfilePreferencesStudio profile={profile} onChange={setProfile} />
        </form>

        <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {savedToast ? (
              <span className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                <CheckCircle2 className="w-4 h-4" /> Saved & recomputed.
              </span>
            ) : (
              <span>Persisted automatically in browser vault.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#5b6475] hover:text-[#0b0f17]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveProfile}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#0b0f17] hover:bg-slate-800 rounded-lg transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Profile & Recompute Scores</span>
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function AssessmentModal({ isOpen, ...rest }: AssessmentModalProps) {
  if (!isOpen) return null;
  return <AssessmentModalContent key={rest.currentProfile.fullName} {...rest} />;
}
