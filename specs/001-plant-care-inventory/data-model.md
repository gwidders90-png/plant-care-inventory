# Data Model: Plant Care Inventory

All dates are ISO `YYYY-MM-DD` strings (local garden date). Every table except `users` has `user_id`.

## users
| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | 1 = default local user |
| name | TEXT | |
| email | TEXT UNIQUE NULL | set when login is added |
| hemisphere | TEXT | `north` (default) / `south` |
| created_at | TEXT | |

## plants
| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| user_id | INTEGER FK users | |
| name | TEXT NOT NULL | required, 1–100 chars |
| nickname, scientific_name | TEXT | |
| location | TEXT | free-text location note |
| growing_in | TEXT | `ground` / `pot` / `raised_bed` / `indoors` |
| planted_on | TEXT date | |
| notes | TEXT | |
| cover_photo_id | INTEGER FK photos NULL | |
| care | TEXT (JSON) | care profile, see below |
| created_at, updated_at | TEXT | |

**Care profile JSON**: `{ "fields": { "<key>": { "value": "...", "source": "RHS-based library",
"sourceUrl": "https://…", "edited": false } }, "importedFrom": [{source, id, at}] }`

Keys: `description, family, commonNames, plantType, watering, light, soil, hardiness, feeding,
pruning, pests, toxicity, size, timings`.

Merge rule: on import, a field is replaced only if it is empty, or not `edited`, or `overwrite=true`.
A user edit sets `edited=true` and `source="You"`.

## care_tasks
| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| user_id, plant_id | FK | cascade on plant delete |
| type | TEXT | `water, feed, prune, repot, pest_check, harvest, custom` |
| title | TEXT | defaults from type |
| interval_days | INTEGER NULL | NULL = one-off |
| winter_interval_days | INTEGER NULL | falls back to interval_days |
| next_due | TEXT date NULL | NULL = finished one-off |
| last_done | TEXT date NULL | |
| notes | TEXT | |

State transitions: `complete(date)` → `last_done=date`, `next_due = date + intervalFor(date)` (or NULL
if one-off); `snooze(n)` → `next_due = max(next_due, today) + n`.

## care_log
`id, user_id, plant_id, task_id NULL, action ('done'|'skipped'), on_date, note, created_at`

## photos
| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PK | |
| user_id, plant_id | FK | cascade |
| kind | TEXT | `upload` / `web` |
| file_name | TEXT | uploads only, random name |
| url, thumb_url | TEXT | web only |
| caption, taken_on | TEXT | |
| credit, license, license_url, source_url | TEXT | web attribution |
| created_at | TEXT | |
