# Research: Plant Care Inventory

## R1. What care information is key to import?

**Decision**: Import these fields, each stored with source name + link:

| Field | Why it matters |
|-------|----------------|
| Description, family, common names, scientific name | Correct identification; avoids mixing up similar common names |
| Plant type / life cycle | Annuals vs perennials changes the whole care year |
| Watering (level + guidance + suggested interval) | Drives the main schedule |
| Light | Right place in the garden |
| Soil (type, drainage, pH) | Many problems (e.g. lavender, blueberry) are soil problems |
| Hardiness (min temp / USDA zone) | Whether it survives winter outdoors |
| Feeding | Second most common recurring task, especially in pots |
| Pruning (when/how) | Timing errors lose a year of flowers/fruit |
| Pests & diseases | What to check for during pest-check tasks |
| Toxicity (people / pets) | Safety for children and pets |
| Mature size | Spacing and placement |
| Seasonal timings (sow/plant/flower/harvest) | Seeds one-off tasks |

**Rationale**: These are the headings used consistently across horticultural-society plant profiles,
university extension fact sheets and plant-care datasets (e.g. Perenual exposes watering, sunlight,
hardiness, pruning months, poisonous flags, dimensions). RHS watering guidance stresses that watering
depends on weather, soil, plant size and establishment, that containers dry out faster and need more
frequent watering and feeding, and recommends watering less often but more thoroughly. Hence:
intervals are *suggestions*, guidance text is always shown next to the number, and plants grown in
pots get a shorter suggested watering interval (half, minimum 1 day).

**Alternatives considered**: Importing only watering (too thin); importing full articles (not
scannable on a phone, licensing issues).

## R2. Which sources?

| Source | Provides | Access | Decision |
|--------|----------|--------|----------|
| Built-in library | All key fields for ~28 common garden/house plants, suggested tasks | Offline, bundled | **Use** – guarantees value with no network/keys; summarised from RHS & university extension guidance, links to RHS search for further reading |
| Wikipedia REST | Description, lead image | Free, no key (`/w/rest.php/v1/search/title`, `/api/rest_v1/page/summary`) | **Use** |
| iNaturalist API | Scientific/common name, family, Wikipedia summary, CC-licensed photos with attribution | Free, no key for reads (`/v1/taxa/autocomplete`, `/v1/taxa/{id}`) | **Use**; skip photos with no licence (all rights reserved) |
| Wikimedia Commons | Licensed images with artist, licence, licence URL (`imageinfo` + `extmetadata`) | Free, no key, User-Agent required | **Use** for image search |
| Perenual | Watering + benchmark days, sunlight, hardiness zones, pruning months, poisonous flags, care guides | Free tier with API key | **Use when `PERENUAL_API_KEY` set** |
| Trefle | Taxonomy/growth data | Project largely unmaintained | Rejected |
| RHS / extension sites | Best advice | No public API, scraping breaks ToS | Link out only |

## R3. Storage & runtime

**Decision**: Node 22 built-in `node:sqlite` (`DatabaseSync`). **Rationale**: no native build, one
file DB, synchronous API keeps code simple. **Alternative**: better-sqlite3 (native compile),
Postgres (overkill for one gardener).

## R4. Auth readiness

**Decision**: `src/auth.js` exports `resolveUser(req, db)`; `createApp` accepts a replacement.
Every table has `user_id`; every repository call takes `userId`. Default local user id 1. To add a
login later: put a session/OIDC middleware in front (e.g. Passport, Auth.js, Clerk, Cloudflare
Access, Tailscale identity headers) and make `resolveUser` map the authenticated identity to a
`users` row; assign existing rows by updating the default user's email.

## R5. Seasons

**Decision**: Winter = Dec–Feb (north) / Jun–Aug (south). Winter interval applies when the
*completion date* falls in winter. Month-based suggested tasks (e.g. "Prune in February") shift by 6
months for the southern hemisphere.

## R6. Reminders

**Decision**: iCalendar (.ics) export with an RRULE per recurring task instead of push/email
notifications, which need extra services. Users subscribe once from phone calendar.
