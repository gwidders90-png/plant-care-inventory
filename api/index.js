// Vercel serverless entry: every /api/* request is routed here by vercel.json.
// Static pages are served from public/ by Vercel's CDN.
import { buildApp } from '../src/bootstrap.js';

const { app } = await buildApp(process.env);
export default app;
