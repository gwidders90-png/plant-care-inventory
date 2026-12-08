import fs from 'node:fs';
import { buildApp } from './bootstrap.js';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const port = Number(process.env.PORT) || 3000;
const { app, dbConfig, photoStore } = await buildApp(process.env);

app.listen(port, () => {
  console.log(`🌱 Plant Care Inventory running at http://localhost:${port}`);
  console.log(`   Database: ${dbConfig.hosted ? 'hosted (libSQL/Turso)' : dbConfig.url}`);
  console.log(`   Photos:   ${photoStore.kind === 'blob' ? 'Vercel Blob (private)' : 'local folder'}`);
  console.log(`   Password: ${process.env.APP_PASSWORD ? 'on' : 'off (set APP_PASSWORD to require one)'}`);
  if (!process.env.PERENUAL_API_KEY) console.log('   Tip: set PERENUAL_API_KEY in .env to enable the Perenual care-data source.');
});
