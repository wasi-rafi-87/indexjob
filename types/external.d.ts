declare module 'pdf-parse' {
  export interface PdfParseResult {
    text: string;
    /** Present in pdf-parse v1 runtime output. */
    numpages?: number;
  }
  const pdfParse: (data: Buffer) => Promise<PdfParseResult>;
  export default pdfParse;
}

declare module 'mammoth' {
  export function extractRawText(input: { buffer: Buffer }): Promise<{ value: string }>;
}
