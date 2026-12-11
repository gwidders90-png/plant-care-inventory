// Automatic backups (constitution VI): once a day, a full backup of each gardener's data is saved to
// private storage (the Blob store on Vercel, DATA_DIR/backups locally). The last 30 days are kept.
// Empty gardens are never backed up, so a fault can't replace good backups with empty ones.
import { exportBackup } from './routes/backup.js';
import { zonedToday } from './local-date.js';

export const KEEP_DAYS = 30;
const nameFor = (userId, day) => `user-${userId}-${day}.json`;

function parse(key) {
  const m = /user-(\d+)-(\d{4}-\d{2}-\d{2})\.json$/.exec(key);
  return m ? { userId: Number(m[1]), date: m[2] } : null;
}

/** This gardener's automatic backups, newest first. */
export async function listBackups(store, userId) {
  return (await store.list())
    .map((b) => ({ ...b, ...parse(b.key) }))
    .filter((b) => b.userId === userId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Save today's backup for one gardener. `overwrite` replaces today's (used by "Back up now"). */
export async function backupUser({ db, store, user, now = new Date(), overwrite = false, keep = KEEP_DAYS }) {
  const backup = await exportBackup(db, user);
  if (!backup.plants.length) return { saved: false, reason: 'empty' };
  const day = zonedToday(user.timezone, now);
  const existing = await listBackups(store, user.id);
  if (!overwrite && existing.some((b) => b.date === day)) return { saved: false, reason: 'exists', date: day };
  await store.saveAs(nameFor(user.id, day), Buffer.from(JSON.stringify(backup)), 'application/json', { overwrite: true });
  const older = existing.filter((b) => b.date !== day); // newest first
  for (const old of older.slice(Math.max(keep - 1, 0))) await store.remove(old.key);
  return { saved: true, date: day, plants: backup.plants.length };
}

export async function runAutoBackups({ db, store, now = new Date() }) {
  const users = await db.all('SELECT * FROM users');
  let saved = 0;
  for (const user of users) {
    try {
      if ((await backupUser({ db, store, user, now })).saved) saved += 1;
    } catch (err) {
      console.error('Automatic backup failed for user', user.id, err?.message);
    }
  }
  return { saved };
}
