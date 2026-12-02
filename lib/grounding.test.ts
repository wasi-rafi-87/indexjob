import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGroundingMetadata } from './grounding';

test('grounding metadata keeps unique HTTPS sources and uses safe host labels', () => {
  const result = normalizeGroundingMetadata({
    groundingChunks: [
      { web: { uri: 'https://www.example.com/story', title: 'Example report' } },
      { web: { uri: 'https://www.example.com/story', title: 'Duplicate' } },
      { web: { uri: 'javascript:alert(1)', title: 'Unsafe' } },
      { web: { uri: 'https://news.example.org/item' } }
    ]
  });
  assert.deepEqual(result.sources, [
    { uri: 'https://www.example.com/story', title: 'Example report' },
    { uri: 'https://news.example.org/item', title: 'news.example.org' }
  ]);
});

test('grounding metadata bounds search queries and Google Search suggestion markup', () => {
  const result = normalizeGroundingMetadata({
    webSearchQueries: ['  company leadership  ', '  company leadership  ', 'role interview', 12],
    searchEntryPoint: { renderedContent: '<div>Google Search</div>' }
  });
  assert.deepEqual(result.queries, ['company leadership', 'role interview']);
  assert.equal(result.searchSuggestionsHtml, '<div>Google Search</div>');
  assert.deepEqual(normalizeGroundingMetadata(null), { sources: [], queries: [] });
});
