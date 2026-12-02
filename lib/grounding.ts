export interface GroundingSource {
  uri: string;
  title: string;
}

export interface NormalizedGrounding {
  sources: GroundingSource[];
  queries: string[];
  searchSuggestionsHtml?: string;
}

const text = (value: unknown, maximum: number) => typeof value === 'string' ? value.trim().slice(0, maximum) : '';

/** Normalize provider grounding metadata before it is persisted or rendered in the client. */
export function normalizeGroundingMetadata(raw: unknown): NormalizedGrounding {
  if (!raw || typeof raw !== 'object') return { sources: [], queries: [] };
  const metadata = raw as {
    groundingChunks?: Array<{ web?: { uri?: unknown; title?: unknown } }>;
    webSearchQueries?: unknown[];
    searchEntryPoint?: { renderedContent?: unknown };
  };
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of metadata.groundingChunks || []) {
    const uri = text(chunk?.web?.uri, 2000);
    if (!uri || !/^https:\/\//i.test(uri) || seen.has(uri)) continue;
    let hostname = 'Source';
    try { hostname = new URL(uri).hostname; } catch { continue; }
    const title = text(chunk?.web?.title, 120) || hostname;
    seen.add(uri);
    sources.push({ uri, title });
    if (sources.length >= 8) break;
  }
  const queries = (metadata.webSearchQueries || [])
    .map(query => text(query, 220))
    .filter(Boolean)
    .filter((query, index, list) => list.indexOf(query) === index)
    .slice(0, 6);
  const searchSuggestionsHtml = text(metadata.searchEntryPoint?.renderedContent, 18000) || undefined;
  return { sources, queries, searchSuggestionsHtml };
}
