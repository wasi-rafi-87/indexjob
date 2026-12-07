import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const runtime = 'nodejs';
export const maxDuration = 30;

type ArtifactType = 'cv' | 'letter';

const safeText = (value: unknown, max = 1200) =>
  String(value ?? '').trim().slice(0, max);

function safeStringList(value: unknown, count = 20, maxLength = 360): string[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, count).map((item) => safeText(item, maxLength)).filter(Boolean);
}

function experienceRows(profile: any): string[] {
  const structured = Array.isArray(profile?.workHistory)
    ? profile.workHistory.slice(0, 12).map((item: any) => {
        const heading = [safeText(item?.role, 150), safeText(item?.employer, 150)].filter(Boolean).join(' · ');
        const dates = safeText(item?.dateRange, 90);
        const description = safeText(item?.description, 1100);
        const achievements = safeStringList(item?.achievements, 6, 300);
        return [heading, dates, description, ...achievements.map((entry) => `• ${entry}`)].filter(Boolean).join('\n');
      }).filter(Boolean)
    : [];
  const legacy = safeText(profile?.workExperience, 5000);
  return structured.length ? structured : legacy ? [legacy] : [];
}

function profileSkills(profile: any): string[] {
  const records = Array.isArray(profile?.skillRecords) ? profile.skillRecords : [];
  const structured = records
    .filter((item: any) => item && item.priority !== 'Interested' && item.evidenceBasis !== 'Not yet evidenced')
    .slice(0, 40)
    .map((item: any) => {
      const name = safeText(item?.name, 90);
      const proficiency = safeText(item?.proficiency, 40);
      const basis = safeText(item?.evidenceBasis, 60);
      return name ? `${name}${proficiency && proficiency !== 'Not rated' ? ` · ${proficiency}` : ''}${basis ? ` · ${basis}` : ''}` : '';
    })
    .filter(Boolean);
  return [...new Set([
    ...structured,
    ...safeStringList(profile?.primarySkills, 30, 100),
    ...safeStringList(profile?.secondarySkills, 30, 100)
  ])].slice(0, 60);
}

function evidenceHighlights(profile: any): string[] {
  const achievements = safeStringList(profile?.achievements, 18, 420);
  const projectEvidence = safeStringList(profile?.notableProjects, 12, 500);
  const awards = safeStringList(profile?.awards, 10, 300);
  const publications = safeStringList(profile?.publications, 10, 300);
  const volunteering = safeStringList(profile?.volunteering, 10, 300);
  return [...achievements, ...projectEvidence, ...awards, ...publications, ...volunteering].slice(0, 30);
}

