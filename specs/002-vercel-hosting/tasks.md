---
description: "Task list for Hosted on Vercel with a password"
---

# Tasks: Hosted on Vercel with a password

**Input**: `/specs/002-vercel-hosting/` spec.md, plan.md

**Tests**: Required (constitution V).

## Phase 1: Setup

- [X] T001 Add `@libsql/client`, `@vercel/blob` and a patched `zod` override to `package.json`; add `vercel.json` and update `.env.example`

## Phase 2: Foundational

- [X] T002 Rewrite `src/db.js` as an async libSQL wrapper (`get`, `all`, `run`, `exec`), choosing hosted (TURSO_DATABASE_URL/DATABASE_URL) or local file, with one-time schema init
- [X] T003 Convert `src/routes/plants.js`, `src/routes/tasks.js`, `src/routes/me.js`, `src/auth.js` to async db calls; delete child rows explicitly in plant delete
- [X] T004 Make `src/app.js` async-safe (await `resolveUser`, lazy DB init, friendly error when storage is missing) and update `src/server.js`

## Phase 3: User Story 1 – Open my garden anywhere (P1)

- [X] T005 [P] [US1] Create `src/photo-store.js` (local disk / private Vercel Blob: save, read stream, delete)
- [X] T006 [US1] Convert `src/routes/photos.js` to the photo store and async db
- [X] T007 [US1] Add `api/index.js` Vercel entry exporting the app
- [X] T008 [P] [US1] Resize photos in the browser before upload and handle 413 in `public/app.js`
- [X] T009 [US1] Update `tests/api.test.js` for the async DB and run the full suite

## Phase 4: User Story 2 – Only I can get in (P1)

- [X] T010 [P] [US2] Write gate tests in `tests/gate.test.js` (no password locally, required on Vercel, wrong/right password, cookie, sign out, password change)
- [X] T011 [US2] Implement `src/gate.js` and mount it in `src/app.js` (`/api/session`, `/api/login`, `/api/logout`)
- [X] T012 [US2] Add the password screen, setup message and Sign out in `public/app.js`

## Phase 5: Polish

- [X] T013 Update `README.md` (Deploy to Vercel steps, storage, password) and `docs/adding-login.md`
- [X] T014 Run tests and a browser walkthrough with the password gate on; commit

## Dependencies

T001 → T002 → T003 → T004 → (US1, US2 in parallel) → Polish.
