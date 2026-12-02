import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { inflateRawSync } from 'node:zlib';
import { parseJobFromText, stripHtmlToText } from '@/lib/job-parser';
import { buildJobExtractionAudit } from '@/lib/job-extraction';
import { CV_UPLOAD_MAX_BYTES } from '@/lib/upload-limits';

export const runtime = 'nodejs';
export const maxDuration = 30;

function extractOdtText(buffer: Buffer): string {
  const end = Math.max(0, buffer.length - 65557);
  let eocd = -1;
  for (let offset = buffer.length - 22; offset >= end; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error('This ODT file does not contain a valid ZIP directory.');
  const entries = buffer.readUInt16LE(eocd + 10);
  const directoryOffset = buffer.readUInt32LE(eocd + 16);
  let cursor = directoryOffset;
  for (let index = 0; index < entries; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString('utf8');
    cursor += 46 + nameLength + extraLength + commentLength;
    if (name !== 'content.xml') continue;
    if (uncompressedSize > 30 * 1024 * 1024 || compressedSize > buffer.length) throw new Error('The ODT text section is too large to safely extract.');
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('The ODT text section is invalid.');
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    const xml = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed, { maxOutputLength: 30 * 1024 * 1024 }) : null;
    if (!xml) throw new Error('This ODT compression method is not supported.');
    return xml.toString('utf8')
      .replace(/<\\/(?:text:p|text:h)>/gi, '\\n')
      .replace(/<text:line-break\\s*\\/?\\s*>/gi, '\\n')
      .replace(/<text:tab\\s*\\/?\\s*>/gi, '\\t')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/[ \\t]+/g, ' ').replace(/\\n{3,}/g, '\\n\\n').trim();
  }
  throw new Error('The ODT file does not contain readable document text.');
}

async function readScannedPdf(buffer: Buffer): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error('This PDF appears to be scanned or image-only. Selectable text is unavailable, and scanned-PDF OCR is not enabled because GEMINI_API_KEY (or GOOGLE_API_KEY) is not configured in Vercel. Paste the posting text or use its public job URL.');
  const ai = new GoogleGenAI({ apiKey });
  const result = await ai.models.generateContent({
    model: 'gemini-3.8-flash',
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType: 'application/pdf', data: buffer.toString('base64') } },
        { text: 'Transcribe this job posting faithfully and completely. Preserve the job title, employer, location, requirements, responsibilities, skills, compensation, dates, links and contact details. Do not infer missing facts, summarize, or invent any URL. Return plain text only.' }
      ]
    }]
  });
  const text = result.text?.trim() || '';
  if (text.length < 80) throw new Error('OCR returned too little readable posting text. Try a clearer PDF or paste the job description.');
  return text.slice(0, 200000);
}

function extractRtfText(rtf: string): string {
  return rtf
    .replace(/\\'([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\\d+)\\??/g, (_, code) => String.fromCharCode((Number(code) + 65536) % 65536))
    .replace(/\\(par|line|tab)\\b/gi, (_, token) => token.toLowerCase() === 'tab' ? '\\t' : '\\n')
    .replace(/\\[a-zA-Z]+-?\\d* ?/g, ' ')
    .replace(/\\[^a-zA-Z]/g, ' ')
    .replace(/[{}]/g, ' ')
    .replace(/[ \\t]+/g, ' ')
    .replace(/\\n{3,}/g, '\\n\\n')
    .trim();
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Choose a job-posting document.' }, { status: 400 });
    if (file.size > CV_UPLOAD_MAX_BYTES) return NextResponse.json({ error: 'Job-posting files must be 4 MiB or smaller. Compress the file or paste its text instead.' }, { status: 413 });
    const name = file.name.toLowerCase();
    const extension = name.slice(name.lastIndexOf('.'));
    const bytes = Buffer.from(await file.arrayBuffer());
    let text = '';
    let pdfPages: number | null = null;
    let ocrUsed = false;

    if (extension === '.txt' || extension === '.md') text = await file.text();
    else if (extension === '.html' || extension === '.htm') text = stripHtmlToText(await file.text());
    else if (extension === '.rtf') text = extractRtfText(await file.text());
    else if (extension === '.docx') {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer: bytes });
      text = result.value;
    } else if (extension === '.odt') text = extractOdtText(bytes);
    else if (extension === '.pdf') {
      const pdfParse = (await import('pdf-parse')).default;
      const result = await pdfParse(bytes);
      text = result.text || '';
      const count = result.numpages;
      pdfPages = typeof count === 'number' && Number.isFinite(count) ? count : null;
      if (text.trim().length < 80 || (pdfPages && text.trim().length / pdfPages < 80)) {
        text = await readScannedPdf(bytes);
        ocrUsed = true;
      }
    } else {
      return NextResponse.json({ error: 'Supported job-posting files: PDF, DOCX, ODT, TXT, MD, RTF and HTML. Export legacy DOC files as DOCX or PDF.' }, { status: 415 });
    }

    const sourceText = text.trim().slice(0, 200000);
    if (sourceText.length < 80) {
      return NextResponse.json({ error: 'Too little readable text was found to assess this posting. Paste the job description or use the public job URL instead.' }, { status: 422 });
    }
    const parsed = parseJobFromText(sourceText, { fileName: file.name });
    if (!parsed.title || parsed.title === 'Untitled role') {
      return NextResponse.json({ error: 'The document text was readable, but a reliable job title could not be identified. Paste the description into Fetch / Add and confirm the title manually.' }, { status: 422 });
    }
    const warnings = [
      ...(ocrUsed ? ['Text was transcribed from a scanned PDF. Verify all figures, dates, requirements and links against the original before relying on them.'] : []),
      ...(!parsed.company || parsed.company === 'Company not identified' ? ['The employer name was not confidently identified from this document. Confirm it before applying.'] : []),
      ...(pdfPages ? [`PDF pages detected: ${pdfPages}.`] : [])
    ];
    const job = { ...parsed, description: sourceText, fetchMethod: 'parsed_text' as const };
    const extraction = buildJobExtractionAudit({
      job,
      sourceText,
      provider: `Uploaded job document · ${file.name}`,
      method: 'Pasted text',
      sourceReadable: true,
      warnings
    });
    return NextResponse.json({ job: { ...job, extraction }, extraction, warning: warnings.length ? warnings.join(' ') : undefined });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not read this job-posting document.' }, { status: 422 });
  }
}
