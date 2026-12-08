// Database setup. Uses Node's built-in SQLite (no native dependencies).
// Every table that holds user data has a user_id column, so adding login later needs no migration.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_USER_ID = 1;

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
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
  user_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plant_id              INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS care_log (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plant_id    INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
  task_id     INTEGER REFERENCES care_tasks(id) ON DELETE SET NULL,
  action      TEXT NOT NULL CHECK (action IN ('done', 'skipped')),
  on_date     TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS photos (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plant_id     INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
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

/** Open (or create) the database and make sure the schema and default user exist. */
export function openDb(file = ':memory:') {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  db.prepare("INSERT OR IGNORE INTO users (id, name) VALUES (?, 'Gardener')").run(DEFAULT_USER_ID);
  return db;
}

/** Run fn inside a transaction. */
export function tx(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
