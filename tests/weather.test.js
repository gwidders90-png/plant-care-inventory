import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { localPhotoStore } from '../src/photo-store.js';
import { buildAlerts, frostHardiness, clearWeatherCache, roundCoord } from '../src/weather.js';
import { requestToday, zonedToday } from '../src/local-date.js';

const care = (hardiness) => ({ fields: { hardiness: { value: hardiness } } });
const day = (date, min, max) => ({ date, min, max, rain: 0, code: 0 });

// ── Pure logic ───────────────────────────────────────────────────────────────
test('frostHardiness reads care advice and USDA zones', () => {
  assert.equal(frostHardiness(care('Not frost hardy; plant out after the last frost.')), 'tender');
  assert.equal(frostHardiness(care('Indoor only; keep above 15°C.')), 'tender');
  assert.equal(frostHardiness(care('Tolerates light frost.')), 'light');
  assert.equal(frostHardiness(care('Fully hardy (USDA zones 4–9).')), 'hardy');
  assert.equal(frostHardiness(care('USDA zones 10–11')), 'tender');
  assert.equal(frostHardiness(care('USDA zones 8–10')), 'light');
  assert.equal(frostHardiness({ fields: {} }), 'unknown');
});

test('buildAlerts: frost lists tender then unknown outdoor plants, skips hardy and indoor ones', () => {
  const plants = [
    { id: 1, name: 'Tomato', growing_in: 'raised_bed', care: care('Not frost hardy.') },
    { id: 2, name: 'Rose', growing_in: 'ground', care: care('Fully hardy.') },
    { id: 3, name: 'Mystery', growing_in: 'ground', care: { fields: {} } },
    { id: 4, name: 'Peace lily', growing_in: 'indoors', care: care('Indoor only.') },
    { id: 5, name: 'Lettuce', growing_in: 'ground', care: care('Tolerates light frost.') },
  ];
  const days = [day('2026-06-05', 6, 15), day('2026-06-06', 1, 12), day('2026-06-07', -1, 10), day('2026-06-09', -5, 8)];
  const [frost, ...rest] = buildAlerts({ days, today: '2026-06-05', plants });
  assert.equal(rest.length, 0);
  assert.equal(frost.type, 'frost');
  assert.equal(frost.date, '2026-06-06');
  assert.deepEqual(frost.dates, ['2026-06-06', '2026-06-07']); // 06-09 is beyond the 3-day window
  assert.equal(frost.temp, -1);
  assert.equal(frost.level, 'Frost likely');
  assert.deepEqual(frost.plants.map((p) => p.name), ['Tomato', 'Mystery']); // lettuce copes with -1°C
  assert.match(frost.advice, /fleece/);

  const hard = buildAlerts({ days: [day('2026-06-05', -4, 3)], today: '2026-06-05', plants })[0];
  assert.deepEqual(hard.plants.map((p) => p.name), ['Tomato', 'Lettuce', 'Mystery']);
});

test('buildAlerts: heat warning puts pots first; thresholds are respected', () => {
  const plants = [
    { id: 1, name: 'Apple', growing_in: 'ground', care: care('') },
    { id: 2, name: 'Basil', growing_in: 'pot', care: care('') },
  ];
  const days = [day('2026-01-10', 20, 34), day('2026-01-11', 24, 39)];
  const alerts = buildAlerts({ days, today: '2026-01-10', plants });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].type, 'heat');
  assert.equal(alerts[0].temp, 39);
  assert.equal(alerts[0].key, 'heat:2026-01-11');
  assert.deepEqual(alerts[0].plants.map((p) => p.name), ['Basil', 'Apple']);
  assert.equal(buildAlerts({ days, today: '2026-01-10', plants, heatThreshold: 40 }).length, 0);
  assert.equal(buildAlerts({ days, today: '2026-01-10', plants, heatThreshold: 34 })[0].date, '2026-01-10');
});

test('local dates: X-Local-Date is used within a day of the server date; time zones work', () => {
  const now = new Date('2026-06-05T12:00:00');
  const req = (h, q = {}) => ({ query: q, get: (n) => (n === 'x-local-date' ? h : undefined) });
  assert.equal(requestToday(req('2026-06-06'), now), '2026-06-06');
  assert.equal(requestToday(req('2026-07-01'), now), '2026-06-05');
  assert.equal(requestToday(req(undefined, { today: '2026-01-01' }), now), '2026-01-01');
  assert.equal(zonedToday('Australia/Sydney', new Date('2026-06-05T20:00:00Z')), '2026-06-06');
  assert.equal(zonedToday('Not/AZone', new Date('2026-06-05T12:00:00')), '2026-06-05');
  assert.equal(roundCoord(-33.86785), -33.87);
});

