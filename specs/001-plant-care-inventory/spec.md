# Feature Specification: Plant Care Inventory

**Feature Branch**: `001-plant-care-inventory`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "A very simple plant inventory app that helps me schedule watering & other
care items based on what I have in my garden. Set up so I can easily add a login. I would like to be
able to simply add a plant to my inventory and import care advice from reputable sources. Research
what would be key to import into the app and allow that to show on each plant's listing. I would also
like to take images from the web to use alongside the plant and be able to add a note on location /
add my own photo to track progress of the plant."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add a plant to my inventory (Priority: P1)

As a gardener, I add a plant by typing its name (e.g. "Tomato"), optionally a nickname, where it is
in the garden (e.g. "Raised bed 2, south fence"), whether it is in a pot or the ground, and when I
planted it. I can then see all my plants in a list, open one, edit it or remove it.

**Why this priority**: Without an inventory nothing else works. On its own it already replaces a
notebook.

**Independent Test**: Add three plants with locations, reload the app, confirm all three are listed
with their locations; edit one, delete one.

**Acceptance Scenarios**:

1. **Given** an empty inventory, **When** I add "Tomato" with location "Raised bed 2", **Then** it
   appears in my plant list showing name and location.
2. **Given** a plant in my list, **When** I edit its location note, **Then** the new note is shown on
   its listing.
3. **Given** a plant in my list, **When** I delete it and confirm, **Then** it and its care tasks and
   photos are removed.
4. **Given** I try to add a plant with no name, **When** I save, **Then** I see a clear error and
   nothing is saved.

---

### User Story 2 - Care schedule: know what to do today (Priority: P1)

Each plant has care tasks (water, feed, prune, repot, check for pests, or a custom task) with a
repeat interval. The home screen shows what is overdue, due today and coming up this week. When I
do a task I tick it off and its next due date moves forward automatically. Watering can have a
different interval in winter than in the growing season.

**Why this priority**: Scheduling watering and care is the main reason for the app.

**Independent Test**: Add a plant, add a "water every 3 days" task, see it due; mark it done and see
the next due date three days later.

**Acceptance Scenarios**:

1. **Given** a plant with a task "Water every 3 days" last done 4 days ago, **When** I open the home
   screen, **Then** the task is shown as overdue.
2. **Given** a due task, **When** I mark it done, **Then** its last-done date becomes today and its
   next due date becomes today + interval, and a care-log entry is recorded.
3. **Given** a watering task with a growing-season interval of 3 days and winter interval of 10 days,
   **When** the current month is in winter for my hemisphere, **Then** the next due date uses 10 days.
4. **Given** a due task, **When** I snooze it by one day, **Then** it moves to tomorrow without
   recording that it was done.
5. **Given** I have tasks, **When** I export my calendar, **Then** I receive a calendar file I can
   import into my phone calendar.

---

### User Story 3 - Import care advice from reputable sources (Priority: P2)

When adding or viewing a plant I can search reputable sources by name, pick the right match and
import key care information onto the plant's listing. The import can also suggest care tasks (e.g. a
watering interval) which I can accept. Every imported item shows where it came from, and I can edit
anything.

Key care information (from research, see Assumptions) shown on each listing:

- Scientific (botanical) name, common names, plant family and a short description
- Plant type / life cycle (annual, perennial, shrub, vegetable, herb…)
- Watering needs (low / average / high, typical frequency, guidance text)
- Light (full sun / part shade / shade)
- Soil (type, drainage, pH preference)
- Hardiness (minimum temperature / hardiness zone range)
- Feeding (what and how often)
- Pruning (when and how)
- Common pests & diseases to watch for
- Toxicity to people and pets
- Mature size (height / spread)
- Key seasonal timings (sow / plant / flower / harvest months)
- Source name and link for each imported item

**Why this priority**: Turns the inventory into a care assistant, but the app is usable without it.

