import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { localPhotoStore } from '../src/photo-store.js';
import { setupProblemsFor } from '../src/bootstrap.js';
import { dbConfigFromEnv } from '../src/db.js';
import { backupUser, listBackups, runAutoBackups } from '../src/auto-backup.js';

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'leaf-backup-'));

after(() => fs.rmSync(tmp, { recursive: true, force: true }));

// ── Updates never lose data ──────────────────────────────────────────────────
test('an existing database from an older version keeps all its plants when the new version starts', async () => {
  const url = `file:${path.join(tmp, 'old.db')}`;
  // Database exactly as the first release created it (no weather/line-up columns).
  const old = createClient({ url });
  await old.executeMultiple(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL DEFAULT 'Gardener', email TEXT UNIQUE,
      hemisphere TEXT NOT NULL DEFAULT 'north', created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE plants (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, nickname TEXT, scientific_name TEXT,
      location TEXT, growing_in TEXT, planted_on TEXT, notes TEXT, cover_photo_id INTEGER,
      care TEXT NOT NULL DEFAULT '{"fields":{},"importedFrom":[]}', created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO users (id, name, hemisphere) VALUES (1, 'Sam', 'south');
    INSERT INTO plants (user_id, name, location) VALUES (1, 'Monstera', 'Lounge'), (1, 'Snake plant', 'Hall');`);
  old.close();

  for (let start = 0; start < 2; start += 1) { // start the new version twice, like two deployments
    const db = openDb({ url });
    await db.ready;
    const plants = await db.all('SELECT name FROM plants ORDER BY id');
    assert.deepEqual(plants.map((p) => p.name), ['Monstera', 'Snake plant']);
    const me = await db.get('SELECT * FROM users WHERE id = 1');
    assert.equal(me.name, 'Sam');
    assert.equal(me.hemisphere, 'south');
    assert.equal(me.frost_threshold, 2); // new setting added alongside
    db.close();
  }
});

// ── Backup & restore ─────────────────────────────────────────────────────────
let server, base, db;
before(async () => {
  db = openDb({ url: ':memory:' });
  await db.ready;
  const app = createApp({
    db,
    photoStore: localPhotoStore(path.join(tmp, 'uploads')),
    fetchImpl: async () => { throw new Error('offline'); },
    env: {},
    now: () => new Date('2026-06-05T12:00:00'),
    dbLabel: 'my-garden.turso.io',
    backupStore: localPhotoStore(path.join(tmp, 'auto-backups')),
  });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server?.close());

async function call(method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {},
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.text(), headers: res.headers };
}

test('backup downloads everything and restore brings it all back (tasks, log, photos, cover, settings)', async () => {
  const p = (await call('POST', '/plants', { name: 'Fiddle leaf fig', location: 'Bedroom', growingIn: 'pot' })).data;
  await call('PATCH', `/plants/${p.id}/care`, { fields: { watering: 'When the top 5 cm is dry' } });
  const t = (await call('POST', `/plants/${p.id}/tasks`, { type: 'water', intervalDays: 7, nextDue: '2026-06-05' })).data;
  await call('POST', `/tasks/${t.id}/complete`, {});
  const form = new FormData();
  form.append('photo', new Blob([PNG_1PX], { type: 'image/png' }), 'leaf.png');
  const photo = (await call('POST', `/plants/${p.id}/photos`, form)).data;
  await call('PATCH', '/me', { frostThreshold: 3 });

  const info = (await call('GET', '/backup/info')).data;
  assert.deepEqual(info, { database: 'my-garden.turso.io', perDeploymentCopy: false, plants: 1, tasks: 1, photos: 1 });

  const dl = await call('GET', '/backup');
  assert.match(dl.headers.get('content-disposition'), /attachment; filename="leaf-babies-backup-/);
  const backup = dl.data;
  assert.equal(backup.plants.length, 1);

  // Lose the database rows (as when the app is pointed at an empty database), add something else, restore.
  await db.batch(['care_log', 'photos', 'care_tasks', 'plants'].map((t) => [`DELETE FROM ${t}`]));
  await call('POST', '/plants', { name: 'Temporary' });
  await call('PATCH', '/me', { frostThreshold: 0 });

  assert.equal((await call('POST', '/backup/restore', { backup })).status, 400); // must confirm
  assert.equal((await call('POST', '/backup/restore', { backup: { hello: 1 }, confirm: true })).status, 400);
  const restored = (await call('POST', '/backup/restore', { backup, confirm: true })).data;
  assert.deepEqual(restored, { plants: 1, tasks: 1, photos: 1 });

  const list = (await call('GET', '/plants')).data;
  assert.deepEqual(list.map((x) => x.name), ['Fiddle leaf fig']);
  const detail = (await call('GET', `/plants/${list[0].id}`)).data;
  assert.equal(detail.location, 'Bedroom');
  assert.equal(detail.care.fields.watering.value, 'When the top 5 cm is dry');
  assert.equal(detail.tasks[0].nextDue, '2026-06-12');
  assert.equal(detail.log.length, 1);
  assert.equal(detail.photos.length, 1);
  assert.ok(detail.cover, 'cover photo restored');
  const file = await fetch(new URL(detail.photos[0].src, base));
  assert.equal(file.status, 200);
  assert.ok(photo.id);
  assert.equal((await call('GET', '/me')).data.frostThreshold, 3);
});

// ── Future updates can never silently start on an empty copy ─────────────────
test('live app refuses to run on a per-deployment database copy unless pinned to the main database', () => {
  const vercel = { VERCEL: '1', BLOB_STORE_ID: 'store_abc', APP_PASSWORD: 'x' };
  const copy = { ...vercel, VERCEL_ENV: 'production', TURSO_DATABASE_URL: 'libsql://dpl-68b5huq5-vercel-icfg-x.aws-us-east-1.turso.io' };
  assert.deepEqual(setupProblemsFor(copy, dbConfigFromEnv(copy)), ['APP_DATABASE_URL']);

  const pinned = { ...copy, APP_DATABASE_URL: 'libsql://database-main-vercel-icfg-x.turso.io', APP_DATABASE_AUTH_TOKEN: 't' };
  assert.deepEqual(setupProblemsFor(pinned, dbConfigFromEnv(pinned)), []);

  const preview = { ...copy, VERCEL_ENV: 'preview' }; // test versions may use their own copy
  assert.deepEqual(setupProblemsFor(preview, dbConfigFromEnv(preview)), []);

  const main = { ...vercel, VERCEL_ENV: 'production', TURSO_DATABASE_URL: 'libsql://database-main-vercel-icfg-x.turso.io' };
  assert.deepEqual(setupProblemsFor(main, dbConfigFromEnv(main)), []);
  assert.deepEqual(setupProblemsFor({}, dbConfigFromEnv({ DATA_DIR: tmp })), []); // running on your own computer
});

test('automatic backups: one per day, never empty, oldest pruned, listed and restorable', async () => {
  const store = localPhotoStore(path.join(tmp, 'unit-backups'));
  const unitDb = openDb({ url: ':memory:' });
  await unitDb.ready;
  const me = () => unitDb.get('SELECT * FROM users WHERE id = 1');

  assert.deepEqual(await backupUser({ db: unitDb, store, user: await me() }), { saved: false, reason: 'empty' });

  await unitDb.run("INSERT INTO plants (user_id, name) VALUES (1, 'Peace lily')");
  const day = (d) => new Date(`2026-12-${d}T12:00:00Z`);
  assert.equal((await backupUser({ db: unitDb, store, user: await me(), now: day(10) })).saved, true);
  assert.equal((await backupUser({ db: unitDb, store, user: await me(), now: day(10) })).reason, 'exists');
  await backupUser({ db: unitDb, store, user: await me(), now: day(11), keep: 2 });
  await backupUser({ db: unitDb, store, user: await me(), now: day(12), keep: 2 });
  assert.deepEqual((await listBackups(store, 1)).map((b) => b.date), ['2026-12-12', '2026-12-11']);

  // Emptied database: the daily run saves nothing, so the good backups stay.
  await unitDb.run('DELETE FROM plants');
  assert.deepEqual(await runAutoBackups({ db: unitDb, store, now: day(13) }), { saved: 0 });
  assert.equal((await listBackups(store, 1)).length, 2);
  unitDb.close();
});

test('automatic backups through the app: back up now, list, download, restore; the daily job saves one', async () => {
  await db.batch(['care_log', 'photos', 'care_tasks', 'plants'].map((t) => [`DELETE FROM ${t}`]));
  assert.equal((await call('POST', '/backup/auto', {})).status, 400); // nothing to back up yet

  await call('POST', '/plants', { name: 'Aloe vera', location: 'Kitchen window' });
  const now = (await call('POST', '/backup/auto', {})).data;
  assert.equal(now.saved, true);
  const auto = (await call('GET', '/backup/auto')).data;
  assert.equal(auto.enabled, true);
  assert.equal(auto.keepDays, 30);
  assert.deepEqual(auto.backups.map((b) => b.date), [now.date]);

  const file = await call('GET', `/backup/auto/${now.date}`);
  assert.match(file.headers.get('content-disposition'), /leaf-babies-backup-/);
  assert.deepEqual(file.data.plants.map((p) => p.name), ['Aloe vera']);
  assert.equal((await call('GET', '/backup/auto/2001-01-01')).status, 404);
  assert.equal((await call('GET', '/backup/auto/not-a-date')).status, 404);

  await call('POST', '/plants', { name: 'Oops' });
  await call('POST', '/backup/restore', { backup: file.data, confirm: true });
  assert.deepEqual((await call('GET', '/plants')).data.map((p) => p.name), ['Aloe vera']);

  const cron = (await call('GET', '/cron/daily')).data;
  assert.deepEqual(cron.backups, { saved: 0 }); // today's backup already exists
});
