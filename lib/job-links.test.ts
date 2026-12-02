import test from 'node:test';
import assert from 'node:assert/strict';
import { extractApplicationUrlFromHtml, extractCompanyUrlFromOrganization, normalizeExternalUrl, resolveJobApplicationUrl } from './job-links';

test('normalizes ordinary web URLs and rejects unsafe schemes or credentials', () => {
  assert.equal(normalizeExternalUrl('example.com/careers'), 'https://example.com/careers');
  assert.equal(normalizeExternalUrl('http://example.com/apply'), 'http://example.com/apply');
  assert.equal(normalizeExternalUrl('javascript:alert(1)'), undefined);
  assert.equal(normalizeExternalUrl('data:text/html,hello'), undefined);
  assert.equal(normalizeExternalUrl('https://user:pass@example.com'), undefined);
  assert.equal(normalizeExternalUrl('not a url'), undefined);
});

test('uses a direct application URL first and original posting as a fallback', () => {
  assert.equal(resolveJobApplicationUrl({ applyUrl: 'https://apply.example.com/form', sourceUrl: 'https://jobs.example.com/role' }), 'https://apply.example.com/form');
  assert.equal(resolveJobApplicationUrl({ applyUrl: undefined, sourceUrl: 'https://jobs.example.com/role' }), 'https://jobs.example.com/role');
  assert.equal(resolveJobApplicationUrl({ applyUrl: 'javascript:alert(1)', sourceUrl: undefined }), undefined);
});

test('extracts a labelled application CTA and resolves relative paths safely', () => {
  const html = '<a class="button" href="/apply/role-42">Apply now</a><a href="javascript:alert(1)">Apply</a>';
  assert.equal(extractApplicationUrlFromHtml(html, 'https://careers.example.com/jobs/42'), 'https://careers.example.com/apply/role-42');
  assert.equal(extractApplicationUrlFromHtml('<a href="/privacy">Privacy</a>', 'https://careers.example.com/jobs/42'), undefined);
  assert.equal(extractApplicationUrlFromHtml('<a href="/apply?source=careers&amp;team=finance">Apply for this role</a>', 'https://careers.example.com/jobs/42'), 'https://careers.example.com/apply?source=careers&team=finance');
  assert.equal(extractApplicationUrlFromHtml('<a href="/apply">Apply</a>', 'javascript:alert(1)'), undefined);
});

test('extracts only declared company organization destinations', () => {
  assert.equal(extractCompanyUrlFromOrganization({ name: 'Example', url: 'https://example.com' }), 'https://example.com/');
  assert.equal(extractCompanyUrlFromOrganization({ name: 'Example', sameAs: ['javascript:alert(1)', 'https://www.linkedin.com/company/example'] }), 'https://www.linkedin.com/company/example');
  assert.equal(extractCompanyUrlFromOrganization({ name: 'Example' }), undefined);
});