**Independent Test**: Add "Lavender", search the care library, import; the listing shows watering,
light, soil, hardiness, pruning, pests and toxicity, each with a source; suggested tasks can be
accepted and appear on the schedule.

**Acceptance Scenarios**:

1. **Given** a plant named "Lavender", **When** I search care sources and choose the Lavender match,
   **Then** care fields are filled in and each shows its source.
2. **Given** imported care advice, **When** I edit the watering text, **Then** my edit is kept and
   marked as edited by me, and re-importing does not overwrite it unless I choose to.
3. **Given** the import offers suggested tasks, **When** I accept "Water every 7 days", **Then** a
   watering task is created on the plant.
4. **Given** an online source is unreachable or needs a key I have not configured, **When** I search,
   **Then** results from other sources still appear and I am told which source was unavailable.

---

### User Story 4 - Web images and my own progress photos (Priority: P2)

I can search the web for licensed images of the plant and choose one as the plant's cover picture,
with its credit and licence shown. I can also upload my own photos with a date and caption, and see
them in a timeline to track the plant's progress. I can pick any photo as the cover.

**Why this priority**: Makes the inventory recognisable and lets me track growth, but is not
essential to scheduling.

**Independent Test**: Search images for "Rose", choose one; it shows as the cover with attribution.
Upload two of my own photos with captions; they appear newest-first on the timeline.

**Acceptance Scenarios**:

1. **Given** a plant, **When** I search web images and select one, **Then** it becomes the cover and
   its credit/licence is displayed under it.
2. **Given** a plant, **When** I upload a photo from my phone with a caption, **Then** it appears on
   the plant's progress timeline with the date taken.
3. **Given** I upload a file that is not an image or is too large, **When** I save, **Then** I see
   a clear error and nothing is stored.
4. **Given** I paste an image web address manually, **When** I save, **Then** it is stored with a
   reminder to add credit/licence information.

---

### User Story 5 - Ready for login later (Priority: P3)

The app works immediately for a single user without signing in, but is set up so that a login can be
added later without losing existing plants.

**Why this priority**: Explicitly requested, but no login is needed today.

**Independent Test**: Review shows every stored item belongs to a user; switching the "current user"
shows a separate empty inventory; documentation describes how to plug in a login provider.

**Acceptance Scenarios**:

1. **Given** plants owned by the default user, **When** a second user is active, **Then** they see
   none of the first user's plants, tasks or photos.
2. **Given** a login provider is added later, **When** the default user's data is assigned to the
   first real account, **Then** all plants, tasks and photos are carried over.

### Edge Cases

- A plant search matches several species (e.g. "Lavender") → the user picks from a list showing
  scientific names and pictures.
- No source has care data for an unusual plant → the user can enter care details manually.
- A task with no interval (one-off, e.g. "Repot in spring") → shown once on its due date, not repeated.
- Task done early / late → next due date is calculated from the day it was actually done.
- Plant deleted → its tasks, care log and uploaded photo files are removed too.
- External image later disappears from the web → the listing shows a placeholder instead of a broken
  image.
- Southern hemisphere gardener → winter months are June–August instead of December–February.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to create, view, edit and delete plants with: name (required),
  nickname, scientific name, location note, growing in (ground / pot / raised bed / indoors), date
  planted and free-text notes.
- **FR-002**: The system MUST list all of the current user's plants with cover image, name, location
  and next due task, searchable by name or location.
- **FR-003**: Users MUST be able to add care tasks to a plant with a type (water, feed, prune, repot,
  pest check, harvest, custom), optional title, repeat interval in days (or one-off), optional
  winter interval, and a start / next due date.
- **FR-004**: The system MUST show a "Today" view grouping tasks into Overdue, Due today and Next 7 days.
- **FR-005**: Marking a task done MUST record a care-log entry and set the next due date to the
  completion date plus the season-appropriate interval.
