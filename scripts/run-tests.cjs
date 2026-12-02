const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

let ts;
try {
  ts = require('typescript');
} catch (error) {
  console.error('TypeScript is required to run the logic tests. Install project dependencies first.');
  process.exit(2);
}

const root = path.resolve(__dirname, '..');
const lib = path.join(root, 'lib');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'letsjob-tests-'));
const options = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.CommonJS,
  moduleResolution: ts.ModuleResolutionKind.Node10,
  esModuleInterop: true,
  strict: true
};

for (const entry of fs.readdirSync(lib, { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) continue;
  const sourcePath = path.join(lib, entry.name);
  const outputPath = path.join(out, entry.name.replace(/\.ts$/, '.js'));
  const source = fs.readFileSync(sourcePath, 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: options,
    fileName: sourcePath,
    reportDiagnostics: true
  });
  const errors = (result.diagnostics || []).filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (errors.length) {
    console.error(ts.formatDiagnosticsWithColorAndContext(errors, {
      getCurrentDirectory: () => root,
      getCanonicalFileName: (f) => f,
      getNewLine: () => '\n'
    }));
    process.exitCode = 1;
    continue;
  }
  fs.writeFileSync(outputPath, result.outputText);
}

if (process.exitCode) process.exit(process.exitCode);
const onlyFile = process.env.LETSJOB_TEST_FILE;
const namePattern = process.env.LETSJOB_TEST_NAME_PATTERN;
const testFiles = fs.readdirSync(lib)
  .filter((name) => name.endsWith('.test.ts'))
  .filter((name) => !onlyFile || name === onlyFile)
  .sort()
  .map((name) => path.join(out, name.replace(/\.ts$/, '.js')));
if (!testFiles.length) {
  console.error(`No test file matched LETSJOB_TEST_FILE="${onlyFile || ''}".`);
  process.exit(2);
}
const testArgs = ['--test', ...(namePattern ? ['--test-name-pattern', namePattern] : []), ...testFiles];
const run = spawnSync(process.execPath, testArgs, { stdio: 'inherit' });
fs.rmSync(out, { recursive: true, force: true });
process.exit(run.status ?? 1);
