// createApp wires everything together. Tests pass their own db / photoStore / resolveUser / fetch.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveUser as defaultResolveUser } from './auth.js';
import { createGate } from './gate.js';
import { createSources } from './sources/index.js';
import { meRouter } from './routes/me.js';
import { plantsRouter } from './routes/plants.js';
import { tasksRouter } from './routes/tasks.js';
import { photosRouter } from './routes/photos.js';
import { sourcesRouter } from './routes/sources.js';
import { weatherRouter } from './routes/weather.js';
import { pushRouter } from './routes/push.js';
import { backupRouter } from './routes/backup.js';
import { makeFetchJson } from './sources/http.js';
import { runDailyCheck } from './daily-check.js';
import { runAutoBackups } from './auto-backup.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp({
  db, photoStore, resolveUser = defaultResolveUser, fetchImpl, env = process.env, now, setupProblems = [], pushSender, dbLabel, backupStore,
}) {
  const app = express();
  const sources = createSources({ fetchImpl, env });
  const today = now ?? (() => new Date());
  const fetchJson = makeFetchJson(fetchImpl);
  const deps = { db, photoStore, backupStore, sources, today, fetchJson, pushSender, env, dbLabel, maxUploadBytes: env.VERCEL ? 4 * 1024 * 1024 : 10 * 1024 * 1024 };
  const gate = createGate(env, { setupProblems });

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const smallJson = express.json({ limit: '200kb' });
  const backupJson = express.json({ limit: '4mb' }); // restoring a backup file
  app.use((req, res, next) => (req.path === '/api/backup/restore' ? backupJson : smallJson)(req, res, next));
  app.use(express.static(PUBLIC_DIR));

  // 0. Daily check, called by Vercel Cron (before the password gate; protected by CRON_SECRET when set).
  app.get('/api/cron/daily', async (req, res, next) => {
    if (env.CRON_SECRET && req.get('authorization') !== `Bearer ${env.CRON_SECRET}`) return res.status(401).json({ error: 'Unauthorized' });
    try {
      await db.ready;
      const result = await runDailyCheck({ db, fetchJson, sender: pushSender, env, now: today() });
      // Daily automatic backup (skipped while setup is incomplete, so a half-connected app never saves one).
      if (backupStore && !setupProblems.length) result.backups = await runAutoBackups({ db, store: backupStore, now: today() });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // 1. Password gate (optional locally, required when hosted).
  app.use('/api', gate.router);
  app.use('/api', gate.guard);

  // 2. Identity: the only place req.user is set (constitution Principle II).
  app.use('/api', async (req, res, next) => {
    try {
      await db.ready;
    } catch (err) {
      console.error(err);
      return res.status(503).json({ error: 'The database could not be reached. Check the database settings.' });
    }
    const user = await resolveUser(req, db);
    if (!user) return res.status(401).json({ error: 'Please sign in' });
    req.user = user;
    next();
  });

  app.use('/api', meRouter(deps));
  app.use('/api', plantsRouter(deps));
  app.use('/api', tasksRouter(deps));
  app.use('/api', photosRouter(deps));
  app.use('/api', sourcesRouter(deps));
  app.use('/api', weatherRouter(deps));
  app.use('/api', pushRouter(deps));
  app.use('/api', backupRouter(deps));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let status = err.status ?? err.statusCode ?? 500;
    let message = err.expose || status < 500 ? err.message : 'Something went wrong';
    if (err.code === 'LIMIT_FILE_SIZE') [status, message] = [400, `Photo is too large (max ${Math.round(deps.maxUploadBytes / 1048576)} MB)`];
    if (err.type === 'entity.parse.failed') message = 'Invalid JSON';
    if (status >= 500) console.error(err);
    res.status(status).json({ error: message });
  });

  return app;
}
