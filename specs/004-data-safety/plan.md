# Implementation Plan: Data safety across updates

**Spec**: [spec.md](spec.md) | **Constitution**: v1.3.0 (Principle VI)

## Approach

- `src/db.js` – `dbConfigFromEnv` prefers `APP_DATABASE_*` (marked `pinned`).
- `src/bootstrap.js` – `setupProblemsFor(env, dbConfig)`: on Vercel Production, unpinned + `dpl-` host → `APP_DATABASE_URL` setup problem (the existing gate then blocks the API and the UI shows the setup page). A second Blob-backed store with prefix `backups/` (local: `DATA_DIR/backups`).
- `src/photo-store.js` – `saveAs(name, buffer, mime, {overwrite})` and `list()` for both stores.
- `src/auto-backup.js` – `backupUser`, `listBackups`, `runAutoBackups` (reuses `exportBackup`).
- `src/app.js` – the daily cron route also runs automatic backups (skipped while setup is incomplete); `src/server.js` local timer too.
- `src/routes/backup.js` – automatic backup routes; `/backup/info` reports `perDeploymentCopy`.
- `public/app.js` – Settings: automatic backups list, Back up now; setup help text.

## Operations (done for the live app)

- Plants merged from the three per-deployment copies into the main database.
- `APP_DATABASE_URL` / `APP_DATABASE_AUTH_TOKEN` (Sensitive) and `CRON_SECRET` set for Production.