// ── API ──────────────────────────────────────────────────────────────────────
let server, base, db, uploadDir;
const requested = [];
const pushed = [];
let pushFails = null;

function fakeFetch(url) {
  requested.push(String(url));
  const u = new URL(url);
  const json = (body) => ({ ok: true, status: 200, json: async () => body });
  if (u.hostname === 'geocoding-api.open-meteo.com') {
    return json({ results: [{ name: 'Sydney', admin1: 'New South Wales', country: 'Australia', latitude: -33.86785, longitude: 151.20732, timezone: 'Australia/Sydney' }] });
  }
  if (u.hostname === 'api.open-meteo.com') {
    return json({
      timezone: 'Australia/Sydney',
      daily: {
        time: ['2026-06-05', '2026-06-06', '2026-06-07'],
        temperature_2m_min: [4, -1.5, 3],
        temperature_2m_max: [15, 12, 16],
        precipitation_sum: [0, 0, 2],
        weather_code: [1, 0, 61],
      },
    });
  }
  throw new Error('offline');
}

before(async () => {
  clearWeatherCache();
  db = openDb({ url: ':memory:' });
  await db.ready;
  uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plant-uploads-'));
  const app = createApp({
    db,
    photoStore: localPhotoStore(uploadDir),
    fetchImpl: async (url) => fakeFetch(url),
    env: { CRON_SECRET: 'cron-secret', VAPID_PUBLIC_KEY: 'BPublicKeyForTests', VAPID_PRIVATE_KEY: 'private' },
    now: () => new Date('2026-06-05T12:00:00'),
    pushSender: async (sub, payload) => {
      if (pushFails) throw pushFails;
      pushed.push({ endpoint: sub.endpoint, ...JSON.parse(payload) });
    },
  });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => {
  server.close();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

async function call(method, url, body, headers = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.text() };
}

test('settings: line-up, location (rounded, sets hemisphere) and thresholds are validated and saved', async () => {
  let me = (await call('GET', '/me')).data;
  assert.equal(me.alignWatering, false);
  assert.equal(me.location, null);
  assert.equal(me.frostThreshold, 2);
  assert.equal(me.heatThreshold, 35);

  assert.equal((await call('PATCH', '/me', { heatThreshold: 80 })).status, 400);
  assert.equal((await call('PATCH', '/me', { location: { latitude: 200, longitude: 0 } })).status, 400);
  assert.equal((await call('PATCH', '/me', { location: { latitude: 1, longitude: 1, timezone: 'Mars/Base' } })).status, 400);

  me = (await call('PATCH', '/me', {
    location: { name: 'Sydney, New South Wales', latitude: -33.86785, longitude: 151.20732, timezone: 'Australia/Sydney' },
    frostThreshold: 1,
  })).data;
  assert.deepEqual(me.location, { name: 'Sydney, New South Wales', latitude: -33.87, longitude: 151.21, timezone: 'Australia/Sydney' });
  assert.equal(me.hemisphere, 'south');
  assert.equal(me.frostThreshold, 1);
});

test('line-up: switching on moves upcoming watering onto shared days; done and new tasks stay in step', async () => {
  const plant = async (name) => (await call('POST', '/plants', { name, growingIn: 'ground' })).data;
  const a = await plant('Line A');
  const b = await plant('Line B');
  const c = await plant('Line C');
  const ta = (await call('POST', `/plants/${a.id}/tasks`, { type: 'water', intervalDays: 3, nextDue: '2026-06-06' })).data;
  const tb = (await call('POST', `/plants/${b.id}/tasks`, { type: 'water', intervalDays: 3, nextDue: '2026-06-07' })).data;
  const feed = (await call('POST', `/plants/${c.id}/tasks`, { type: 'feed', intervalDays: 14, nextDue: '2026-06-07' })).data;

  const me = (await call('PATCH', '/me', { alignWatering: true, wateringAnchor: '2026-06-05' })).data;
  assert.equal(me.alignWatering, true);
  assert.equal(me.moved, 2);

  const due = async (id) => {
    const a = (await call('GET', '/tasks/agenda?days=30')).data;
    return [...a.overdue, ...a.dueToday, ...a.upcoming].find((t) => t.id === id).nextDue;
  };
  // Shared 3-day days from 06-05: 05, 08, 11… Each task moves to the nearest one (never into the past).
  assert.equal(await due(ta.id), '2026-06-05');
  assert.equal(await due(tb.id), '2026-06-08');
  assert.equal(await due(feed.id), '2026-06-07'); // only watering lines up

  // Done a day late → next date snaps back onto the shared days.
  const done = (await call('POST', `/tasks/${ta.id}/complete`, { date: '2026-06-09' })).data;
  assert.equal(done.nextDue, '2026-06-11');

  // A new 3-day watering task joins the same days.
  const tc = (await call('POST', `/plants/${c.id}/tasks`, { type: 'water', intervalDays: 3, nextDue: '2026-06-10' })).data;
  assert.equal(tc.nextDue, '2026-06-11');

  assert.equal((await call('POST', '/tasks/align')).data.moved, 0);
});

test('water-all completes every watering task due today or earlier and logs each', async () => {
  const p = (await call('POST', '/plants', { name: 'Thirsty' })).data;
  const t1 = (await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 2, nextDue: '2026-06-03' })).data;
  const t2 = (await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 3 })).data;
  const later = (await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 3, nextDue: '2026-06-20' })).data;
  const feed = (await call('POST', `/plants/${p.id}/tasks`, { type: 'feed', intervalDays: 7, nextDue: '2026-06-01' })).data;

  const { done } = (await call('POST', '/tasks/water-all', {})).data;
  assert.ok(done.includes(t1.id) && done.includes(t2.id));
  assert.ok(!done.includes(later.id) && !done.includes(feed.id));
  const detail = (await call('GET', `/plants/${p.id}`)).data;
  assert.equal(detail.log.filter((l) => l.action === 'done').length, done.filter((id) => [t1.id, t2.id].includes(id)).length);
  assert.equal((await call('POST', '/tasks/water-all', { date: 'soon' })).status, 400);
});

