// Source registry. Searches every enabled source in parallel; one failing source never breaks the rest.
import { makeFetchJson, SourceError } from './http.js';
import { library } from './library.js';
import { wikipedia } from './wikipedia.js';
import { inaturalist } from './inaturalist.js';
import { perenual } from './perenual.js';
import { commons } from './commons.js';

export const ALL_SOURCES = [library, perenual, inaturalist, wikipedia, commons];

export function createSources({ fetchImpl, env = process.env } = {}) {
  const ctx = { fetchJson: makeFetchJson(fetchImpl), env };
  const enabled = (kind) => ALL_SOURCES.filter((s) => s.kinds.includes(kind) && s.enabled(env));

  async function fanOut(kind, method, q) {
    const sources = enabled(kind);
    const settled = await Promise.allSettled(sources.map((s) => s[method](q, ctx)));
    const results = [];
    const errors = [];
    settled.forEach((r, i) => {
      if (r.status === 'fulfilled') results.push(...r.value);
      else errors.push({ source: sources[i].name, message: r.reason instanceof SourceError ? r.reason.message : 'failed' });
    });
    return { results, errors };
  }

  return {
    list: () =>
      ALL_SOURCES.map((s) => ({ id: s.id, name: s.name, kinds: s.kinds, enabled: s.enabled(env) })),
    searchCare: (q) => fanOut('care', 'searchCare', q),
    searchImages: (q) => fanOut('images', 'searchImages', q),
    async getCare(sourceId, id) {
      const s = ALL_SOURCES.find((x) => x.id === sourceId && x.kinds.includes('care'));
      if (!s) throw Object.assign(new Error('Unknown source'), { status: 400 });
      if (!s.enabled(env)) throw Object.assign(new Error(`${s.name} is not enabled (missing API key?)`), { status: 400 });
      try {
        const care = await s.getCare(id, ctx);
        if (!care) throw Object.assign(new Error('Not found in that source'), { status: 404 });
        return care;
      } catch (err) {
        if (err instanceof SourceError) throw Object.assign(new Error(`${s.name} ${err.message}`), { status: 502 });
        throw err;
      }
    },
  };
}
