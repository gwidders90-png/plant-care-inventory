# Implementation Plan: Plant Care Inventory

**Branch**: `001-plant-care-inventory` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-plant-care-inventory/spec.md`

## Summary

A small self-hosted web app for one gardener: a plant inventory with location notes, recurring care
tasks with season-aware intervals and a "Today" agenda, care advice imported from reputable sources
(built-in offline library, Wikipedia, iNaturalist, optional Perenual), licensed web images
(Wikimedia Commons, iNaturalist) and the gardener's own progress photos. A single Node.js process
serves a JSON API and a static, build-free web UI. All data is owned by a user and resolved through a
single auth module, so login can be added later by changing one file.

## Technical Context

**Language/Version**: JavaScript (ES modules) on Node.js 22 LTS+

**Primary Dependencies**: `express` (HTTP routing/static files), `multer` (multipart photo uploads).
Everything else is built in: `node:sqlite`, global `fetch`, `node:test`.
(Storage later moved to `@libsql/client` so the app can also run on Vercel – see `specs/002-vercel-hosting/`.)

**Storage**: One SQLite file (`data/plants.db`) + uploads folder (`data/uploads/`)

**Testing**: `node --test` (unit tests for scheduling and care-profile merge; integration tests for
the API against an in-memory DB; source adapters tested with a mocked `fetch`)

**Target Platform**: Any machine with Node 22+ (laptop, Raspberry Pi, small VPS); browser UI on phone
and desktop

**Project Type**: Web application (single project: API + static frontend)

**Performance Goals**: Instant for one user with hundreds of plants; external lookups time out after
8 s each and run in parallel

**Constraints**: Works offline except online lookups (SC-005); no frontend build step; no secrets in
repo

**Scale/Scope**: 1 user now (multi-user ready), ~5 screens, ~6 tables

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How the plan complies | Status |
|-----------|----------------------|--------|
| I. Simplicity First | One process, 2 runtime deps (express: routing; multer: safe multipart parsing), built-in SQLite/fetch/test, no frontend build | ✅ |
| II. Auth-Ready | `user_id` on every table; every query takes `userId`; `src/auth.js` is the only identity seam; default local user | ✅ |
| III. Attributed Care Data | Care profile stores `{value, source, sourceUrl, edited}` per field; user edits preserved on re-import; per-source failures reported, not fatal | ✅ |
| IV. Media Licences & Privacy | Web images only from Commons/iNaturalist with licence + credit stored and shown; iNaturalist "all rights reserved" photos excluded; uploads type/size checked and stored locally; outbound requests carry only search terms | ✅ |
| V. Tested Core Logic | Unit tests for schedule, integration tests for API, mocked-fetch tests for adapters | ✅ |

Post-design re-check (after Phase 1): no new violations. Complexity Tracking not needed.

## Project Structure

### Documentation (this feature)

```text
specs/001-plant-care-inventory/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── server.js            # entry point: reads env, opens DB, starts HTTP server
├── app.js               # createApp({ db, resolveUser, fetch, uploadDir }) – wires routes
├── auth.js              # THE identity seam: resolveUser(req) → user (default local user today)
├── db.js                # open SQLite, apply schema, default user
├── schedule.js          # pure date/season/interval logic
├── care-profile.js      # care fields list, merge imported advice with user edits
├── ics.js               # calendar export
├── routes/
│   ├── plants.js        # plants CRUD + care profile + import
│   ├── tasks.js         # tasks CRUD, agenda, complete, snooze
│   ├── photos.js        # uploads, web images, serving files
│   ├── sources.js       # care search + image search
│   └── me.js            # current user settings (hemisphere)
└── sources/
    ├── index.js         # registry; parallel search with per-source error capture
    ├── http.js          # fetch JSON with timeout + User-Agent
    ├── library.js       # built-in offline care library adapter
    ├── library-data.js  # curated care data for common garden plants
    ├── wikipedia.js
    ├── inaturalist.js
    ├── perenual.js      # enabled only when PERENUAL_API_KEY is set
    └── commons.js       # Wikimedia Commons licensed image search
public/
├── index.html
├── app.js               # hash-routed vanilla JS UI
└── styles.css
tests/
├── schedule.test.js
├── care-profile.test.js
├── api.test.js
└── sources.test.js
```

**Structure Decision**: Single project. API and UI ship together from one process to honour
Principle I; `public/` is served statically.

## Complexity Tracking

Not required – no constitution violations.