function fallback(type: ArtifactType, job: any, profile: any): string {
  const name = safeText(profile?.fullName, 100) || '[Your name]';
  const skills = profileSkills(profile);
  const experience = experienceRows(profile);
  const highlights = evidenceHighlights(profile);
  const requirements = safeStringList(job?.requirements, 8, 360);
  const responsibilities = safeStringList(job?.responsibilities, 8, 360);
  const roleSignals = [...requirements, ...responsibilities].slice(0, 10);

  if (type === 'cv') {
    return [
      `TARGET ROLE: ${safeText(job?.title, 160) || 'Role'} | ${safeText(job?.company, 160) || 'Company'}`,
      '',
      'POSITIONING SUMMARY',
      safeText(profile?.cvSummary, 1800) || '[Write a concise summary from your actual experience and target direction.]',
      '',
      'SKILLS TO PRIORITISE',
      ...(skills.length ? skills.map((item) => `• ${item}`) : ['• No structured skills evidence is available yet. Add only capabilities you can demonstrate.']),
      '',
      'EXPERIENCE TO TAILOR',
      ...(experience.length ? experience : ['[Add your actual roles, dates, responsibilities and outcomes.]']),
      '',
      'ACHIEVEMENTS & PROJECT EVIDENCE',
      ...(highlights.length ? highlights.map((item) => `• ${item}`) : ['[Add measurable or otherwise verifiable outcomes from your work and projects.]']),
      '',
      'ROLE REQUIREMENTS TO ADDRESS',
      ...(roleSignals.length ? roleSignals.map((item) => `• ${item}`) : ['• The posting did not expose a dependable requirements list. Review the original source.']),
      '',
      'TAILORING CHECK',
      'Move the most relevant evidence near the top. Rephrase for clarity, but retain the original scope, dates, tools and outcomes. Do not add metrics or responsibilities that you cannot substantiate.'
    ].join('\n');
  }

  const firstExperience = experience[0] || '';
  const relevantEvidence = highlights.slice(0, 3);
  return [
    'Dear Hiring Team,',
    '',
    `I am applying for the ${safeText(job?.title, 160) || 'role'} position at ${safeText(job?.company, 160) || 'your organisation'}. ${safeText(profile?.cvSummary, 1000) || 'My background combines the experience and capabilities set out in my attached CV.'}`,
    '',
    skills.length
      ? `The role's stated priorities connect with capabilities recorded in my profile, including ${skills.slice(0, 5).map(item => item.split(' · ')[0]).join(', ')}.`
      : 'I would welcome the opportunity to discuss the experience most relevant to the responsibilities in the posting.',
    firstExperience
      ? `A relevant part of my background is:\n${firstExperience.slice(0, 1000)}`
      : '[Add one specific example that demonstrates a responsibility required by the role.]',
    ...(relevantEvidence.length ? ['', 'Relevant outcomes and project evidence:', ...relevantEvidence.map(item => `• ${item}`)] : []),
    '',
    'I would welcome the opportunity to discuss how this experience could contribute to the team.',
    '',
    'Kind regards,',
    name,
    safeText(profile?.contactEmail, 160)
  ].filter((line) => line !== undefined).join('\n');
}

function buildSafeProfile(profile: any) {
  const workHistory = Array.isArray(profile?.workHistory)
    ? profile.workHistory.slice(0, 12).map((item: any) => ({
        role: safeText(item?.role, 160),
        employer: safeText(item?.employer, 160),
        startDate: safeText(item?.startDate, 40),
        endDate: safeText(item?.endDate, 40),
        description: safeText(item?.description, 1300),
        achievements: safeStringList(item?.achievements, 8, 350)
      }))
    : [];
  const skillRecords = Array.isArray(profile?.skillRecords)
    ? profile.skillRecords.slice(0, 40).map((item: any) => ({
        name: safeText(item?.name, 100),
        category: safeText(item?.category, 80),
        proficiency: safeText(item?.proficiency, 40),
        evidenceBasis: safeText(item?.evidenceBasis, 60),
        priority: safeText(item?.priority, 40),
        evidenceNote: safeText(item?.evidenceNote, 420)
      }))
    : [];

  return {
    targetRole: safeText(profile?.targetRole, 160),
    educationBackground: safeStringList(profile?.educationBackground, 12, 240),
    yearsOfExperience: Number.isFinite(Number(profile?.yearsOfExperience)) ? Number(profile.yearsOfExperience) : 0,
    currentSeniority: safeText(profile?.currentSeniority, 40),
    primarySkills: safeStringList(profile?.primarySkills, 30, 100),
    secondarySkills: safeStringList(profile?.secondarySkills, 30, 100),
    skillRecords,
    workHistory,
    achievements: safeStringList(profile?.achievements, 18, 420),
    notableProjects: safeStringList(profile?.notableProjects, 12, 500),
    certifications: safeStringList(profile?.certifications, 12, 240),
    awards: safeStringList(profile?.awards, 12, 300),
    publications: safeStringList(profile?.publications, 12, 300),
    volunteering: safeStringList(profile?.volunteering, 12, 300),
    training: safeStringList(profile?.training, 12, 240),
    tools: safeStringList(profile?.tools, 30, 100),
    additionalInformation: safeStringList(profile?.additionalInformation, 12, 300),
    cvAdditionalSections: Array.isArray(profile?.cvAdditionalSections)
      ? profile.cvAdditionalSections.slice(0, 12).map((section: any) => ({
          heading: safeText(section?.heading, 100),
          content: safeText(section?.content, 1200),
          entries: safeStringList(section?.entries, 12, 300)
        }))
      : [],
    languages: Array.isArray(profile?.languageProficiency)
      ? profile.languageProficiency.slice(0, 10).map((item: any) => ({
          language: safeText(item?.language, 60),
          level: safeText(item?.level, 50)
        }))
      : safeStringList(profile?.languages, 12, 80),
    industryExperience: safeStringList(profile?.industryExperience, 12, 120),
    cvSummary: safeText(profile?.cvSummary, 2400),
    workExperience: safeText(profile?.workExperience, 5000),
    contactEmail: safeText(profile?.contactEmail, 160)
  };
}

