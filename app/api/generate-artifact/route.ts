import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
export const runtime = 'nodejs';

function fallback(type:'cv'|'letter',job:any,profile:any){
 const name=profile?.fullName||'[Your name]'; const skills=[...(profile?.primarySkills||[]),...(profile?.secondarySkills||[])];
 if(type==='cv'){
  const matched=(job?.tags||[]).filter((x:string)=>skills.some((s:string)=>s.toLowerCase()===x.toLowerCase()));
  return `TARGET ROLE: ${job?.title||'Role'} | ${job?.company||'Company'}\n\nPROFILE SUMMARY\n${profile?.cvSummary||'[Add a concise, factual professional summary from your CV.]'}\n\nRELEVANT SKILLS TO SURFACE\n${matched.length?matched.map((x:string)=>`• ${x} (already listed in your profile)`).join('\n'):'• No direct skill overlap was verified from the saved profile. Add relevant skills only if you genuinely have them.'}\n\nEXPERIENCE BULLETS TO TAILOR\n${profile?.workExperience||'[Paste your actual role history and achievements. Rewrite each bullet using the role’s priorities, retaining only real responsibilities and measurable outcomes.]'}\n\nROLE SIGNALS TO ADDRESS\n${(job?.requirements||[]).slice(0,6).map((x:string)=>`• ${x}`).join('\n')||'• The job description did not yield a reliable requirements section. Review the original posting before tailoring.'}\n\nDo not add metrics, tools, titles, or outcomes unless you can substantiate them.`;
 }
 return `Dear Hiring Team,\n\nI am writing to express interest in the ${job?.title||'role'} position at ${job?.company||'your organization'}. ${profile?.cvSummary||'My background and experience are outlined in the CV accompanying this application.'}\n\nThe role highlights ${((job?.tags||[]).slice(0,4).join(', '))||'responsibilities described in the posting'}. My profile currently records these relevant skills: ${skills.length?skills.join(', '):'[Add only skills you can demonstrate]'}. ${profile?.workExperience?'My relevant experience includes: '+profile.workExperience.slice(0,800):'[Add one specific, verified example from your work or projects that matches a requirement.]'}\n\nI would welcome the opportunity to discuss how my demonstrated experience could contribute to the team.\n\nKind regards,\n${name}\n${profile?.contactEmail||''}`;
}

export async function POST(req:Request){
 try{
  const body=await req.json(); const type=body?.type==='cv'?'cv':'letter'; const job=body?.job||{}; const profile=body?.profile||{};
  const key=process.env.GEMINI_API_KEY||process.env.GOOGLE_API_KEY;
  if(!key) return NextResponse.json({text:fallback(type,job,profile),source:'Editable starter draft (AI key not configured)'});
  const ai=new GoogleGenAI({apiKey:key});
  const safeProfile = {
    targetRole: String(profile?.targetRole || '').slice(0, 160),
    educationBackground: Array.isArray(profile?.educationBackground) ? profile.educationBackground.slice(0, 12).map((v:string)=>String(v).slice(0, 240)) : [],
    yearsOfExperience: Number.isFinite(Number(profile?.yearsOfExperience)) ? Number(profile.yearsOfExperience) : 0,
    currentSeniority: String(profile?.currentSeniority || '').slice(0, 40),
    primarySkills: Array.isArray(profile?.primarySkills) ? profile.primarySkills.slice(0, 30) : [],
    secondarySkills: Array.isArray(profile?.secondarySkills) ? profile.secondarySkills.slice(0, 30) : [],
    notableProjects: Array.isArray(profile?.notableProjects) ? profile.notableProjects.slice(0, 12).map((v:string)=>String(v).slice(0, 500)) : [],
    cvSummary: String(profile?.cvSummary || '').slice(0, 2400),
    workExperience: String(profile?.workExperience || '').slice(0, 5000)
  };
  const safeJob = {
    title: String(job?.title || '').slice(0, 180),
    company: String(job?.company || '').slice(0, 180),
    industry: String(job?.industry || '').slice(0, 100),
    location: String(job?.location || '').slice(0, 160),
    description: String(job?.description || '').slice(0, 6500),
    requirements: Array.isArray(job?.requirements) ? job.requirements.slice(0, 20).map((v:string)=>String(v).slice(0, 500)) : [],
    responsibilities: Array.isArray(job?.responsibilities) ? job.responsibilities.slice(0, 20).map((v:string)=>String(v).slice(0, 500)) : [],
    tags: Array.isArray(job?.tags) ? job.tags.slice(0, 30) : [],
    requiredSkills: Array.isArray(job?.requiredSkills) ? job.requiredSkills.slice(0, 30) : [],
    preferredSkills: Array.isArray(job?.preferredSkills) ? job.preferredSkills.slice(0, 30) : []
  };
  const prompt=`You are a careful career-writing assistant. Create a ${type==='cv'?'CV tailoring brief with rewritten bullet suggestions':'professional cover letter'} for the role below. Use only the facts explicitly present in the supplied candidate profile. Never invent companies, achievements, numbers, dates, seniority, qualifications, skills, or impact. Where facts are missing, insert a clearly marked [ADD VERIFIED DETAIL] placeholder. Be concise, specific, and professional.\n\nCANDIDATE PROFILE JSON:\n${JSON.stringify(safeProfile)}\n\nJOB POSTING JSON:\n${JSON.stringify(safeJob)}\n\nReturn plain text only.`;
  try {
    const result=await ai.models.generateContent({model:'gemini-3.8-flash',contents:prompt});
    const generated=result.text?.trim();
    if (generated) return NextResponse.json({text:generated,source:'AI-generated · Gemini 3.8 Flash'});
  } catch {
    return NextResponse.json({text:fallback(type,job,profile),source:'Editable evidence-safe starter (AI request failed; no generated facts)' });
  }
  return NextResponse.json({text:fallback(type,job,profile),source:'Editable evidence-safe starter (AI returned no text)' });
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Generation failed'}, {status:500});}
}
