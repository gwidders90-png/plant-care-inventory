import { Router } from 'express';
import { badRequest, notFound } from '../http-errors.js';
import { plantJson, photoJson, taskJson } from '../serialize.js';
import { isISODate } from '../schedule.js';
import { applyEdits, mergeImport, parseCare, CARE_FIELDS } from '../care-profile.js';

const GROWING_IN = ['ground', 'pot', 'raised_bed', 'indoors'];
const TEXT_FIELDS = { nickname: 100, scientificName: 150, location: 300, notes: 5000 };
const COLUMNS = { name: 'name', nickname: 'nickname', scientificName: 'scientific_name', location: 'location', growingIn: 'growing_in', plantedOn: 'planted_on', notes: 'notes' };

/** Validate plant input (data-model.md plants.*). Returns a column → value map. */
function validatePlant(body, { partial }) {
  const out = {};
  const b = body ?? {};
  if (!partial || b.name !== undefined) {
    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name) throw badRequest('Plant name is required');
    if (name.length > 100) throw badRequest('Plant name must be 100 characters or fewer');
    out.name = name;
  }
  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (b[key] === undefined) continue;
    if (b[key] !== null && typeof b[key] !== 'string') throw badRequest(`${key} must be text`);
    const v = b[key]?.trim() || null;
    if (v && v.length > max) throw badRequest(`${key} must be ${max} characters or fewer`);
    out[COLUMNS[key]] = v;
  }
  if (b.growingIn !== undefined) {
    if (b.growingIn && !GROWING_IN.includes(b.growingIn)) throw badRequest(`growingIn must be one of ${GROWING_IN.join(', ')}`);
    out.growing_in = b.growingIn || null;
  }
  if (b.plantedOn !== undefined) {
    if (b.plantedOn && !isISODate(b.plantedOn)) throw badRequest('plantedOn must be a date (YYYY-MM-DD)');
    out.planted_on = b.plantedOn || null;
  }
  return out;
}

export async function getOwnedPlant(db, userId, id) {
  const p = await db.get('SELECT * FROM plants WHERE id = ? AND user_id = ?', Number(id), userId);
  if (!p) throw notFound('Plant not found');
  return p;
}

