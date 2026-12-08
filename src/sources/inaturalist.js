// iNaturalist: correct names, family, summary and Creative Commons photos. Free, no key for reads.
import { stripHtml, truncate } from './http.js';

const API = 'https://api.inaturalist.org/v1';

const LICENSES = {
  'cc0': ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  'cc-by': ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  'cc-by-sa': ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  'cc-by-nc': ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/'],
  'cc-by-nc-sa': ['CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'],
  'cc-by-nd': ['CC BY-ND 4.0', 'https://creativecommons.org/licenses/by-nd/4.0/'],
  'cc-by-nc-nd': ['CC BY-NC-ND 4.0', 'https://creativecommons.org/licenses/by-nc-nd/4.0/'],
};

function toImage(photo, taxonId) {
  const lic = LICENSES[photo?.license_code];
  if (!lic) return null; // "all rights reserved" photos are skipped
  const medium = photo.medium_url ?? photo.url;
  if (!medium) return null;
  return {
    source: 'iNaturalist',
    url: medium.replace('/medium.', '/large.'),
    thumbUrl: medium,
    credit: photo.attribution ?? 'iNaturalist contributor',
    license: lic[0],
    licenseUrl: lic[1],
    sourceUrl: `https://www.inaturalist.org/taxa/${taxonId}`,
  };
}

async function findPlants(q, fetchJson) {
  const data = await fetchJson(`${API}/taxa/autocomplete?q=${encodeURIComponent(q)}&per_page=10&locale=en`);
  return (data.results ?? []).filter((t) => t.iconic_taxon_name === 'Plantae');
}

export const inaturalist = {
  id: 'inaturalist',
  name: 'iNaturalist',
  kinds: ['care', 'images'],
  enabled: () => true,

  async searchCare(q, { fetchJson }) {
    const taxa = await findPlants(q, fetchJson);
    return taxa.slice(0, 5).map((t) => ({
      source: 'inaturalist',
      id: String(t.id),
      name: t.preferred_common_name ?? t.name,
      scientificName: t.name,
      summary: `${t.rank ?? ''}${t.observations_count ? ` · ${t.observations_count.toLocaleString('en')} observations` : ''}`.trim(),
      thumbnail: t.default_photo?.square_url ?? null,
    }));
  },

  async getCare(id, { fetchJson }) {
    const data = await fetchJson(`${API}/taxa/${encodeURIComponent(id)}?locale=en`);
    const t = data.results?.[0];
    if (!t) return null;
    const family = (t.ancestors ?? []).find((a) => a.rank === 'family');
    const commonNames = [t.preferred_common_name, t.english_common_name]
      .filter(Boolean)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .join(', ');
    const image = toImage(t.default_photo, t.id) ?? toImage(t.taxon_photos?.[0]?.photo, t.id);
    return {
      source: 'iNaturalist',
      sourceUrl: `https://www.inaturalist.org/taxa/${t.id}`,
      id: String(t.id),
      name: t.preferred_common_name ?? t.name,
      scientificName: t.name,
      image,
      fields: {
        description: truncate(stripHtml(t.wikipedia_summary)),
        family: family ? `${family.name}${family.preferred_common_name ? ` (${family.preferred_common_name})` : ''}` : '',
        commonNames,
      },
      suggestedTasks: [],
    };
  },

  async searchImages(q, { fetchJson }) {
    const [first] = await findPlants(q, fetchJson);
    if (!first) return [];
    const data = await fetchJson(`${API}/taxa/${first.id}?locale=en`);
    const t = data.results?.[0];
    return (t?.taxon_photos ?? [])
      .map((tp) => toImage(tp.photo, t.id))
      .filter(Boolean)
      .slice(0, 12)
      .map((img) => ({ ...img, title: t.preferred_common_name ?? t.name }));
  },
};
