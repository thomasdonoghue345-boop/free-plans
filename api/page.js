import { shell } from './_shell.js';
import { CONFIG } from '../config.js';

// The app page, with link-preview tags for plan links (/p/:id) and crew invite links (/c/:code).
const rpc = async (fn, args) => {
  const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const rows = await r.json();
  return Array.isArray(rows) ? rows[0] || null : null;
};

export default async function handler(req, res) {
  const id = String(req.query?.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
  const code = String(req.query?.c || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 16);
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const origin = `https://${host}`;
  let title = 'FREE? — when’s everyone free?';
  let desc = 'Tap when you’re free, pitch ideas, lock in the plan.';
  let meta = null, path = '/';
  const live = CONFIG.SUPABASE_URL && !/YOUR_/.test(CONFIG.SUPABASE_URL);
  if (id && live) {
    path = `/p/${id}`;
    try {
      const p = await rpc('plan_preview', { plan: id });
      if (p) {
        meta = p;
        title = `${p.emoji} ${p.name} — tap when you're free`;
        desc = p.locked
          ? `🔒 Locked in: ${p.locked.emoji || ''} ${p.locked.title} · ${p.locked.when}`
          : `${p.creator_name || 'Someone'} wants to know when you're free. Tap your times, pitch ideas, vote.`;
      }
    } catch {}
  } else if (code && live) {
    path = `/c/${code}`;
    try {
      const c = await rpc('crew_preview', { invite: code });
      if (c) {
        meta = { crew: { code, name: c.crew_name, people: c.people } };
        title = `👥 Join ${c.crew_name} on FREE?`;
        desc = `${c.people} ${c.people === 1 ? 'person is' : 'people are'} planning here. Tap to join the crew.`;
      }
    } catch {}
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=300');
  res.end(shell({ title, desc, url: origin + path, image: `${origin}/og.png`, meta }));
}
