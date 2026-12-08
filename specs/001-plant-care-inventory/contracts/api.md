# API Contract (JSON over HTTP, prefix `/api`)

Errors: `4xx/5xx` with `{ "error": "message" }`. All endpoints act on the current user only;
another user's ids return `404`.

## Me
- `GET /me` → `{ id, name, email, hemisphere }`
- `PATCH /me` `{ name?, hemisphere? }` → user

## Plants
- `GET /plants?q=` → `[{ id, name, nickname, location, growingIn, cover, nextTask }]`
- `POST /plants` `{ name*, nickname, scientificName, location, growingIn, plantedOn, notes }` → `201` plant
- `GET /plants/:id` → plant + `{ care, tasks, photos, log }`
- `PATCH /plants/:id` partial plant → plant
- `DELETE /plants/:id` → `204` (removes tasks, log, photos + files)
- `PATCH /plants/:id/care` `{ fields: { key: "text" } }` → care (marks edited)
- `POST /plants/:id/care/import` `{ source, id, overwrite? }` → `{ care, suggestedTasks, scientificName, image }`

## Tasks
- `GET /tasks/agenda?days=7&today=YYYY-MM-DD` → `{ today, overdue[], dueToday[], upcoming[] }`
- `POST /plants/:id/tasks` `{ type*, title, intervalDays, winterIntervalDays, nextDue, month, notes }` → `201` task
  (`month` 1–12 schedules the next occurrence of that month, hemisphere-adjusted)
- `PATCH /tasks/:id`, `DELETE /tasks/:id`
- `POST /tasks/:id/complete` `{ date?, note? }` → task
- `POST /tasks/:id/snooze` `{ days }` → task
- `GET /calendar.ics` → `text/calendar`

## Sources
- `GET /sources` → `[{ id, name, enabled, kind }]`
- `GET /care/search?q=` → `{ results: [{ source, id, name, scientificName, summary, thumbnail }], errors: [{ source, message }] }`
- `GET /images/search?q=` → `{ results: [{ source, url, thumbUrl, credit, license, licenseUrl, sourceUrl }], errors }`

## Photos
- `POST /plants/:id/photos` multipart `photo*, caption, takenOn, setCover` → `201` photo (JPEG/PNG/WebP/GIF/HEIC ≤ 10 MB)
- `POST /plants/:id/photos/web` `{ url*, thumbUrl, credit, license, licenseUrl, sourceUrl, caption, setCover }` → `201` photo
- `PATCH /photos/:id` `{ caption?, takenOn? }`; `DELETE /photos/:id`
- `POST /photos/:id/cover` → plant
- `GET /photos/:id/file` → image bytes (uploads; owner-checked)
