// Wikipedia: plain-language description and lead image. Free, no key.
import { stripHtml, truncate } from './http.js';

const BASE = 'https://en.wikipedia.org';

export const wikipedia = {
  id: 'wikipedia',
  name: 'Wikipedia',
  kinds: ['care'],
  enabled: () => true,

  async searchCare(q, { fetchJson }) {
    const data = await fetchJson(`${BASE}/w/rest.php/v1/search/title?q=${encodeURIComponent(q)}&limit=5`);
    return (data.pages ?? []).map((p) => ({
      source: 'wikipedia',
      id: p.key,
      name: p.title,
      scientificName: null,
      summary: p.description ?? '',
      thumbnail: p.thumbnail?.url ? (p.thumbnail.url.startsWith('//') ? `https:${p.thumbnail.url}` : p.thumbnail.url) : null,
    }));
  },

  async getCare(id, { fetchJson }) {
    const s = await fetchJson(`${BASE}/api/rest_v1/page/summary/${encodeURIComponent(id)}`);
    const pageUrl = s.content_urls?.desktop?.page ?? `${BASE}/wiki/${encodeURIComponent(id)}`;
    const img = s.originalimage?.source ?? s.thumbnail?.source;
    return {
      source: 'Wikipedia',
      sourceUrl: pageUrl,
      id,
      name: s.title,
      scientificName: null,
      image: img
        ? {
            url: img,
            thumbUrl: s.thumbnail?.source ?? img,
            credit: 'Lead image of the Wikipedia article (see file page for author)',
            license: 'See Wikimedia Commons file page',
            licenseUrl: null,
            sourceUrl: pageUrl,
          }
        : null,
      fields: { description: truncate(stripHtml(s.extract)) },
      suggestedTasks: [],
    };
  },
};
