import fs from 'node:fs';
import path from 'node:path';
import { openDb } from './db.js';
import { createApp } from './app.js';

if (fs.existsSync('.env')) process.loadEnvFile('.env');

const port = Number(process.env.PORT) || 3000;
const dataDir = path.resolve(process.env.DATA_DIR || './data');
const uploadDir = path.join(dataDir, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const db = openDb(path.join(dataDir, 'plants.db'));
const app = createApp({ db, uploadDir });

app.listen(port, () => {
  console.log(`🌱 Plant Care Inventory running at http://localhost:${port}`);
  console.log(`   Data: ${dataDir}`);
  if (!process.env.PERENUAL_API_KEY) console.log('   Tip: set PERENUAL_API_KEY in .env to enable the Perenual care-data source.');
});
