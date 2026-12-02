## 1.4.0 — Horizontal job pipeline, document intake and holistic fit

- Replaced the four narrow vertical job columns with four full-width status lanes. Jobs inside Shortlist, Applied, Interview and Offer now sit side-by-side in horizontally scrollable, keyboard-focusable rails.
- Added dropped-document extraction for PDF, DOCX, ODT, TXT, Markdown, RTF and HTML. Scanned PDFs use Gemini OCR only when a valid key is configured; otherwise import fails clearly rather than creating an unreadable job.
- Hardened URL drops: a failed fetch no longer silently inserts an empty placeholder job. Pasted job content remains available as a fallback.
- Expanded skill, responsibility, achievement and industry assessment to include volunteering, training, awards, publications and additional CV sections as lower-weight transferable evidence. These records do not increase paid-work experience years and still trigger job-specific confirmation when professional evidence is missing.
- Expanded Career & Compensation Alignment to compare explicit profile preferences for role family, employment type, work arrangement, location, company stage, team environment, travel, management scope, work pace and shifts. Posting details that are not stated remain unknown rather than being treated as a conflict.
- Added regression tests for transferable experience handling and explicit work-life preference alignment. The ten-factor explainable score, eligibility safeguards, provenance labels and evidence-confidence calibration remain in place.

## 1.3.3 — CV upload and profile-curation reliability hotfix

- Fixed the desktop CV picker: copy the selected files before clearing the input, so the live FileList is not emptied before extraction starts.
- Added an automated regression test for the file-input reset order.
- Added visible, accessible upload success and error status feedback; users can see extraction progress, review the parsed draft and continue into profile curation.
- Corrected OCR setup guidance for the Vercel deployment. Text-readable PDFs, DOCX, ODT, TXT and supported text formats continue to extract without an OCR key; scanned/image CV OCR requires a configured Gemini key.
- Preserved the existing profile merge rules, evidence distinctions, work-history editor, skills/proficiency records, job preferences, eligibility fields, local source archive and job-fit assessment inputs.

## 1.3.2 — Job and opportunity interaction performance hotfix

- Cached job assessments by unchanged job record, profile reference and matching-contact count. Deleting, adding or moving one job now recalculates only the record whose inputs changed.
- Cached opportunity assessments by unchanged opportunity record, profile reference and local calendar day. Editing, deleting or moving one opportunity now recalculates only the changed record while preserving deadline-sensitive scoring.
- Memoized job cards, opportunity cards and the Opportunities view, with stable event callbacks, so unrelated workspace state changes do not redraw every card.
- Kept the actively dragged job ID in a ref instead of React state, so drag-start / drag-end tracking no longer triggers a whole-workspace render.
- Replaced the single synchronous four-collection local-storage effect with separate debounced saves. Only a collection whose state changed is serialized and written; the latest pending value is flushed on page exit.
- Kept all existing storage keys and JSON payloads, scoring logic, features, import behavior and UI styling unchanged.
- Verification: 132 logic tests passed; 70 TypeScript/TSX files passed syntax checks; the release-contract and incremental-performance checks passed. A dependency-backed Next.js build and live Netlify deployment still require the deployment environment.

## 1.3.1 — Full-source CV and job extraction improvement

- Used the exact latest saved v1.3.0 source archive as the application baseline; retained its application architecture and the hardened Netlify configuration / QA checks.
- Improved CV parsing for repeated sections, custom headings, founder and entrepreneurial experience, grouped education records, achievement separators, competency clusters, named tools and language proficiency; expanded the raw-source review window to 500,000 characters.
- Added ODT and image CV intake; scanned PDFs and image CVs can use Gemini OCR when a Functions API key is configured.
- Expanded job extraction to collect repeated requirement, responsibility, preferred-skill and benefits sections, retain more structured items and preserve longer job descriptions.
- Updated matching and job-specific clarification to consume the complete stored requirement lists.
- Added modest reliability improvements to repeated opportunity sections and copied LinkedIn profiles with adjacent role/employer lines.
- Added regression coverage for repeated sections, >100 job requirements, actual CV structure and related parser edge cases.
- Verification: 132 logic tests passed; 70 TS/TSX files passed syntax checks; build contracts and strict core-module TypeScript checks passed. Full Next.js build / live Netlify deployment remain unverified in this environment.

# Changelog

## 1.2.2 - Netlify configuration alignment and Next 15 lint compatibility

- Aligned `netlify.toml` with Netlify's documented Next.js settings: `npm run build` and `.next` as the build output consumed by the automatically managed OpenNext adapter.
- Pinned npm to `10.9.2` alongside Node `22.16.0`, matching the package manager metadata and build image.
- Corrected the ESLint 9 flat-config bridge for Next.js 15.5.29 by using `@eslint/eslintrc` FlatCompat; Next 15's `eslint-config-next` still exports legacy ESLintRC configuration.
- Removed four unused direct dependencies to reduce unnecessary install surface without changing app imports.
- Kept the production build command as `next build` and retained strict Next.js TypeScript validation (`ignoreBuildErrors: false`).
- Full dependency-backed Next.js and Netlify builds remain unverified in this workspace because registry DNS is blocked; this is recorded in RELEASE-AUDIT.md.

## 1.2.1 - Netlify build-path simplification