function buildSafeJob(job: any) {
  return {
    title: safeText(job?.title, 180),
    company: safeText(job?.company, 180),
    industry: safeText(job?.industry, 100),
    location: safeText(job?.location, 160),
    description: safeText(job?.description, 8000),
    requirements: safeStringList(job?.requirements, 24, 500),
    responsibilities: safeStringList(job?.responsibilities, 24, 500),
    tags: safeStringList(job?.tags, 30, 100),
    requiredSkills: safeStringList(job?.requiredSkills, 30, 100),
    preferredSkills: safeStringList(job?.preferredSkills, 30, 100)
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (body?.type !== 'cv' && body?.type !== 'letter') {
      return NextResponse.json({ error: 'Choose CV tailoring or cover-letter generation.' }, { status: 400 });
    }
    const type = body.type as ArtifactType;
    const job = body?.job && typeof body.job === 'object' ? body.job : {};
    const profile = body?.profile && typeof body.profile === 'object' ? body.profile : {};
    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!key) {
      return NextResponse.json({
        text: fallback(type, job, profile),
        source: 'Structured evidence-safe starter (AI key not configured)'
      });
    }

    const safeProfile = buildSafeProfile(profile);
    const safeJob = buildSafeJob(job);
    const ai = new GoogleGenAI({ apiKey: key });
    const prompt = [
      `You are a careful career-writing assistant. Create a ${type === 'cv' ? 'CV tailoring brief with role-specific rewritten bullet suggestions' : 'professional, role-specific cover letter'}.`,
      'Use only facts explicitly present in the candidate profile. Never invent companies, achievements, metrics, dates, seniority, qualifications, tools, skills, responsibilities or impact.',
      'Treat skill proficiency and evidence basis as context, not as independent proof. Preserve the distinction between direct work evidence, project evidence, training and self-report.',
      'Prioritize the candidate evidence that best matches the actual role requirements and responsibilities. Do not force irrelevant experience into the draft.',
      'Where a necessary fact is missing, insert [ADD VERIFIED DETAIL] instead of guessing.',
      'Keep the writing concise, specific and professional. Return plain text only.',
      '',
      'CANDIDATE PROFILE JSON:',
      JSON.stringify(safeProfile),
      '',
      'JOB POSTING JSON:',
      JSON.stringify(safeJob)
    ].join('\n');

    try {
      const result = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt
      });
      const generated = result.text?.trim();
      if (generated) {
        return NextResponse.json({ text: generated, source: 'AI-generated · Gemini 3.8 Flash · structured profile evidence' });
      }
    } catch {
      return NextResponse.json({
        text: fallback(type, job, profile),
        source: 'Structured evidence-safe starter (AI request failed; no generated facts)'
      });
    }
    return NextResponse.json({
      text: fallback(type, job, profile),
      source: 'Structured evidence-safe starter (AI returned no text)'
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Generation failed.' }, { status: 500 });
  }
}
