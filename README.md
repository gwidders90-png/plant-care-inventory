# 🪴 Track My Leaf Babies

*Little leaves. Big responsibilities.*

A simple, self-hosted plant inventory that tells you what your garden needs today.

**Brand**: forest `#23473A`, sage `#91AD82`, mint `#CBEDC6`, cream `#FFF6E7`, terracotta `#D9795E`.
Headings use Fredoka and body text uses Nunito (both SIL Open Font License, served from
`public/fonts/`). The app icon and the "leaf babies" characters in `public/brand/` come from the
brand style guide.

- **Inventory**: add a plant with a location note ("Raised bed 2, south fence"), what it grows in
  (ground, pot, raised bed or indoors), when you planted it, and notes.
- **Care schedule**: tasks for watering, feeding, pruning, repotting, pest checks, harvesting or
  anything else, with repeat intervals. Watering can have a separate winter interval, and you can
  set your hemisphere. The **Today** screen shows what's overdue, what's due today and what's coming
  in the next 7 days. Tick a task off and its next date moves on. You can also snooze tasks.
- **Plant views**: show your plants as a **List**, **Small** pictures (4 across on a phone, picture
  only), **Medium** (2 across with the name) or **Large** cards. The app remembers your choice.
- **Lined-up watering days** (Settings → Watering days): plants on the same schedule fall due on the
  same days, so all your every-3-days plants are watered together, and 6-day plants land on every
  other one of those days. **Water all** on the Today screen ticks off every watering due at once.
