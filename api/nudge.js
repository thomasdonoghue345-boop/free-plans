import webpush from 'web-push';
import { CONFIG } from '../config.js';

// POST /api/nudge {plan, who?}  (Authorization: Bearer <the nudger's login token>)
// The database decides who gets nudged (crew members who haven't answered, or just `who`, max one nudge
// per person per plan every 3 hours) and returns their phones; this sends the alerts.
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

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'post-only' });
  let body = {};
  try { body = await readBody(req); } catch { return send(res, 400, { error: 'bad-json' }); }
  const plan = String(body.plan || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const who = /^[0-9a-f-]{36}$/i.test(String(body.who || '')) ? String(body.who) : null;
  if (!plan || !token) return send(res, 400, { error: 'bad-request' });
  const priv = process.env.VAPID_PRIVATE_KEY, pub = CONFIG.VAPID_PUBLIC;
  if (!priv || !pub) return send(res, 503, { error: 'push-not-setup' });

  const api = (fn, args) => fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const r = await api('nudge', who ? { plan, who } : { plan });
  const rows = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(rows)) return send(res, r.status === 401 ? 401 : 403, { error: rows?.message || 'not-allowed' });

  const host = req.headers['x-forwarded-host'] || req.headers.host || 'free-plans.vercel.app';
  webpush.setVapidDetails(`https://${host}`, pub, priv);
  const first = (n) => String(n || 'Someone').trim().split(/\s+/)[0];
  const people = new Map();
  for (const row of rows) {
    const p = people.get(row.uid) || { name: first(row.uname), fresh: row.fresh, subs: [] };
    if (row.ep) p.subs.push({ endpoint: row.ep, keys: { p256dh: row.k256, auth: row.kauth } });
    people.set(row.uid, p);
  }
  const from = first(rows[0]?.from_name);
  const payload = rows.length && JSON.stringify({
    title: `👀 ${from} nudged you`,
    body: `${rows[0].plan_emoji || ''} ${rows[0].plan_name || 'A plan'} — tap when you’re free`.trim(),
    url: `/p/${plan}`,
    tag: `nudge-${plan}`,
  });
  const out = { pushed: [], nopush: [], recent: [] };
  await Promise.all([...people.values()].map(async (p) => {
    if (!p.fresh) return out.recent.push(p.name);
    let ok = false;
    for (const sub of p.subs) {
      try { await webpush.sendNotification(sub, payload, { TTL: 6 * 3600, urgency: 'high' }); ok = true; }
      catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) await api('drop_push', { ep: sub.endpoint }).catch(() => {}); }
    }
    (ok ? out.pushed : out.nopush).push(p.name);
  }));
  send(res, 200, out);
}
