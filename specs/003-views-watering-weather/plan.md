# Implementation Plan: Plant views, lined-up watering days and weather alerts

**Branch**: `003-views-watering-weather` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

## Summary

- **Views**: CSS grid variants on the Plants page + a segmented "View" control; choice kept in
  `localStorage`.
- **Line-up**: pure functions in `src/schedule.js` (`alignedDate`, `alignedNext`); user settings
  `align_watering`, `watering_anchor`; applied on switch-on, on completion and on new watering tasks;
  bulk "Water all" endpoint.
- **Weather**: `src/weather.js` (Open-Meteo geocoding + forecast, 30-min cache, pure `buildAlerts`);
  `/api/weather*` routes; Today banner + forecast strip; Settings for location & thresholds.
- **Notifications**: Web Push (`web-push`) with VAPID keys generated once and stored in the database
  (env vars override); `public/sw.js` service worker + `manifest.webmanifest` (needed for iPhone);
  `/api/push/*` routes; daily check `src/daily-check.js` run by Vercel Cron (`/api/cron/daily`) or a
  timer in `server.js`; dedup table.
- **Local date**: browser sends `X-Local-Date`; server uses it (±1 day of UTC) as "today".

## Technical Context

**New dependency**: `web-push` (standard, well-maintained Web Push encryption + VAPID; implementing
RFC 8291 encryption by hand would be riskier).

**Storage**: new columns on `users` added by a small migration step in `db.ready`; new tables
`push_subscriptions`, `alerts_sent`, `app_settings`.

**External**: `geocoding-api.open-meteo.com`, `api.open-meteo.com` (coordinates rounded to 2 dp).

**Testing**: unit tests for alignment and alert rules; API tests for settings, align, water-all,
weather (mocked fetch), push subscribe, daily check (mocked fetch + fake push sender), local date.

## Constitution Check (v1.2.0)

| Principle | Compliance | Status |
|-----------|-----------|--------|
| I. Simplicity | One dependency added (justified); no build step; views are CSS only | ✅ |
| II. Auth-Ready | New rows carry `user_id`; all queries scoped | ✅ |
| III. Attributed data | Forecast credited "Weather data by Open-Meteo.com" with link | ✅ |
| IV. Privacy (1.2.0) | Location rounded to 2 dp, only sent to Open-Meteo; push payloads encrypted; cron endpoint protected by `CRON_SECRET` when set and idempotent otherwise | ✅ |
| V. Tested | Alignment + alert logic unit-tested; routes integration-tested; adapters mocked | ✅ |

## Project Structure (changes)

```text
src/schedule.js        + alignedDate(), alignedNext()
src/weather.js         Open-Meteo client + buildAlerts() + frost-tender detection
src/push.js            VAPID keys, subscriptions, sendToUser()
src/daily-check.js     daily warnings + optional care summary, deduplicated
src/local-date.js      gardener's "today" from X-Local-Date / time zone
src/routes/weather.js  /api/weather, /api/weather/places
src/routes/push.js     /api/push/key, /subscribe, /unsubscribe, /test
src/routes/tasks.js    align on create/complete, POST /tasks/align, POST /tasks/water-all
src/routes/me.js       new settings
src/app.js             cron route before the password gate
public/sw.js, public/manifest.webmanifest, public/icon-192.png, public/icon-512.png
public/app.js          view menu, Water all, forecast + warnings, settings, notifications
vercel.json            crons
```
