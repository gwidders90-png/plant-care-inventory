---
description: "Task list for Plant Care Inventory"
---

# Tasks: Plant Care Inventory

**Input**: Design documents from `/specs/001-plant-care-inventory/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: Required by constitution Principle V (scheduling unit tests, API integration tests,
mocked source-adapter tests).

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story the task belongs to (US1–US5)

## Phase 1: Setup

- [ ] T001 Create `package.json` (ESM, Node ≥22, scripts `start`/`dev`/`test`, deps express + multer), `.gitignore` (node_modules, data/, .env) and `.env.example` at repository root
- [ ] T002 [P] Create folder skeleton `src/routes/`, `src/sources/`, `public/`, `tests/`

## Phase 2: Foundational (blocks all stories)

- [ ] T003 Implement `src/db.js`: open `node:sqlite` DB, enable foreign keys, create tables from data-model.md (users, plants, care_tasks, care_log, photos) with `user_id` on every owned table (data-model.md users.hemisphere, plants.growing_in, care_tasks.type enums enforced with CHECK), ensure default user id 1
- [ ] T004 Implement identity seam `src/auth.js` (`resolveUser(req, db)` returning default local user; documented replacement points) per research.md R4
- [ ] T005 Implement `src/app.js` `createApp({ db, resolveUser, fetchImpl, uploadDir, env })`: JSON body parsing, `req.user` middleware, static `public/`, `/api` routers, JSON error handler; and `src/server.js` entry reading PORT, DATA_DIR, PERENUAL_API_KEY
- [ ] T006 [P] Implement `src/routes/me.js` GET/PATCH `/api/me` (validates data-model.md users.hemisphere)
- [ ] T007 [P] Implement base UI shell `public/index.html`, `public/styles.css`, `public/app.js` (hash router, nav: Today, Plants, Settings; `api()` helper; toast + modal helpers)

**Checkpoint**: server starts and serves an empty UI.

## Phase 3: User Story 1 – Add a plant to my inventory (P1) 🎯 MVP

**Goal**: CRUD for plants with location note.
**Independent Test**: add 3 plants, reload, edit one, delete one.

- [ ] T008 [P] [US1] Write integration tests for plant CRUD + validation (data-model.md plants.name required, 1–100 chars; plants.growing_in enum) in `tests/api.test.js`
- [ ] T009 [US1] Implement `src/routes/plants.js` list (search by name/location, cover + next task), create, get (with care, tasks, photos, log), patch, delete (also deletes uploaded files) per contracts/api.md
- [ ] T010 [US1] Implement Plants list, Add/Edit plant form and plant detail header (name, nickname, location, growing in, planted date, notes) in `public/app.js`

## Phase 4: User Story 2 – Care schedule (P1)

**Goal**: recurring tasks, Today agenda, complete/snooze, seasonal interval, .ics export.
**Independent Test**: water-every-3-days task → mark done → due in 3 days.

- [ ] T011 [P] [US2] Write unit tests for `src/schedule.js` (addDays, isWinter north/south, intervalFor, completion, one-off, month-based next date, agenda grouping) in `tests/schedule.test.js`
- [ ] T012 [P] [US2] Implement pure scheduling logic `src/schedule.js` (data-model.md care_tasks.interval_days, care_tasks.winter_interval_days, care_tasks.next_due state transitions)
- [ ] T013 [US2] Implement `src/routes/tasks.js`: create (incl. `month`), patch, delete, complete (writes care_log), snooze, agenda per contracts/api.md
- [ ] T014 [P] [US2] Implement `src/ics.js` and `GET /api/calendar.ics`
- [ ] T015 [US2] Add task integration tests (complete, snooze, agenda, ics) to `tests/api.test.js`
- [ ] T016 [US2] Implement Today screen (Overdue / Due today / Next 7 days with Done + Snooze), plant task list + add-task form, care log, Settings (hemisphere, calendar link) in `public/app.js`

## Phase 5: User Story 3 – Import care advice (P2)

**Goal**: search reputable sources, import attributed care fields, accept suggested tasks.
**Independent Test**: import Lavender from library → fields with sources; accept watering task.

- [ ] T017 [P] [US3] Implement `src/care-profile.js` (field list from data-model.md plants.care; merge preserving `edited` unless overwrite; user edit marks edited) with tests in `tests/care-profile.test.js`
- [ ] T018 [P] [US3] Create curated offline care library `src/sources/library-data.js` (~28 common garden & house plants, all key fields from research.md R1, suggested tasks) and adapter `src/sources/library.js`
- [ ] T019 [P] [US3] Implement `src/sources/http.js` (timeout, User-Agent, JSON) and adapters `src/sources/wikipedia.js`, `src/sources/inaturalist.js`, `src/sources/perenual.js` (enabled only with key)
- [ ] T020 [US3] Implement registry `src/sources/index.js` (parallel search, per-source error capture) and `src/routes/sources.js` (`/api/sources`, `/api/care/search`); add `PATCH /plants/:id/care` and `POST /plants/:id/care/import` (pot plants get halved watering suggestion) in `src/routes/plants.js`
- [ ] T021 [US3] Write adapter tests with mocked fetch and import/merge integration tests in `tests/sources.test.js` and `tests/api.test.js`
- [ ] T022 [US3] Implement Care advice panel (fields + source chips + edit), Import modal (search, pick, overwrite toggle, suggested-task checkboxes) in `public/app.js`

## Phase 6: User Story 4 – Web images & progress photos (P2)

**Goal**: licensed web images as cover with attribution; own photo timeline.
**Independent Test**: choose web image → cover with credit; upload 2 photos → timeline.

- [ ] T023 [P] [US4] Implement `src/sources/commons.js` (Wikimedia Commons image search with extmetadata licence/artist) and iNaturalist photo search in `src/sources/inaturalist.js`; add `/api/images/search` in `src/routes/sources.js`
- [ ] T024 [US4] Implement `src/routes/photos.js`: multipart upload (image types, ≤10 MB, random filenames; data-model.md photos.kind), web photo save, patch, delete, set cover, owner-checked file serving
- [ ] T025 [US4] Add photo integration tests (upload, reject non-image, web image, cover, file access) in `tests/api.test.js`
- [ ] T026 [US4] Implement cover display with credit/licence, image-search modal, manual URL entry, upload form (camera capture on phones), progress timeline in `public/app.js`

## Phase 7: User Story 5 – Ready for login later (P3)

**Goal**: user isolation proven; documented login path.
**Independent Test**: second user sees no data of the first.

- [ ] T027 [US5] Add multi-user isolation integration test (custom `resolveUser`) in `tests/api.test.js`
- [ ] T028 [US5] Write `docs/adding-login.md` describing how to replace `src/auth.js` and migrate the default user's data

## Phase 8: Polish & Cross-Cutting

- [ ] T029 [P] Write `README.md` (features, setup, sources & licences, configuration, project layout, Spec Kit workflow)
- [ ] T030 Run full test suite and the quickstart.md walkthrough in a headless browser; fix issues

## Dependencies & Execution Order

- Setup → Foundational → US1 → (US2, US3, US4 in any order; each needs plants) → US5 → Polish.
- US3 suggested tasks reuse US2's task creation endpoint but the import works without it.
- Within a story: tests and pure modules [P] first, then routes, then UI.

## Parallel Examples

- US2: T011 and T012 and T014 together (different files).
- US3: T017, T018, T019 together.
- US4: T023 while writing T024.

## Implementation Strategy

1. MVP = Phase 1–3 (inventory with locations) → then US2 for real daily value.
2. Add US3 (care import) and US4 (photos) incrementally; each is shippable on its own.
3. US5 is verification + docs only, because auth readiness is built into Phase 2.
