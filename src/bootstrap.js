// Builds the app from environment variables. Used by `npm start` (src/server.js) and Vercel (api/index.js).
import path from 'node:path';
import { openDb, dbConfigFromEnv } from './db.js';
import { localPhotoStore, blobPhotoStore, blobConfigured } from './photo-store.js';
import { createApp } from './app.js';

/** A throw-away copy made for one deployment by Vercel's Turso connection (host starts with "dpl-"). */
export function isPerDeploymentCopy(url) {
  try {
    return new URL(url).hostname.toLowerCase().startsWith('dpl-');
  } catch {
    return false;
  }
}

/** What still needs connecting before the app may run (constitution VI: never run on data that will vanish). */
export function setupProblemsFor(env, dbConfig) {
  const problems = [];
  if (!env.VERCEL) return problems;
  // Vercel's disk is wiped between requests, so a hosted database and Blob storage are required there.
  if (!dbConfig.hosted) problems.push('database (connect Turso: TURSO_DATABASE_URL)');
  // The live app must use the same database after every update, never a per-deployment copy.
  else if (env.VERCEL_ENV === 'production' && !dbConfig.pinned && isPerDeploymentCopy(dbConfig.url)) problems.push('APP_DATABASE_URL');
  if (!blobConfigured(env)) problems.push('photo storage (connect a Vercel Blob store)');
  return problems;
}

export async function buildApp(env = process.env) {
  const onVercel = Boolean(env.VERCEL);
  const dbConfig = dbConfigFromEnv(env);
  const setupProblems = setupProblemsFor(env, dbConfig);

  const db = onVercel && !dbConfig.hosted ? openDb({ url: ':memory:' }) : openDb(dbConfig);
  const dataDir = path.resolve(env.DATA_DIR || './data');
  const photoStore = blobConfigured(env) ? await blobPhotoStore(env) : localPhotoStore(path.join(dataDir, 'uploads'));
  const backupStore = blobConfigured(env) ? await blobPhotoStore(env, { prefix: 'backups/' }) : localPhotoStore(path.join(dataDir, 'backups'));

  // Shown in Settings so a switch to a different (empty) database is easy to spot. Host name only, never the token.
  let dbLabel = 'local file';
  if (dbConfig.hosted) {
    try { dbLabel = new URL(dbConfig.url).hostname; } catch { dbLabel = 'hosted database'; }
  }
  const app = createApp({ db, photoStore, backupStore, env, setupProblems, dbLabel });
  return { app, db, dbConfig, photoStore, backupStore };
}
