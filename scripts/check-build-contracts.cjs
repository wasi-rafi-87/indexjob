'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const fail = (message) => {
  console.error(`Build contract failed: ${message}`);
  process.exit(1);
};

const addJobModal = read('components/AddJobModal.tsx');
const parseCvRoute = read('app/api/parse-cv/route.ts');
const imageRoute = read('app/api/parse-job-image/route.ts');
const browserImageStore = read('lib/browser-image-store.ts');
const externalTypes = read('types/external.d.ts');
const packageJson = JSON.parse(read('package.json'));
const netlifyToml = read('netlify.toml');
const eslintConfig = read('eslint.config.mjs');
const uploadLimits = read('lib/upload-limits.ts');
const opportunityRoute = read('app/api/parse-opportunity/route.ts');
const opportunityView = read('components/OpportunitiesView.tsx');
const workspacePage = read('app/page.tsx');
const profileSkillsStudio = read('components/ProfileSkillsStudio.tsx');
const assessmentEngine = read('lib/assessment-engine.ts');
const skillTypes = read('lib/types.ts');
const globalStyles = read('app/globals.css');
const ambientField = read('components/GlacialAmbientField.tsx');
const jobCard = read('components/JobCard.tsx');
const profileVault = read('components/ProfileVaultView.tsx');
const networkView = read('components/LinkedInNetworkView.tsx');
const artifactRoute = read('app/api/generate-artifact/route.ts');
const optionalNodeVersionFiles = ['.nvmrc', '.node-version']
  .filter((file) => fs.existsSync(path.join(root, file)))
  .map((file) => ({ file, version: read(file).trim() }));

// Prevent the known React MouseEvent -> URL string handler regression.
if (/onClick\s*=\s*\{\s*handleFetchUrl\s*\}/.test(addJobModal)) {
  fail('handleFetchUrl must not be passed directly to a React onClick handler.');
}
if (!/onClick\s*=\s*\{\s*\(\)\s*=>\s*\{\s*void\s+handleFetchUrl\(\s*jobUrl\s*\)\s*;?\s*\}\s*\}/.test(addJobModal)) {
  fail('The Fetch & Parse button must call handleFetchUrl(jobUrl) from a zero-argument callback.');
}

