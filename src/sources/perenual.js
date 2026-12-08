// Perenual plant-care data (watering, sunlight, hardiness, pruning, toxicity, care guides).
// Enabled only when PERENUAL_API_KEY is set – get a free key at https://perenual.com/docs/api
// Endpoints/fields per Perenual's public docs; override base URLs with PERENUAL_BASE_URL if they change.
import { stripHtml, truncate } from './http.js';

const DEFAULT_BASE = 'https://perenual.com/api/v2';
const CARE_GUIDE_URL = 'https://perenual.com/api/species-care-guide-list';

const list = (v) => (Array.isArray(v) ? v.filter(Boolean).join(', ') : v ?? '');
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** Turn "7-10" + "days" into a single suggested interval (lower bound, a cautious choice). */
export function benchmarkToDays(bench) {
  if (!bench?.value) return null;
  const nums = String(bench.value).match(/\d+(\.\d+)?/g)?.map(Number);
  if (!nums?.length) return null;
  const n = Math.round(Math.min(...nums));
  const unit = String(bench.unit ?? 'days').toLowerCase();
  const days = unit.startsWith('week') ? n * 7 : n;
  return days > 0 && days <= 60 ? days : null;
}

const WATERING_DAYS = { frequent: 3, average: 7, minimum: 14, none: null };
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export const perenual = {
  id: 'perenual',
  name: 'Perenual',
  kinds: ['care'],
  enabled: (env) => Boolean(env.PERENUAL_API_KEY),

  async searchCare(q, { fetchJson, env }) {
    const base = env.PERENUAL_BASE_URL || DEFAULT_BASE;
    const data = await fetchJson(`${base}/species-list?key=${encodeURIComponent(env.PERENUAL_API_KEY)}&q=${encodeURIComponent(q)}`);
    return (data.data ?? []).slice(0, 5).map((p) => ({
      source: 'perenual',
      id: String(p.id),
      name: cap(p.common_name ?? ''),
      scientificName: list(p.scientific_name),
      summary: [p.cycle, p.watering && `watering: ${p.watering}`].filter(Boolean).join(' · '),
      thumbnail: p.default_image?.thumbnail ?? null,
    }));
  },

  async getCare(id, { fetchJson, env }) {
    const base = env.PERENUAL_BASE_URL || DEFAULT_BASE;
    const key = encodeURIComponent(env.PERENUAL_API_KEY);
    const p = await fetchJson(`${base}/species/details/${encodeURIComponent(id)}?key=${key}`);
    let guide = {};
    try {
      const g = await fetchJson(`${env.PERENUAL_CARE_GUIDE_URL || CARE_GUIDE_URL}?key=${key}&species_id=${encodeURIComponent(id)}`);
      for (const s of g.data?.[0]?.section ?? []) guide[s.type] = s.description;
    } catch {
      guide = {}; // care guides are optional extra detail
    }

    const benchDays = benchmarkToDays(p.watering_general_benchmark);
    const waterDays = benchDays ?? WATERING_DAYS[String(p.watering ?? '').toLowerCase()] ?? null;
    const pruneMonths = (p.pruning_month ?? []).map((m) => MONTHS.indexOf(String(m).toLowerCase()) + 1).filter((m) => m > 0);
    const hz = p.hardiness;
    const dims = Array.isArray(p.dimensions) ? p.dimensions[0] : p.dimensions;
    const poison = [];
    if (p.poisonous_to_humans != null) poison.push(`People: ${p.poisonous_to_humans ? 'poisonous' : 'not listed as poisonous'}`);
    if (p.poisonous_to_pets != null) poison.push(`Pets: ${p.poisonous_to_pets ? 'poisonous' : 'not listed as poisonous'}`);

    const suggestedTasks = [];
    if (waterDays) suggestedTasks.push({ type: 'water', intervalDays: waterDays, winterIntervalDays: Math.min(waterDays * 2, 60) });
    if (pruneMonths.length) suggestedTasks.push({ type: 'prune', month: pruneMonths[0], intervalDays: 365, title: 'Prune' });

    const image = p.default_image?.regular_url || p.default_image?.original_url;
    return {
      source: 'Perenual',
      sourceUrl: `https://perenual.com/plant-species-database-search-finder/species/${encodeURIComponent(id)}`,
      id: String(id),
      name: cap(p.common_name ?? ''),
      scientificName: list(p.scientific_name),
      image: image && p.default_image?.license_name
        ? {
            url: image,
            thumbUrl: p.default_image.thumbnail ?? image,
            credit: 'Perenual image',
            license: p.default_image.license_name,
            licenseUrl: p.default_image.license_url ?? null,
            sourceUrl: `https://perenual.com/plant-species-database-search-finder/species/${encodeURIComponent(id)}`,
          }
        : null,
      fields: {
        description: truncate(stripHtml(p.description)),
        family: p.family ?? '',
        commonNames: [cap(p.common_name), ...(p.other_name ?? [])].filter(Boolean).join(', '),
        plantType: [cap(p.type), p.cycle].filter(Boolean).join(' – '),
        watering: [
          p.watering && `${p.watering}.`,
          p.watering_general_benchmark?.value && `Typically every ${p.watering_general_benchmark.value} ${p.watering_general_benchmark.unit ?? 'days'}.`,
          guide.watering,
        ].filter(Boolean).join(' '),
        light: [list(p.sunlight), guide.sunlight].filter(Boolean).join('. '),
        soil: list(p.soil),
        hardiness: hz?.min ? `USDA zones ${hz.min}${hz.max && hz.max !== hz.min ? `–${hz.max}` : ''}` : '',
        pruning: [pruneMonths.length ? `Prune in ${list(p.pruning_month)}.` : '', guide.pruning].filter(Boolean).join(' '),
        pests: list(p.pest_susceptibility),
        toxicity: poison.join('. '),
        size: dims?.min_value ? `${dims.type ?? 'Height'}: ${dims.min_value}–${dims.max_value} ${dims.unit ?? ''}`.trim() : '',
        timings: [p.flowering_season && `Flowers: ${p.flowering_season}`, p.harvest_season && `Harvest: ${p.harvest_season}`].filter(Boolean).join('. '),
      },
      suggestedTasks,
    };
  },
};