test('weather: place search and forecast with frost warning, credit and rounded coordinates only', async () => {
  const places = (await call('GET', '/weather/places?q=Sydney')).data;
  assert.equal(places[0].latitude, -33.87);
  assert.equal((await call('GET', '/weather/places?q=S')).status, 400);

  const tomato = (await call('POST', '/plants', { name: 'Frosty tomato', growingIn: 'raised_bed' })).data;
  await call('PATCH', `/plants/${tomato.id}/care`, { fields: { hardiness: 'Not frost hardy.' } });

  const w = (await call('GET', '/weather')).data;
  assert.equal(w.days.length, 3);
  assert.equal(w.credit.text, 'Weather data by Open-Meteo.com');
  const frost = w.alerts.find((a) => a.type === 'frost');
  assert.equal(frost.date, '2026-06-06');
  assert.ok(frost.plants.some((p) => p.name === 'Frosty tomato' && p.reason === 'Frost tender'));

  const forecastUrl = requested.find((u) => u.includes('api.open-meteo.com/v1/forecast'));
  assert.match(forecastUrl, /latitude=-33\.87&longitude=151\.21/);
  assert.doesNotMatch(forecastUrl, /tomato|Frosty/i);
});

test('notifications: subscribe, test, daily check sends each warning once, gone devices are removed', async () => {
  assert.equal((await call('GET', '/push/key')).data.publicKey, 'BPublicKeyForTests');
  assert.equal((await call('POST', '/push/subscribe', { subscription: { endpoint: 'http://insecure', keys: { p256dh: 'a', auth: 'b' } } })).status, 400);
  const sub = { endpoint: 'https://push.example.com/device-1', keys: { p256dh: 'key', auth: 'auth' } };
  assert.equal((await call('POST', '/push/subscribe', { subscription: sub })).status, 201);

  assert.equal((await call('POST', '/push/test')).data.sent, 1);
  assert.match(pushed.at(-1).title, /working/);

  assert.equal((await call('GET', '/cron/daily')).status, 401);
  const auth = { Authorization: 'Bearer cron-secret' };
  pushed.length = 0;
  const first = (await call('GET', '/cron/daily', null, auth)).data;
  assert.equal(first.users, 1);
  const titles = pushed.map((p) => p.title);
  assert.ok(titles.some((t) => /Frost likely/.test(t)), titles.join(' | '));
  assert.ok(titles.some((t) => /care task/.test(t)), 'daily summary sent');

  pushed.length = 0;
  assert.equal((await call('GET', '/cron/daily', null, auth)).data.sent, 0); // nothing twice

  // Daily summary can be switched off; a device that has gone away is forgotten.
  await call('PATCH', '/me', { dailySummary: false });
  pushFails = Object.assign(new Error('gone'), { statusCode: 410 });
  assert.equal((await call('POST', '/push/test')).data.sent, 0);
  pushFails = null;
  assert.equal((await db.all('SELECT * FROM push_subscriptions')).length, 0);
});
