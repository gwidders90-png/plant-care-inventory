import { Router } from 'express';
import { badRequest, notFound } from '../http-errors.js';
import { taskJson } from '../serialize.js';
import { getOwnedPlant } from './plants.js';
import { TASK_TYPES, buildAgenda, completeTask, isISODate, nextDateForMonth, snoozeTask, alignedNext, alignUpcoming } from '../schedule.js';
import { requestToday } from '../local-date.js';
import { buildIcs } from '../ics.js';

function intOrNull(v, name) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 3650) throw badRequest(`${name} must be a whole number of days between 1 and 3650`);
  return n;
}

/** Validate task input (data-model.md care_tasks.*) into column values. */
function validateTask(b, { partial }) {
  const out = {};
  if (!partial || b.type !== undefined) {
    if (!Object.hasOwn(TASK_TYPES, b.type)) throw badRequest(`type must be one of ${Object.keys(TASK_TYPES).join(', ')}`);
    out.type = b.type;
  }
  if (b.title !== undefined) {
    if (b.title !== null && typeof b.title !== 'string') throw badRequest('title must be text');
    const t = b.title?.trim();
    if (t && t.length > 120) throw badRequest('title must be 120 characters or fewer');
    if (t) out.title = t;
  }
  if (b.intervalDays !== undefined) out.interval_days = intOrNull(b.intervalDays, 'intervalDays');
  if (b.winterIntervalDays !== undefined) out.winter_interval_days = intOrNull(b.winterIntervalDays, 'winterIntervalDays');
  if (b.nextDue !== undefined) {
    if (b.nextDue && !isISODate(b.nextDue)) throw badRequest('nextDue must be a date (YYYY-MM-DD)');
    out.next_due = b.nextDue || null;
  }
  if (b.notes !== undefined) out.notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 2000) || null : null;
  return out;
}

const isLinedUp = (user, t) => Boolean(user.align_watering) && t.type === 'water' && Boolean(t.interval_days);

/** Next dates after completing a task, keeping lined-up watering in step. */
export function nextAfterDone(user, task, date) {
  return isLinedUp(user, task)
    ? alignedNext(task, date, user.watering_anchor || date, user.hemisphere)
    : completeTask(task, date, user.hemisphere);
}

/** Move every upcoming lined-up watering task onto the shared days. Returns how many moved. */
export async function lineUpWatering(db, user, today) {
  if (!user.align_watering) return 0;
  const anchor = user.watering_anchor || today;
  const rows = await db.all("SELECT * FROM care_tasks WHERE user_id = ? AND type = 'water' AND interval_days IS NOT NULL AND next_due > ?", user.id, today);
  const moves = rows
    .map((t) => [t, alignUpcoming(t, anchor, today, user.hemisphere)])
    .filter(([t, d]) => d !== t.next_due);
  if (moves.length) await db.batch(moves.map(([t, d]) => ['UPDATE care_tasks SET next_due = ? WHERE id = ? AND user_id = ?', d, t.id, user.id]));
  return moves.length;
}

