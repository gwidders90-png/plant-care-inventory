# Feature Specification: Plant views, lined-up watering days and weather alerts

**Feature Branch**: `003-views-watering-weather`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Add to the plants page an options menu which allows you to edit how
your plants show up: list, small image (4 across the screen in portrait mode with no text, just the
image), medium (2 across in portrait mode with just the plant name under), large (full page as
current). Build into the app a way to schedule watering days, so when you have multiple plants on a
3-day schedule they align. Plug in a live weather tool where the user can specify their location and
the app can send notifications or warnings on frost or extreme heat events that may harm the plants."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Choose how my plants are shown (Priority: P1)

On the Plants page a "View" menu lets me pick **List**, **Small**, **Medium** or **Large**. The app
remembers my choice on that device.

- **List**: one row per plant – small picture, name, location and next task.
- **Small**: pictures only, 4 across on a phone held upright (more on wider screens).
- **Medium**: 2 across on a phone, plant name under each picture.
- **Large**: one big card per row on a phone with picture, name, location and next task (as now).

**Why this priority**: Quick to build and immediately useful as the garden grows.

**Independent Test**: Switch between the four views on a 390 px wide screen and check the number of
columns and the text shown; reload and the choice is kept.

**Acceptance Scenarios**:

1. **Given** 8 plants, **When** I choose Small on a 390 px wide screen, **Then** 4 pictures show per
   row with no text, and each picture still opens its plant.
2. **Given** Medium, **Then** 2 per row with only the plant name under each picture.
3. **Given** I chose List and reload the page, **Then** the list view is still selected.
4. **Given** a plant without a picture, **Then** a placeholder is shown in every view.

---

### User Story 2 - Water everything on the same days (Priority: P1)

I can switch on **"Line up watering days"**. Watering tasks that repeat every N days are then due on
the same days as each other – e.g. all 3-day plants every 3 days from a start date I choose, and 6-day
plants on every other one of those days. Ticking a watering off early or late keeps it in step. On
Today I can tick off all due watering in one tap.

**Why this priority**: The gardener waters in one go, not plant by plant.

**Independent Test**: Three 3-day watering tasks due on different days → switch on line-up →
all three share the same next due date and stay together after being completed.

**Acceptance Scenarios**:

1. **Given** 3-day watering tasks due tomorrow, in 2 days and in 3 days, **When** I line up watering
   days starting today, **Then** they are all due on the same date.
2. **Given** lined-up watering, **When** I water a plant a day late, **Then** its next date is the
   next shared watering day nearest to the normal interval, not a new private rhythm.
3. **Given** a 6-day and a 3-day plant lined up, **Then** every 6-day watering day is also a 3-day
   watering day.
4. **Given** several watering tasks due today, **When** I tap "Water all", **Then** each is marked
   done and logged.
5. **Given** line-up is off, **Then** watering works exactly as before.

---

### User Story 3 - Frost and heat warnings for my location (Priority: P2)

In Settings I set my garden's location (search for a town or use my device's location). The Today
screen shows a 7-day forecast and a warning when frost or extreme heat is coming, naming the plants at
risk and what to do. I can turn on notifications so I'm warned even when the app is closed.

**Why this priority**: Prevents losing plants to a single cold night or heatwave.

**Independent Test**: Set a location with a forecast minimum of -1 °C tomorrow → Today shows a frost
warning listing frost-tender outdoor plants with advice; with notifications on, one notification is
sent and not repeated.

**Acceptance Scenarios**:

1. **Given** I search "Ballarat" and pick the result, **Then** my location is saved and a 7-day
   forecast appears on Today, credited to the weather source.
2. **Given** a forecast minimum at or below my frost threshold (default 2 °C) in the next 3 days,
   **Then** a frost warning shows the date, temperature, outdoor plants at risk (frost-tender first)
   and protective advice.
3. **Given** a forecast maximum at or above my heat threshold (default 35 °C), **Then** a heat warning
   shows with advice (water early, shade, move pots).