- **Weather warnings**: set your town (or use your phone's location) to see a 7-day forecast on
  Today, with **frost** and **extreme heat** warnings listing the outdoor plants at risk (frost-tender
  ones first, based on their care advice) and what to do. Indoor plants are left out. You choose the
  temperatures that trigger a warning (defaults: 2°C and 35°C).
- **Notifications**: turn them on in Settings to get each warning on your phone (and, if you like, a
  morning list of care due). On iPhone/iPad, first add the app to your Home Screen (Share → Add to
  Home Screen, iOS 16.4+), open it from there, then turn notifications on.
- **Calendar reminders**: download your tasks as a `.ics` file for Google, Apple or Outlook calendar.
- **Import care advice** from reputable sources. Every field shows where it came from, you can edit
  anything, and your edits are kept when you import again. Imports also suggest care tasks, and
  watering suggestions are halved for plants in pots.
- **Pictures**: pick freely licensed web images (credit and licence are saved and shown) or upload
  your own progress photos (it can use your phone camera) to build a timeline.
- **Backups**: a backup is saved automatically every day (last 30 kept). Settings → *Your data &
  backups* shows which database the app uses, lists the automatic backups, and lets you **download**
  a backup or **restore** one. Updates can't empty the app (see *Keeping your data safe* below).
- **Password protected** when online, and **ready for a proper login**: every record belongs to a
  user. See [docs/adding-login.md](docs/adding-login.md).

## Quick start

Requires **Node.js 22 or newer**. No database server and no build step. Locally, everything is
kept in the `data/` folder.

```bash
npm install
npm start
```

Open http://localhost:3000. On your phone, use `http://<your-computer's-IP>:3000` while on the same Wi-Fi.

```bash
npm test     # 57 automated tests
npm run dev  # restart automatically when files change
```

Settings go in a `.env` file (copy `.env.example`):

| Variable | Default | What it does |
|----------|---------|--------------|
| `PORT` | `3000` | Web port |
| `DATA_DIR` | `./data` | Where the local database (`plants.db`) and uploaded photos are kept. **Back up this folder.** |
| `APP_PASSWORD` | – | Password for the whole app. Optional locally, **required on Vercel**. Changing it signs every device out. |
| `PERENUAL_API_KEY` | – | Optional. Turns on the Perenual care-data source. Free key at https://perenual.com/docs/api |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | – | Hosted database (Turso). Added for you by Vercel → Storage. |
| `APP_DATABASE_URL`, `APP_DATABASE_AUTH_TOKEN` | – | **Recommended on Vercel.** Pins the app to one database (used instead of `TURSO_*`). Use the main database's `libsql://…` address and a token for it from the Turso dashboard. |
| `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` | – | Private photo storage (Vercel Blob). Added for you by Vercel → Storage → Connect. |
| `CRON_SECRET` | – | Recommended on Vercel. Any long random text; stops anyone else running the daily weather check. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | generated | Optional notification keys. If unset, a pair is created once and kept in the database. |

Weather comes from [Open-Meteo](https://open-meteo.com/) (free for non-commercial use, no key, data
CC BY 4.0 – credited in the app). Only your location rounded to about 1 km is sent. When you run the
app yourself it checks for warnings every 3 hours; on Vercel a daily job runs at 06:00 UTC
(`vercel.json` → `crons`). Each warning is only sent once.

## Deploy to Vercel

Same as the earlier projects: the GitHub repo is imported into Vercel once, and after that every push
to `main` goes live automatically. Vercel doesn't keep files between requests, so the app uses a
hosted database (**Turso**) and private photo storage (**Vercel Blob**), both added from the Vercel
**Storage** tab. Their free plans are plenty for one garden.

1. **Import the repo**: on vercel.com → *Add New… → Project* → import `plant-care-inventory` →
   *Deploy*. Nothing needs changing; `vercel.json` already has the settings. The first visit will
   show a "setup needed" page – that's expected.
2. **Add the database**: Project → **Storage** → *Create Database* → **Turso Cloud** (Marketplace) →
   free plan → create → **Connect** to this project (all environments). This adds
   `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
   **Then pin the app to that database** – Vercel's Turso connection gives every deployment its own
   empty copy (address starting `dpl-`), which would make the app look empty after each update:
   open the database in Turso (*Storage → the database → Open in Turso*), create a token for the
   main database (read & write, no expiry), and add two Production environment variables:
   `APP_DATABASE_URL` = the main database's `libsql://…turso.io` address and
   `APP_DATABASE_AUTH_TOKEN` = that token (tick *Sensitive*). The live app refuses to start on a
   per-deployment copy until these are set.
3. **Add photo storage**: Project → **Storage** → *Create* → **Blob** → choose **Private** access →
   create → **Connect** to this project with all environments ticked. This adds `BLOB_STORE_ID`
   (and `BLOB_READ_WRITE_TOKEN` if you tick that option). Custom prefixes also work.
4. **Set your password**: Project → **Settings → Environment Variables** → add `APP_PASSWORD` (pick a
   long one; it's the only thing between the internet and your garden). Optionally add
   `PERENUAL_API_KEY` too, and `CRON_SECRET` (any long random text) to protect the daily weather
   check.
5. **Redeploy**: Project → **Deployments** → ⋯ on the latest → *Redeploy* (new settings only apply
   to new deployments).
6. Open your `https://….vercel.app` link, enter the password, and add it to your phone's home screen.

### Keeping your data safe across updates

- **One database, always.** With `APP_DATABASE_URL` / `APP_DATABASE_AUTH_TOKEN` set, every deployment
  uses your main database. If the live app is ever handed a per-deployment copy (`dpl-…`) instead, it
  shows a *setup needed* page rather than starting empty. Test (Preview) deployments may use copies.
- **Updates only add.** Tables are created on first use and updates only ever *add* columns; an
  automated test starts the new version on an older database and checks every plant survives.
- **Automatic daily backups** go to your private Blob storage (`backups/`), one per day, last 30 kept,
  and never an empty one. *Settings → Your data & backups* lists them (Download / Restore) and has
  *Back up now*. They run with the daily job, so set `CRON_SECRET`.
- **Your own backups**: *Download backup* any time; *Restore from backup* replaces the current plants.
- Vercel's Turso connection still creates an unused empty copy for each deployment. They are
  harmless; delete old `dpl-…` databases in the Turso dashboard now and then.

If the setup page still shows, it lists exactly
which of the steps above is missing.

Your own photos are stored with **private** access in Blob storage and are only shown to someone
who has entered the password. Web images stay on their original websites.

## What care information is imported, and from where

From research into horticultural-society plant profiles, university extension fact sheets and plant
datasets, these are the things that matter most for looking after a plant. Each is shown on the
plant's page:

About · Also known as · Plant family · Type & life cycle · **Watering** · **Light** · **Soil** ·
**Hardiness** · **Feeding** · **Pruning** · **Pests & diseases** · **Toxicity (people & pets)** ·
Mature size · Seasonal timings

| Source | What it gives | Needs |
|--------|---------------|-------|
| **Built-in care library** (`src/sources/library-data.js`) | All the fields above plus suggested tasks for 28 common garden plants, herbs, fruit and houseplants. Summarised from RHS and university-extension guidance, with a link to the RHS site for more. | Nothing. Works offline. |
| **Perenual** | Watering (with typical days between waterings), sunlight, soil, hardiness zones, pruning months, toxicity, care guides, suggested tasks for thousands of species | Free API key |
| **iNaturalist** | Correct scientific and common names, family, summary, Creative Commons photos | Internet |
| **Wikipedia** | Plain-language description and lead image | Internet |
| **Wikimedia Commons** | Freely licensed images with author and licence (for image search) | Internet |

Watering advice is a **starting point**. The RHS advice is to water thoroughly but less often, and
to adjust for weather, soil, plant size and whether the plant is in a pot. Check the soil and change
the interval to suit your garden. Months in the built-in library are for the northern hemisphere;
the app moves them by six months if you choose the southern hemisphere in Settings.

Web images are only taken from sources that publish licence information. The credit and licence are
stored and shown under the image. iNaturalist photos marked "all rights reserved" are skipped. If you
paste an image address yourself, add the credit and licence too.

## Project layout

```text
src/
  server.js          entry point (reads .env)
  app.js             createApp(): wires routes, the identity seam and error handling
  auth.js            ← the ONE place that decides who the current user is
  bootstrap.js       builds the app from environment variables (used by server.js and api/index.js)
  db.js              database schema + small async wrapper (libSQL: local file or Turso)
  gate.js            optional password (required when hosted)
  photo-store.js     photos on local disk or private Vercel Blob
  schedule.js        dates, seasons, next due, agenda (pure functions)
  care-profile.js    care fields + merge rules (your edits win)
  ics.js             calendar export
  local-date.js      the gardener's date (the browser sends it; servers run in UTC)
  weather.js         Open-Meteo forecast + place search, frost/heat warnings
  push.js            Web Push notifications
  auto-backup.js     daily automatic backups to private storage
  daily-check.js     daily warnings + care summary (Vercel Cron / local timer)
  routes/            plants, tasks, photos, sources, me, weather, push
  sources/           library, perenual, inaturalist, wikipedia, commons adapters
api/index.js         Vercel serverless function (exports the app)
vercel.json          Vercel settings: static public/, /api/* → the function
public/              index.html, app.js, styles.css (plain JS UI), sw.js + manifest (notifications, Home Screen)
tests/               node:test unit + API + source-adapter tests
specs/001-plant-care-inventory/   Spec Kit: the app (spec, plan, research, data model, API, tasks)
specs/002-vercel-hosting/         Spec Kit: hosting on Vercel with a password
specs/003-views-watering-weather/ Spec Kit: plant views, lined-up watering, weather warnings
specs/004-data-safety/            Spec Kit: one database for every update, automatic backups
.specify/            Spec Kit templates, scripts and the project constitution
```

## Built with GitHub Spec Kit

This project was made with [Spec Kit](https://github.com/github/spec-kit) spec-driven development:

1. **Constitution**: `.specify/memory/constitution.md` (simplicity, ready for login, attributed care
   data, respect image licences, tested logic)
2. **Specify**: `specs/001-plant-care-inventory/spec.md` (user stories, requirements, success criteria)
3. **Plan**: `plan.md`, `research.md`, `data-model.md`, `contracts/api.md`, `quickstart.md`
4. **Tasks**: `tasks.md`
5. **Implement**: the code here

To add the next feature (for example the login), open the project in Claude Code and run
`/speckit-specify Add Google sign-in…`, then `/speckit-plan`, `/speckit-tasks` and `/speckit-implement`.
The Spec Kit skills are in `.claude/skills/`.
