# API additions (feature 003)

All require the password session (if enabled) except `/api/cron/daily`.
Every request may send `X-Local-Date: YYYY-MM-DD` (the gardener's date).

## Settings
- `GET /api/me` → adds `{ alignWatering, wateringAnchor, location: {name, latitude, longitude, timezone} | null, frostThreshold, heatThreshold, dailySummary }`
- `PATCH /api/me` accepts the same keys (`location: null` clears it). Turning `alignWatering` on (or
  changing `wateringAnchor`) lines up upcoming watering tasks. Setting a location sets `hemisphere`.

## Watering
- `POST /api/tasks/align` → `{ moved }` lines up upcoming watering tasks now.
- `POST /api/tasks/water-all` `{ date? }` → `{ done: [taskId…] }` completes every watering task due on or before today.

## Weather
- `GET /api/weather/places?q=` → `[{ name, admin1, country, latitude, longitude, timezone }]`
- `GET /api/weather` → `{ location, days: [{ date, min, max, rain, code }], alerts: [{ type: 'frost'|'heat', date, temp, level, title, advice, plants: [{ id, name, reason }] }], credit: { text, url } }` or `{ location: null }`; `503` with `{ error }` if the service is unreachable.

## Notifications
- `GET /api/push/key` → `{ publicKey }`
- `POST /api/push/subscribe` `{ subscription }` → `201`
- `POST /api/push/unsubscribe` `{ endpoint }` → `204`
- `POST /api/push/test` → `{ sent }`
- `GET /api/cron/daily` (header `Authorization: Bearer <CRON_SECRET>` when set) → `{ users, sent }`
