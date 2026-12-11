# Feature Specification: Data safety across updates

**Feature Branch**: `004-data-safety`
**Created**: 2026-12-11
**Status**: Implemented
**Input**: "please correct any cleanup that needs to be done and make sure future updates dont wipe the data again"

## Background

After the rebrand the app looked empty. Vercel's Turso connection had given every deployment its own
empty copy of the database (`dpl-…`), so each update started on a blank copy. The plants were
recovered by hand from three copies and merged into the main database.

## User Scenarios & Testing

### User Story 1 – Updates never lose my plants (P1)
As a gardener, when the app is updated, I see exactly the plants I had before.

**Acceptance**
1. **Given** the live app is pinned to the main database, **When** a new version is deployed, **Then** all plants, tasks, history, photos and settings are still there.
2. **Given** the live app would be started on a per-deployment copy, **When** I open it, **Then** I see a setup message explaining what to fix, and nothing is saved to the copy.
3. **Given** an older database, **When** the new version starts on it (twice), **Then** every plant and setting is kept.

### User Story 2 – Automatic backups (P1)
As a gardener, I always have recent backups without having to remember.

**Acceptance**
1. **Given** I have plants, **When** the daily job runs, **Then** one backup for today is saved to private storage.
2. **Given** backups for more than 30 days, **Then** only the newest 30 are kept.
3. **Given** the database is empty, **When** the daily job runs, **Then** no backup is saved and older backups are untouched.
4. **When** I open Settings → Your data & backups, **Then** I can see recent backups, download one, restore one, or back up now.

## Requirements

- **FR-001** `APP_DATABASE_URL` / `APP_DATABASE_AUTH_TOKEN`, when set, MUST be used instead of `TURSO_*`.
- **FR-002** On Vercel Production, a database host starting with `dpl-` without the pinned settings MUST block the app with a setup message.
- **FR-003** Daily automatic backup per gardener to private storage; skip empty; keep 30; no overwrite by the daily job.
- **FR-004** API: `GET/POST /api/backup/auto`, `GET /api/backup/auto/:date`; restore uses `POST /api/backup/restore`.
- **FR-005** Settings shows the database in use, warns on a per-deployment copy, lists automatic backups.

## Success Criteria

- **SC-001** No update causes plants to disappear from the live app.
- **SC-002** A backup no older than one day exists whenever the garden has plants.
