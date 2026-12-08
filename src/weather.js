// Weather from Open-Meteo (free for non-commercial use, no key; data CC BY 4.0 – credit required).
// Only the garden's coordinates, rounded to 2 decimal places (~1 km), are sent (constitution IV).
import { addDays } from './schedule.js';

export const CREDIT = { text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' };
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const CACHE_MS = 30 * 60 * 1000;
const cache = new Map();

export const roundCoord = (x) => Math.round(Number(x) * 100) / 100;

export async function searchPlaces(q, fetchJson) {
  const data = await fetchJson(`${GEO}?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
  return (data.results ?? []).map((r) => ({
    name: r.name,
    admin1: r.admin1 ?? null,
    country: r.country ?? null,
    latitude: roundCoord(r.latitude),
    longitude: roundCoord(r.longitude),
    timezone: r.timezone ?? null,
  }));
}

/** 7-day daily forecast for a location (cached for 30 minutes). */
export async function getForecast({ latitude, longitude }, fetchJson, now = Date.now()) {
  const lat = roundCoord(latitude);
  const lon = roundCoord(longitude);
  const key = `${lat},${lon}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_MS) return hit.data;
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: 'temperature_2m_min,temperature_2m_max,precipitation_sum,weather_code',
    timezone: 'auto',
    forecast_days: '7',
  });
  const raw = await fetchJson(`${FORECAST}?${params}`);
  const d = raw.daily ?? {};
  const data = {
    timezone: raw.timezone ?? null,
    days: (d.time ?? []).map((date, i) => ({
      date,
      min: d.temperature_2m_min?.[i] ?? null,
      max: d.temperature_2m_max?.[i] ?? null,
      rain: d.precipitation_sum?.[i] ?? null,
      code: d.weather_code?.[i] ?? null,
    })),
  };
  cache.set(key, { at: now, data });
  return data;
}

export function clearWeatherCache() {
  cache.clear();
}

// ── Which plants are at risk ─────────────────────────────────────────────────
const TENDER = /not frost hardy|frost[- ]tender|tender (annual|perennial)|half[- ]hardy|indoor|keep above|killed by frost|damaged by frost/i;
const LIGHT = /(tolerates|survives|withstands) (a )?light frost/i;

/**
 * 'tender' | 'light' (copes with a light frost) | 'hardy' | 'unknown', read from the plant's care advice.
 * Phrases win over USDA zones; the lowest zone listed decides otherwise (≥9 tender, 8 light, ≤7 hardy).
 */
export function frostHardiness(care) {
  const text = [care?.fields?.hardiness?.value, care?.fields?.plantType?.value].filter(Boolean).join(' ');
  if (!text) return 'unknown';
  if (TENDER.test(text)) return 'tender';
  if (LIGHT.test(text)) return 'light';
  const zone = text.match(/zones? (\d{1,2})/i);
  if (zone) {
    const z = Number(zone[1]);
    return z >= 9 ? 'tender' : z === 8 ? 'light' : 'hardy';
  }
  if (/\bhardy\b/i.test(text)) return 'hardy';
  return 'unknown';
}

const REASON = { tender: 'Frost tender', light: 'Copes with light frost only', unknown: 'No hardiness info – check these' };
const RISK_ORDER = { tender: 0, light: 1, unknown: 2 };
const LIGHT_FROST_LIMIT = -2; // plants that cope with a light frost are listed below this

const FROST_ADVICE = 'Before evening, cover frost-tender plants with horticultural fleece or an old sheet (not plastic touching leaves), move pots under cover or against a house wall, and water dry soil earlier in the day – moist soil holds more warmth. Remove covers in the morning.';
const HEAT_ADVICE = 'Water deeply early in the morning, check pots again in the evening, move pots into shade, mulch beds, and put shade cloth over young or delicate plants. Avoid pruning, planting out or feeding until it cools down.';

const fmt = (t) => `${Math.round(t)}°C`;

/**
 * Frost and heat warnings for the next `horizon` days (today included).
 * @param plants [{id, name, growing_in, care}] – care already parsed
 */
export function buildAlerts({ days, today, frostThreshold = 2, heatThreshold = 35, plants = [], horizon = 3 }) {
  const until = addDays(today, horizon - 1);
  const soon = days.filter((d) => d.date >= today && d.date <= until);
  const outdoor = plants.filter((p) => p.growing_in !== 'indoors');
  const alerts = [];

  const frostDays = soon.filter((d) => d.min != null && d.min <= frostThreshold);
  if (frostDays.length) {
    const coldest = Math.min(...frostDays.map((d) => d.min));
    const atRisk = outdoor
      .map((p) => ({ p, h: frostHardiness(p.care) }))
      .filter(({ h }) => h !== 'hardy' && (h !== 'light' || coldest <= LIGHT_FROST_LIMIT))
      .sort((a, b) => RISK_ORDER[a.h] - RISK_ORDER[b.h] || a.p.name.localeCompare(b.p.name))
      .map(({ p, h }) => ({ id: p.id, name: p.name, reason: REASON[h] }));
    alerts.push({
      type: 'frost',
      key: `frost:${frostDays[0].date}`,
      date: frostDays[0].date,
      dates: frostDays.map((d) => d.date),
      temp: coldest,
      level: coldest <= 0 ? 'Frost likely' : 'Frost risk',
      title: `${coldest <= 0 ? 'Frost likely' : 'Frost risk'} – down to ${fmt(coldest)}`,
      advice: FROST_ADVICE,
      plants: atRisk,
    });
  }

  const hotDays = soon.filter((d) => d.max != null && d.max >= heatThreshold);
  if (hotDays.length) {
    const hottest = Math.max(...hotDays.map((d) => d.max));
    const atRisk = [...outdoor]
      .sort((a, b) => (a.growing_in === 'pot') === (b.growing_in === 'pot') ? a.name.localeCompare(b.name) : a.growing_in === 'pot' ? -1 : 1)
      .map((p) => ({ id: p.id, name: p.name, reason: p.growing_in === 'pot' ? 'In a pot – dries out fast' : 'Outdoors' }));
    alerts.push({
      type: 'heat',
      key: `heat:${hotDays[0].date}`,
      date: hotDays[0].date,
      dates: hotDays.map((d) => d.date),
      temp: hottest,
      level: 'Extreme heat',
      title: `Extreme heat – up to ${fmt(hottest)}`,
      advice: HEAT_ADVICE,
      plants: atRisk,
    });
  }
  return alerts;
}
