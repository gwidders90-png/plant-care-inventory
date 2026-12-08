# Quickstart / Validation

```bash
npm install
npm test
npm start            # http://localhost:3000
```

Manual validation (maps to user stories):

1. **US1** – Plants → Add plant "Tomato", location "Raised bed 2", growing in "Raised bed". It appears
   in the list. Edit the location; delete another test plant.
2. **US3** – On Tomato, "Import care advice" → search "tomato" → choose the built-in library result.
   Watering, light, soil, hardiness, feeding, pruning, pests, toxicity show with source chips.
   Accept "Water every 3 days" and "Feed every 14 days".
3. **US2** – Home shows the watering task due today. Tick it: it moves to "Next 7 days" 3 days out.
   Snooze the feed task by 1 day. Settings → Calendar export downloads `plant-care.ics`.
4. **US4** – "Find web image" → pick a Wikimedia/iNaturalist result → cover shows credit + licence.
   Upload your own photo with a caption → appears on the progress timeline.
5. **US5** – `npm test` includes a test proving a second user cannot see the first user's plants.
