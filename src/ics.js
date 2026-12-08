// iCalendar export: one all-day event per task, repeating by its interval (RFC 5545).

function esc(text) {
  return String(text ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Fold lines longer than 75 octets as the spec requires. */
function fold(line) {
  const out = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 75) {
    let cut = 75;
    while (Buffer.byteLength(rest.slice(0, cut)) > 75) cut--;
    out.push(rest.slice(0, cut));
    rest = ' ' + rest.slice(cut);
  }
  out.push(rest);
  return out.join('\r\n');
}

const compact = (iso) => iso.replaceAll('-', '');

export function buildIcs(tasks, { host = 'localhost', now = new Date() } = {}) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Plant Care Inventory//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Plant care',
  ];
  for (const t of tasks) {
    if (!t.next_due) continue;
    const start = compact(t.next_due);
    const endDate = new Date(Date.parse(`${t.next_due}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    lines.push(
      'BEGIN:VEVENT',
      `UID:task-${t.id}@${host}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${compact(endDate)}`,
      `SUMMARY:${esc(`${t.title} – ${t.plant_name}`)}`,
    );
    const desc = [t.plant_location && `Location: ${t.plant_location}`, t.notes].filter(Boolean).join('\n');
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    if (t.interval_days) lines.push(`RRULE:FREQ=DAILY;INTERVAL=${t.interval_days}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
