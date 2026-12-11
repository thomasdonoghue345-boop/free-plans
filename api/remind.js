import webpush from 'web-push';
import { CONFIG } from '../config.js';

// "Happening tomorrow" alerts. Vercel runs this once a day (see crons in vercel.json) and sends
// Authorization: Bearer <CRON_SECRET>. The database checks the same key, hands back everyone's phones
// for plans locked for tomorrow, and marks them so nobody gets the same alert twice.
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

  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/due_reminders`, {
    method: 'POST',
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: `Bearer ${CONFIG.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, dry }),
  });
  const rows = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(rows)) return send(res, 502, { error: rows?.message || 'db-failed' });
  const plans = new Set(rows.map((x) => x.plan_id));
  if (dry) return send(res, 200, { ok: true, plans: plans.size, phones: rows.length });

  const host = req.headers['x-forwarded-host'] || req.headers.host || 'free-plans.vercel.app';
  try { webpush.setVapidDetails(`https://${host}`, pub, priv); } catch { return send(res, 503, { error: 'bad-vapid-key' }); }
  let sent = 0;
  await Promise.all(rows.map(async (x) => {
    const time = String(x.slot_when || '').split(', ').slice(1).join(', ') || 'tomorrow';
    const payload = JSON.stringify({
      title: `⏰ Tomorrow: ${x.emoji || '🎉'} ${x.title || 'the plan'}`.trim(),
      body: `${time[0]?.toUpperCase() || ''}${time.slice(1)}${x.place ? ` · 📍 ${x.place}` : ''} — see you there 👊`,
      url: `/p/${x.plan_id}`,
      tag: `remind-${x.plan_id}`,
    });
    try { await webpush.sendNotification({ endpoint: x.ep, keys: { p256dh: x.k256, auth: x.kauth } }, payload, { TTL: 12 * 3600, urgency: 'normal' }); sent++; }
    catch (e) { console.error('push failed', e?.statusCode || e?.message); }
  }));
  send(res, 200, { ok: true, plans: plans.size, sent });
}