- **FR-006**: Users MUST be able to snooze a task by a chosen number of days.
- **FR-007**: The system MUST determine the season from the month and the user's hemisphere setting
  (default: northern); winter is the three coldest months for that hemisphere.
- **FR-008**: Users MUST be able to export all upcoming tasks as a standard calendar (.ics) file.
- **FR-009**: Users MUST be able to search for care advice by plant name across multiple sources and
  import the chosen result onto a plant.
- **FR-010**: The system MUST include a built-in care library of common garden plants that works
  offline, plus online sources: an encyclopedic source for descriptions/images, a biodiversity
  source for names and licensed photos, and an optional plant-care data service enabled with the
  user's own key.
- **FR-011**: Each imported care field MUST store its source name and link; the listing MUST show
  them.
- **FR-012**: User edits to care fields MUST be preserved on re-import unless the user explicitly
  chooses to overwrite.
- **FR-013**: Imports MUST offer suggested care tasks derived from the advice (e.g. watering interval,
  pruning/feeding month), which the user can accept individually.
- **FR-014**: Users MUST be able to search licensed web images for a plant and set one as cover, with
  attribution and licence stored and displayed.
- **FR-015**: Users MUST be able to upload their own photos (JPEG, PNG, WebP, GIF, HEIC; up to 10 MB
  each) with caption and date, and view them as a timeline.
- **FR-016**: Users MUST be able to set any photo (web or own) as the plant's cover.
- **FR-017**: Every stored record MUST belong to a user, and all reads/writes MUST be limited to the
  current user's records.
- **FR-018**: Without a login configured, the system MUST operate as a single default user with no
  sign-in step.
- **FR-019**: When an external source fails, the system MUST still return results from the other
  sources and report which source failed.

### Key Entities

- **User**: The owner of an inventory. Name, email (optional), hemisphere setting.
- **Plant**: A plant in the user's garden. Name, nickname, scientific name, location note, growing-in,
  date planted, notes, cover photo.
- **Care Profile**: Care advice for a plant: watering, light, soil, hardiness, feeding, pruning, pests
  & diseases, toxicity, size, seasonal timings, description; each field with its source and an
  "edited by me" flag.
- **Care Task**: A recurring or one-off job for a plant: type, title, interval, winter interval, next
  due date, last done date.
- **Care Log Entry**: A record that a task was done (or skipped) on a date, with optional note.
- **Photo**: An image attached to a plant: either an uploaded file or a web image address; caption,
  date taken, credit and licence for web images.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new plant with a location can be added in under 30 seconds.
- **SC-002**: Importing care advice and accepting suggested tasks takes under 1 minute per plant.
- **SC-003**: From opening the app, the gardener can see everything due today in one screen with no
  extra taps.
- **SC-004**: 100% of imported care fields and web images display their source/credit.
- **SC-005**: The app remains fully usable (add plants, schedule, photos, built-in care library) with
  no internet connection.
- **SC-006**: Adding a login later requires changing only the identity module and configuration, with
  zero data loss.

## Assumptions

- Single gardener, used on phone and desktop browser on a home network or personal host.
- Research on key care data: horticultural guidance (e.g. RHS) stresses that watering depends on
  weather, soil, plant size and establishment, and that containers need more frequent watering and
  feeding than plants in the ground. So imported watering advice is a *starting point*: intervals are
  suggestions the user can adjust, pots get a shorter suggested interval, and guidance text is shown
  alongside the number.
- Reputable sources chosen: a curated built-in library summarising horticultural-society and
  university extension guidance (offline); Wikipedia (descriptions, lead image); iNaturalist
  (taxonomy, Creative-Commons photos with attribution); Wikimedia Commons (licensed images); and the
  Perenual plant-care service (watering, sunlight, hardiness, pruning) when the user supplies a free
  API key.
- Hemisphere defaults to northern; the user can change it in settings.
- Notifications (push/email) are out of scope for v1; the calendar export covers reminders.
- Login itself is out of scope for v1; only the readiness for it is in scope.
