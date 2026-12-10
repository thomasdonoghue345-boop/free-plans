// Date/slot helpers shared by the app and the server functions. All times are UK (Europe/London).

export const PARTS = [
  ['d', 'Day', '12:00', 'Day'],
  ['a', 'Afternoon', '15:00', 'Aft'],
  ['e', 'Evening', '19:00', 'Eve'],
  ['l', 'Late', '22:00', 'Late'],
];
export const HOURS = Array.from({ length: 15 }, (_, i) => i + 9); // 9am → 11pm

const pad = (n) => String(n).padStart(2, '0');

export function addDays(ds, n) {
  const [y, m, d] = ds.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function londonToday() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function dateRange(a, b) {
  const out = [];
  for (let d = a; d <= b && out.length < 62; d = addDays(d, 1)) out.push(d);
  return out;
}

function tzOffset(t) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(t / 1000) * 1000;
}

export function londonToUTC(ds, hm) {
  const [y, m, d] = ds.split('-').map(Number);
  const [H, M] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, H, M);
  let t = guess - tzOffset(guess);
  const o2 = tzOffset(t);
  if (guess - o2 !== t) t = guess - o2;
  return t;
}

export function slotInfo(key) {
  const [a, b, c] = key.split('|');
  if (a === 'c') return { key, date: b, time: c, kind: 'c', part: null };
  if (b[0] === 'h') return { key, date: a, time: `${pad(b.slice(1))}:00`, kind: 'h', part: null };
  const p = PARTS.find((x) => x[0] === b) || PARTS[2];
  return { key, date: a, time: p[2], kind: 'p', part: p[1] };
}

export const slotStart = (key) => { const s = slotInfo(key); return londonToUTC(s.date, s.time); };

export function dayParts(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(dt);
  const mon = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(dt);
  const dow = dt.getUTCDay();
  return { wd, d: String(d), mon, weekend: dow === 0 || dow === 6 || dow === 5 };
}

export const fmtDay = (ds) => { const p = dayParts(ds); return `${p.wd} ${p.d} ${p.mon}`; };

export function fmtTime(hm) {
  let [H, M] = hm.split(':').map(Number);
  const ap = H >= 12 ? 'pm' : 'am';
  const h = H % 12 || 12;
  return M ? `${h}:${pad(M)}${ap}` : `${h}${ap}`;
}

export function slotWhen(key) {
  const s = slotInfo(key);
  return s.kind === 'p' ? s.part : fmtTime(s.time);
}

export function slotLabel(key) {
  const s = slotInfo(key);
  return `${fmtDay(s.date)}, ${s.kind === 'p' ? s.part.toLowerCase() : fmtTime(s.time)}`;
}

const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsDate = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function buildICS({ title, start, minutes = 180, place = '', url = '', uid = '' }) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FREE//Plans//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid || start}@free-plans`,
    `DTSTAMP:${icsDate(Date.now())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(start + minutes * 60000)}`,
    `SUMMARY:${icsEsc(title)}`,
    place ? `LOCATION:${icsEsc(place)}` : '',
    url ? `URL:${url}` : '',
    `DESCRIPTION:${icsEsc(url ? `Plan: ${url}` : 'Made with FREE?')}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
}
