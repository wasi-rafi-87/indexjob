'use strict';

const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const ignored = new Set(['node_modules', '.next', '.next-dev', '.git', 'out', 'coverage', '.netlify']);
const files = [];

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && (ignored.has(entry.name) || entry.name.startsWith('.'))) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute);
    else if (/\.(?:ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(absolute);
  }
}

walk(root);
let errorCount = 0;
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
      isolatedModules: true
    },
    fileName: file,
    reportDiagnostics: true
  });
  const errors = (result.diagnostics || []).filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error);
  if (!errors.length) continue;
  errorCount += errors.length;
  console.error(ts.formatDiagnosticsWithColorAndContext(errors, {
    getCurrentDirectory: () => root,
    getCanonicalFileName: name => name,
    getNewLine: () => '\n'
  }));
}

if (errorCount) {
  console.error(`Source syntax check failed: ${errorCount} error(s) across ${files.length} files.`);
  process.exit(1);
}
console.log(`Source syntax check passed: ${files.length} TypeScript/TSX files, 0 syntax errors.`);
