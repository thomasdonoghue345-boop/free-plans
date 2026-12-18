import webpush from 'web-push';
import { CONFIG } from '../config.js';
import { slotStart, slotLabel } from '../shared.js';

// POST /api/ping {plan, kind}  (Authorization: Bearer <login token>)
//   kind 'lock':  the plan was just locked, so tell everyone else in the crew (once per locked time).
//   kind 'allin': someone just answered; if they were the last one, tell the plan maker which time
//                 works best (once per plan). The database decides both; this only sends the alerts.
//   kind 'new':   the plan maker just made it, so tell everyone else in the crew (once per plan).
const send = (res, code, body) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 4096) break; }
  return JSON.parse(raw || '{}');
}
const first = (n) => String(n || 'Someone').trim().split(/\s+/)[0];
const dayFmt = (d) => { try { return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z')); } catch { return ''; } };
export const dayRange = (a, b) => (!a ? '' : !b || a === b ? dayFmt(a) : `${dayFmt(a)} – ${dayFmt(b)}`);
const KEY = /^(\d{4}-\d{2}-\d{2}\|([dael]|h\d{1,2})|c\|\d{4}-\d{2}-\d{2}\|\d{2}:\d{2})$/;

// Same order as the app's "best time": must-come people first, then most free (maybe = half), then soonest.
export function bestSlot(tally, now = Date.now()) {
  const ranked = Object.entries(tally || {}).flatMap(([k, v]) => {
    if (!KEY.test(k) || !Array.isArray(v)) return [];
    const [f, m, mc] = v.map((n) => +n || 0);
    let at; try { at = slotStart(k); } catch { return []; }
    return f > 0 && at + 3600e3 > now ? [{ k, f, at, mc, score: f + 0.5 * m }] : [];
  }).sort((a, b) => b.mc - a.mc || b.score - a.score || a.at - b.at);
  return ranked[0] ? { label: slotLabel(ranked[0].k), free: ranked[0].f } : null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'post-only' });
  let body = {};
  try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad-json' }); }
  const plan = String(body.plan || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
  const kind = ['lock', 'allin', 'new'].includes(body.kind) ? body.kind : '';
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!plan || !kind || !token) return send(res, 400, { error: 'bad-request' });
  const priv = process.env.VAPID_PRIVATE_KEY, pub = CONFIG.VAPID_PUBLIC;
  if (!priv || !pub) return send(res, 503, { error: 'push-not-setup' });

  const api = (fn, args) => fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const r = await api({ lock: 'lock_ping', allin: 'allin_ping', new: 'new_ping' }[kind], { plan });
  const rows = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(rows)) return send(res, r.status === 401 ? 401 : 403, { error: rows?.message || 'not-allowed' });
  if (!rows.length) return send(res, 200, kind === 'allin' ? { allin: false } : { sent: 0 });

  const x = rows[0];
  let payload, out;
  if (kind === 'new') {
    const when = dayRange(x.start_day, x.end_day);
    payload = {
      title: `🆕 New plan: ${x.plan_emoji || '🎉'} ${x.plan_name || 'a plan'}`,
      body: `${first(x.by_name)} wants to know when you’re free${when ? ` (${when})` : ''} — tap to answer 👀`,
      tag: `new-${plan}`,
    };
    out = { sent: 0 };
  } else if (kind === 'lock') {
    const where = `${x.slot_when || 'Time’s set'}${x.place ? ` · 📍 ${x.place}` : ''}`;
    payload = {
      title: `${x.moved ? '🔁 Moved' : '🔒 Locked in'}: ${x.emoji || '🎉'} ${x.title || 'the plan'}`,
      body: `${x.moved ? 'Now ' : ''}${where} — ${first(x.by_name)} ${x.moved ? 'moved it' : 'locked it'} 👊`,
      tag: `lock-${plan}`,
    };
    out = { sent: 0 };
  } else {
    const best = bestSlot(x.tally);
    payload = {
      title: `🙌 Everyone’s answered: ${x.plan_emoji || ''} ${x.plan_name || 'your plan'}`.replace(/\s+/g, ' '),
      body: best ? `${best.label} works best (${best.free} free) — tap to lock it in 🔒` : 'No good time yet — tap to have a look',
      tag: `allin-${plan}`,
    };
    out = { allin: true, to_me: !!x.to_me, maker: first(x.maker), best: best?.label || '', sent: 0 };
  }
  const subs = rows.filter((row) => row.ep);
  if (!subs.length) return send(res, 200, out);
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'free-plans.vercel.app';
  try { webpush.setVapidDetails(`https://${host}`, pub, priv); } catch { return send(res, 503, { error: 'bad-vapid-key' }); }
  const msg = JSON.stringify({ ...payload, url: `/p/${plan}` });
  await Promise.all(subs.map(async (row) => {
    try { await webpush.sendNotification({ endpoint: row.ep, keys: { p256dh: row.k256, auth: row.kauth } }, msg, { TTL: 12 * 3600, urgency: 'high' }); out.sent++; }
    catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) await api('drop_push', { ep: row.ep }).catch(() => {}); }
  }));
  send(res, 200, out);
}