export function plantsRouter({ db, photoStore, sources }) {
  const r = Router();

  r.get('/plants', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const like = `%${q}%`;
    const rows = await db.all(`
      SELECT p.*, ph.kind AS c_kind, ph.url AS c_url, ph.thumb_url AS c_thumb,
        (SELECT json_object('id', t.id, 'title', t.title, 'type', t.type, 'nextDue', t.next_due)
           FROM care_tasks t WHERE t.plant_id = p.id AND t.next_due IS NOT NULL
           ORDER BY t.next_due LIMIT 1) AS next_task
      FROM plants p
      LEFT JOIN photos ph ON ph.id = p.cover_photo_id AND ph.user_id = p.user_id
      WHERE p.user_id = ? AND (? = '' OR p.name LIKE ? OR p.nickname LIKE ? OR p.location LIKE ? OR p.scientific_name LIKE ?)
      ORDER BY p.name COLLATE NOCASE`, req.user.id, q, like, like, like, like);
    res.json(rows.map((p) => ({
      id: p.id,
      name: p.name,
      nickname: p.nickname,
      scientificName: p.scientific_name,
      location: p.location,
      growingIn: p.growing_in,
      cover: p.cover_photo_id
        ? (p.c_kind === 'upload' ? `/api/photos/${p.cover_photo_id}/file` : p.c_thumb || p.c_url)
        : null,
      nextTask: p.next_task ? JSON.parse(p.next_task) : null,
    })));
  });

  r.post('/plants', async (req, res) => {
    const v = validatePlant(req.body, { partial: false });
    const cols = Object.keys(v);
    const { lastInsertRowid } = await db.run(
      `INSERT INTO plants (user_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')})`,
      req.user.id, ...cols.map((c) => v[c]));
    res.status(201).json(plantJson(await getOwnedPlant(db, req.user.id, lastInsertRowid)));
  });

  r.get('/plants/:id', async (req, res) => {
    const p = await getOwnedPlant(db, req.user.id, req.params.id);
    const [tasks, photos, log] = await Promise.all([
      db.all('SELECT * FROM care_tasks WHERE plant_id = ? AND user_id = ? ORDER BY next_due IS NULL, next_due', p.id, req.user.id),
      db.all('SELECT * FROM photos WHERE plant_id = ? AND user_id = ? ORDER BY COALESCE(taken_on, created_at) DESC, id DESC', p.id, req.user.id),
      db.all(`SELECT l.*, t.title FROM care_log l LEFT JOIN care_tasks t ON t.id = l.task_id
        WHERE l.plant_id = ? AND l.user_id = ? ORDER BY l.on_date DESC, l.id DESC LIMIT 50`, p.id, req.user.id),
    ]);
    const cover = photos.find((ph) => ph.id === p.cover_photo_id);
    res.json(plantJson(p, {
      cover: photoJson(cover),
      tasks: tasks.map(taskJson),
      photos: photos.map(photoJson),
      log: log.map((l) => ({ id: l.id, taskId: l.task_id, title: l.title, action: l.action, onDate: l.on_date, note: l.note })),
      careFields: CARE_FIELDS,
    }));
  });

  r.patch('/plants/:id', async (req, res) => {
    const p = await getOwnedPlant(db, req.user.id, req.params.id);
    const v = validatePlant(req.body, { partial: true });
    const cols = Object.keys(v);
    if (cols.length) {
      await db.run(`UPDATE plants SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
        ...cols.map((c) => v[c]), p.id, req.user.id);
    }
    res.json(plantJson(await getOwnedPlant(db, req.user.id, p.id)));
  });

  r.delete('/plants/:id', async (req, res) => {
    const p = await getOwnedPlant(db, req.user.id, req.params.id);
    const files = await db.all("SELECT file_name FROM photos WHERE plant_id = ? AND user_id = ? AND kind = 'upload'", p.id, req.user.id);
    await db.batch([
      ['DELETE FROM care_log WHERE plant_id = ? AND user_id = ?', p.id, req.user.id],
      ['DELETE FROM care_tasks WHERE plant_id = ? AND user_id = ?', p.id, req.user.id],
      ['DELETE FROM photos WHERE plant_id = ? AND user_id = ?', p.id, req.user.id],
      ['DELETE FROM plants WHERE id = ? AND user_id = ?', p.id, req.user.id],
    ]);
    await Promise.all(files.map((f) => photoStore.remove(f.file_name).catch(() => {})));
    res.status(204).end();
  });

  // ── Care advice ────────────────────────────────────────────────────────────
  r.patch('/plants/:id/care', async (req, res) => {
    const p = await getOwnedPlant(db, req.user.id, req.params.id);
    const fields = req.body?.fields;
    if (!fields || typeof fields !== 'object') throw badRequest('fields object is required');
    const care = applyEdits(parseCare(p.care), fields);
    await db.run("UPDATE plants SET care = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?", JSON.stringify(care), p.id, req.user.id);
    res.json(care);
  });

  r.post('/plants/:id/care/import', async (req, res) => {
    const p = await getOwnedPlant(db, req.user.id, req.params.id);
    const { source, id, overwrite = false } = req.body ?? {};
    if (typeof source !== 'string' || !source || id == null || id === '') throw badRequest('source and id are required');
    const imported = await sources.getCare(source, String(id));
    const fresh = await getOwnedPlant(db, req.user.id, p.id); // re-read: the lookup above may have taken a while
    const result = mergeImport(parseCare(fresh.care), imported, { overwrite: Boolean(overwrite) });
    await db.run(`UPDATE plants SET care = ?, scientific_name = COALESCE(scientific_name, ?), updated_at = datetime('now')
      WHERE id = ? AND user_id = ?`, JSON.stringify(result.care), imported.scientificName || null, p.id, req.user.id);
    // Research R1: containers dry out faster → suggest watering twice as often for pots.
    const inPot = p.growing_in === 'pot';
    const suggestedTasks = (imported.suggestedTasks ?? []).map((t) => {
      const s = { ...t };
      if (inPot && t.type === 'water' && t.intervalDays) {
        s.intervalDays = Math.max(1, Math.round(t.intervalDays / 2));
        if (t.winterIntervalDays) s.winterIntervalDays = Math.max(1, Math.round(t.winterIntervalDays / 2));
        s.note = 'Halved because this plant is in a pot';
      }
      return s;
    });
    res.json({
      care: result.care,
      changed: result.changed,
      kept: result.kept,
      suggestedTasks,
      scientificName: imported.scientificName,
      image: imported.image,
      source: imported.source,
    });
  });

  return r;
}
