// Builds the app from environment variables. Used by `npm start` (src/server.js) and Vercel (api/index.js).
import path from 'node:path';
import { openDb, dbConfigFromEnv } from './db.js';
import { localPhotoStore, blobPhotoStore, blobConfigured } from './photo-store.js';
import { createApp } from './app.js';

export async function buildApp(env = process.env) {
  const onVercel = Boolean(env.VERCEL);
  const dbConfig = dbConfigFromEnv(env);
  const setupProblems = [];

  // Vercel's disk is wiped between requests, so a hosted database and Blob storage are required there.
  if (onVercel && !dbConfig.hosted) setupProblems.push('database (connect Turso: TURSO_DATABASE_URL)');
  if (onVercel && !blobConfigured(env)) setupProblems.push('photo storage (connect a Vercel Blob store)');

  const db = onVercel && !dbConfig.hosted ? openDb({ url: ':memory:' }) : openDb(dbConfig);
  const photoStore = blobConfigured(env)
    ? await blobPhotoStore(env)
    : localPhotoStore(path.join(path.resolve(env.DATA_DIR || './data'), 'uploads'));

  // Shown in Settings so a switch to a different (empty) database is easy to spot. Host name only, never the token.
  let dbLabel = 'local file';
  if (dbConfig.hosted) {
    try { dbLabel = new URL(dbConfig.url).hostname; } catch { dbLabel = 'hosted database'; }
  }
  const app = createApp({ db, photoStore, env, setupProblems, dbLabel });
  return { app, db, dbConfig, photoStore };
}
