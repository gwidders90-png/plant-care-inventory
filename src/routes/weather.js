import { Router } from 'express';
import { badRequest, httpError } from '../http-errors.js';
import { CREDIT, searchPlaces, getForecast, buildAlerts } from '../weather.js';
import { parseCare } from '../care-profile.js';
import { requestToday } from '../local-date.js';
import { SourceError } from '../sources/http.js';

export function weatherRouter({ db, fetchJson, today }) {
  const r = Router();

  r.get('/weather/places', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2 || q.length > 100) throw badRequest('Type at least 2 characters of a town or suburb');
    try {
      res.json(await searchPlaces(q, fetchJson));
    } catch (err) {
      if (err instanceof SourceError) throw httpError(503, `The place search ${err.message}. Try again later.`);
      throw err;
    }
  });

  r.get('/weather', async (req, res) => {
    const u = req.user;
    if (u.latitude == null || u.longitude == null) return res.json({ location: null, credit: CREDIT });
    let forecast;
    try {
      forecast = await getForecast(u, fetchJson);
    } catch (err) {
      if (err instanceof SourceError) throw httpError(503, `The weather service ${err.message}.`);
      throw err;
    }
    const plants = (await db.all('SELECT id, name, growing_in, care FROM plants WHERE user_id = ?', u.id))
      .map((p) => ({ ...p, care: parseCare(p.care) }));
    const alerts = buildAlerts({
      days: forecast.days, today: requestToday(req, today()), frostThreshold: u.frost_threshold, heatThreshold: u.heat_threshold, plants,
    });
    res.json({
      location: { name: u.location_name, latitude: u.latitude, longitude: u.longitude, timezone: u.timezone ?? forecast.timezone },
      days: forecast.days,
      alerts,
      credit: CREDIT,
    });
  });

  return r;
}
