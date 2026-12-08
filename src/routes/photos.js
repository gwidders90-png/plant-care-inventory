import { Router } from 'express';
import multer from 'multer';
import { badRequest, notFound } from '../http-errors.js';
import { photoJson, plantJson } from '../serialize.js';
import { getOwnedPlant } from './plants.js';
import { isISODate } from '../schedule.js';
import { requestToday } from '../local-date.js';

const TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif',
};

/** Check the file really is an image by its first bytes (don't trust the browser's label). */
function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis'].includes(brand)) return 'image/heic';
    if (['mif1', 'msf1'].includes(brand)) return 'image/heif';
  }
  return null;
}

function httpUrl(v, name, { required = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw badRequest(`${name} is required`);
    return null;
  }
  try {
    const u = new URL(String(v));
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error();
    if (u.href.length > 2000) throw new Error();
    return u.href;
  } catch {
    throw badRequest(`${name} must be a web address starting with http:// or https://`);
  }
}

const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const truthy = (v) => v === true || v === 'true' || v === '1' || v === 'on';

export function photosRouter({ db, photoStore, today, maxUploadBytes }) {
  const r = Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxUploadBytes, files: 1 } });

  const getPhoto = async (userId, id) => {
    const p = await db.get('SELECT * FROM photos WHERE id = ? AND user_id = ?', Number(id), userId);
    if (!p) throw notFound('Photo not found');
    return p;
  };
  const setCover = (userId, plantId, photoId) =>
    db.run("UPDATE plants SET cover_photo_id = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?", photoId, plantId, userId);
  const takenOn = (v, req) => {
    if (v === undefined || v === null || v === '') return requestToday(req, today());
    if (!isISODate(v)) throw badRequest('takenOn must be a date (YYYY-MM-DD)');
    return v;
  };

  // Own photo upload (multipart: photo, caption, takenOn, setCover)
  r.post('/plants/:id/photos', upload.single('photo'), async (req, res) => {
    const plant = await getOwnedPlant(db, req.user.id, req.params.id);
    if (!req.file) throw badRequest('Choose a photo to upload');
    const mime = sniff(req.file.buffer);
    if (!mime) throw badRequest('That file is not a supported image (JPEG, PNG, WebP, GIF or HEIC)');
    const date = takenOn(req.body?.takenOn, req);
    const fileName = await photoStore.save(req.file.buffer, { ext: TYPES[mime], mime });
    const { lastInsertRowid } = await db.run(`INSERT INTO photos (user_id, plant_id, kind, file_name, mime_type, caption, taken_on)
      VALUES (?, ?, 'upload', ?, ?, ?, ?)`, req.user.id, plant.id, fileName, mime, text(req.body?.caption, 500), date);
    if (truthy(req.body?.setCover) || !plant.cover_photo_id) await setCover(req.user.id, plant.id, lastInsertRowid);
    res.status(201).json(photoJson(await getPhoto(req.user.id, lastInsertRowid)));
  });

  // Web image (from image search, or a pasted address)
  r.post('/plants/:id/photos/web', async (req, res) => {
    const plant = await getOwnedPlant(db, req.user.id, req.params.id);
    const b = req.body ?? {};
    const url = httpUrl(b.url, 'url', { required: true });
    const { lastInsertRowid } = await db.run(`INSERT INTO photos
      (user_id, plant_id, kind, url, thumb_url, caption, taken_on, credit, license, license_url, source_url)
      VALUES (?, ?, 'web', ?, ?, ?, ?, ?, ?, ?, ?)`,
      req.user.id, plant.id, url, httpUrl(b.thumbUrl, 'thumbUrl'), text(b.caption, 500), b.takenOn ? takenOn(b.takenOn, req) : null,
      text(b.credit, 300), text(b.license, 100), httpUrl(b.licenseUrl, 'licenseUrl'), httpUrl(b.sourceUrl, 'sourceUrl'),
    );
    if (truthy(b.setCover) || !plant.cover_photo_id) await setCover(req.user.id, plant.id, lastInsertRowid);
    res.status(201).json(photoJson(await getPhoto(req.user.id, lastInsertRowid)));
  });

  r.patch('/photos/:id', async (req, res) => {
    const p = await getPhoto(req.user.id, req.params.id);
    const b = req.body ?? {};
    const caption = b.caption !== undefined ? text(b.caption, 500) : p.caption;
    const date = b.takenOn !== undefined ? (b.takenOn ? takenOn(b.takenOn, req) : null) : p.taken_on;
    const credit = b.credit !== undefined ? text(b.credit, 300) : p.credit;
    const license = b.license !== undefined ? text(b.license, 100) : p.license;
    await db.run('UPDATE photos SET caption = ?, taken_on = ?, credit = ?, license = ? WHERE id = ? AND user_id = ?', caption, date, credit, license, p.id, req.user.id);
    res.json(photoJson(await getPhoto(req.user.id, p.id)));
  });

  r.delete('/photos/:id', async (req, res) => {
    const p = await getPhoto(req.user.id, req.params.id);
    await db.batch([
      ['UPDATE plants SET cover_photo_id = NULL WHERE cover_photo_id = ? AND user_id = ?', p.id, req.user.id],
      ['DELETE FROM photos WHERE id = ? AND user_id = ?', p.id, req.user.id],
    ]);
    if (p.kind === 'upload' && p.file_name) await photoStore.remove(p.file_name).catch(() => {});
    res.status(204).end();
  });

  r.post('/photos/:id/cover', async (req, res) => {
    const p = await getPhoto(req.user.id, req.params.id);
    await setCover(req.user.id, p.plant_id, p.id);
    res.json(plantJson(await getOwnedPlant(db, req.user.id, p.plant_id)));
  });

  // Uploaded files are served through the API so only their owner can see them.
  r.get('/photos/:id/file', async (req, res) => {
    const p = await getPhoto(req.user.id, req.params.id);
    if (p.kind !== 'upload') return res.redirect(p.url);
    const stream = await photoStore.open(p.file_name);
    if (!stream) return res.status(404).json({ error: 'Photo file missing' });
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'private, max-age=86400');
    res.type(p.mime_type || 'application/octet-stream');
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });

  return r;
}
