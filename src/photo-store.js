// Where your own photos are kept:
//   • Vercel Blob, PRIVATE access (on Vercel: Storage → Blob → Connect), or
//   • a local folder (default, for `npm start`).
// Photos are only ever served through the signed-in API (GET /api/photos/:id/file).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

export function localPhotoStore(dir) {
  const fullPath = (key) => path.join(dir, path.basename(key)); // basename: never leave the folder
  return {
    kind: 'local',
    async save(buffer, { ext }) {
      fs.mkdirSync(dir, { recursive: true });
      const key = `${crypto.randomUUID()}${ext}`;
      await fs.promises.writeFile(fullPath(key), buffer);
      return key;
    },
    async open(key) {
      const file = fullPath(key);
      if (!fs.existsSync(file)) return null;
      return fs.createReadStream(file);
    },
    async remove(key) {
      await fs.promises.rm(fullPath(key), { force: true });
    },
  };
}

/**
 * Find the Blob store settings Vercel added when the store was connected. Vercel uses
 * BLOB_STORE_ID (sign-in via OIDC, the default) and/or BLOB_READ_WRITE_TOKEN, and lets you pick a
 * custom prefix (e.g. PHOTOS_STORE_ID), so prefixed names are recognised by their values too.
 * @returns {{token?: string, storeId?: string} | null}
 */
export function blobSettings(env = process.env) {
  let token = env.BLOB_READ_WRITE_TOKEN;
  let storeId = env.BLOB_STORE_ID;
  for (const [key, value] of Object.entries(env)) {
    if (!value) continue;
    if (!token && key.endsWith('_READ_WRITE_TOKEN') && value.startsWith('vercel_blob_rw_')) token = value;
    if (!storeId && key.endsWith('_STORE_ID') && value.startsWith('store_')) storeId = value;
  }
  if (!token && !storeId) return null;
  return token ? { token } : { storeId };
}

export const blobConfigured = (env = process.env) => blobSettings(env) !== null;

function blobError(err) {
  const e = new Error(`Photo storage problem: ${err?.message ?? 'unknown error'}. Check the Blob store is connected to this project and set to Private.`);
  e.status = 503;
  e.expose = true;
  return e;
}

export async function blobPhotoStore(env = process.env) {
  const { put, get, del } = await import('@vercel/blob');
  const auth = blobSettings(env) ?? {};
  return {
    kind: 'blob',
    async save(buffer, { ext, mime }) {
      try {
        const result = await put(`photos/${crypto.randomUUID()}${ext}`, buffer, {
          access: 'private',
          contentType: mime,
          addRandomSuffix: false,
          ...auth,
        });
        return result.pathname;
      } catch (err) {
        console.error(err);
        throw blobError(err);
      }
    },
    async open(key) {
      try {
        const result = await get(key, { access: 'private', ...auth });
        if (!result || result.statusCode !== 200 || !result.stream) return null;
        return Readable.fromWeb(result.stream);
      } catch (err) {
        console.error(err);
        return null;
      }
    },
    async remove(key) {
      await del(key, auth);
    },
  };
}
