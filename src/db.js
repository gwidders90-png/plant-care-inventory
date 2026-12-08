// Database: libSQL (SQLite-compatible). The same SQL runs against
//   • a local file (default, for `npm start`), or
//   • a hosted Turso database (on Vercel: TURSO_DATABASE_URL + TURSO_AUTH_TOKEN).
// Every table that holds user data has a user_id column, so adding login later needs no migration.
import { createClient } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_USER_ID = 1;

// Foreign keys are declared for documentation; child rows are deleted explicitly by the routes,
// because PRAGMA foreign_keys does not carry across requests on a hosted database.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL DEFAULT 'Gardener',
  email       TEXT UNIQUE,
  hemisphere  TEXT NOT NULL DEFAULT 'north' CHECK (hemisphere IN ('north', 'south')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plants (
  id              INTEGER PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id),
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  nickname        TEXT,
  scientific_name TEXT,
  location        TEXT,
  growing_in      TEXT CHECK (growing_in IS NULL OR growing_in IN ('ground', 'pot', 'raised_bed', 'indoors')),
  planted_on      TEXT,
  notes           TEXT,
  cover_photo_id  INTEGER,
  care            TEXT NOT NULL DEFAULT '{"fields":{},"importedFrom":[]}',
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_plants_user ON plants(user_id);

CREATE TABLE IF NOT EXISTS care_tasks (
  id                    INTEGER PRIMARY KEY,
  user_id               INTEGER NOT NULL REFERENCES users(id),
  plant_id              INTEGER NOT NULL REFERENCES plants(id),
  type                  TEXT NOT NULL CHECK (type IN ('water', 'feed', 'prune', 'repot', 'pest_check', 'harvest', 'custom')),
  title                 TEXT NOT NULL,
  interval_days         INTEGER CHECK (interval_days IS NULL OR interval_days > 0),
  winter_interval_days  INTEGER CHECK (winter_interval_days IS NULL OR winter_interval_days > 0),
  next_due              TEXT,
  last_done             TEXT,
  notes                 TEXT,
  created_at            TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON care_tasks(user_id, next_due);
CREATE INDEX IF NOT EXISTS idx_tasks_plant ON care_tasks(plant_id);

CREATE TABLE IF NOT EXISTS care_log (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id),
  plant_id    INTEGER NOT NULL REFERENCES plants(id),
  task_id     INTEGER REFERENCES care_tasks(id),
  action      TEXT NOT NULL CHECK (action IN ('done', 'skipped')),
  on_date     TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_log_plant ON care_log(plant_id);

CREATE TABLE IF NOT EXISTS photos (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  plant_id     INTEGER NOT NULL REFERENCES plants(id),
  kind         TEXT NOT NULL CHECK (kind IN ('upload', 'web')),
  file_name    TEXT,
  mime_type    TEXT,
  url          TEXT,
  thumb_url    TEXT,
  caption      TEXT,
  taken_on     TEXT,
  credit       TEXT,
  license      TEXT,
  license_url  TEXT,
  source_url   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_photos_plant ON photos(plant_id);
`;

/** Work out which database to use from the environment. */
export function dbConfigFromEnv(env = process.env) {
  const url = env.TURSO_DATABASE_URL || env.DATABASE_URL || env.LIBSQL_URL;
  if (url) return { url, authToken: env.TURSO_AUTH_TOKEN || env.DATABASE_AUTH_TOKEN || env.LIBSQL_AUTH_TOKEN, hosted: true };
  const dir = path.resolve(env.DATA_DIR || './data');
  return { url: `file:${path.join(dir, 'plants.db')}`, hosted: false, dir };
}

function toObjects(rs) {
  return rs.rows.map((row) => Object.fromEntries(rs.columns.map((c, i) => [c, row[i]])));
}

/**
 * Open the database. Returns a small async wrapper:
 *   await db.get(sql, ...args)  → first row or undefined
 *   await db.all(sql, ...args)  → rows
 *   await db.run(sql, ...args)  → { lastInsertRowid, changes }
 *   await db.ready              → resolves once the schema exists
 */
export function openDb({ url = ':memory:', authToken } = {}) {
  if (url.startsWith('file:')) fs.mkdirSync(path.dirname(url.slice(5)), { recursive: true });
  const client = createClient({ url, authToken });
  const exec = async (sql, args) => client.execute({ sql, args: args.map((a) => (a === undefined ? null : a)) });
  const db = {
    client,
    async get(sql, ...args) { return toObjects(await exec(sql, args))[0]; },
    async all(sql, ...args) { return toObjects(await exec(sql, args)); },
    async run(sql, ...args) {
      const rs = await exec(sql, args);
      return { lastInsertRowid: rs.lastInsertRowid == null ? null : Number(rs.lastInsertRowid), changes: rs.rowsAffected };
    },
    /** Run several statements as one atomic batch. */
    async batch(statements) {
      return client.batch(statements.map(([sql, ...args]) => ({ sql, args })), 'write');
    },
    close() { client.close(); },
  };
  db.ready = (async () => {
    await client.executeMultiple(SCHEMA);
    await client.execute({ sql: "INSERT OR IGNORE INTO users (id, name) VALUES (?, 'Gardener')", args: [DEFAULT_USER_ID] });
  })();
  // Avoid an unhandled rejection before anyone awaits ready; callers still see the error.
  db.ready.catch(() => {});
  return db;
}
