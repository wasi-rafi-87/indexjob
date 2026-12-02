# LetsJob 1.3.3 | CV upload and profile-curation QA

## Release scope

This release fixes the desktop resume picker so selected files are copied before the native file input is reset. The original implementation passed a live FileList to an asynchronous handler after clearing the input, which emptied the selection and caused a silent early return.

The existing profile-curation workflow is retained: CV extraction remains a draft; the user reviews section-level fields, imports selected evidence into the profile editor, confirms work history / skills / preferences / eligibility details, then saves the profile. Existing profile information is merged rather than replaced by blank CV fields.

## Verification completed for this release

- 133/133 automated logic tests passed, including the new regression test that proves selected files are copied before the live file input is cleared.
- 72 TypeScript/TSX files passed source syntax checks with 0 syntax errors.
- TypeScript typecheck passed.
- Next.js 15.5.29 production build passed and generated 13/13 static pages.
- A sample text CV returned HTTP 200 from the live `/api/parse-cv` endpoint with a structured profile and extraction audit.
- The production home page returned HTTP 200; the Vercel production deployment reached READY.
- The source repository contains version 1.3.3. The live profile editor and job-matching logic retain the existing section-level review, merge safeguards, structured skills evidence and job assessment inputs.

## Known configuration boundary

Text-readable PDFs and supported text documents use local/server-side extraction without an AI key. Scanned PDFs and image CVs need a valid GEMINI_API_KEY or GOOGLE_API_KEY in the Vercel project environment. No key is included in source or supplied for this release.

---

# LetsJob 1.3.1 | Release audit

## Baseline provenance and version identification

The source baseline used for this update is the exact saved archive `LetsJob-Minimal-Netlify-Release-v1.3.0.zip` (25 November 2026; SHA-256: `9d0fc3cd1c8f888494cbb3fc1a6f9616bf59849d4bb7ba2b46cfc2f911aea8ed`). The application source was taken from that archive, not reconstructed from an older release. The archive was independently extracted for comparison before editing. The v1.2.2 archive was used only as a reference for its more explicit Netlify build configuration and regression/QA assets; the application was not rolled back to v1.2.2.

The public site at `https://indexjob.netlify.app/` exposes the product label `LetsJob 1.0 — Career & Funding Opportunity Workspace`, not an internal package semver, source commit or Netlify deploy ID. The public response available during this work returned only a loading shell. Netlify's private deploy history and active build metadata were not accessible. Therefore this audit does **not** claim that the currently active production deployment is semver v1.3.0. It records v1.3.0 as the latest saved and verifiable source archive selected as the update baseline.

## Scope of this release

### Priority 1: CV and job extraction

- CV extraction now gathers repeated recognized sections rather than only the first matching block, preserves non-standard headings under an editable unclassified section, and retains up to 500,000 source-text characters for inspection and evidence matching.
- Added/expanded heading coverage for entrepreneurial leadership, founder work, professional/entrepreneurial experience, competency clusters, awards/achievements and additional common CV wording.
- Improved multi-line skills parsing so category-labelled competency clusters are retained, nested parenthetical tool groups are not split incorrectly, and named tools are separately recognized.
- Added grouping for education entries where institution, qualification and dates are adjacent, and improved work-entry grouping when employer metadata follows the date line.
- Retained achievement text split by visual pipe separators as separate entries; retained the full readable experience description and provenance.
- Expanded text-based CV file intake to PDF, DOCX, ODT, TXT, Markdown, RTF and HTML. Added JPG/PNG/WEBP image CV and scanned-PDF OCR via Gemini when the Functions runtime has `GEMINI_API_KEY` or `GOOGLE_API_KEY`.
- Job intake now accumulates repeated requirement, responsibility, preferred-skill and benefits sections; raised structured list limits; extended the skill vocabulary; and preserves a longer source description for inspection.
- Job-specific clarification and matching now consume the full stored requirements list rather than a small first-page subset. The job detail view no longer clips the description at 5,000 characters.
- The parser does not invent omitted facts. It keeps unknown/unreadable source content available for manual review, and inferred details should not be mistaken for employer-confirmed facts.

### Priority 2: opportunities and connections

- Opportunity parsing now accumulates repeated eligibility, benefit and application-instruction sections rather than overwriting later blocks.
- LinkedIn copied-profile parsing better associates an adjacent role line with its separately listed employer line.

No unrelated feature or visual redesign was included.

## Verification performed

| Check | Result |
|---|---|
| Logic regression suite | **132 passed, 0 failed** |
| TypeScript/TSX syntax check | **70 files, 0 syntax errors** |
| Build-contract check | **Passed** |
| Strict TypeScript check of core CV/job/assessment/opportunity/connection modules | **Passed** |
| Actual uploaded CV parsing smoke check | **Passed for inspected fields:** 7 work entries, 2 grouped education records, 7 achievements, Bengali/English proficiency, 8 named tools, no unclassified headings and no parser warnings |
| Job extraction stress case | **Passed:** 140 requirement items and 135 responsibility items retained |
| ZIP archive integrity | **Passed:** final archive checked with `unzip -t` |
| Full Next.js production build | **Not verified:** `next` is not installed in this environment (`sh: 1: next: not found`) |
| Full application typecheck | **Not verified:** Next.js and app dependencies are not installed in this environment |
| Netlify CLI build / live deploy | **Not performed:** no Netlify CLI, account token or private deploy access was available |
| Browser end-to-end test against a deployed preview | **Not performed** |

The deterministic parser tests and core-module typecheck do not prove 100% extraction accuracy on every real CV or employer site. The actual CV smoke check used the user-supplied text-readable PDF; it did not test OCR on a scan or image.

## Netlify configuration in this archive

The root `netlify.toml` specifies:

```toml
[build]
  base = "."
  command = "npm run build"
  publish = ".next"

[build.environment]
  NODE_VERSION = "22.16.0"
  NPM_VERSION = "10.9.2"
  NPM_FLAGS = "--include=dev --no-audit --no-fund"
  NODE_OPTIONS = "--max-old-space-size=4096"
  NEXT_TELEMETRY_DISABLED = "1"
```

`package.json` uses `next build`; `next.config.ts` keeps `typescript.ignoreBuildErrors: false`. The project root is the folder containing `package.json`, `netlify.toml`, `next.config.ts` and `app/`.

## Required deployment acceptance gate

1. Extract the ZIP into the root of the Git-connected Netlify site.
2. Confirm Netlify base directory is the project root and remove dashboard overrides that conflict with `netlify.toml`.
3. Install dependencies on a network-enabled build environment using the included `package.json` (Node 22.16.0, npm 10.9.2).
4. Run `npm run verify` and `npm run build`.
5. Set `GEMINI_API_KEY` or `GOOGLE_API_KEY` in the Netlify Functions runtime if image/scanned-PDF OCR or other Gemini features are required.
6. Deploy a preview and exercise CV upload/import, scanned-CV OCR, URL and pasted job intake, job detail, assessment and clarifications, opportunity import and analysis, LinkedIn connection import, schedule, backup/restore and downloads.
7. Promote only after the Netlify preview reports a successful production build and these user journeys work.

**Release decision:** source-level checks passed and the ZIP is intended for a Git-connected Netlify Next.js deployment. It is **not deployment-certified** in this environment because the full `next build`, Netlify build, and deployed browser journeys could not be run. No successful production deploy is claimed.