- Removed the custom `prebuild` lifecycle from the Netlify production build. The production build now executes the standard `next build` command, retaining Next.js compilation and strict built-in TypeScript validation (`ignoreBuildErrors: false`).
- Preserved automated logic tests, syntax checks, build-contract checks, route type generation, and strict TypeScript validation in the separate `npm run verify` command.
- This removes a redundant custom prebuild chain as a potential source of Netlify exit-code failures while keeping diagnostics available for development and release QA.
- Updated the build-contract checker and deployment documentation to enforce this separation.


## 1.2.0 - Netlify release hardening

- Added a strict pre-build type gate using `next typegen` followed by `tsc --noEmit`, so complete application type errors are caught before the production bundling phase.
- Ensured Netlify's npm installation explicitly includes devDependencies required by the pre-build checks.
- Standardized CV, opportunity-document and job-image serverless uploads at 4 MiB to stay within Netlify's effective binary request payload ceiling.
- Added shared upload-limit constants and regression tests to prevent front-end/server request-size drift.
- Consolidated repeated one-off release notes into one release audit.

## 1.1.3 — Direct pdf-parse type-contract correction

- Corrected the root type declaration in `types/external.d.ts`: the `pdf-parse` v1 result now includes optional numeric `numpages` metadata alongside extracted text.
- Updated the CV parsing route to read the now-typed `result.numpages` property and validate the value before recording it.
- Replaced the previous reflective workaround with an explicit module contract, without casts or disabling strict build checks.
- Added regression checks for both the module declaration and the route's typed property access.
- Re-ran 122 logic tests, the 68-file TypeScript/TSX syntax check, build contracts, and a strict isolated TypeScript check of all API routes and shared library modules.
- A full Next.js build / Netlify deploy remains unverified because npm registry DNS is unavailable in this execution environment.

## 1.1.2 — PDF page-count TypeScript build fix

- Fixed the Netlify production type-check failure in `app/api/parse-cv/route.ts`: the `pdf-parse` declaration exposes `text` but does not declare the runtime `numpages` property.
- Read optional PDF page-count metadata with `Reflect.get` and validate it as an unknown value before accepting a finite number. PDF text remains strongly typed; TypeScript strictness and `ignoreBuildErrors: false` are unchanged.
- Added a build-contract regression guard to prevent direct `result.numpages` access from returning.
- Re-ran the complete source QA suite: 122 tests passed, 68 TS/TSX files passed syntax checks, build contracts passed, and strict core-module TypeScript checks passed.
- The environment could not resolve `registry.npmjs.org`, so a dependency-backed `next build` and Netlify deployment could not be run here. This release fixes the exact type error in the supplied build log; it does not claim a successful full deployment.

## 1.1.1 — Netlify missing-dotfile build fix

- Fixed the reported `ENOENT: open '/opt/build/repo/.node-version'` failure. The pre-build contract checker no longer requires hidden Node version files to exist.
- `netlify.toml` (`NODE_VERSION = "22.16.0"`) and `package.json` (`engines.node = ">=22 <23"`) are now the authoritative runtime pins. `.nvmrc` and `.node-version` remain optional consistency hints when present.
- Added a regression check that the build-contract script passes when both hidden Node version files are absent, matching a source deployment that omits dotfiles.
- No application behaviour or job-scoring logic changed in this hotfix.

## 1.1.0 — Multi-source job intake and extraction audit

- Added public ATS adapters for Greenhouse, Lever (US/EU), Ashby, SmartRecruiters, Workable, Recruitee and Workday, with source-specific matching and structured field normalization.
- Added Greenhouse board metadata lookup to verify employer naming where publicly available; unresolved ATS tenant labels are marked inferred rather than presented as confirmed company branding.
- Expanded generic job-page extraction across nested schema.org JobPosting JSON-LD, Open Graph/Twitter metadata, page titles, readable HTML and application anchors.
- Added 25-field extraction audit with Found, Inferred, Not Mentioned, Needs Review and Unable to Verify states.
- Added structured posting-date and applicant-count extraction, exposed for editing, and preserved Workable widget publication metadata.
- Added project-wide TS/TSX syntax checking to the prebuild gate.
- Prevented sign-in, access-denied and common anti-bot pages from being treated as readable job postings.
- Expanded image reading prompt and mapping for team, salary period, equity, experience, education, skills, benefits, visa, links and deadlines.
- Added editable structured job criteria, responsibilities, benefits, equity and deadline inputs to the Add Job flow.
- Corrected Not Mentioned/Needs Review classification for deadline, equity, skills and benefits sections.
- Removed the explicit static `.next` publish override so Netlify can apply its maintained Next.js/OpenNext framework adapter automatically.
- Expanded the automated logic suite to 122 passing tests.

## 1.0.9 — CV/profile completeness and scoring integrity

- Added a testable CV-import grouping layer so the preview's section toggles map directly to typed profile fields.
- Fixed Languages import to include both the normalized language list and language proficiency, CEFR and evidence fields.
- Kept standard CV sections in their dedicated fields instead of duplicating awards/publications/volunteering/training/interests under unclassified content.
- Preserved unknown CV headings as editable, unclassified sections.
- Added tests for each typed group, selective import and language proficiency import.
- Added a final CV pipeline acceptance plan and clarified OCR, extraction accuracy and production build boundaries.
- Expanded source QA suite to 97 passing tests.

## 1.0.8 — Ten-factor assessment upgrade

- Replaced vague percentage matching with ten whole-number 1–10 assessment factors.
- Added configurable factor weights, evidence provenance, eligibility separation and per-job requirement clarification.
- Expanded CV extraction and profile editing.
