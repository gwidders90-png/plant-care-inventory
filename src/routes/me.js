import { Router } from 'express';
import { badRequest } from '../http-errors.js';

export function meRouter({ db }) {
  const r = Router();
  const view = (u) => ({ id: u.id, name: u.name, email: u.email, hemisphere: u.hemisphere });

  r.get('/me', (req, res) => res.json(view(req.user)));

  r.patch('/me', async (req, res) => {
    const { name, hemisphere } = req.body ?? {};
    if (hemisphere !== undefined && !['north', 'south'].includes(hemisphere)) throw badRequest('hemisphere must be "north" or "south"');
    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.length > 100)) throw badRequest('name must be 1–100 characters');
    await db.run('UPDATE users SET name = COALESCE(?, name), hemisphere = COALESCE(?, hemisphere) WHERE id = ?',
      name?.trim() ?? null, hemisphere ?? null, req.user.id);
    res.json(view(await db.get('SELECT * FROM users WHERE id = ?', req.user.id)));
  });
  return r;
}