export function tasksRouter({ db, today }) {
  const r = Router();
  const todayStr = (req) => requestToday(req, today());
  const getTask = async (userId, id) => {
    const t = await db.get('SELECT t.*, p.name AS plant_name FROM care_tasks t JOIN plants p ON p.id = t.plant_id WHERE t.id = ? AND t.user_id = ?', Number(id), userId);
    if (!t) throw notFound('Task not found');
    return t;
  };

  r.get('/tasks/agenda', async (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 60);
    const rows = await db.all(`SELECT t.*, p.name AS plant_name FROM care_tasks t JOIN plants p ON p.id = t.plant_id
      WHERE t.user_id = ? AND t.next_due IS NOT NULL`, req.user.id);
    const a = buildAgenda(rows, todayStr(req), days);
    res.json({ today: a.today, overdue: a.overdue.map(taskJson), dueToday: a.dueToday.map(taskJson), upcoming: a.upcoming.map(taskJson) });
  });

  r.post('/plants/:id/tasks', async (req, res) => {
    const p = await getOwnedPlant(db, req.user.id, req.params.id);
    const b = req.body ?? {};
    const v = validateTask(b, { partial: false });
    if (b.month !== undefined && b.month !== null && b.month !== '') {
      const m = Number(b.month);
      if (!Number.isInteger(m) || m < 1 || m > 12) throw badRequest('month must be 1–12');
      if (!v.next_due) v.next_due = nextDateForMonth(m, todayStr(req), req.user.hemisphere);
    }
    v.title ??= TASK_TYPES[v.type];
    v.next_due ??= todayStr(req);
    if (isLinedUp(req.user, v) && v.next_due > todayStr(req)) {
      v.next_due = alignUpcoming(v, req.user.watering_anchor || todayStr(req), todayStr(req), req.user.hemisphere);
    }
    const cols = Object.keys(v);
    const { lastInsertRowid } = await db.run(
      `INSERT INTO care_tasks (user_id, plant_id, ${cols.join(', ')}) VALUES (?, ?, ${cols.map(() => '?').join(', ')})`,
      req.user.id, p.id, ...cols.map((c) => v[c]));
    res.status(201).json(taskJson(await getTask(req.user.id, lastInsertRowid)));
  });

  r.patch('/tasks/:id', async (req, res) => {
    const t = await getTask(req.user.id, req.params.id);
    const v = validateTask(req.body ?? {}, { partial: true });
    const cols = Object.keys(v);
    if (cols.length) await db.run(`UPDATE care_tasks SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ? AND user_id = ?`, ...cols.map((c) => v[c]), t.id, req.user.id);
    res.json(taskJson(await getTask(req.user.id, t.id)));
  });

  r.delete('/tasks/:id', async (req, res) => {
    const t = await getTask(req.user.id, req.params.id);
    await db.batch([
      ['UPDATE care_log SET task_id = NULL WHERE task_id = ? AND user_id = ?', t.id, req.user.id],
      ['DELETE FROM care_tasks WHERE id = ? AND user_id = ?', t.id, req.user.id],
    ]);
    res.status(204).end();
  });

  r.post('/tasks/:id/complete', async (req, res) => {
    const t = await getTask(req.user.id, req.params.id);
    const date = req.body?.date ?? todayStr(req);
    if (!isISODate(date)) throw badRequest('date must be YYYY-MM-DD');
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1000) || null : null;
    const next = nextAfterDone(req.user, t, date);
    await db.batch([
      ['UPDATE care_tasks SET last_done = ?, next_due = ? WHERE id = ? AND user_id = ?', next.last_done, next.next_due, t.id, req.user.id],
      ["INSERT INTO care_log (user_id, plant_id, task_id, action, on_date, note) VALUES (?, ?, ?, 'done', ?, ?)", req.user.id, t.plant_id, t.id, date, note],
    ]);
    res.json(taskJson(await getTask(req.user.id, t.id)));
  });

  r.post('/tasks/align', async (req, res) => {
    res.json({ moved: await lineUpWatering(db, req.user, todayStr(req)) });
  });

  // Tick off every watering task that is due today or overdue, in one go.
  r.post('/tasks/water-all', async (req, res) => {
    const date = req.body?.date ?? todayStr(req);
    if (!isISODate(date)) throw badRequest('date must be YYYY-MM-DD');
    const due = await db.all("SELECT * FROM care_tasks WHERE user_id = ? AND type = 'water' AND next_due IS NOT NULL AND next_due <= ?", req.user.id, date);
    if (due.length) {
      await db.batch(due.flatMap((t) => {
        const next = nextAfterDone(req.user, t, date);
        return [
          ['UPDATE care_tasks SET last_done = ?, next_due = ? WHERE id = ? AND user_id = ?', next.last_done, next.next_due, t.id, req.user.id],
          ["INSERT INTO care_log (user_id, plant_id, task_id, action, on_date) VALUES (?, ?, ?, 'done', ?)", req.user.id, t.plant_id, t.id, date],
        ];
      }));
    }
    res.json({ done: due.map((t) => t.id) });
  });

  r.post('/tasks/:id/snooze', async (req, res) => {
    const t = await getTask(req.user.id, req.params.id);
    const days = Number(req.body?.days ?? 1);
    if (!Number.isInteger(days) || days < 1 || days > 365) throw badRequest('days must be 1–365');
    const { next_due } = snoozeTask(t, days, todayStr(req));
    await db.run('UPDATE care_tasks SET next_due = ? WHERE id = ? AND user_id = ?', next_due, t.id, req.user.id);
    res.json(taskJson(await getTask(req.user.id, t.id)));
  });

  r.get('/calendar.ics', async (req, res) => {
    const rows = await db.all(`SELECT t.*, p.name AS plant_name, p.location AS plant_location FROM care_tasks t JOIN plants p ON p.id = t.plant_id
      WHERE t.user_id = ? AND t.next_due IS NOT NULL ORDER BY t.next_due`, req.user.id);
    res.set('Content-Type', 'text/calendar; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="plant-care.ics"');
    res.send(buildIcs(rows, { host: req.hostname || 'localhost' }));
  });

  return r;
}
