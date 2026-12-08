// "Today" must be the gardener's date, not the server's (Vercel runs in UTC).
import { isISODate, todayISO, daysBetween } from './schedule.js';

/** The browser sends X-Local-Date; accept it if it is within a day of the server's date. */
export function requestToday(req, now = new Date()) {
  const fromQuery = req.query?.today;
  if (isISODate(fromQuery)) return fromQuery;
  const header = req.get?.('x-local-date');
  const server = todayISO(now);
  if (isISODate(header) && Math.abs(daysBetween(server, header)) <= 1) return header;
  return server;
}

/** Today's date in an IANA time zone (for the daily check, which has no browser). */
export function zonedToday(timezone, now = new Date()) {
  if (!timezone) return todayISO(now);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return todayISO(now);
  }
}
