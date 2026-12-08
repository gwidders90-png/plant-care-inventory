// Optional shared password in front of the whole API (constitution IV, v1.1.0).
//   • Locally with no APP_PASSWORD: open, as before.
//   • With APP_PASSWORD: every /api request needs the session cookie set by POST /api/login.
//   • On Vercel with no APP_PASSWORD: data is refused until one is set (never left open by accident).
// This is separate from src/auth.js (who the user is), so a real login can replace it later.
import crypto from 'node:crypto';
import { Router } from 'express';

const COOKIE = 'plantcare_session';
const MAX_AGE_S = 180 * 24 * 60 * 60;

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

function readCookie(req, name) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function createGate(env = process.env, { setupProblems = [] } = {}) {
  const password = env.APP_PASSWORD || '';
  const onVercel = Boolean(env.VERCEL);
  const problems = [...setupProblems];
  if (onVercel && !password) problems.unshift('APP_PASSWORD');
  // Session value = HMAC of a fixed label; changing APP_PASSWORD (or SESSION_SECRET) signs everyone out.
  const token = password
    ? crypto.createHmac('sha256', env.SESSION_SECRET || `plant-care:${password}`).update(`session-v1:${password}`).digest('base64url')
    : null;

  const signedIn = (req) => {
    if (!password) return true;
    const got = readCookie(req, COOKIE);
    return Boolean(got) && crypto.timingSafeEqual(sha(got), sha(token));
  };
  const setCookie = (req, res, value, maxAge) => {
    const secure = req.secure || req.get('x-forwarded-proto') === 'https';
    res.append('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
  };

  const router = Router();
  router.get('/session', (req, res) => {
    res.json({ passwordRequired: Boolean(password), signedIn: signedIn(req), setupProblems: problems });
  });
  router.post('/login', async (req, res) => {
    if (!password) return res.json({ signedIn: true });
    const given = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!crypto.timingSafeEqual(sha(given), sha(password))) {
      await new Promise((r) => setTimeout(r, 400)); // slow down guessing
      return res.status(401).json({ error: 'That password is not right' });
    }
    setCookie(req, res, token, MAX_AGE_S);
    res.json({ signedIn: true });
  });
  router.post('/logout', (req, res) => {
    setCookie(req, res, '', 0);
    res.json({ signedIn: false });
  });

  /** Blocks everything else until set up and signed in. */
  const guard = (req, res, next) => {
    if (problems.length) {
      return res.status(503).json({ error: `Setup needed: ${problems.join(', ')} (see README → Deploy to Vercel)`, setupProblems: problems });
    }
    if (!signedIn(req)) return res.status(401).json({ error: 'Please enter the password', needsPassword: true });
    next();
  };

  return { router, guard };
}
