// Pure scheduling logic. Dates are 'YYYY-MM-DD' strings in the garden's local time.

const DAY_MS = 86_400_000;

export const TASK_TYPES = {
  water: 'Water',
  feed: 'Feed',
  prune: 'Prune',
  repot: 'Repot',
  pest_check: 'Check for pests',
  harvest: 'Harvest',
  custom: 'Care task',
};

/** Today's date in local time as YYYY-MM-DD. */
export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isISODate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function toUTC(iso) {
  return Date.parse(`${iso}T00:00:00Z`);
}

export function addDays(iso, days) {
  return new Date(toUTC(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  return Math.round((toUTC(toIso) - toUTC(fromIso)) / DAY_MS);
}

/** Month number 1–12 of an ISO date. */
export function monthOf(iso) {
  return Number(iso.slice(5, 7));
}

/** Winter = the three coldest months: Dec–Feb in the north, Jun–Aug in the south. */
export function isWinter(iso, hemisphere = 'north') {
  const m = monthOf(iso);
  return hemisphere === 'south' ? m >= 6 && m <= 8 : m === 12 || m <= 2;
}

/** The repeat interval that applies on a given date, or null for a one-off task. */
export function intervalFor(task, onDate, hemisphere = 'north') {
  const normal = task.interval_days ?? null;
  if (normal == null) return null;
  if (task.winter_interval_days && isWinter(onDate, hemisphere)) return task.winter_interval_days;
  return normal;
}

/**
 * Mark a task done on `doneOn`. Returns the new { last_done, next_due }.
 * The next date counts from the day it was actually done (early or late).
 */
export function completeTask(task, doneOn, hemisphere = 'north') {
  const interval = intervalFor(task, doneOn, hemisphere);
  return { last_done: doneOn, next_due: interval == null ? null : addDays(doneOn, interval) };
}

/** Push a task back by `days`, counting from today if it is already overdue. */
export function snoozeTask(task, days, today) {
  const base = task.next_due && task.next_due > today ? task.next_due : today;
  return { next_due: addDays(base, days) };
}

/**
 * Next first-of-month for a month-based job (e.g. "prune in February").
 * Months in the library are written for the northern hemisphere and shift 6 months for the south.
 */
export function nextDateForMonth(month, today, hemisphere = 'north') {
  let m = Number(month);
  if (hemisphere === 'south') m = ((m + 5) % 12) + 1;
  let year = Number(today.slice(0, 4));
  const current = monthOf(today);
  if (m < current) year += 1;
  if (m === current) return today; // already in that month: due now
  return `${year}-${String(m).padStart(2, '0')}-01`;
}

/** Split tasks into overdue / due today / upcoming within `days`. Tasks without next_due are skipped. */
export function buildAgenda(tasks, today, days = 7) {
  const horizon = addDays(today, days);
  const agenda = { today, overdue: [], dueToday: [], upcoming: [] };
  const sorted = [...tasks].filter((t) => t.next_due).sort((a, b) => a.next_due.localeCompare(b.next_due));
  for (const t of sorted) {
    if (t.next_due < today) agenda.overdue.push({ ...t, daysOverdue: daysBetween(t.next_due, today) });
    else if (t.next_due === today) agenda.dueToday.push(t);
    else if (t.next_due <= horizon) agenda.upcoming.push({ ...t, inDays: daysBetween(today, t.next_due) });
  }
  return agenda;
}

// ── Lined-up watering days ─────────────────────────────────────────────────────
// Shared watering days are anchor + k × interval. Every interval uses the same anchor, so a 6-day
// plant's days are also 3-day days.

/** The shared day nearest to `target` for this interval (ties → the earlier day). */
export function alignedDate(target, anchor, interval) {
  const diff = daysBetween(anchor, target);
  const k = Math.floor(diff / interval);
  const lower = addDays(anchor, k * interval);
  const upper = addDays(lower, interval);
  return daysBetween(lower, target) <= daysBetween(target, upper) ? lower : upper;
}

/**
 * Next due date for a lined-up task completed on `doneOn`: the shared day nearest to the normal
 * next date, and always at least one day after `doneOn`.
 */
export function alignedNext(task, doneOn, anchor, hemisphere = 'north') {
  const interval = intervalFor(task, doneOn, hemisphere);
  if (interval == null) return { last_done: doneOn, next_due: null };
  let next = alignedDate(addDays(doneOn, interval), anchor, interval);
  if (next <= doneOn) next = addDays(next, interval);
  return { last_done: doneOn, next_due: next };
}

/** Where an upcoming task moves to when lining up (never before today). */
export function alignUpcoming(task, anchor, today, hemisphere = 'north') {
  const interval = intervalFor(task, task.next_due, hemisphere);
  if (interval == null || !task.next_due) return task.next_due;
  let d = alignedDate(task.next_due, anchor, interval);
  while (d < today) d = addDays(d, interval);
  return d;
}
