import webpush from 'web-push';
import { CONFIG } from '../config.js';

// "Happening tomorrow" alerts. Vercel runs this once a day (see crons in vercel.json) and sends
// Authorization: Bearer <CRON_SECRET>. The database checks the same key, hands back everyone's phones
// for plans locked for tomorrow, and marks them so nobody gets the same alert twice.
// The same run also nudges anyone who still hasn't answered a plan made at least 20 hours ago (once per plan).
// GET /api/remind?check=1 (with the key) only counts, it sends nothing.
const send = (res, code, body) => {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

export default async function handler(req, res) {
  const key = process.env.CRON_SECRET, priv = process.env.VAPID_PRIVATE_KEY, pub = CONFIG.VAPID_PUBLIC;
  if (!key || !priv || !pub) {
    const missing = [!key && 'CRON_SECRET', !priv && 'VAPID_PRIVATE_KEY', !pub && 'VAPID_PUBLIC'].filter(Boolean);
    return send(res, 503, { error: 'not-setup', missing });
  }
  if (String(req.headers.authorization || '') !== `Bearer ${key}`) return send(res, 401, { error: 'no' });
  const dry = /[?&]check=1\b/.test(req.url || '');

  const rpc = async (fn) => {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, dry }),
    });
    const rows = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(rows)) throw new Error(rows?.message || 'db-failed');
    return rows;
  };
  let rows;
  try { rows = await rpc('due_reminders'); } catch (e) { return send(res, 502, { error: e.message }); }
  // Auto-nudges ride on the same daily run. If they fail (e.g. before the database update) the reminders still go.
  let nudges = [], nudgeError;
  try { nudges = await rpc('due_nudges'); } catch (e) { nudgeError = e.message; }
  const plans = new Set(rows.map((x) => x.plan_id)), nudgePlans = new Set(nudges.map((x) => x.plan_id));
  if (dry) return send(res, 200, { ok: true, plans: plans.size, phones: rows.length, nudgePlans: nudgePlans.size, nudgePhones: nudges.length, ...(nudgeError && { nudgeError }) });

  const host = req.headers['x-forwarded-host'] || req.headers.host || 'free-plans.vercel.app';
  try { webpush.setVapidDetails(`https://${host}`, pub, priv); } catch { return send(res, 503, { error: 'bad-vapid-key' }); }
  const push = async (x, payload) => {
    try { await webpush.sendNotification({ endpoint: x.ep, keys: { p256dh: x.k256, auth: x.kauth } }, JSON.stringify(payload), { TTL: 12 * 3600, urgency: 'normal' }); return 1; }
    catch (e) { console.error('push failed', e?.statusCode || e?.message); return 0; }
  };
  const sent = await Promise.all(rows.map((x) => {
    const time = String(x.slot_when || '').split(', ').slice(1).join(', ') || 'tomorrow';
    return push(x, {
      title: `⏰ Tomorrow: ${x.emoji || '🎉'} ${x.title || 'the plan'}`.trim(),
      body: `${time[0]?.toUpperCase() || ''}${time.slice(1)}${x.place ? ` · 📍 ${x.place}` : ''} — see you there 👊`,
      url: `/p/${x.plan_id}`,
      tag: `remind-${x.plan_id}`,
    });
  }));
  const nudged = await Promise.all(nudges.map((x) => push(x, {
    title: `⏳ ${x.plan_emoji || '🎉'} ${x.plan_name || 'A plan'}`,
    body: 'You haven’t put your days in yet — takes 10 secs 👆',
    url: `/p/${x.plan_id}`,
    tag: `nudge-${x.plan_id}`,
  })));
  const total = (a) => a.reduce((n, v) => n + v, 0);
  send(res, 200, { ok: true, plans: plans.size, sent: total(sent), nudgePlans: nudgePlans.size, nudged: total(nudged), ...(nudgeError && { nudgeError }) });
}
