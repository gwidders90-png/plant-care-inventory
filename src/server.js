import fs from 'node:fs';
import { buildApp } from './bootstrap.js';
import { runDailyCheck } from './daily-check.js';
import { runAutoBackups } from './auto-backup.js';
import { makeFetchJson } from './sources/http.js';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const port = Number(process.env.PORT) || 3000;
const { app, db, dbConfig, photoStore, backupStore } = await buildApp(process.env);

// When running on your own computer there is no Vercel Cron: check for weather warnings every 3 hours
// (each warning is only sent once) and save the daily automatic backup.
const check = () => db.ready.then(() => runDailyCheck({ db, fetchJson: makeFetchJson() }))
  .then(() => runAutoBackups({ db, store: backupStore }))
  .catch((err) => console.error('Daily check failed:', err.message));
setTimeout(check, 60_000).unref();
setInterval(check, 3 * 60 * 60 * 1000).unref();

app.listen(port, () => {
  console.log(`🪴 Track My Leaf Babies running at http://localhost:${port}`);
  console.log(`   Database: ${dbConfig.hosted ? 'hosted (libSQL/Turso)' : dbConfig.url}`);
  console.log(`   Photos:   ${photoStore.kind === 'blob' ? 'Vercel Blob (private)' : 'local folder'}`);
  console.log(`   Password: ${process.env.APP_PASSWORD ? 'on' : 'off (set APP_PASSWORD to require one)'}`);
  if (!process.env.PERENUAL_API_KEY) console.log('   Tip: set PERENUAL_API_KEY in .env to enable the Perenual care-data source.');
});
