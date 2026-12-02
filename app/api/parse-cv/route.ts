import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { inflateRawSync } from 'node:zlib';
import { parseCvTextDetailed } from '@/lib/cv-parser';
import { stripHtmlToText } from '@/lib/job-parser';
import { CV_UPLOAD_MAX_BYTES } from '@/lib/upload-limits';

export const runtime = 'nodejs';
export const maxDuration = 30;
const IMAGE_TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

function extractOdtText(buffer: Buffer): string {
  // ODT is a ZIP container. Read only content.xml using the central directory,
  // and bound decompression to avoid accepting an unexpectedly large payload.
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
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;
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
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('The ODT text section is invalid.');
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    const xml = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed, { maxOutputLength: 30 * 1024 * 1024 }) : null;
    if (!xml) throw new Error('This ODT compression method is not supported.');
    return xml.toString('utf8')
      .replace(/<\/(?:text:p|text:h)>/gi, '\n')
      .replace(/<text:line-break\s*\/?\s*>/gi, '\n')
      .replace(/<text:tab\s*\/?\s*>/gi, '\t')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, '\'')
      .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
  throw new Error('The ODT file does not contain readable document text.');
}

async function readWithGemini(fileBytes: Buffer, mimeType: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error('OCR for image-based CVs and scanned PDFs needs GEMINI_API_KEY (or GOOGLE_API_KEY) in the Vercel project Environment Variables.');
  const ai = new GoogleGenAI({ apiKey });
  const prompt = `Transcribe this CV or resume completely and faithfully, from every page. Return plain text only. Preserve all section headings, subheadings, names, dates, role titles, employers, bullets, metrics, education, skill clusters, tools, certifications, languages and proficiency levels, awards, project details, contact information, and URLs. Keep the original wording and order. Do not summarize, rewrite, infer missing details, or discard unusual headings. Mark only unreadable text as [illegible]. If a line wraps, join it without changing the words. Do not add commentary.`;
  const result = await ai.models.generateContent({
    model: 'gemini-3.8-flash',
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType, data: fileBytes.toString('base64') } }, { text: prompt }] }]
  });
  const text = result.text?.trim() || '';
  if (text.length < 40) throw new Error('OCR returned too little readable CV text. Try a clearer scan or export the file as DOCX.');
  return text.slice(0, 500000);
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Upload a CV file.' }, { status: 400 });
    if (file.size > CV_UPLOAD_MAX_BYTES) return NextResponse.json({ error: 'CV files must be 4 MB or smaller on this deployment. Export a compressed PDF or DOCX and try again.' }, { status: 413 });

    const name = file.name.toLowerCase();
    const extension = name.slice(name.lastIndexOf('.'));
    const fileBytes = Buffer.from(await file.arrayBuffer());
    let text = '';
    let pagesDetected: number | null = null;
    let ocrUsed = false;
    if (name.endsWith('.txt') || name.endsWith('.md')) text = await file.text();
    else if (name.endsWith('.html') || name.endsWith('.htm')) text = stripHtmlToText(await file.text());
    else if (name.endsWith('.rtf')) {
      const rtf = await file.text();
      text = rtf
        .replace(/\\'([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\u(-?\d+)\??/g, (_, code) => String.fromCharCode((Number(code) + 65536) % 65536))
        .replace(/\\(par|line|tab)\b/gi, (_, token) => token.toLowerCase() === 'tab' ? '\t' : '\n')
        .replace(/\\[a-zA-Z]+-?\d* ?/g, ' ')
        .replace(/\\[^a-zA-Z]/g, ' ')
        .replace(/[{}]/g, ' ')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
    else if (name.endsWith('.docx')) {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
      text = result.value;
    } else if (name.endsWith('.odt')) {
      text = extractOdtText(fileBytes);
    } else if (name.endsWith('.pdf')) {
      const pdfParse = (await import('pdf-parse')).default;
      const result = await pdfParse(fileBytes);
      text = result.text;
      // pdf-parse v1 returns page-count metadata; the local module declaration
      // describes it explicitly as optional so strict TypeScript checks match
      // the package's runtime result without casts or disabled build checks.
      const pageCount = result.numpages;
      pagesDetected = typeof pageCount === 'number' && Number.isFinite(pageCount)
        ? pageCount
        : null;
      if (pagesDetected && pagesDetected > 0 && text.trim().length / pagesDetected < 80) {
        try { text = await readWithGemini(fileBytes, 'application/pdf'); ocrUsed = true; }
        catch (error) {
          if (text.trim().length < 40) throw error;
        }
      }
    } else if (IMAGE_TYPES[extension]) {
      text = await readWithGemini(fileBytes, IMAGE_TYPES[extension]);
      ocrUsed = true;
    } else return NextResponse.json({ error: 'Supported formats: PDF, DOCX, ODT, TXT, MD, RTF, HTML, JPG, PNG and WEBP. Legacy DOC files should be exported as DOCX or PDF.' }, { status: 415 });

    const parsed = parseCvTextDetailed(text, file.name);
    if (ocrUsed) { parsed.audit.ocrUsed = true; parsed.audit.ocrProvider = 'Gemini'; }
    parsed.audit.fileType = name.endsWith('.pdf') ? 'PDF' : name.endsWith('.docx') ? 'DOCX' : name.endsWith('.odt') ? 'ODT' : name.endsWith('.md') ? 'Markdown' : name.endsWith('.rtf') ? 'RTF' : name.endsWith('.html') || name.endsWith('.htm') ? 'HTML' : IMAGE_TYPES[extension] ? 'Image CV' : 'Plain text';
    parsed.audit.pagesDetected = pagesDetected;
    if (name.endsWith('.pdf') && pagesDetected && pagesDetected > 0 && text.trim().length / pagesDetected < 80 && !ocrUsed) {
      parsed.audit.warnings.push('Very little selectable text was extracted per PDF page. The document may be scanned. OCR was not completed, so inspect the original before relying on missing fields.');
      parsed.audit.extractionStrength = 'Weak text extraction';
    }
    return NextResponse.json(parsed);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not read this CV.' }, { status: 422 });
  }
}
