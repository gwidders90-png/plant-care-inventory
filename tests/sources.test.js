// Source adapters are tested against recorded-style mock responses, never live services (constitution V).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSources } from '../src/sources/index.js';
import { benchmarkToDays } from '../src/sources/perenual.js';
import { LIBRARY } from '../src/sources/library-data.js';

/** Build a fetch mock: routes is a list of [substring, jsonBody | Error]. */
function mockFetch(routes) {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push({ url: String(url), opts });
    const hit = routes.find(([part]) => String(url).includes(part));
    if (!hit) return new Response('not found', { status: 404 });
    if (hit[1] instanceof Error) throw hit[1];
    return new Response(JSON.stringify(hit[1]), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  fn.calls = calls;
  return fn;
}

test('library entries all have the key care fields and valid suggested tasks', () => {
  const required = ['watering', 'light', 'soil', 'hardiness', 'feeding', 'pruning', 'pests', 'toxicity', 'size', 'timings'];
  const ids = new Set();
  for (const e of LIBRARY) {
    assert.ok(!ids.has(e.id), `duplicate id ${e.id}`);
    ids.add(e.id);
    for (const k of required) assert.ok(e[k], `${e.id} missing ${k}`);
    assert.ok(e.tasks.some((t) => t.type === 'water'), `${e.id} has a watering task`);
    for (const t of e.tasks) {
      assert.ok(t.intervalDays > 0);
      if (t.month) assert.ok(t.month >= 1 && t.month <= 12);
    }
  }
  assert.ok(LIBRARY.length >= 25);
});

test('Wikipedia adapter maps search and summary', async () => {
  const fetchImpl = mockFetch([
    ['/search/title', { pages: [{ key: 'Lavandula', title: 'Lavandula', description: 'Genus of plants', thumbnail: { url: '//upload.wikimedia.org/t.jpg' } }] }],
    ['/page/summary/Lavandula', {
      title: 'Lavandula', extract: 'Lavandula is a genus of <b>flowering</b> plants.',
      thumbnail: { source: 'https://upload.wikimedia.org/t.jpg' }, originalimage: { source: 'https://upload.wikimedia.org/o.jpg' },
      content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Lavandula' } },
    }],
  ]);
  const s = createSources({ fetchImpl, env: {} });
  const { results } = await s.searchCare('lavender');
  const wiki = results.find((r) => r.source === 'wikipedia');
  assert.equal(wiki.thumbnail, 'https://upload.wikimedia.org/t.jpg');
  const care = await s.getCare('wikipedia', 'Lavandula');
  assert.equal(care.fields.description, 'Lavandula is a genus of flowering plants.');
  assert.equal(care.sourceUrl, 'https://en.wikipedia.org/wiki/Lavandula');
  assert.equal(care.image.url, 'https://upload.wikimedia.org/o.jpg');
  assert.match(fetchImpl.calls[0].opts.headers['User-Agent'], /PlantCareInventory/);
});

test('iNaturalist adapter keeps plants only, maps family, skips unlicensed photos', async () => {
  const taxon = {
    id: 52856, name: 'Lavandula angustifolia', preferred_common_name: 'English lavender', iconic_taxon_name: 'Plantae',
    wikipedia_summary: '<i>Lavandula angustifolia</i> is a flowering plant.',
    ancestors: [{ rank: 'family', name: 'Lamiaceae', preferred_common_name: 'Mints' }],
    default_photo: { license_code: null, medium_url: 'https://static.inaturalist.org/photos/1/medium.jpg', attribution: '(c) someone, all rights reserved' },
    taxon_photos: [{ photo: { license_code: 'cc-by', medium_url: 'https://static.inaturalist.org/photos/2/medium.jpg', attribution: '(c) Ana, some rights reserved (CC BY)' } }],
  };
  const fetchImpl = mockFetch([
    ['/taxa/autocomplete', { results: [taxon, { id: 1, name: 'Apis', iconic_taxon_name: 'Insecta' }] }],
    ['/taxa/52856', { results: [taxon] }],
  ]);
  const s = createSources({ fetchImpl, env: {} });
  const { results } = await s.searchCare('lavender');
  assert.deepEqual(results.filter((r) => r.source === 'inaturalist').map((r) => r.id), ['52856']);

  const care = await s.getCare('inaturalist', '52856');
  assert.equal(care.fields.family, 'Lamiaceae (Mints)');
  assert.equal(care.image.license, 'CC BY 4.0');
  assert.equal(care.image.url, 'https://static.inaturalist.org/photos/2/large.jpg');

  const imgs = await s.searchImages('lavender');
  assert.ok(imgs.results.every((i) => i.license));
});

test('Commons adapter returns licensed images with plain-text credit', async () => {
  const fetchImpl = mockFetch([
    ['commons.wikimedia.org', { query: { pages: {
      1: { index: 1, title: 'File:Rose.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/rose.jpg', thumburl: 'https://upload.wikimedia.org/640px-rose.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Rose.jpg',
        extmetadata: { Artist: { value: '<a href="x">Jane Doe</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' } } }] },
      2: { index: 2, title: 'File:NoLicence.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/x.jpg', extmetadata: {} }] },
    } } }],
    ['inaturalist', new Error('down')],
  ]);
  const s = createSources({ fetchImpl, env: {} });
  const { results, errors } = await s.searchImages('rose');
  assert.equal(results.length, 1);
  assert.equal(results[0].credit, 'Jane Doe');
  assert.equal(results[0].license, 'CC BY-SA 4.0');
  assert.deepEqual(errors.map((e) => e.source), ['iNaturalist']);
});

test('Perenual is disabled without a key and maps care data with a key', async () => {
  assert.equal(createSources({ env: {} }).list().find((x) => x.id === 'perenual').enabled, false);
  assert.equal(benchmarkToDays({ value: '7-10', unit: 'days' }), 7);
  assert.equal(benchmarkToDays({ value: '1', unit: 'week' }), 7);
  assert.equal(benchmarkToDays(null), null);

  const fetchImpl = mockFetch([
    ['species-list', { data: [{ id: 1, common_name: 'european silver fir', scientific_name: ['Abies alba'], cycle: 'Perennial', watering: 'Frequent' }] }],
    ['species/details/1', {
      id: 1, common_name: 'european silver fir', scientific_name: ['Abies alba'], family: 'Pinaceae', type: 'tree', cycle: 'Perennial',
      watering: 'Frequent', watering_general_benchmark: { value: '7-10', unit: 'days' }, sunlight: ['full sun', 'part shade'],
      soil: ['Loamy'], hardiness: { min: '4', max: '6' }, pruning_month: ['February', 'March'],
      poisonous_to_humans: false, poisonous_to_pets: true,
    }],
    ['species-care-guide-list', { data: [{ section: [{ type: 'watering', description: 'Water deeply.' }] }] }],
  ]);
  const s = createSources({ fetchImpl, env: { PERENUAL_API_KEY: 'k' } });
  const { results } = await s.searchCare('fir');
  assert.equal(results.find((r) => r.source === 'perenual').name, 'European silver fir');
  const care = await s.getCare('perenual', '1');
  assert.equal(care.fields.hardiness, 'USDA zones 4–6');
  assert.match(care.fields.watering, /Water deeply/);
  assert.match(care.fields.toxicity, /Pets: poisonous/);
  assert.deepEqual(care.suggestedTasks.map((t) => [t.type, t.intervalDays, t.month]), [['water', 7, undefined], ['prune', 365, 2]]);
});
