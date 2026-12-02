import { NextResponse } from 'next/server';
import { parseOpportunityFromHtml, parseOpportunityFromText } from '@/lib/opportunity-parser';
import { OPPORTUNITY_UPLOAD_MAX_BYTES } from '@/lib/upload-limits';
export const runtime = 'nodejs';
export const maxDuration = 30;
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Upload an opportunity document.' }, { status: 400 });
    if (file.size > OPPORTUNITY_UPLOAD_MAX_BYTES) return NextResponse.json({ error: 'Opportunity files must be 4 MB or smaller on this deployment. Compress the PDF or paste the source text instead.' }, { status: 413 });
    const name = file.name.toLowerCase();
    let text = '';
    if (/\.(txt|md|html?|csv)$/i.test(name)) text = await file.text();
    else if (name.endsWith('.docx')) {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
      text = result.value;
    } else if (name.endsWith('.pdf')) {
      const pdfParse = (await import('pdf-parse')).default;
      const result = await pdfParse(Buffer.from(await file.arrayBuffer()));
      text = result.text;
    } else return NextResponse.json({ error: 'Supported formats: PDF, DOCX, TXT, MD, HTML and CSV.' }, { status: 415 });
    if (name.endsWith('.html') || name.endsWith('.htm')) {
      return NextResponse.json({ opportunity: parseOpportunityFromHtml(text), source: 'File' });
    }
    if (!text.trim()) return NextResponse.json({ error: 'No extractable text was found. Scanned PDFs need OCR before import.' }, { status: 422 });
    return NextResponse.json({ opportunity: parseOpportunityFromText(text, { fileName: file.name, source: 'File' }), source: 'File' });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not parse this opportunity file.' }, { status: 422 });
  }
}
