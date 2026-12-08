import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { createUser } from '../src/auth.js';
import { localPhotoStore } from '../src/photo-store.js';

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let server, base, db, uploadDir;
let activeUserId = 1;

before(async () => {
  db = openDb({ url: ':memory:' });
  await db.ready;
  uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plant-uploads-'));
  const app = createApp({
    db,
    photoStore: localPhotoStore(uploadDir),
    // Lets the isolation test switch users, just as a real login would.
    resolveUser: (req, d) => d.get('SELECT * FROM users WHERE id = ?', activeUserId),
    fetchImpl: async () => { throw new Error('offline in tests'); },
    env: {},
    now: () => new Date('2026-06-05T12:00:00'),
  });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => {
  server.close();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

async function call(method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {},
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') ?? '';
  const data = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data, headers: res.headers };
}

const addPlant = async (extra = {}) => (await call('POST', '/plants', { name: 'Tomato', location: 'Raised bed 2', growingIn: 'raised_bed', ...extra })).data;

// ── US1: inventory ──────────────────────────────────────────────────────────
test('US1: add, list, search, edit and delete plants', async () => {
  const p = await addPlant();
  assert.equal(p.name, 'Tomato');
  assert.equal(p.location, 'Raised bed 2');

  const list = await call('GET', '/plants?q=raised');
  assert.ok(list.data.some((x) => x.id === p.id));

  const edited = await call('PATCH', `/plants/${p.id}`, { location: 'Greenhouse' });
  assert.equal(edited.data.location, 'Greenhouse');

  assert.equal((await call('DELETE', `/plants/${p.id}`)).status, 204);
  assert.equal((await call('GET', `/plants/${p.id}`)).status, 404);
});

test('US1: validation errors are clear and nothing is saved', async () => {
  const before = (await call('GET', '/plants')).data.length;
  assert.equal((await call('POST', '/plants', { name: '   ' })).status, 400);
  assert.match((await call('POST', '/plants', {})).data.error, /name is required/);
  assert.equal((await call('POST', '/plants', { name: 'x'.repeat(101) })).status, 400);
  assert.equal((await call('POST', '/plants', { name: 'Rose', growingIn: 'cloud' })).status, 400);
  assert.equal((await call('POST', '/plants', { name: 'Rose', plantedOn: '2026-02-31' })).status, 400);
  assert.equal((await call('GET', '/plants')).data.length, before);
});

// ── US2: schedule ───────────────────────────────────────────────────────────
test('US2: task due → complete → next due moves forward and is logged', async () => {
  const p = await addPlant();
  const t = (await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 3, nextDue: '2026-06-01' })).data;
  assert.equal(t.title, 'Water');

  let agenda = (await call('GET', '/tasks/agenda')).data;
  assert.equal(agenda.today, '2026-06-05');
  assert.ok(agenda.overdue.some((x) => x.id === t.id && x.daysOverdue === 4));

  const done = (await call('POST', `/tasks/${t.id}/complete`, {})).data;
  assert.equal(done.lastDone, '2026-06-05');
  assert.equal(done.nextDue, '2026-06-08');

  agenda = (await call('GET', '/tasks/agenda')).data;
  assert.ok(agenda.upcoming.some((x) => x.id === t.id && x.inDays === 3));

  const detail = (await call('GET', `/plants/${p.id}`)).data;
  assert.equal(detail.log[0].action, 'done');
  assert.equal(detail.log[0].onDate, '2026-06-05');
});

test('US2: winter interval applies when completed in winter', async () => {
  const p = await addPlant();
  const t = (await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 3, winterIntervalDays: 10 })).data;
  const done = (await call('POST', `/tasks/${t.id}/complete`, { date: '2026-01-10' })).data;
  assert.equal(done.nextDue, '2026-01-20');
});

