---
description: "Task list for plant views, lined-up watering days and weather alerts"
---

# Tasks: Plant views, lined-up watering days and weather alerts

**Input**: `/specs/003-views-watering-weather/` spec.md, plan.md, contracts/api.md

**Tests**: Required (constitution V).

## Phase 1: Setup

- [X] T001 Add `web-push` to `package.json`; add `crons` to `vercel.json`; document `CRON_SECRET` in `.env.example`

## Phase 2: Foundational

- [X] T002 Add migration step in `src/db.js` for new `users` columns (align_watering, watering_anchor, location_name, latitude, longitude, timezone, frost_threshold, heat_threshold, daily_summary) and tables push_subscriptions, alerts_sent, app_settings
- [X] T003 Add `src/local-date.js` and use the gardener's date in `src/routes/tasks.js` and `src/routes/photos.js`; send `X-Local-Date` from `public/app.js`
- [X] T004 Extend `GET/PATCH /api/me` in `src/routes/me.js` with the new settings (validated)

## Phase 3: User Story 1 – Plant views (P1)

- [X] T005 [US1] Add View menu and List/Small/Medium/Large layouts in `public/app.js` and `public/styles.css`; remember choice in localStorage
- [X] T006 [US1] Browser check of the four views at 390 px and desktop widths

## Phase 4: User Story 2 – Lined-up watering (P1)

- [X] T007 [P] [US2] Unit tests for `alignedDate` / `alignedNext` in `tests/schedule.test.js`
- [X] T008 [P] [US2] Implement `alignedDate` / `alignedNext` in `src/schedule.js`
- [X] T009 [US2] Apply line-up in `src/routes/tasks.js` (create, complete, `POST /tasks/align`) and add `POST /tasks/water-all`; align when the setting is switched on
- [X] T010 [US2] API tests for line-up and water-all in `tests/api.test.js`
- [X] T011 [US2] Settings toggle + start date, and "Water all" on Today in `public/app.js`

## Phase 5: User Story 3 – Weather warnings & notifications (P2)

- [X] T012 [P] [US3] Implement `src/weather.js` (geocode, forecast with cache, `buildAlerts`, frost-tender detection) with unit tests in `tests/weather.test.js`
- [X] T013 [US3] Add `src/routes/weather.js` (`/api/weather`, `/api/weather/places`); setting a location also sets hemisphere
- [X] T014 [P] [US3] Implement `src/push.js` (VAPID keys stored once, subscribe/unsubscribe, send, prune gone subscriptions) and `src/routes/push.js`
- [X] T015 [US3] Implement `src/daily-check.js` (dedup via alerts_sent; optional daily summary) + `/api/cron/daily` (before gate, CRON_SECRET) + local timer in `src/server.js`
- [X] T016 [US3] Tests: weather route (mocked), push subscribe, daily check sends once in `tests/api.test.js` / `tests/weather.test.js`
- [X] T017 [US3] UI: forecast strip + warnings on Today; Settings location search/device location, thresholds, notifications on/off/test, daily summary; `public/sw.js`, `public/manifest.webmanifest`, icons

## Phase 6: Polish

- [X] T018 Update `README.md` (views, line-up, weather, notifications, Vercel cron/CRON_SECRET, iPhone note) and `specs/003-views-watering-weather/quickstart.md`
- [X] T019 Full tests + browser walkthrough (390 px); commit and push

## Dependencies

T001 → T002–T004 → US1 (independent) | US2 → US3 → Polish.
