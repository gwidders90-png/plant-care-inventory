import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { localPhotoStore } from '../src/photo-store.js';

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
