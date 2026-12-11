// Feature 002: password gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, dbConfigFromEnv } from '../src/db.js';
import { createApp } from '../src/app.js';
import { localPhotoStore } from '../src/photo-store.js';
import os from 'node:os';

async function start(env, setupProblems = []) {
  const db = openDb({ url: ':memory:' });
  await db.ready;
  const app = createApp({ db, photoStore: localPhotoStore(os.tmpdir()), env, setupProblems, fetchImpl: async () => { throw new Error('offline'); } });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, { body, cookie } = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => null), setCookie: res.headers.get('set-cookie') };
  };
  return { call, close: () => server.close() };
}

const cookieOf = (setCookie) => setCookie.split(';')[0];

test('no password locally: the app is open as before', async () => {
  const { call, close } = await start({});
  try {
    assert.deepEqual((await call('GET', '/api/session')).data, { passwordRequired: false, signedIn: true, setupProblems: [] });
    assert.equal((await call('GET', '/api/plants')).status, 200);
  } finally { close(); }
});

test('hosted on Vercel without a password: data is refused with a setup message', async () => {
  const { call, close } = await start({ VERCEL: '1' });
  try {
    const s = (await call('GET', '/api/session')).data;
    assert.deepEqual(s.setupProblems, ['APP_PASSWORD']);
    const res = await call('GET', '/api/plants');
    assert.equal(res.status, 503);
    assert.match(res.data.error, /APP_PASSWORD/);
  } finally { close(); }
});

test('missing storage on Vercel is reported', async () => {
  const { call, close } = await start({ VERCEL: '1', APP_PASSWORD: 'pw' }, ['database (connect Turso: TURSO_DATABASE_URL)']);
  try {
    assert.equal((await call('GET', '/api/session')).data.setupProblems.length, 1);
    assert.equal((await call('GET', '/api/me')).status, 503);
  } finally { close(); }
});

test('with a password: wrong password refused, right password remembered, sign out works', async () => {
  const { call, close } = await start({ APP_PASSWORD: 'tomatoes-2026' });
  try {
    assert.equal((await call('GET', '/api/plants')).status, 401);
    assert.equal((await call('GET', '/api/photos/1/file')).status, 401);
    assert.equal((await call('GET', '/api/calendar.ics')).status, 401);
    assert.equal((await call('POST', '/api/plants', { body: { name: 'Sneaky' } })).status, 401);

    const wrong = await call('POST', '/api/login', { body: { password: 'nope' } });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.setCookie, null);

    const ok = await call('POST', '/api/login', { body: { password: 'tomatoes-2026' } });
    assert.equal(ok.status, 200);
    assert.match(ok.setCookie, /HttpOnly/);
    assert.match(ok.setCookie, /SameSite=Lax/);
    const cookie = cookieOf(ok.setCookie);

    assert.equal((await call('GET', '/api/session', { cookie })).data.signedIn, true);
    assert.equal((await call('GET', '/api/plants', { cookie })).status, 200);
    assert.equal((await call('GET', '/api/plants', { cookie: 'plantcare_session=forged' })).status, 401);

    const out = await call('POST', '/api/logout', { cookie });
    assert.match(out.setCookie, /Max-Age=0/);
  } finally { close(); }
});

test('changing the password signs everyone out', async () => {
  const a = await start({ APP_PASSWORD: 'first' });
  const cookie = cookieOf((await a.call('POST', '/api/login', { body: { password: 'first' } })).setCookie);
  a.close();
  const b = await start({ APP_PASSWORD: 'second' });
  try {
    assert.equal((await b.call('GET', '/api/plants', { cookie })).status, 401);
  } finally { b.close(); }
});

test('Blob settings are found under default or custom-prefixed names', async () => {
  const { blobSettings } = await import('../src/photo-store.js');
  assert.equal(blobSettings({}), null);
  assert.deepEqual(blobSettings({ BLOB_STORE_ID: 'store_abc' }), { storeId: 'store_abc' });
  assert.deepEqual(blobSettings({ BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_x' }), { token: 'vercel_blob_rw_x' });
  assert.deepEqual(blobSettings({ PHOTOS_STORE_ID: 'store_p' }), { storeId: 'store_p' });
  assert.deepEqual(blobSettings({ PHOTOS_READ_WRITE_TOKEN: 'vercel_blob_rw_y', PHOTOS_STORE_ID: 'store_p' }), { token: 'vercel_blob_rw_y' });
  assert.equal(blobSettings({ SHOP_STORE_ID: 'not-a-blob-store' }), null);
});

test('database choice: APP_DATABASE_* pins one database ahead of the per-deployment TURSO_* values', () => {
  const env = { TURSO_DATABASE_URL: 'libsql://dpl-abc-org.turso.io', TURSO_AUTH_TOKEN: 'branch-token' };
  assert.equal(dbConfigFromEnv(env).url, 'libsql://dpl-abc-org.turso.io');
  const pinned = dbConfigFromEnv({ ...env, APP_DATABASE_URL: 'libsql://main-org.turso.io', APP_DATABASE_AUTH_TOKEN: 'main-token' });
  assert.deepEqual(pinned, { url: 'libsql://main-org.turso.io', authToken: 'main-token', hosted: true, pinned: true });
  assert.equal(dbConfigFromEnv({ DATA_DIR: '/tmp/x' }).hosted, false);
});
