import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { extractApplicationEmail, parseJobFromText } from '@/lib/job-parser';
import { buildJobExtractionAudit } from '@/lib/job-extraction';
import { INDUSTRY_VISUALS } from '@/lib/industry-meta';
import type { EmploymentType, ExperienceLevel, JobIndustry, SalaryPayPeriod, WorkStyle } from '@/lib/types';
import { JOB_IMAGE_UPLOAD_MAX_BYTES } from '@/lib/upload-limits';

export const runtime = 'nodejs';
export const maxDuration = 30;
const MAX_BYTES = JOB_IMAGE_UPLOAD_MAX_BYTES;
const SUPPORTED = new Set(['image/jpeg', 'image/png', 'image/webp']);

function cleanJson(value: string): string {
  return value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}

function pickChoice<T extends string>(candidate: unknown, allowed: readonly T[], fallback: T): T {
  const value = typeof candidate === 'string' ? candidate.trim().toLowerCase() : '';
  return allowed.find(option => option.toLowerCase() === value) || fallback;
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Choose an image of the employer’s job post.' }, { status: 400 });
    const extension = file.name.split('.').pop()?.toLowerCase();
    const inferredType = file.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' } as Record<string, string>)[extension || ''];
    if (!inferredType || !SUPPORTED.has(inferredType)) return NextResponse.json({ error: 'Use a JPG, PNG or WEBP image. GIFs should be converted in the browser before processing.' }, { status: 415 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: 'The image sent for reading must be 4 MB or smaller. The app normally compresses larger screenshots before upload.' }, { status: 413 });

    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!key) return NextResponse.json({ error: 'Image reading needs GEMINI_API_KEY (or GOOGLE_API_KEY) configured in the Vercel project Environment Variables. You can still enter the job details manually.' }, { status: 503 });

    const bytes = Buffer.from(await file.arrayBuffer());
    const ai = new GoogleGenAI({ apiKey: key });
    const prompt = `Read this employer job-post image as a careful data-entry analyst. First transcribe ALL legible text in extractedText, preserving headings, bullet points, numbers, salary units, dates, links and contact details. Then map only explicitly visible facts into the fields below. Never guess, complete a cut-off word, infer a company/role from a logo alone, or turn an omitted value into a fact.

Return valid JSON only with exactly these fields: extractedText (string, full visible transcription); title (string); company (string); industry (string); department (string); location (string); workStyle (Remote|Hybrid|On-site|Not stated); type (Full-time|Part-time|Contract|Internship|Temporary|Not stated); experienceLevel (Internship|Entry-Level|Mid-Level|Senior|Staff/Lead|Not stated); salaryRange (preserve exact currency and amount or Negotiable/Competitive if stated); salaryPayPeriod (Hourly|Weekly|Monthly|Annual|Not stated); equity (string); minimumYearsExperience (number or null); requiredEducation (array); requiredSkills (array); preferredSkills (array); requirements (array); responsibilities (array); perks (array); visaSponsorship (Available|Transfers Only|Not Sponsored|STEM OPT Friendly|Not stated); applicationEmail (string); applyUrl (string); companyUrl (string); deadline (string); employerPostCaption (string). Do not impose arbitrary item counts; include every legible item and preserve full sentence-level context. Use empty strings, empty arrays, null or Not stated when absent, according to each field's type.

For applicationEmail, normalize spoken instructions such as name [at] domain [dot] com only when every part is unambiguous. Only return URLs visibly printed or explicitly encoded in a QR code that you can confidently read. Do not invent a URL or email. If text is unreadable, omit that value and preserve the fact that it was unreadable in extractedText using [illegible].`;
    const result = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: inferredType, data: bytes.toString('base64') } }, { text: prompt }] }]
    });
    const text = result.text?.trim() || '';
    if (!text) return NextResponse.json({ error: 'No readable job details were returned. Try a clearer, higher-resolution image.' }, { status: 422 });
    let data: Record<string, unknown>;
    try { data = JSON.parse(cleanJson(text)); }
    catch { return NextResponse.json({ error: 'The image could not be parsed into reliable fields. Paste the visible post text or try a clearer image.' }, { status: 422 }); }

    const extractedText = String(data.extractedText || '').slice(0, 150000);
    const parsed = parseJobFromText(extractedText);
    const stringField = (name: string, max = 500) => typeof data[name] === 'string' && String(data[name]).trim() ? String(data[name]).trim().slice(0, max) : undefined;
    const arrayField = (name: string, max = 250) => Array.isArray(data[name]) ? (data[name] as unknown[]).map(String).map(s => s.trim()).filter(Boolean).slice(0, max) : undefined;
    const combine = (left?: string[], right?: string[], max = 250) => [...new Map([...(left || []), ...(right || [])].map(value => [value.trim().toLowerCase(), value.trim()])).values()].filter(Boolean).slice(0, max);
    const emailCandidate = stringField('applicationEmail', 200) || parsed.applicationEmail;
    const email = emailCandidate ? extractApplicationEmail(emailCandidate) : undefined;
    const companyUrl = stringField('companyUrl', 1000) || parsed.companyUrl;
    let companyLogoUrl: string | undefined;
    try { if (companyUrl) { const companySite = new URL(/^https?:\/\//i.test(companyUrl) ? companyUrl : `https://${companyUrl}`); if (companySite.protocol === 'https:' || companySite.protocol === 'http:') companyLogoUrl = `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent(companySite.origin)}&sz=128`; } } catch { /* Leave the logo unset when the employer website is malformed. */ }
    const job = {
      ...parsed,
      title: stringField('title', 180) || parsed.title,
      company: stringField('company', 180) || parsed.company,
      location: stringField('location', 160) || parsed.location,
      workStyle: pickChoice<WorkStyle>(data.workStyle, ['Remote', 'Hybrid', 'On-site', 'Not stated'], parsed.workStyle || 'Not stated'),
      type: pickChoice<EmploymentType>(data.type, ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary', 'Not stated'], parsed.type || 'Not stated'),
      experienceLevel: pickChoice<ExperienceLevel>(data.experienceLevel, ['Internship', 'Entry-Level', 'Mid-Level', 'Senior', 'Staff/Lead', 'Not stated'], parsed.experienceLevel || 'Not stated'),
      salaryRange: stringField('salaryRange', 100) || parsed.salaryRange,
      salaryPayPeriod: pickChoice<SalaryPayPeriod>(data.salaryPayPeriod, ['Hourly', 'Weekly', 'Monthly', 'Annual', 'Not stated'], parsed.salaryPayPeriod || 'Not stated'),
      equity: stringField('equity', 140) || parsed.equity,
      department: stringField('department', 100) || parsed.department,
      minimumYearsExperience: typeof data.minimumYearsExperience === 'number' && Number.isFinite(data.minimumYearsExperience) && data.minimumYearsExperience >= 0 && data.minimumYearsExperience <= 60 ? data.minimumYearsExperience : parsed.minimumYearsExperience,
      requiredEducation: combine(parsed.requiredEducation, arrayField('requiredEducation', 80), 80),
      preferredSkills: combine(parsed.preferredSkills, arrayField('preferredSkills', 250), 250),
      perks: combine(parsed.perks, arrayField('perks', 250), 250),
      industry: pickChoice<JobIndustry>(data.industry, Object.keys(INDUSTRY_VISUALS) as JobIndustry[], parsed.industry || 'Unclassified'),
      industryEvidence: pickChoice<JobIndustry>(data.industry, Object.keys(INDUSTRY_VISUALS) as JobIndustry[], 'Unclassified') !== 'Unclassified' ? 'Stated' as const : parsed.industryEvidence,
      visaSponsorship: pickChoice<import('@/lib/types').Job['visaSponsorship']>(data.visaSponsorship, ['Available', 'Transfers Only', 'Not Sponsored', 'STEM OPT Friendly', 'Not stated'], parsed.visaSponsorship || 'Not stated'),
      applicationEmail: email,
      applyUrl: stringField('applyUrl', 1000),
      companyUrl,
      companyLogoUrl,
      deadline: stringField('deadline', 80),
      requiredSkills: combine(parsed.requiredSkills, arrayField('requiredSkills', 250), 250),
      requirements: combine(parsed.requirements, arrayField('requirements', 250), 250),
      responsibilities: combine(parsed.responsibilities, arrayField('responsibilities', 250), 250),
      description: extractedText,
      employerPostCaption: stringField('employerPostCaption', 500),
      fetchMethod: 'parsed_text' as const
    };
    const warnings = extractedText.length < 80 ? ['The image contained limited readable text. Review the original screenshot before relying on missing-field labels.'] : [];
    const audit = buildJobExtractionAudit({ job, sourceText: extractedText, provider: 'Employer post image', method: 'Image reading', sourceReadable: extractedText.length >= 30, warnings });
    return NextResponse.json({ job: { ...job, extraction: audit }, extraction: audit });
  } catch {
    return NextResponse.json({ error: 'Image processing failed. Try again with a clearer JPG or PNG image.' }, { status: 500 });
  }
}
