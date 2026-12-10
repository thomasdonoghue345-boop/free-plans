import { buildICS } from '../shared.js';

// Stateless calendar file: /api/ics?t=Title&s=<start ms>&l=Place&u=<plan url>
export default function handler(req, res) {
  const q = req.query || {};
  const start = Number(q.s);
  if (!Number.isFinite(start)) { res.statusCode = 400; return res.end('Bad request'); }
  const title = String(q.t || 'Plan').slice(0, 120);
  const ics = buildICS({
    title, start, place: String(q.l || '').slice(0, 200),
    url: /^https?:\/\//.test(String(q.u || '')) ? String(q.u) : '', uid: String(q.id || start).replace(/[^A-Za-z0-9-]/g, ''),
  });
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `inline; filename="${title.replace(/[^\w -]/g, '').trim() || 'plan'}.ics"`);
  res.end(ics);
}
