// createApp wires everything together. Tests pass their own db / resolveUser / fetch.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveUser as defaultResolveUser } from './auth.js';
import { createSources } from './sources/index.js';
import { meRouter } from './routes/me.js';
import { plantsRouter } from './routes/plants.js';
import { tasksRouter } from './routes/tasks.js';
import { photosRouter } from './routes/photos.js';
import { sourcesRouter } from './routes/sources.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp({ db, uploadDir, resolveUser = defaultResolveUser, fetchImpl, env = process.env, now }) {
  const app = express();
  const sources = createSources({ fetchImpl, env });
  const today = now ?? (() => new Date());
  const deps = { db, uploadDir, sources, today };

  app.disable('x-powered-by');
  app.use(express.json({ limit: '200kb' }));
  app.use(express.static(PUBLIC_DIR));

  // Identity: the only place req.user is set (constitution Principle II).
  app.use('/api', (req, res, next) => {
    const user = resolveUser(req, db);
    if (!user) return res.status(401).json({ error: 'Please sign in' });
    req.user = user;
    next();
  });

  app.use('/api', meRouter(deps));
  app.use('/api', plantsRouter(deps));
  app.use('/api', tasksRouter(deps));
  app.use('/api', photosRouter(deps));
  app.use('/api', sourcesRouter(deps));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let status = err.status ?? err.statusCode ?? 500;
    let message = err.expose || status < 500 ? err.message : 'Something went wrong';
    if (err.code === 'LIMIT_FILE_SIZE') [status, message] = [400, 'Photo is too large (max 10 MB)'];
    if (err.type === 'entity.parse.failed') message = 'Invalid JSON';
    if (status >= 500) console.error(err);
    res.status(status).json({ error: message });
  });

  return app;
}
