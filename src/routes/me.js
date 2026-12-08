import { Router } from 'express';
import { badRequest } from '../http-errors.js';
import { isISODate } from '../schedule.js';
import { requestToday } from '../local-date.js';
import { roundCoord } from '../weather.js';
import { lineUpWatering } from './tasks.js';

const view = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  hemisphere: u.hemisphere,
  alignWatering: Boolean(u.align_watering),
  wateringAnchor: u.watering_anchor ?? null,
  location: u.latitude == null ? null : { name: u.location_name, latitude: u.latitude, longitude: u.longitude, timezone: u.timezone },
  frostThreshold: u.frost_threshold,
  heatThreshold: u.heat_threshold,
  dailySummary: Boolean(u.daily_summary),
});

const num = (v, lo, hi, label) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw badRequest(`${label} must be a number from ${lo} to ${hi}`);
  return v;
};

function validTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function meRouter({ db, today }) {
  const r = Router();

  r.get('/me', (req, res) => res.json(view(req.user)));

  r.patch('/me', async (req, res) => {
    const b = req.body ?? {};
    const u = req.user;
    const set = {};

    if (b.name !== undefined) {
      if (typeof b.name !== 'string' || !b.name.trim() || b.name.length > 100) throw badRequest('name must be 1–100 characters');
      set.name = b.name.trim();
    }
    if (b.hemisphere !== undefined) {
      if (!['north', 'south'].includes(b.hemisphere)) throw badRequest('hemisphere must be "north" or "south"');
      set.hemisphere = b.hemisphere;
    }
    if (b.alignWatering !== undefined) {
      if (typeof b.alignWatering !== 'boolean') throw badRequest('alignWatering must be true or false');
      set.align_watering = b.alignWatering ? 1 : 0;
    }
    if (b.wateringAnchor !== undefined) {
      if (b.wateringAnchor !== null && !isISODate(b.wateringAnchor)) throw badRequest('wateringAnchor must be a date (YYYY-MM-DD)');
      set.watering_anchor = b.wateringAnchor;
    }
    if (b.location !== undefined) {
      if (b.location === null) {
        Object.assign(set, { location_name: null, latitude: null, longitude: null, timezone: null });
      } else {
        const { name, latitude, longitude, timezone } = b.location ?? {};
        const lat = num(latitude, -90, 90, 'latitude');
        const lon = num(longitude, -180, 180, 'longitude');
        if (name != null && (typeof name !== 'string' || name.length > 120)) throw badRequest('location name is too long');
        if (timezone != null && (typeof timezone !== 'string' || !validTimezone(timezone))) throw badRequest('Unknown time zone');
        Object.assign(set, {
          location_name: name?.trim() || null,
          latitude: roundCoord(lat),
          longitude: roundCoord(lon),
          timezone: timezone ?? null,
        });
        if (b.hemisphere === undefined) set.hemisphere = lat < 0 ? 'south' : 'north';
      }
    }
    if (b.frostThreshold !== undefined) set.frost_threshold = num(b.frostThreshold, -10, 10, 'frostThreshold');
    if (b.heatThreshold !== undefined) set.heat_threshold = num(b.heatThreshold, 25, 50, 'heatThreshold');
    if (b.dailySummary !== undefined) {
      if (typeof b.dailySummary !== 'boolean') throw badRequest('dailySummary must be true or false');
      set.daily_summary = b.dailySummary ? 1 : 0;
    }

    const day = requestToday(req, today());
    // Turning line-up on needs a start day; default to today.
    const turningOn = set.align_watering === 1 && !u.align_watering;
    if (turningOn && !set.watering_anchor && !u.watering_anchor) set.watering_anchor = day;

    const cols = Object.keys(set);
    if (cols.length) {
      await db.run(`UPDATE users SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...cols.map((c) => set[c]), u.id);
    }
    const updated = await db.get('SELECT * FROM users WHERE id = ?', u.id);
    const anchorChanged = set.watering_anchor !== undefined && set.watering_anchor !== u.watering_anchor;
    let moved = 0;
    if (updated.align_watering && (turningOn || anchorChanged)) moved = await lineUpWatering(db, updated, day);
    res.json({ ...view(updated), moved });
  });
  return r;
}
