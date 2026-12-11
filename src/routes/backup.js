// Backup & restore (constitution II: everything is scoped to req.user).
// A backup is one JSON file with your settings, plants, care tasks, care log and photo details.
// Uploaded photo files stay in photo storage; the backup records their keys so they reappear after a
// restore into the same app. Restore REPLACES this user's plants; it never deletes photo files.
import { Router } from 'express';
import { badRequest, notFound } from '../http-errors.js';
import { isISODate } from '../schedule.js';
import { backupUser, listBackups, KEEP_DAYS } from '../auto-backup.js';

export const BACKUP_FORMAT = 'track-my-leaf-babies-backup';

const PLANT_COLS = ['name', 'nickname', 'scientific_name', 'location', 'growing_in', 'planted_on', 'notes', 'care', 'created_at', 'updated_at'];
const TASK_COLS = ['type', 'title', 'interval_days', 'winter_interval_days', 'next_due', 'last_done', 'notes', 'created_at'];
const LOG_COLS = ['action', 'on_date', 'note', 'created_at'];
const PHOTO_COLS = ['kind', 'file_name', 'mime_type', 'url', 'thumb_url', 'caption', 'taken_on', 'credit', 'license', 'license_url', 'source_url', 'created_at'];
const SETTING_COLS = ['name', 'hemisphere', 'align_watering', 'watering_anchor', 'location_name', 'latitude', 'longitude', 'timezone', 'frost_threshold', 'heat_threshold', 'daily_summary'];

const pick = (row, cols) => Object.fromEntries(cols.map((c) => [c, row?.[c] ?? null]));
const insert = (table, cols) => `INSERT INTO ${table} (user_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`;

export async function exportBackup(db, user) {
  const all = (t) => db.all(`SELECT * FROM ${t} WHERE user_id = ? ORDER BY id`, user.id);
  const [plants, tasks, log, photos] = await Promise.all([all('plants'), all('care_tasks'), all('care_log'), all('photos')]);
  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: pick(user, SETTING_COLS),
    plants: plants.map((p) => ({ id: p.id, cover_photo_id: p.cover_photo_id, ...pick(p, PLANT_COLS) })),
    tasks: tasks.map((t) => ({ id: t.id, plant_id: t.plant_id, ...pick(t, TASK_COLS) })),
    log: log.map((l) => ({ plant_id: l.plant_id, task_id: l.task_id, ...pick(l, LOG_COLS) })),
    photos: photos.map((p) => ({ id: p.id, plant_id: p.plant_id, ...pick(p, PHOTO_COLS) })),
  };
}

function check(b) {
  if (b?.format !== BACKUP_FORMAT || b.version !== 1) throw badRequest('This is not a Track My Leaf Babies backup file');
  for (const k of ['plants', 'tasks', 'log', 'photos']) if (!Array.isArray(b[k])) throw badRequest(`Backup file is damaged (${k} missing)`);
  if (b.plants.length > 5000 || b.tasks.length > 20000 || b.log.length > 200000 || b.photos.length > 20000) throw badRequest('Backup file is too large');
}

