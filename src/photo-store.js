// Where your own photos are kept:
//   • Vercel Blob, PRIVATE access (on Vercel: connect a Blob store → BLOB_READ_WRITE_TOKEN), or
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

export async function blobPhotoStore() {
  const { put, get, del } = await import('@vercel/blob');
  return {
    kind: 'blob',
    async save(buffer, { ext, mime }) {
      const result = await put(`photos/${crypto.randomUUID()}${ext}`, buffer, {
        access: 'private',
        contentType: mime,
        addRandomSuffix: false,
      });
      return result.pathname;
    },
    async open(key) {
      const result = await get(key, { access: 'private' });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      return Readable.fromWeb(result.stream);
    },
    async remove(key) {
      await del(key);
    },
  };
}

export const blobConfigured = (env = process.env) => Boolean(env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID);