test('US2: snooze, one-off tasks, month-based tasks and validation', async () => {
  const p = await addPlant();
  const t = (await call('POST', `/plants/${p.id}/tasks`, { type: 'feed', intervalDays: 14 })).data;
  assert.equal(t.nextDue, '2026-06-05');
  assert.equal((await call('POST', `/tasks/${t.id}/snooze`, { days: 1 })).data.nextDue, '2026-06-06');

  const once = (await call('POST', `/plants/${p.id}/tasks`, { type: 'repot', title: 'Repot into bigger pot' })).data;
  assert.equal((await call('POST', `/tasks/${once.id}/complete`, {})).data.nextDue, null);

  const prune = (await call('POST', `/plants/${p.id}/tasks`, { type: 'prune', month: 2, intervalDays: 365 })).data;
  assert.equal(prune.nextDue, '2027-02-01');

  assert.equal((await call('POST', `/plants/${p.id}/tasks`, { type: 'dance' })).status, 400);
  assert.equal((await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 0 })).status, 400);
  assert.equal((await call('POST', `/tasks/${t.id}/snooze`, { days: -2 })).status, 400);
});

test('US2: calendar export is a valid iCalendar file with repeat rules', async () => {
  const res = await call('GET', '/calendar.ics');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/calendar/);
  assert.match(res.data, /^BEGIN:VCALENDAR\r\n/);
  assert.match(res.data, /RRULE:FREQ=DAILY;INTERVAL=3/);
  assert.match(res.data, /END:VCALENDAR\r\n$/);
});

// ── US3: care import ────────────────────────────────────────────────────────
test('US3: search returns library results and reports unavailable online sources', async () => {
  const res = (await call('GET', '/care/search?q=lavender')).data;
  assert.ok(res.results.some((r) => r.source === 'library' && r.id === 'lavender'));
  assert.ok(res.errors.some((e) => e.source === 'Wikipedia'));
  assert.equal((await call('GET', '/care/search?q=a')).status, 400);
});

test('US3: import fills attributed care fields, suggests tasks (halved for pots), keeps my edits', async () => {
  const p = await addPlant({ name: 'Lavender', growingIn: 'pot' });
  const imp = (await call('POST', `/plants/${p.id}/care/import`, { source: 'library', id: 'lavender' })).data;
  for (const key of ['watering', 'light', 'soil', 'hardiness', 'pruning', 'pests', 'toxicity']) {
    assert.ok(imp.care.fields[key].value, `${key} imported`);
    assert.match(imp.care.fields[key].source, /library/i);
  }
  const water = imp.suggestedTasks.find((t) => t.type === 'water');
  assert.equal(water.intervalDays, 5); // 10 days halved for a pot
  assert.equal(imp.scientificName, 'Lavandula angustifolia');

  await call('PATCH', `/plants/${p.id}/care`, { fields: { watering: 'Only when bone dry' } });
  const again = (await call('POST', `/plants/${p.id}/care/import`, { source: 'library', id: 'lavender' })).data;
  assert.equal(again.care.fields.watering.value, 'Only when bone dry');
  assert.equal(again.care.fields.watering.edited, true);

  const detail = (await call('GET', `/plants/${p.id}`)).data;
  assert.equal(detail.scientificName, 'Lavandula angustifolia');

  assert.equal((await call('POST', `/plants/${p.id}/care/import`, { source: 'library', id: 'nope' })).status, 404);
  assert.equal((await call('POST', `/plants/${p.id}/care/import`, { source: 'perenual', id: '1' })).status, 400);
  assert.equal((await call('POST', `/plants/${p.id}/care/import`, { source: 'wikipedia', id: 'Lavandula' })).status, 502);
});

// ── US4: photos ─────────────────────────────────────────────────────────────
test('US4: upload my own photo, it becomes the cover and is served to its owner', async () => {
  const p = await addPlant();
  const form = new FormData();
  form.append('photo', new Blob([PNG_1PX], { type: 'image/png' }), 'week1.png');
  form.append('caption', 'Week 1');
  form.append('takenOn', '2026-06-01');
  const up = await call('POST', `/plants/${p.id}/photos`, form);
  assert.equal(up.status, 201);
  assert.equal(up.data.caption, 'Week 1');

  const detail = (await call('GET', `/plants/${p.id}`)).data;
  assert.equal(detail.coverPhotoId, up.data.id);
  assert.equal(detail.photos.length, 1);

  const file = await fetch(new URL(up.data.src, base));
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'image/png');
});

