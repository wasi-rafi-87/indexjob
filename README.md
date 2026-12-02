# LetsJob 1.3.3

A Next.js career workspace for CV and job-post intake, evidence-led job matching, opportunity tracking, LinkedIn connections and application planning.

## What changed in 1.3.3

- Fixed desktop CV uploads by snapshotting the selected files before resetting the file input.
- Added an automated regression test and visible, accessible upload result messages.
- Updated scanned-CV OCR setup instructions for Vercel. Text-readable document extraction does not require an AI key.

## What changed in 1.3.2

- Fixed slow job and opportunity delete / drag-and-drop interactions by reusing assessments for unchanged records and memoizing unaffected cards.
- Saves only the collection that changed, with idle-time scheduling, a debounced fallback and a page-exit flush, instead of synchronously serializing all four collections after every update.
- Job drag tracking no longer uses React state, preventing a full workspace rerender at drag start; unchanged cards remain memoized.
- Preserved the existing data format, scoring rules, drag-and-drop behavior, controls and visual design.

## Previous changes in 1.3.1

- Reworked CV parsing to retain more of the source's wording and structure, including repeated sections, custom headings, founder/leadership experience, grouped education records, achievements, competency clusters, tools and language proficiency.
- Expanded the CV intake to PDF, DOCX, ODT, TXT, Markdown, RTF, HTML, JPG, PNG and WEBP. Image CVs and scanned PDFs use Gemini OCR when configured; the original file remains separately retained by the browser vault.
- Improved job intake so repeated requirement, responsibility, preferred-skill and benefit sections accumulate instead of stopping at the first occurrence. Increased structured item limits and preserved longer job descriptions in the job detail view.
- Extended the capability vocabulary and clarification workflow so more of a posting's explicit requirements reach assessment and job-specific follow-up.
- Made small parser reliability improvements for repeated opportunity sections and copied LinkedIn profiles where a role and employer are on adjacent lines.

Extraction is not a guarantee of perfect interpretation. The original source text is retained for review; inferred details remain distinguishable from directly stated facts. OCR and source-site access can fail, so users should inspect extracted facts before relying on a score or applying.

## Netlify deployment

- Repository base: project root (this directory)
- Build command: `npm run build`
- Publish directory: `.next`
- Node.js: `22.16.0`
- npm: `10.9.2`
- Next.js: `15.5.29`; Netlify manages its Next.js/OpenNext adapter automatically. Do not add a separately pinned adapter plugin.

The project is a Next.js App Router app with server API routes. Do not upload it as a static Netlify Drop site.

## Environment variables

Set `GEMINI_API_KEY` in Netlify's Functions runtime to enable CV image/scanned-PDF OCR, employer-post image extraction and Gemini-powered generation. `GOOGLE_API_KEY` is accepted as an alternative. Text-based CV files and pasted job text do not require an AI key.

## CV file handling

- Accepted: PDF, DOCX, ODT, TXT, MD, RTF, HTML/HTM, JPG, JPEG, PNG and WEBP.
- Maximum API upload: 4 MiB per file.
- Legacy binary DOC is not supported. Export it to DOCX or PDF first.
- Scanned/image-only PDFs and image CVs need a configured Gemini key for OCR. A text-readable PDF does not.
- Up to 500,000 characters of extracted source text are kept in the profile review panel; the original uploaded file is separately archived in the browser.
- Review the extraction audit and original source before relying on a missing-field status or compatibility result.

## Local commands

```bash
npm install
npm run test
node scripts/check-source-syntax.cjs
node scripts/check-build-contracts.cjs
npm run typecheck
npm run build
```

`npm run verify` runs the deterministic checks and then the dependency-backed TypeScript check. The package does not include `node_modules` or a generated lockfile.

## Data storage

Profile, job, opportunity and connection data are stored in browser storage; uploaded originals are retained in the browser's local archive where supported. This ZIP does not add a cloud-sync backend.
