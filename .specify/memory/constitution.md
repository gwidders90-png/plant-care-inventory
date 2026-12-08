<!--
Sync Impact Report
- Version change: template → 1.0.0 (initial ratification)
- Principles defined: I. Simplicity First; II. Auth-Ready by Design; III. Trustworthy, Attributed Care Data;
  IV. Respect Media Licences & Privacy; V. Tested Core Logic
- Added sections: Technology Constraints, Development Workflow
- Removed sections: none
- Follow-up TODOs: none
-->
# Plant Care Inventory Constitution

## Core Principles

### I. Simplicity First

The app MUST stay small enough for one person to understand, run and change.

- A single process serves both the API and the web UI; no build step is required to run the frontend.
- Runtime dependencies MUST be kept to a minimum; each new dependency needs a one-line justification
  in the plan.
- Prefer built-in platform features (built-in SQLite, built-in fetch, built-in test runner) over
  libraries.
- YAGNI: features not in the current spec MUST NOT be built "just in case".

Rationale: the owner is a home gardener, not an operations team. Low complexity keeps the app cheap
to run and easy to extend.

### II. Auth-Ready by Design

Login is out of scope now, but adding it later MUST NOT require a data migration or a rewrite.

- Every user-owned record MUST carry an owner (user) reference from day one.
- Every data query MUST be scoped to the current user.
- Resolving "who is the current user" MUST live in exactly one module; route handlers MUST obtain the
  user only through it.
- Until login is added, that module returns a single default local user.

Rationale: a single seam for identity means a login provider can be dropped in by changing one file.

### III. Trustworthy, Attributed Care Data

Care advice shown to the user MUST be traceable to where it came from.

- Every imported care field MUST record its source name and, where available, a source link.
- Imported advice MUST be editable by the user; the user's edits win over imported values.
- Sources are limited to reputable bodies or open, well-curated datasets (e.g. horticultural
  societies, university extension services, Wikipedia/Wikimedia, iNaturalist, licensed plant APIs).
- When a source is unavailable, the app MUST degrade gracefully (manual entry still works).

Rationale: care advice that cannot be traced cannot be trusted or corrected.

### IV. Respect Media Licences & Privacy

- Images taken from the web MUST come from sources that publish licence information, and the app MUST
  store and display the licence and attribution alongside the image.
- The user's own photos stay on the user's own storage; no third-party upload.
- Uploads MUST be validated (image types only, size limit).
- The app MUST NOT send personal data to external services; outbound requests carry only plant
  search terms.

### V. Tested Core Logic

- Scheduling logic (next-due dates, completing a task, seasonal intervals) MUST have automated tests.
- API endpoints MUST have integration tests covering the main happy path and validation failures.
- External source adapters MUST be tested against recorded/mock responses, never live services.

## Technology Constraints

- Runtime: Node.js LTS (22+). Storage: a single local SQLite database file plus an uploads folder.
- Web UI: plain HTML, CSS and JavaScript served as static files, responsive for phone use in the garden.
- Configuration (API keys, ports, paths) via environment variables; secrets MUST NOT be committed.

## Development Workflow

- Work follows Spec Kit: constitution → specify → plan → tasks → implement.
- Each feature has a spec, plan and task list under `specs/` before code is written.
- `npm test` MUST pass before a change is considered done.

## Governance

This constitution supersedes other practices for this project. Amendments are made by editing this
file, recording the change in the Sync Impact Report and bumping the version (MAJOR for removed or
redefined principles, MINOR for added principles or sections, PATCH for wording). Every plan MUST
include a Constitution Check against the principles above, and any deliberate violation MUST be
justified in the plan's Complexity Tracking table.

**Version**: 1.0.0 | **Ratified**: 2026-12-08 | **Last Amended**: 2026-12-08
