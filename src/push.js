// Web Push notifications. VAPID keys come from env vars, or are generated once and kept in the
// database, so there is nothing to set up. Message content is encrypted for the device.
import * as webpush from 'web-push';

export async function getVapidKeys(db, env = process.env) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  const row = await db.get("SELECT value FROM app_settings WHERE key = 'vapid'");
  if (row) return JSON.parse(row.value);
  const keys = webpush.generateVAPIDKeys();
  await db.run("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('vapid', ?)", JSON.stringify(keys));
  return JSON.parse((await db.get("SELECT value FROM app_settings WHERE key = 'vapid'")).value); // another instance may have won
}

/** Default sender; tests pass their own. */
export async function webPushSender(subscription, payload, vapid, env = process.env) {
  return webpush.sendNotification(subscription, payload, {
    vapidDetails: { subject: env.VAPID_SUBJECT || 'mailto:leaf-babies@example.com', ...vapid },
    TTL: 12 * 60 * 60,
  });
}

/** Send to every device of a user. Removes devices that have unsubscribed. Returns number sent. */
export async function sendToUser(db, userId, message, { sender = webPushSender, env = process.env } = {}) {
  const subs = await db.all('SELECT * FROM push_subscriptions WHERE user_id = ?', userId);
  if (!subs.length) return 0;
  const vapid = await getVapidKeys(db, env);
  const payload = JSON.stringify(message);
  let sent = 0;
  for (const s of subs) {
    try {
      await sender({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, vapid, env);
      sent += 1;
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await db.run('DELETE FROM push_subscriptions WHERE id = ?', s.id);
      } else {
        console.error('Push failed', err?.statusCode ?? '', err?.body ?? err?.message);
      }
    }
  }
  return sent;
}