4. **Given** notifications are switched on and the app is closed, **When** the daily check finds a new
   warning, **Then** I get one notification per warning (not repeated for the same event).
5. **Given** the weather service is unreachable, **Then** the rest of the app works and the forecast
   area says it is unavailable.
6. **Given** my location is in the southern hemisphere, **Then** the hemisphere setting is updated to
   match.

### Edge Cases

- Plants grown indoors are not listed for frost/heat.
- Plants without care advice are listed as "hardiness unknown" for frost.
- Watering tasks with no repeat (one-off) are never lined up.
- Winter intervals: line-up uses the interval that applies on that date, from the same start date.
- Browsers that can't do notifications (or the user says no) still get in-app warnings.
- iPhone: notifications need the app added to the Home Screen first; the app explains this.
- The server is in a different time zone from the gardener: "today" must be the gardener's date.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Plants page MUST offer List, Small, Medium and Large views, remembered per device.
- **FR-002**: Small MUST show 4 pictures per row at phone portrait widths (≤ 480 px) with no text;
  Medium MUST show 2 per row with the name only; Large one per row at phone widths.
- **FR-003**: Users MUST be able to switch "Line up watering days" on/off and choose its start date.
- **FR-004**: When on, a watering task with interval N MUST fall on dates start + k×N; switching on
  MUST move each upcoming watering task to the nearest shared day (ties → earlier).
- **FR-005**: Completing a lined-up watering task MUST set its next date to the shared day nearest to
  (completion date + interval), at least one day later, ties → earlier.
- **FR-006**: Today MUST offer "Water all" for 2 or more watering tasks due or overdue.
- **FR-007**: Users MUST be able to set a garden location by search or device location, stored
  rounded to 2 decimal places, and clear it.
- **FR-008**: The app MUST show a 7-day forecast (min/max temperature, rain) credited to Open-Meteo.
- **FR-009**: The app MUST warn of frost (min ≤ frost threshold, default 2 °C) and extreme heat
  (max ≥ heat threshold, default 35 °C) in the next 3 days, listing outdoor plants at risk and advice.
  Users MUST be able to change both thresholds.
- **FR-010**: Users MUST be able to turn on notifications per device; a daily check MUST send each new
  warning once, and optionally a summary of care due today.
- **FR-011**: "Today" MUST be the gardener's own date (from the browser, or the location's time zone
  for the daily check).
- **FR-012**: All new data MUST belong to the user (constitution II).

### Key Entities

- **User settings** (extended): watering line-up on/off + start date; garden location (name,
  rounded latitude/longitude, time zone); frost and heat thresholds; daily summary on/off.
- **Push subscription**: a device that agreed to receive notifications.
- **Sent alert**: record that a warning (type + date) was already sent, so it is not repeated.

## Success Criteria *(mandatory)*

- **SC-001**: Switching view takes one tap from the Plants page; the 4-across view fits 20 plants on
  one phone screen.
- **SC-002**: With line-up on, all plants on the same interval share watering days 100% of the time
  after their next watering.
- **SC-003**: A frost or heat event in the forecast is shown on Today with at-risk plants, and at most
  one notification is sent per event per device.
- **SC-004**: Setting a location takes under 30 seconds.

## Assumptions

- Weather: Open-Meteo forecast and geocoding APIs (free for non-commercial use, no key, CC BY 4.0
  data with attribution).
- Frost default 2 °C because ground frost can form when the air temperature is a few degrees above
  zero; heat default 35 °C. Both editable.
- "Frost-tender" is read from the plant's imported care advice (e.g. "not frost hardy", "frost
  tender", "keep above …").
- Notifications use standard Web Push. On Vercel the daily check runs once a day (Vercel Cron, Hobby
  plan limit); locally it runs every few hours while the server is running.
- View choice is per device (phone and desktop may differ), so it is stored in the browser.
