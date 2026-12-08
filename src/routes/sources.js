import { Router } from 'express';
import { badRequest } from '../http-errors.js';

function query(req) {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) throw badRequest('Type at least 2 characters to search');
  if (q.length > 100) throw badRequest('Search is too long');
  return q;
}

export function sourcesRouter({ sources }) {
  const r = Router();
  r.get('/sources', (req, res) => res.json(sources.list()));
  r.get('/care/search', async (req, res) => res.json(await sources.searchCare(query(req))));
  r.get('/images/search', async (req, res) => res.json(await sources.searchImages(query(req))));
  return r;
}
