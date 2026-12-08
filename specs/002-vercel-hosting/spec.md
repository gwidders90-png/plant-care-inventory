# Feature Specification: Hosted on Vercel with a password

**Feature Branch**: `002-vercel-hosting`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Publish it to a GitHub / Vercel link as per previous setups."
(Previous setups: private GitHub repo, `main` deploys straight to Vercel, storage added from the
Vercel project's Storage tab.)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Open my garden from a web link on any device (Priority: P1)

I open the app's web address on my phone or computer and see the same plants, tasks and photos
everywhere. Nothing is lost when the hosting service restarts or redeploys.

**Why this priority**: The point of publishing is to use the app anywhere.

**Independent Test**: Add a plant on one device, open the link on another, see the plant; redeploy;
the plant and its photo are still there.

**Acceptance Scenarios**:

1. **Given** the app is deployed, **When** I add a plant and a photo, **Then** after a redeploy both
   are still there.
2. **Given** a phone photo larger than the hosting upload limit, **When** I upload it, **Then** it is
   shrunk in the browser first and uploads successfully.
3. **Given** storage has not been connected yet, **When** I open the link, **Then** I see a clear
   message telling me which setup step is missing, not a crash.

---

### User Story 2 - Only I can get in (Priority: P1)

The hosted app asks for a password before showing or changing anything. Once entered on a device,
it is remembered for months. My own photos cannot be opened by someone who only guesses a link.

**Why this priority**: A public link to a writable app would let anyone edit or fill it.

**Independent Test**: Open the link in a private window → password screen; wrong password → error;
right password → app; photo file addresses don't work without signing in.

**Acceptance Scenarios**:

1. **Given** a password is configured, **When** I open the app without signing in, **Then** no data
   is shown and every data request is refused.
2. **Given** the password screen, **When** I enter the right password, **Then** I am signed in and
   stay signed in on that device.
3. **Given** the app is hosted and no password has been configured, **When** anyone opens it,
   **Then** the app refuses to show data and explains how to set the password.
4. **Given** I am signed in, **When** I choose "Sign out", **Then** the password is needed again.

### Edge Cases

- Running locally (`npm start`) keeps working with no password and a local database file.
- Changing the password signs out every device.
- An upload that is still too large after shrinking (or cannot be shrunk) gets a clear message.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST run on Vercel: static pages from `public/`, API as one serverless function.
- **FR-002**: Data MUST be stored in a hosted SQLite-compatible database when one is configured,
  otherwise in a local database file.
- **FR-003**: Own photos MUST be stored privately in Vercel Blob when configured, otherwise on local
  disk, and served only through the signed-in API.
- **FR-004**: Photos MUST be resized in the browser (longest side 2048 px) before upload when the
  browser can read them, so uploads fit the hosting limit.
- **FR-005**: When `APP_PASSWORD` is set, every API request except sign-in/status MUST require a
  valid signed session cookie (HTTP-only, Secure on HTTPS, lasting 180 days).
- **FR-006**: When hosted on Vercel without `APP_PASSWORD`, data endpoints MUST refuse with a setup
  message.
- **FR-007**: Users MUST be able to sign out.
- **FR-008**: The README MUST give step-by-step Vercel setup matching the previous projects.
- **FR-009**: Existing behaviour and tests from feature 001 MUST keep working.

### Key Entities

- **Session**: a signed cookie proving the password was entered; invalidated when the password changes.

## Success Criteria *(mandatory)*

- **SC-001**: A plant and photo added on one device appear on another device and survive a redeploy.
- **SC-002**: Without the password, 0 data endpoints return data.
- **SC-003**: Setup from GitHub repo to working link takes under 15 minutes following the README.
- **SC-004**: Typical phone photos (3–12 MB) upload successfully.

## Assumptions

- Hosted database: Turso (libSQL) from the Vercel Marketplace, like the Upstash database added to an
  earlier project via Storage → Create Database. Photo storage: Vercel Blob (Storage → Create).
- One shared password is enough until a real login is added (feature 001, User Story 5 path).
- Vercel's function request limit is about 4.5 MB; resizing keeps phone photos well under it.
