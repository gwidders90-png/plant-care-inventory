import { Router } from 'express';
import { badRequest } from '../http-errors.js';
import { getVapidKeys, sendToUser } from '../push.js';

function validSubscription(s) {
  try {
    const u = new URL(s?.endpoint);
    return u.protocol === 'https:' && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string'
      && s.endpoint.length < 1000 && s.keys.p256dh.length < 200 && s.keys.auth.length < 100;
  } catch {
    return false;
  }
}

export function pushRouter({ db, pushSender, env }) {
  const r = Router();

  r.get('/push/key', async (req, res) => {
    res.json({ publicKey: (await getVapidKeys(db, env)).publicKey });
  });

  r.post('/push/subscribe', async (req, res) => {
    const s = req.body?.subscription;
    if (!validSubscription(s)) throw badRequest('Invalid notification subscription');
    await db.run(`INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    req.user.id, s.endpoint, s.keys.p256dh, s.keys.auth);
    res.status(201).json({ subscribed: true });
  });

  r.post('/push/unsubscribe', async (req, res) => {
    if (typeof req.body?.endpoint !== 'string') throw badRequest('endpoint is required');
    await db.run('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?', req.body.endpoint, req.user.id);
    res.status(204).end();
  });

  r.post('/push/test', async (req, res) => {
    const sent = await sendToUser(db, req.user.id, {
      title: '🌱 Notifications are working',
      body: "You'll be warned here about frost and extreme heat.",
      url: '/#/settings',
      tag: 'test',
    }, { sender: pushSender, env });
    res.json({ sent });
  });

  return r;
}
