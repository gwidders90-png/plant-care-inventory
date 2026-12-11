---
description: "Task list for data safety across updates"
---

# Tasks: Data safety across updates

- [X] T001 Recover plants: merge the three per-deployment copies into the main database (practice run first)
- [X] T002 `APP_DATABASE_*` take priority in `src/db.js`; test in `tests/gate.test.js`
- [X] T003 Settings warning when on a per-deployment copy (`/api/backup/info.perDeploymentCopy`)
- [X] T004 Block the live app on an unpinned per-deployment copy (`setupProblemsFor`); tests in `tests/backup.test.js`
- [X] T005 `saveAs` / `list` in `src/photo-store.js` (local + Blob)
- [X] T006 `src/auto-backup.js` + daily job + local timer; tests (one per day, never empty, prune to 30)
- [X] T007 Automatic backup routes + Settings UI (list, download, restore, back up now); API tests
- [X] T008 Constitution v1.3.0 (Principle VI), README "Keeping your data safe", Vercel deploy steps
- [X] T009 Set `APP_DATABASE_*` and `CRON_SECRET` for Production; deploy; verify
