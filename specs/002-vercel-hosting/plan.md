# Implementation Plan: Hosted on Vercel with a password

**Branch**: `002-vercel-hosting` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

## Summary

Swap the synchronous built-in SQLite driver for `@libsql/client` (same SQL; local `file:` database
or hosted Turso), add a photo-storage adapter (local disk or private Vercel Blob), add an optional
password gate (required on Vercel), resize photos in the browser, and add a Vercel entry point
(`api/index.js` + `vercel.json`).

## Technical Context

**Language/Version**: JavaScript (ESM), Node 22+

**New dependencies**: `@libsql/client` (local + hosted SQLite-compatible DB, one API),
`@vercel/blob` (private photo storage on Vercel). `zod` pinned to a patched version via `overrides`
(transitive dependency of `@vercel/blob` with a published advisory).

**Storage**: libSQL. `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` (also accepts `DATABASE_URL`) →
hosted; otherwise `file:<DATA_DIR>/plants.db`. Photos: `BLOB_READ_WRITE_TOKEN` → Vercel Blob
(private); otherwise `<DATA_DIR>/uploads`.

**Testing**: node:test; API tests use an in-memory libSQL database and local photo storage; password
gate tests; existing 30 tests keep passing.

**Constraints**: Vercel function body ≤ 4.5 MB → client-side resize; serverless filesystem is
ephemeral → no local writes when hosted; foreign-key cascades are not relied on (child rows deleted
explicitly) because PRAGMAs don't persist across hosted requests.

## Constitution Check

| Principle | Compliance | Status |
|-----------|-----------|--------|
| I. Simplicity | Still one app, no build step; 2 new deps each replacing something that can't work on Vercel | ✅ |
| II. Auth-Ready | `resolveUser` unchanged; password gate sits in front as a separate module | ✅ |
| III. Attributed data | Unchanged | ✅ |
| IV. Licences & Privacy (v1.1.0) | Password required when hosted; own photos private in Blob, served only via signed-in API | ✅ |
| V. Tested | DB layer exercised by all API tests; new gate tests | ✅ |

## Project Structure (changes)

```text
api/index.js            Vercel function: exports the Express app
vercel.json             static output = public/, /api/* → function
src/db.js               libSQL client wrapper: get/all/run, schema init
src/photo-store.js      local disk or Vercel Blob (private)
src/gate.js             optional password gate (signed cookie)
src/app.js              async routes; gate; lazy init
src/routes/*.js         await db calls; explicit child deletes
public/app.js           password screen, sign out, photo resize, 401/413 handling
tests/gate.test.js      password gate tests
```

## Complexity Tracking

Not required.