test('US1/US4: deleting a plant removes its tasks, log, photos and photo files', async () => {
  const p = await addPlant();
  const t = (await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 3 })).data;
  await call('POST', `/tasks/${t.id}/complete`, {});
  const form = new FormData();
  form.append('photo', new Blob([PNG_1PX], { type: 'image/png' }), 'x.png');
  const up = (await call('POST', `/plants/${p.id}/photos`, form)).data;
  const row = await db.get('SELECT file_name FROM photos WHERE id = ?', up.id);
  assert.ok(fs.existsSync(path.join(uploadDir, row.file_name)));

  assert.equal((await call('DELETE', `/plants/${p.id}`)).status, 204);
  assert.ok(!fs.existsSync(path.join(uploadDir, row.file_name)));
  for (const table of ['care_tasks', 'care_log', 'photos']) {
    assert.equal((await db.get(`SELECT count(*) AS n FROM ${table} WHERE plant_id = ?`, p.id)).n, 0, table);
  }
});

test('US4: non-images are rejected even if labelled as images', async () => {
  const p = await addPlant();
  const form = new FormData();
  form.append('photo', new Blob(['<script>alert(1)</script>'], { type: 'image/png' }), 'evil.png');
  const res = await call('POST', `/plants/${p.id}/photos`, form);
  assert.equal(res.status, 400);
  assert.equal((await call('GET', `/plants/${p.id}`)).data.photos.length, 0);
});

test('US4: web image saved with credit and licence, cover can be switched', async () => {
  const p = await addPlant();
  const web = (await call('POST', `/plants/${p.id}/photos/web`, {
    url: 'https://upload.wikimedia.org/x/rose.jpg', credit: 'Jane Doe', license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', sourceUrl: 'https://commons.wikimedia.org/wiki/File:Rose.jpg',
  })).data;
  assert.equal(web.credit, 'Jane Doe');
  assert.equal(web.license, 'CC BY-SA 4.0');

  const second = (await call('POST', `/plants/${p.id}/photos/web`, { url: 'https://example.org/b.jpg' })).data;
  const plant = (await call('POST', `/photos/${second.id}/cover`)).data;
  assert.equal(plant.coverPhotoId, second.id);

  assert.equal((await call('POST', `/plants/${p.id}/photos/web`, { url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('DELETE', `/photos/${second.id}`)).status, 204);
  assert.equal((await call('GET', `/plants/${p.id}`)).data.coverPhotoId, null);
});

// ── US5: login-ready ────────────────────────────────────────────────────────
test('US5: a second user sees none of the first user\'s plants, tasks or photos', async () => {
  const mine = await addPlant({ name: 'Secret fig' });
  const task = (await call('POST', `/plants/${mine.id}/tasks`, { type: 'water', intervalDays: 2 })).data;
  const other = await createUser(db, { name: 'Sam', email: 'sam@example.org' });
  activeUserId = other.id;
  try {
    assert.equal((await call('GET', '/plants')).data.length, 0);
    assert.equal((await call('GET', `/plants/${mine.id}`)).status, 404);
    assert.equal((await call('PATCH', `/plants/${mine.id}`, { name: 'Hacked' })).status, 404);
    assert.equal((await call('POST', `/tasks/${task.id}/complete`, {})).status, 404);
    const agenda = (await call('GET', '/tasks/agenda')).data;
    assert.equal(agenda.overdue.length + agenda.dueToday.length + agenda.upcoming.length, 0);
    assert.equal((await call('GET', '/me')).data.name, 'Sam');
  } finally {
    activeUserId = 1;
  }
  assert.equal((await call('GET', `/plants/${mine.id}`)).data.name, 'Secret fig');
});
