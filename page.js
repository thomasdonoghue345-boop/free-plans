import { shell } from './_shell.js';
import { CONFIG } from '../config.js';

export default async function handler(req, res) {
  const id = String(req.query?.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const origin = `https://${host}`;
  let title = 'FREE? — when’s everyone free?';
  let desc = 'Tap when you’re free, pitch ideas, lock in the plan.';
  let meta = null;
  if (id && CONFIG.SUPABASE_URL && !/YOUR_/.test(CONFIG.SUPABASE_URL)) {
    try {
      const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/plans?id=eq.${id}&select=id,name,emoji,accent,start_date,end_date,slot_style,creator_name,locked`, {
        headers: { apikey: CONFIG.SUPABASE_ANON_KEY },
      });
      const [p] = await r.json();
      if (p) {
        meta = p;
        title = `${p.emoji} ${p.name} — tap when you're free`;
        desc = p.locked
          ? `🔒 Locked in: ${p.locked.emoji || ''} ${p.locked.title} · ${p.locked.when}`
          : `${p.creator_name || 'Someone'} wants to know when you're free. Tap your times, pitch ideas, vote.`;
      }
    } catch {}
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=300');
  res.end(shell({ title, desc, url: origin + (id ? `/p/${id}` : '/'), image: `${origin}/og.png`, meta }));
}
