# Quickstart: plant views, lined-up watering and weather warnings

1. `npm install && npm start`, open http://localhost:3000 and add a few plants.
2. **Views** – Plants → tap **List / Small / Medium / Large**. On a phone (portrait), Small shows
   4 pictures across with no text and Medium shows 2 across with the name. Reload: the choice is kept.
3. **Lined-up watering** – add a 3-day watering task to two plants with different next dates.
   Settings → Watering days → tick *Line up watering days* → Save. The toast says how many tasks moved;
   Today now shows them on the same day. Mark one done a day late: its next date snaps back onto the
   shared days. When 2+ waterings are due, **Water all** ticks them off together.
4. **Weather** – Settings → Weather warnings → search your town (or *Use my current location*).
   Today shows the 7-day forecast. Set the frost limit to e.g. 10°C to see a warning listing your
   outdoor plants (frost-tender first) with advice. Credit links to Open-Meteo.
5. **Notifications** – Settings → Notifications → *Turn on notifications* → allow → *Send a test*.
   On iPhone, add the app to the Home Screen first and open it from there (iOS 16.4+).
   Trigger the daily check by hand: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/daily`
   – warnings are sent once each; a second run sends nothing.
6. `npm test` – all tests pass (weather and push are tested with stand-ins, no network needed).
