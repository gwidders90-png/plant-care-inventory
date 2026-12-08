# 🌱 Plant Care Inventory

A simple, self-hosted plant inventory that tells you what your garden needs today.

- **Inventory**: add a plant with a location note ("Raised bed 2, south fence"), what it grows in
  (ground, pot, raised bed or indoors), when you planted it, and notes.
- **Care schedule**: tasks for watering, feeding, pruning, repotting, pest checks, harvesting or
  anything else, with repeat intervals. Watering can have a separate winter interval, and you can
  set your hemisphere. The **Today** screen shows what's overdue, what's due today and what's coming
  in the next 7 days. Tick a task off and its next date moves on. You can also snooze tasks.
- **Calendar reminders**: download your tasks as a `.ics` file for Google, Apple or Outlook calendar.
- **Import care advice** from reputable sources. Every field shows where it came from, you can edit
  anything, and your edits are kept when you import again. Imports also suggest care tasks, and
  watering suggestions are halved for plants in pots.
- **Pictures**: pick freely licensed web images (credit and licence are saved and shown) or upload
  your own progress photos (it can use your phone camera) to build a timeline.
- **Ready for a login**: every record belongs to a user. See [docs/adding-login.md](docs/adding-login.md).

## Quick start

Requires **Node.js 22.5 or newer**. No database server and no build step.

```bash
npm install
npm start
```

Open http://localhost:3000. On your phone, use `http://<your-computer's-IP>:3000` while on the same Wi-Fi.

```bash
npm test     # 30 automated tests
npm run dev  # restart automatically when files change
```

Settings go in a `.env` file (copy `.env.example`):

| Variable | Default | What it does |
|----------|---------|--------------|
| `PORT` | `3000` | Web port |
| `DATA_DIR` | `./data` | Where the database (`plants.db`) and uploaded photos are kept. **Back up this folder.** |
| `PERENUAL_API_KEY` | – | Optional. Turns on the Perenual care-data source. Free key at https://perenual.com/docs/api |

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
  db.js              SQLite schema (built-in node:sqlite)
  schedule.js        dates, seasons, next due, agenda (pure functions)
  care-profile.js    care fields + merge rules (your edits win)
  ics.js             calendar export
  routes/            plants, tasks, photos, sources, me
  sources/           library, perenual, inaturalist, wikipedia, commons adapters
public/              index.html, app.js, styles.css (plain JS UI)
tests/               node:test unit + API + source-adapter tests
specs/001-plant-care-inventory/   Spec Kit spec, plan, research, data model, API contract, tasks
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