// Keep the local pdf-parse v1 declaration aligned with the documented
// runtime shape so Next's strict type check recognizes optional page metadata.
if (!/numpages\?\s*:\s*number/.test(externalTypes)) {
  fail('types/external.d.ts must declare optional numeric pdf-parse numpages metadata.');
}
if (!/const pageCount\s*=\s*result\.numpages/.test(parseCvRoute)) {
  fail('The CV PDF route must read the typed optional result.numpages property.');
}
if (/Reflect\.get\(result,\s*['\"]numpages['\"]\)/.test(parseCvRoute)) {
  fail('The CV PDF route should use the explicit local pdf-parse result type, not reflective metadata access.');
}

// The Netlify environment variable and package engines are authoritative.
// .nvmrc and .node-version are optional hints: source integrations may omit dotfiles.
const configuredNode = netlifyToml.match(/NODE_VERSION\s*=\s*["']([^"']+)["']/)?.[1];
const engineRange = packageJson.engines?.node || '';
if (!configuredNode || !/^22(?:\.|$)/.test(configuredNode)) {
  fail('netlify.toml must pin NODE_VERSION to the supported Node 22 runtime.');
}
if (!engineRange.includes('22')) fail('package.json must declare the supported Node 22 runtime.');
for (const hint of optionalNodeVersionFiles) {
  if (hint.version && hint.version !== configuredNode) {
    fail(`${hint.file} (${hint.version}) conflicts with netlify.toml NODE_VERSION (${configuredNode}).`);
  }
}
if (packageJson.scripts?.typecheck !== 'next typegen && tsc --noEmit') {
  fail('The typecheck script must generate Next route types and run the full TypeScript compiler.');
}
if (packageJson.scripts?.prebuild) {
  fail('Netlify production builds must not execute a custom prebuild lifecycle; use the standard Next.js build pipeline.');
}
if (packageJson.scripts?.build !== 'next build') {
  fail('The production build command must be the standard next build command.');
}
if (!packageJson.scripts?.verify?.includes('npm run typecheck') || !packageJson.scripts.verify.includes('npm run test')) {
  fail('The standalone verify script must retain logic tests and the full TypeScript check outside the deployment build path.');
}
if (!/^\s*command\s*=\s*[\"']npm run verify && npm run build[\"']/m.test(netlifyToml)) {
  fail('Netlify must run the complete verify suite before the standard Next.js production build.');
}
if (!/^\s*publish\s*=\s*[\"']\.next[\"']/m.test(netlifyToml)) {
  fail('Netlify must publish the Next.js build output directory (.next) for its maintained framework adapter.');
}
if (!/NPM_VERSION\s*=\s*[\"']10\.9\.2[\"']/.test(netlifyToml)) {
  fail('Netlify npm version must match the declared npm@10.9.2 toolchain.');
}
if (!/FlatCompat/.test(eslintConfig) || /import\s+next\s+from\s+[\"']eslint-config-next[\"']/.test(eslintConfig)) {
  fail('Next.js 15 ESLint must use the legacy-config FlatCompat bridge, not the Next 16 flat-config package shape.');
}
if (!netlifyToml.includes('--include=dev')) {
  fail('Netlify NPM_FLAGS must include devDependencies because Next.js production type validation and Tailwind CSS compilation require build tooling.');
}
if (packageJson.packageManager !== 'npm@10.9.2') {
  fail('packageManager must match the npm 10.9.2 toolchain bundled with Node 22.16.0.');
}
// The upload-size constant is shared across the CV UI, browser archive and API.
// Keep the direct UI binding explicit: syntax-only transpilation cannot catch
// an unbound identifier that the Next.js production compiler rejects.
if (!/import\s*{[^}]*\bCV_UPLOAD_MAX_BYTES\b[^}]*}\s*from\s*['"]@\/lib\/upload-limits['"]/.test(profileVault)) {
  fail('ProfileVaultView must import CV_UPLOAD_MAX_BYTES from @/lib/upload-limits.');
}
if (!/export const CV_UPLOAD_MAX_BYTES\s*=\s*NETLIFY_BINARY_UPLOAD_MAX_BYTES/.test(uploadLimits)) {
  fail('lib/upload-limits.ts must export CV_UPLOAD_MAX_BYTES from the shared Netlify upload limit.');
}

if (!/export const NETLIFY_BINARY_UPLOAD_MAX_BYTES = 4 \* 1024 \* 1024/.test(uploadLimits)
  || !/CV_UPLOAD_MAX_BYTES/.test(parseCvRoute)
  || !/CV_UPLOAD_MAX_BYTES/.test(profileVault)
  || !/CV_UPLOAD_MAX_BYTES/.test(browserImageStore)
  || !/OPPORTUNITY_UPLOAD_MAX_BYTES/.test(opportunityRoute)
  || !/OPPORTUNITY_UPLOAD_MAX_BYTES/.test(opportunityView)
  || !/JOB_IMAGE_UPLOAD_MAX_BYTES/.test(imageRoute)
  || !/JOB_IMAGE_UPLOAD_MAX_BYTES/.test(browserImageStore)) {
  fail('CV and opportunity file upload limits must share the 4 MiB Netlify-safe contract between UI and API routes.');
}
// Keep high-frequency job and opportunity interactions incremental.
if (!/function useDebouncedLocalStorage<[\s\S]*?requestIdleCallback\?\.\(persist,\s*\{\s*timeout:\s*2000\s*\}\)[\s\S]*?window\.setTimeout\(persist,\s*STORAGE_WRITE_DELAY_MS\)[\s\S]*?addEventListener\(['"]pagehide['"],\s*persist\)/.test(workspacePage)) {
  fail('Workspace persistence must debounce collection writes and flush the latest value on page exit.');
}
for (const collection of ['jobs', 'connections', 'profile', 'opportunities']) {
  if (!new RegExp(`useDebouncedLocalStorage\\(STORAGE_KEYS\\.${collection},`).test(workspacePage)) {
    fail(`Workspace must persist the ${collection} collection independently.`);
  }
}
if (/localStorage\.setItem\(STORAGE_KEYS\.(?:jobs|connections|profile|opportunities),\s*JSON\.stringify/.test(workspacePage)) {
  fail('Workspace must not synchronously write all large collections from a shared state-change effect.');
}
if (!/connectionMatchCacheRef\s*=\s*useRef\(new WeakMap<Job/.test(workspacePage)
  || !/jobAssessmentCacheRef\s*=\s*useRef\(new WeakMap<Job/.test(workspacePage)) {
  fail('Job contact matches and job assessments must be cached by stable record reference.');
}
if (!/draggedJobIdRef\s*=\s*useRef<string \| null>\(null\)/.test(workspacePage)
  || /setDraggedJobId/.test(workspacePage)
  || /useState<string \| null>\(null\);\s*\n\s*const \[activeOverStage/.test(workspacePage)) {
  fail('The dragged job identifier must be held in a ref so drag-start does not rerender the entire workspace.');
}
if (/assessOpportunity|OpportunityAssessment|\.score|\.confidence|ranked/.test(opportunityView)
  || !/onDrop/.test(opportunityView)
  || !/application\/x-opportunity-id/.test(opportunityView)
  || !/React\.memo\(function OpportunityCard/.test(opportunityView)) {
  fail('Opportunity intake must stay unscored, memoized, and support external URL/file drops plus internal stage movement.');
}
if (!/React\.memo\(JobCard\)/.test(jobCard)
  || !/React\.memo\(function OpportunitiesView/.test(opportunityView)
  || !/React\.memo\(function OpportunityCard/.test(opportunityView)) {
  fail('Unchanged job and opportunity cards, and the Opportunities view, must be memoized.');
}

// Defer secondary workspaces until they are opened, keeping the first canvas chunk lean.
for (const component of ['JobDetailModal', 'ScheduleView', 'LinkedInNetworkView', 'ProfileVaultView', 'ArtifactsView', 'OpportunitiesView']) {
  if (!new RegExp(`const ${component} = dynamic\\(\\(\\) => import\\(`).test(workspacePage)) {
    fail(`${component} must be loaded on demand instead of bundled into the initial canvas.`);
  }
}

// Job cards and contact cards must share exactly the same employer identity logic.
if (!/export function companiesMatch/.test(assessmentEngine)
  || !/export function findJobsForConnection/.test(assessmentEngine)
  || !/findJobsForConnection\(\w+,\s*jobs\)/.test(networkView)) {
  fail('Network-to-job links must use the shared employer matcher in both directions.');
}

// The document generator must receive structured CV evidence, not only legacy free text.
for (const field of ['workHistory', 'skillRecords', 'achievements', 'certifications', 'training', 'languageProficiency', 'cvAdditionalSections']) {
  if (!artifactRoute.includes(field)) fail(`CV and cover-letter generation must consume structured ${field} evidence.`);
}
if (!/Never invent companies, achievements, metrics, dates/.test(artifactRoute)) {
  fail('Career document generation must retain the no-fabricated-evidence instruction.');
}

// Keep Analysis limited to five lightweight, memoized decision views.
const analysisDashboard = read('components/ImpactDashboard.tsx');
for (const section of ['01 · Portfolio ranking', '02 · Score anatomy', '03 · Decision matrix', '04 · Application pipeline', '05 · Network leverage']) {
  if (!analysisDashboard.includes(section)) fail(`Analysis is missing its required decision view: ${section}`);
}
if (!/React\.memo\(ImpactDashboard\)/.test(analysisDashboard)) {
  fail('Analysis must be memoized to avoid rerendering its visual models on unrelated updates.');
}
if (/from\s+['"](?:recharts|chart\.js|echarts|d3)['"]/.test(analysisDashboard)) {
  fail('Analysis should use lightweight native visuals rather than adding a charting dependency.');
}
if (!/export interface JobApplicationPathway/.test(read('lib/types.ts'))
  || !/buildJobApplicationPathway/.test(assessmentEngine)
  || !/applicationPathway/.test(assessmentEngine)
  || !/function assessJobEligibility/.test(assessmentEngine)
  || !/assessmentDecision:\s*'Yes' \| 'No'/.test(read('lib/types.ts'))
  || !/function normalizeAssessmentWeights/.test(assessmentEngine)
  || /id:\s*'achievements'/.test(assessmentEngine)
  || /id:\s*'workEligibility'/.test(assessmentEngine)) {
  fail('Each job must retain an evidence pathway, a separate YES/NO eligibility gate and exactly eight non-achievement scoring factors with persisted Likert weights.');
}
const eligibilityGateIndex = assessmentEngine.indexOf("const eligibility = assessJobEligibility(job, profile);");
const eligibilityNoIndex = assessmentEngine.indexOf("if (eligibility.assessmentDecision === 'No')", eligibilityGateIndex);
const capabilityScoreIndex = assessmentEngine.indexOf("const skillFit = calculateSkillFit(job, profile);", eligibilityGateIndex);
if (eligibilityGateIndex < 0 || eligibilityNoIndex < eligibilityGateIndex || capabilityScoreIndex < eligibilityNoIndex) {
  fail('Work & Eligibility must gate the capability engine before any skill matching or role-fit scoring occurs.');
}
if (!/normalizeAssessmentWeights\(profile\.assessmentWeights\)/.test(assessmentEngine)
  || !/weight:\s*weights\[row\.id\]/.test(assessmentEngine)) {
  fail('The exact saved 1–5 Likert weight must be the score multiplier for every assessed job.');
}
if (!/assessmentProfileKey/.test(workspacePage)
  || !/jobClarificationKeys/.test(workspacePage)
  || !/jobClarificationKey/.test(workspacePage)) {
  fail('Job-specific clarification changes must not invalidate every unrelated job assessment.');
}

// The skill editor offers only the three user-selected capability levels.
for (const level of ["Efficient", "Learning", "Basic"]) {
  if (!profileSkillsStudio.includes(level)) fail(`Selected skills must expose the ${level} proficiency toggle.`);
  if (!skillTypes.includes(level)) fail(`ProfileSkillRecord must support ${level}.`);
}
for (const removedControl of ["Evidence basis", "Profile priority", "Years used", "Last used", "Prefer using this skill"]) {
  if (profileSkillsStudio.includes(removedControl)) fail(`The selected-skill editor must not expose ${removedControl}.`);
}
if (!assessmentEngine.includes('const totalWeight = results.reduce')
  || !assessmentEngine.includes('const specialistGap = specialistSoftwareEvidence(job, profile)')
  || !assessmentEngine.includes('const directlyMatchedRequiredSkills = requiredSkillRows.filter')
  || !assessmentEngine.includes('No role-matched software-development skill')
  || !assessmentEngine.includes('Missing factors stay N/R. We do not pull an incomplete assessment toward a neutral 5/10.')) {
  fail('Job scoring must count unsupported required capabilities and apply specialist software-development safeguards without a neutral-score prior.');
}

// The job landing page must separate attention, evidence comparison and execution.
for (const mode of ["id: 'focus'", "id: 'compare'", "id: 'pipeline'"]) {
  if (!workspacePage.includes(mode)) fail(`Job workspace is missing its required view: ${mode}.`);
}
if (!/role="group"[\s\S]*?aria-label="Job workspace views"/.test(workspacePage)
  || !/setJobView\(e\.key === '1'/.test(workspacePage)
  || !/STORAGE_KEYS\.jobView/.test(workspacePage)
  || !/'Insufficient evidence': 5/.test(workspacePage)
  || !/'High practical friction': 6/.test(workspacePage)
  || !/label: 'Needs validation'[\s\S]*?Validate before prioritizing[\s\S]*?Insufficient evidence/.test(workspacePage)
  || !/filteredJobs\.filter\(job => job\.stage === 'shortlist'\)/.test(workspacePage)
  || !/const comparedJobs = useMemo\([\s\S]*?\[\.\.\.filteredJobs\]/.test(workspacePage)
  || !/CLICK A TITLE TO OPEN ITS ANALYSIS/.test(workspacePage)
  || !/function getJobNextMove/.test(workspacePage)
  || !/Application follow-up/.test(workspacePage)
  || !/Interview preparation/.test(workspacePage)
  || !/Offer review/.test(workspacePage)
  || !/FIT ≠ HIRING PROBABILITY/.test(workspacePage)) {
  fail('Job views must retain accessible switching, blocker-aware ranking, shortlist-only focus, all-stage comparison, stage-aware next moves and clear score interpretation.');
}
if (!/--background:#000000/.test(globalStyles)
  || !/if \(darkMode\)\s*\{[\s\S]*?return;/.test(ambientField)
  || !/themeObserver\.observe/.test(ambientField)) {
  fail('Dark mode must preserve a pure black canvas while pausing and resuming the ambient layer safely.');
}

if (!fs.existsSync(path.join(root, 'scripts/check-source-syntax.cjs'))) fail('The standalone source-syntax checker is missing from the QA workflow.');

console.log(`Build contracts passed: fetch click handler, Netlify Node ${configuredNode}, npm 10.9.2, package Node engine, ${optionalNodeVersionFiles.length} optional Node version hint(s), standard Next.js production build, documented .next output, Next 15 ESLint compatibility, independent QA verification, Netlify-safe upload limits, three accessible job decision views, pure-black dark canvas and incremental UI performance safeguards are aligned.`);