/** Replace this user's data with the backup. Returns counts. */
export async function restoreBackup(db, user, b) {
  check(b);
  const before = Object.fromEntries(await Promise.all(['plants', 'care_tasks', 'care_log', 'photos']
    .map(async (t) => [t, (await db.all(`SELECT id FROM ${t} WHERE user_id = ?`, user.id)).map((r) => r.id)])));
  const created = { plants: [], care_tasks: [], care_log: [], photos: [] };
  const add = async (table, cols, row, extra = {}) => {
    const keys = [...Object.keys(extra), ...cols];
    const { lastInsertRowid } = await db.run(insert(table, keys), user.id, ...Object.values(extra), ...cols.map((c) => row[c] ?? null));
    created[table].push(lastInsertRowid);
    return lastInsertRowid;
  };
  try {
    const plantMap = new Map();
    for (const p of b.plants) {
      if (typeof p.name !== 'string' || !p.name.trim()) throw badRequest('Backup file has a plant without a name');
      plantMap.set(p.id, await add('plants', PLANT_COLS, { ...p, care: typeof p.care === 'string' ? p.care : JSON.stringify(p.care ?? { fields: {}, importedFrom: [] }) }));
    }
    const taskMap = new Map();
    for (const t of b.tasks) {
      if (!plantMap.has(t.plant_id)) continue;
      taskMap.set(t.id, await add('care_tasks', TASK_COLS, t, { plant_id: plantMap.get(t.plant_id) }));
    }
    for (const l of b.log) {
      if (!plantMap.has(l.plant_id)) continue;
      await add('care_log', LOG_COLS, l, { plant_id: plantMap.get(l.plant_id), task_id: taskMap.get(l.task_id) ?? null });
    }
    const photoMap = new Map();
    for (const ph of b.photos) {
      if (!plantMap.has(ph.plant_id)) continue;
      photoMap.set(ph.id, await add('photos', PHOTO_COLS, ph, { plant_id: plantMap.get(ph.plant_id) }));
    }
    const covers = b.plants.filter((p) => photoMap.has(p.cover_photo_id))
      .map((p) => ['UPDATE plants SET cover_photo_id = ? WHERE id = ? AND user_id = ?', photoMap.get(p.cover_photo_id), plantMap.get(p.id), user.id]);
    if (covers.length) await db.batch(covers);
  } catch (err) {
    // Undo the partial restore; the plants you had before are untouched.
    await db.batch(['care_log', 'photos', 'care_tasks', 'plants'].flatMap((t) => created[t].map((id) => [`DELETE FROM ${t} WHERE id = ? AND user_id = ?`, id, user.id])));
    throw err;
  }
  // Everything is in: now remove what was there before (rows only – photo files are kept).
  await db.batch(['care_log', 'photos', 'care_tasks', 'plants'].flatMap((t) => before[t].map((id) => [`DELETE FROM ${t} WHERE id = ? AND user_id = ?`, id, user.id])));
  if (b.settings && typeof b.settings === 'object') {
    const s = pick(b.settings, SETTING_COLS);
    const cols = SETTING_COLS.filter((c) => s[c] !== null && c !== 'name');
    if (cols.length) await db.run(`UPDATE users SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => s[c]), user.id).catch(() => {});
  }
  return { plants: created.plants.length, tasks: created.care_tasks.length, photos: created.photos.length };
}

export function backupRouter({ db, dbLabel, backupStore, today }) {
  const r = Router();

  r.get('/backup/info', async (req, res) => {
    const count = async (t) => (await db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`, req.user.id)).n;
    const database = dbLabel ?? 'local';
    res.json({
      database,
      // Vercel's Turso connection can give each deployment its own throw-away copy (named dpl-…);
      // anything saved there disappears from view at the next update.
      perDeploymentCopy: /^dpl-/i.test(database),
      plants: await count('plants'),
      tasks: await count('care_tasks'),
      photos: await count('photos'),
    });
  });

  r.get('/backup', async (req, res) => {
    const backup = await exportBackup(db, req.user);
    const date = new Date().toISOString().slice(0, 10);
    res.set('Content-Disposition', `attachment; filename="leaf-babies-backup-${date}.json"`);
    res.set('Cache-Control', 'no-store');
    res.json(backup);
  });

  // Automatic daily backups kept in private storage.
  r.get('/backup/auto', async (req, res) => {
    if (!backupStore) return res.json({ enabled: false, keepDays: KEEP_DAYS, backups: [] });
    const list = await listBackups(backupStore, req.user.id);
    res.json({ enabled: true, keepDays: KEEP_DAYS, backups: list.map((b) => ({ date: b.date, size: b.size, savedAt: b.uploadedAt })) });
  });

  r.post('/backup/auto', async (req, res) => {
    if (!backupStore) throw badRequest('Backup storage is not set up');
    const result = await backupUser({ db, store: backupStore, user: req.user, now: today(), overwrite: true });
    if (!result.saved) throw badRequest('There are no plants to back up yet');
    res.status(201).json(result);
  });

  r.get('/backup/auto/:date', async (req, res) => {
    if (!backupStore || !isISODate(req.params.date)) throw notFound('Backup not found');
    const b = (await listBackups(backupStore, req.user.id)).find((x) => x.date === req.params.date);
    const stream = b && (await backupStore.open(b.key));
    if (!stream) throw notFound('Backup not found');
    res.set('Content-Type', 'application/json');
    res.set('Content-Disposition', `attachment; filename="leaf-babies-backup-${b.date}.json"`);
    res.set('Cache-Control', 'no-store');
    stream.pipe(res);
  });

  r.post('/backup/restore', async (req, res) => {
    if (req.body?.confirm !== true) throw badRequest('Restoring replaces your current plants; send confirm: true');
    res.json(await restoreBackup(db, req.user, req.body.backup));
  });

  return r;
}
