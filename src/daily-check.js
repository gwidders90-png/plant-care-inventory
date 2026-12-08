// Once a day (Vercel Cron, or a timer when running locally): send each new frost/heat warning once,
// and optionally a summary of today's care. Safe to run more often – everything is deduplicated.
import { getForecast, buildAlerts } from './weather.js';
import { sendToUser } from './push.js';
import { zonedToday } from './local-date.js';
import { parseCare } from './care-profile.js';

async function claim(db, userId, key) {
  const { changes } = await db.run('INSERT OR IGNORE INTO alerts_sent (user_id, alert_key) VALUES (?, ?)', userId, key);
  return changes > 0;
}

const shortDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export async function runDailyCheck({ db, fetchJson, sender, env = process.env, now = new Date() }) {
  const users = await db.all(`SELECT u.* FROM users u WHERE EXISTS (SELECT 1 FROM push_subscriptions s WHERE s.user_id = u.id)`);
  let sent = 0;
  for (const user of users) {
    const today = zonedToday(user.timezone, now);

    if (user.latitude != null && user.longitude != null) {
      try {
        const forecast = await getForecast(user, fetchJson);
        const plants = (await db.all('SELECT id, name, growing_in, care FROM plants WHERE user_id = ?', user.id))
          .map((p) => ({ ...p, care: parseCare(p.care) }));
        const alerts = buildAlerts({ days: forecast.days, today, frostThreshold: user.frost_threshold, heatThreshold: user.heat_threshold, plants });
        for (const a of alerts) {
          if (!(await claim(db, user.id, a.key))) continue;
          const names = a.plants.slice(0, 4).map((p) => p.name).join(', ');
          sent += await sendToUser(db, user.id, {
            title: `${a.type === 'frost' ? '❄️' : '🔥'} ${a.title} on ${shortDate(a.date)}`,
            body: `${names ? `At risk: ${names}${a.plants.length > 4 ? ` +${a.plants.length - 4} more` : ''}. ` : ''}${a.advice.split('. ')[0]}.`,
            url: '/#/',
            tag: a.key,
          }, { sender, env });
        }
      } catch (err) {
        console.error('Weather check failed for user', user.id, err?.message);
      }
    }

    if (user.daily_summary) {
      const due = await db.all(`SELECT t.title, p.name AS plant FROM care_tasks t JOIN plants p ON p.id = t.plant_id
        WHERE t.user_id = ? AND t.next_due IS NOT NULL AND t.next_due <= ? ORDER BY t.next_due`, user.id, today);
      if (due.length && (await claim(db, user.id, `due:${today}`))) {
        const list = due.slice(0, 4).map((t) => `${t.title} – ${t.plant}`).join('; ');
        sent += await sendToUser(db, user.id, {
          title: `🌱 ${due.length} care task${due.length === 1 ? '' : 's'} today`,
          body: `${list}${due.length > 4 ? ` and ${due.length - 4} more` : ''}`,
          url: '/#/',
          tag: `due:${today}`,
        }, { sender, env });
      }
    }
  }
  return { users: users.length, sent };
}
