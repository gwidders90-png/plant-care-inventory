// Row → JSON shapes used by the API.
import { parseCare } from './care-profile.js';

export function photoJson(p) {
  if (!p) return null;
  return {
    id: p.id,
    plantId: p.plant_id,
    kind: p.kind,
    src: p.kind === 'upload' ? `/api/photos/${p.id}/file` : p.url,
    thumb: p.kind === 'upload' ? `/api/photos/${p.id}/file` : p.thumb_url || p.url,
    caption: p.caption,
    takenOn: p.taken_on,
    credit: p.credit,
    license: p.license,
    licenseUrl: p.license_url,
    sourceUrl: p.source_url,
    createdAt: p.created_at,
  };
}

export function taskJson(t) {
  return {
    id: t.id,
    plantId: t.plant_id,
    plantName: t.plant_name,
    type: t.type,
    title: t.title,
    intervalDays: t.interval_days,
    winterIntervalDays: t.winter_interval_days,
    nextDue: t.next_due,
    lastDone: t.last_done,
    notes: t.notes,
    ...(t.daysOverdue != null && { daysOverdue: t.daysOverdue }),
    ...(t.inDays != null && { inDays: t.inDays }),
  };
}

export function plantJson(p, extras = {}) {
  return {
    id: p.id,
    name: p.name,
    nickname: p.nickname,
    scientificName: p.scientific_name,
    location: p.location,
    growingIn: p.growing_in,
    plantedOn: p.planted_on,
    notes: p.notes,
    coverPhotoId: p.cover_photo_id,
    care: parseCare(p.care),
    createdAt: p.created_at,
    updatedAt: p.updated_at,
    ...extras,
  };
}
