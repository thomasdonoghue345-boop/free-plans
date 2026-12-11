import { CONFIG } from './config.js';
import { createBackend, isDemo } from './db.js';
import {
  PARTS, HOURS, dateRange, addDays, londonToday, slotInfo, slotStart, slotLabel, slotWhen,
  fmtDay, fmtTime, dayParts,
} from './shared.js';

// ---------- constants & tiny helpers ----------
const ACCENTS = { volt: '#D4FF3A', pink: '#FF3D8B', ice: '#3DDCFF', flame: '#FF6B2C', violet: '#A77BFF' };
const PLAN_EMOJIS = ['🍻', '🎉', '🍕', '🎳', '🎬', '🕺', '🏖️', '⚽', '🎮', '🍔', '☕', '🏕️', '🍣', '🎤', '🛍️', '🚗'];
const IDEA_EMOJIS = ['🎳', '🍻', '🍕', '🎬', '🕺', '🍔', '🎤', '⛳', '🏖️', '🎮', '🍣', '🌮', '🛼', '🧗', '♨️', '🎯'];
const REACTS = ['😂', '🔥', '💀', '❤️', '👀'];
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const demo = isDemo();
const link = (p) => p + (demo ? '?demo' : '');
const absLink = (p) => location.origin + link(p);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ls = {
  get(k, d) { try { const v = localStorage.getItem('free_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('free_' + k, JSON.stringify(v)); } catch {} },
};
const buzz = (n = 8) => { try { navigator.vibrate?.(n); } catch {} };

function initials(name) {
  const w = String(name || '?').trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] || '?') + (w[1]?.[0] || '')).toUpperCase();
}
function hue(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
// Profile photos: small JPEG data URLs, kept by user id.
const AV = new Map();
const okPic = (v) => typeof v === 'string' && v.length < 150000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);
async function loadAvatars() {
  try { AV.clear(); (await B.avatars()).forEach((r) => { if (okPic(r.avatar)) AV.set(r.id, r.avatar); }); } catch (e) { console.error(e); }
}
// Pick a photo, then drag / pinch / slide to fit it in the circle.
function openCropper(file) {
  const fail = () => toast('Couldn’t use that photo — try another');
  const img = new Image(), url = URL.createObjectURL(file);
  img.onerror = () => { URL.revokeObjectURL(url); fail(); };
  img.onload = () => {
    const W = img.naturalWidth, H = img.naturalHeight;
    if (!W || !H) { URL.revokeObjectURL(url); return fail(); }
    let V = 0, b = 1, z = 1, x = 0, y = 0;
    const MAXZ = 5;
    openSheet(`<div class="center-s crop-s"><h2 class="sheet-h">Fit your photo</h2><p class="muted small">Drag to move · pinch or slide to zoom</p>
      <div class="crop" id="crop"><img src="${url}" alt="" draggable="false"><div class="crop-ring"></div></div>
      <div class="crop-z"><span>－</span><input type="range" id="cropZ" min="1" max="${MAXZ}" step="0.01" value="1" aria-label="Zoom"><span>＋</span></div>
      <div class="crop-btns"><button class="btn ghost" data-act="close">Cancel</button><button class="btn" id="cropOk">Save</button></div></div>`, (s, close) => {
      const box = $('#crop', s), pic = $('img', box), zr = $('#cropZ', s);
      const fit = () => { const sc = b * z; x = Math.min(0, Math.max(V - W * sc, x)); y = Math.min(0, Math.max(V - H * sc, y)); };
      const draw = () => { pic.style.transform = `translate(${x}px,${y}px) scale(${z})`; zr.value = z; };
      const zoomAt = (nz, px, py) => { nz = Math.min(MAXZ, Math.max(1, nz)); const k = nz / z; x = px - (px - x) * k; y = py - (py - y) * k; z = nz; fit(); draw(); };
      const setup = () => {
        const nv = box.clientWidth; if (!nv) return;
        const cx = V ? (V / 2 - x) / (b * z) : W / 2, cy = V ? (V / 2 - y) / (b * z) : H / 2;
        V = nv; b = V / Math.min(W, H);
        pic.style.width = W * b + 'px'; pic.style.height = H * b + 'px';
        x = V / 2 - cx * b * z; y = V / 2 - cy * b * z; fit(); draw();
      };
      setup(); requestAnimationFrame(setup);
      const ro = window.ResizeObserver ? new ResizeObserver(setup) : null; ro?.observe(box);
      const pts = new Map(); let last = null;
      const local = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const snap = () => { const a = [...pts.values()]; if (a.length >= 2) { const [p, q] = a; return { mx: (p[0] + q[0]) / 2, my: (p[1] + q[1]) / 2, d: Math.hypot(p[0] - q[0], p[1] - q[1]) }; } return a.length ? { mx: a[0][0], my: a[0][1], d: 0 } : null; };
      box.onpointerdown = (e) => { e.preventDefault(); box.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, local(e)); last = snap(); };
      box.onpointermove = (e) => {
        if (!pts.has(e.pointerId)) return;
        pts.set(e.pointerId, local(e)); const now = snap(); if (!now || !last) return;
        x += now.mx - last.mx; y += now.my - last.my; fit();
        if (now.d && last.d) zoomAt(z * now.d / last.d, now.mx, now.my); else draw();
        last = now;
      };
      box.onpointerup = box.onpointercancel = (e) => { pts.delete(e.pointerId); last = snap(); };
      box.addEventListener('wheel', (e) => { e.preventDefault(); const [px, py] = local(e); zoomAt(z * Math.exp(-e.deltaY / 300), px, py); }, { passive: false });
      zr.oninput = () => zoomAt(+zr.value, V / 2, V / 2);
      const bye = () => { ro?.disconnect(); setTimeout(() => URL.revokeObjectURL(url), 400); };
      s.closest('.sheet-wrap').querySelector('.sheet-bg').addEventListener('click', bye);
      $('[data-act=close]', s).addEventListener('click', bye);
      $('#cropOk', s).onclick = async (e) => {
        const btn = e.currentTarget; if (btn.disabled) return; btn.disabled = true; btn.classList.add('busy');
        try {
          const sc = b * z, OUT = 240, c = document.createElement('canvas'); c.width = c.height = OUT;
          const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, OUT, OUT); g.imageSmoothingQuality = 'high';
          g.drawImage(img, -x / sc, -y / sc, V / sc, V / sc, 0, 0, OUT, OUT);
          let out; for (let q = 0.85; ; q -= 0.1) { out = c.toDataURL('image/jpeg', q); if (out.length < 140000 || q < 0.4) break; }
          if (!okPic(out)) throw new Error('bad-image');
          await B.setAvatar(out); AV.set(ME.id, out); bye(); close(); toast('Looking good 📸'); renderHome();
        } catch (er) {
          console.error(er); btn.disabled = false; btn.classList.remove('busy');
          toast(er?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Couldn’t save that — try again');
        }
      };
    });
  };
  img.src = url;
}
const fmtRange = (a, b) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`);
function av(m, i = 0, size = '') {
  const pic = AV.get(m.user_id || m.id);
  if (pic) return `<span class="av ${size} pic" style="--hu:${hue(m.user_id || m.id)};--i:${i};background-image:url(${pic})" title="${esc(m.name)}"></span>`;
  return `<span class="av ${size}" style="--hu:${hue(m.user_id || m.id)};--i:${i}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`;
}
function avStack(list, max = 6, size = '') {
  const shown = list.slice(0, max).map((m, i) => av(m, i, size)).join('');
  const more = list.length > max ? `<span class="av more ${size}" style="--i:${max}">+${list.length - max}</span>` : '';
  return `<span class="avs">${shown}${more}</span>`;
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}`; }
function setAccent(key) {
  const hex = ACCENTS[key] || ACCENTS.volt;
  document.documentElement.style.setProperty('--ac', hex);
  document.documentElement.style.setProperty('--acr', hexRgb(hex));
  $('meta[name=theme-color]')?.setAttribute('content', '#000000');
}
const names = (list) => {
  const n = list.map((m) => m.name.split(' ')[0]);
  return n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} & ${n[n.length - 1]}`;
};

function toast(msg, ms = 2200) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, ms);
}
async function copy(text, msg = 'Copied ✓') {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {}
  if (!ok) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.append(ta); ta.select(); ta.setSelectionRange(0, text.length);
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
  }
  ok ? toast(msg) : openSheet(`<h2 class="sheet-h">Copy this</h2><textarea class="in" rows="5" readonly>${esc(text)}</textarea>`);
  buzz(10);
  return ok;
}
async function shareLink(url, text) {
  if (navigator.share) {
    try { await navigator.share({ title: text, text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  copy(url, 'Link copied 🔗 paste it in the chat');
}
const fail = (e) => { console.error(e); toast(e?.message?.includes('fetch') ? 'No signal? Try again' : 'Didn’t save — try again'); };

// ---------- sheets ----------
function openSheet(html, onMount) {
  const w = document.createElement('div');
  w.className = 'sheet-wrap';
  w.innerHTML = `<div class="sheet-bg"></div><div class="sheet" role="dialog"><div class="grab"></div>${html}</div>`;
  document.body.append(w);
  document.body.classList.add('locked-scroll');
  requestAnimationFrame(() => w.classList.add('in'));
  const close = () => {
    w.classList.remove('in');
    document.body.classList.remove('locked-scroll');
    setTimeout(() => w.remove(), 250);
    flushRender();
  };
  w.querySelector('.sheet-bg').onclick = close;
  w.addEventListener('click', (e) => { if (e.target.closest('[data-act=close]')) close(); });
  // Drag down from the top to close (like any app's pop-up).
  const sh = w.querySelector('.sheet'), bg = w.querySelector('.sheet-bg');
  let y0 = null, dy = 0, t0 = 0, drag = false;
  const reset = () => { sh.style.transition = ''; sh.style.transform = ''; bg.style.opacity = ''; };
  sh.addEventListener('touchstart', (e) => {
    y0 = null; drag = false;
    if (e.touches.length !== 1 || sh.scrollTop > 0 || e.target.closest('.crop, input, textarea, select, [contenteditable]')) return;
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now();
  }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (!drag && (dy < 0 || sh.scrollTop > 0)) { y0 = null; return; }
    if (!drag && dy < 10) return;
    drag = true; e.preventDefault();
    const d = Math.max(0, dy - 10);
    sh.style.transition = 'none'; sh.style.transform = `translateY(${d}px)`; bg.style.opacity = String(Math.max(0.2, 1 - d / 500));
  }, { passive: false });
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    if (!drag) return;
    drag = false;
    const fast = dy > 50 && dy / Math.max(1, Date.now() - t0) > 0.4;
    if (dy > 100 || fast) { sh.style.transition = ''; sh.style.transform = 'translateY(100%)'; bg.style.opacity = ''; close(); } else reset();
  };
  sh.addEventListener('touchend', end);
  sh.addEventListener('touchcancel', () => { y0 = null; drag = false; reset(); });
  onMount?.(w.querySelector('.sheet'), close);
  return close;
}

// ---------- confetti ----------
function confetti() {
  if (reduced) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.append(c);
  const ctx = c.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cols = [getComputedStyle(document.documentElement).getPropertyValue('--ac').trim() || '#D4FF3A', '#ffffff', '#FF3D8B', '#3DDCFF', '#FFD23F'];
  const ps = Array.from({ length: 170 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.42,
    vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 17 - 5, r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 7, h: 9 + Math.random() * 9,
    c: cols[(Math.random() * cols.length) | 0],
  }));
  const t0 = performance.now();
  (function f(t) {
    const k = (t - t0) / 2600;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vy += 0.42; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore();
    }
    k < 1 ? requestAnimationFrame(f) : c.remove();
  })(t0);
  buzz([20, 40, 20]);
}

// ---------- state ----------
let B = null, ME = null;
let P = null, planId = null, unwatch = null;
let homeUnwatch = null, homeTok = 0;
let CREWS = [], CREW = null, crewsLoaded = false;
function stopHomeWatch() { homeUnwatch?.(); homeUnwatch = null; homeTok++; }
let tab = 'when';
let mySlots = {}, dirty = false, saveTimer = null;
let hourDay = null;
const openComments = new Set();
let painting = null, pendingRender = false, cdTimer = null;
let prevNums = {};
let PICS = null, picsUnwatch = null, UPL = null;
const PURL = new Map(); // photo path -> { u: link, exp }

const hasStoredSession = () => { try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k) || k === 'free_demo_me'); } catch { return false; } };
const footer = `<footer class="foot">built with Claude ✦</footer>`;

// ---------- routing ----------
function parseRoute() {
  const m = location.pathname.match(/^\/p\/([A-Za-z0-9]{4,16})\/?$/);
  if (m) return { name: 'plan', id: m[1] };
  const c = location.pathname.match(/^\/c\/([A-Za-z0-9]{4,16})\/?$/);
  return c ? { name: 'crew', code: c[1].toUpperCase() } : { name: 'home' };
}
function go(path) { history.pushState({}, '', link(path)); route(); window.scrollTo(0, 0); }
addEventListener('popstate', () => route());

function route() {
  const r = parseRoute();
  if (r.name !== 'plan' || r.id !== planId) leavePlan();
  if (!B) return;
  if (r.name === 'plan') return ME ? openPlan(r.id) : renderJoin(r.id);
  if (r.name === 'crew') return ME ? joinCrewLink(r.code) : renderCrewJoin(r.code);
  renderHome();
}

function leavePlan() {
  stopHomeWatch();
  clearTimeout(saveTimer); undoStack.length = 0;
  // Unsaved taps belong to the plan being left — save them there, never into the next plan.
  if (dirty && planId && B) B.saveMe(planId, { slots: { ...mySlots } }).catch(() => {});
  unwatch?.(); unwatch = null; picsUnwatch?.(); picsUnwatch = null; PICS = null; P = null; planId = null; dirty = false; mySlots = {};
  clearInterval(cdTimer); openComments.clear(); hourDay = null; tab = 'when'; spot = null;
}

// ---------- boot ----------
(async () => {
  const r = parseRoute();
  const meta = window.__META;
  // Instant first paint for friends opening a link: show the plan's join screen before anything loads.
  if (r.name === 'plan' && meta?.id === r.id && !hasStoredSession()) renderJoinScreen(meta);
  if (r.name === 'crew' && meta?.crew?.code === r.code && !hasStoredSession()) renderCrewJoinScreen(meta.crew);
  try { B = await createBackend(CONFIG); } catch (e) { console.error(e); B = null; }
  if (!B) return renderNoStorage();
  ME = B.me();
  route();
  if (pushOK() && !demo) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();

function renderNoStorage() {
  setAccent('volt');
  app.innerHTML = `<div class="screen center">
    <div class="logo big">FREE<span>?</span></div>
    <div class="card warn"><h2>Shared storage isn’t connected</h2>
    <p>This copy of FREE? has no database, so nothing anyone taps would be shared. Add your Supabase URL and anon key to <code>config.js</code> and redeploy.</p>
    <a class="btn ghost" href="/?demo">Try the one-phone demo</a></div>${footer}</div>`;
}

// ---------- auth form ----------
function authFormHTML(mode, opts = {}) {
  const signup = mode === 'signup';
  return `<form class="auth" data-mode="${mode}" method="post" novalidate>
    ${signup ? `<label class="lbl" for="au-name">${opts.nameLabel || 'What’s your name?'}</label>
    <input id="au-name" class="in huge" name="name" maxlength="20" autocomplete="given-name" placeholder="Your name" enterkeyhint="next" required>` : `<h2 class="sheet-h">Welcome back 👋</h2>`}
    <div class="more ${signup && !opts.open ? 'collapsed' : ''}">
      <input class="in" name="email" type="email" autocomplete="email" inputmode="email" placeholder="Email" required>
      <input class="in" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="6" placeholder="${signup ? 'Make a password (6+)' : 'Password'}" required>
    </div>
    <div class="err" aria-live="polite"></div>
    <button class="btn big" type="submit">${signup ? (opts.cta || 'I’m in 👊') : 'Log in'}</button>
    <button class="link" type="button" data-swap>${signup ? 'Got an account? Log in' : 'New here? Make an account'}</button>
  </form>`;
}
function bindAuth(root, opts, onDone) {
  const mount = (mode) => {
    root.innerHTML = authFormHTML(mode, opts);
    const f = $('form', root);
    const more = $('.more', f);
    const nm = f.elements.namedItem('name'); // null on the login form (f.name would be the form's own name string)
    nm?.addEventListener('input', () => { if (nm.value.trim()) more.classList.remove('collapsed'); });
    $('[data-swap]', f).onclick = () => mount(mode === 'signup' ? 'login' : 'signup');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = $('.err', f);
      const name = nm?.value.trim();
      const email = f.email.value.trim(), password = f.password.value;
      err.textContent = '';
      const looksLikeLogin = /^\S+@\S+\.\S+$/.test(email) && password.length >= 6;
      // Returning user on the sign-up form (email + password, no name): just log them in.
      const tryLoginOnly = mode === 'login' || (mode === 'signup' && !name && looksLikeLogin);
      if (mode === 'signup' && !name && !looksLikeLogin) { nm.focus(); return; }
      if (more.classList.contains('collapsed')) { more.classList.remove('collapsed'); f.email.focus(); return; }
      if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'That email doesn’t look right'; f.email.focus(); return; }
      if (password.length < 6) { err.textContent = 'Password needs 6+ characters'; f.password.focus(); return; }
      const btn = $('button[type=submit]', f);
      btn.disabled = true; btn.classList.add('busy');
      try {
        let r;
        if (tryLoginOnly) {
          try { r = await B.signIn(email, password); }
          catch (e1) {
            if (mode === 'signup' && /invalid login/i.test(String(e1?.message))) {
              err.textContent = 'No account with that email + password. New here? Add your name above.';
              nm.focus(); return;
            }
            throw e1;
          }
        } else {
          try { r = await B.signUp(name, email, password); }
          catch (e1) {
            // Already has an account: log them in with what they typed.
            if (!/registered|exists/i.test(String(e1?.message))) throw e1;
            try { r = await B.signIn(email, password); }
            catch { throw new Error('exists-wrong-password'); }
          }
        }
        if (r?.confirm) { mount('login'); $('.err', root).textContent = 'Check your email to confirm, then log in here.'; return; }
        ME = B.me(); onDone();
      } catch (e2) {
        const m = String(e2?.message || '');
        err.textContent = m === 'exists-wrong-password' ? 'That email already has an account — wrong password?'
          : /invalid login/i.test(m) ? 'Wrong email or password'
          : /not confirmed/i.test(m) ? 'Confirm your email first (check your inbox), then log in'
          : /fetch|network/i.test(m) ? 'No connection — try again' : m || 'Something went wrong';
      } finally { btn.disabled = false; btn.classList.remove('busy'); }
    };
  };
  mount(opts.mode || 'signup');
}

// ---------- home ----------
function heroGrid() {
  const heat = [0.1, 0.3, 0.2, 0.05, 0.4, 0.7, 0.35, 0.15, 0.2, 0.55, 1, 0.6, 0.1, 0.25, 0.8, 0.45, 0.05, 0.15, 0.4, 0.2, 0.3, 0.6, 0.9, 0.5, 0.1, 0.2, 0.35, 0.15];
  return `<div class="hero-grid" aria-hidden="true">${heat.map((h, i) => `<i style="--h:${h};--d:${(i % 7) * 70 + Math.floor(i / 7) * 40}ms" class="${h === 1 ? 'top' : ''}">${h === 1 ? '🔥' : ''}</i>`).join('')}</div>`;
}
async function renderHome() {
  setAccent('volt');
  document.title = 'FREE?';
  app.innerHTML = `<div class="screen home ${ME ? 'authed' : ''}">
    <header class="home-top"><div class="logo">FREE<span>?</span></div>
      ${ME ? `<button class="chip" data-act="me">${av({ user_id: ME.id, name: ME.name }, 0, 'sm')} ${esc(ME.name)}</button>` : `<button class="chip" data-act="login">Log in</button>`}</header>
    <section class="home-hero">${heroGrid()}<h1>When’s everyone free?</h1></section>
    ${ME ? '<div id="crewbar" class="crewbar"></div>' : ''}
    <div class="home-tabs" id="homeTabs"><button data-ht="plans" class="${homeView() === 'plans' ? 'on' : ''}">📅 Plans</button><button data-ht="discover" class="${homeView() === 'discover' ? 'on' : ''}">🧭 Discover</button></div>
    <div id="homePlans" ${homeView() === 'discover' ? 'hidden' : ''}>
    <button class="btn big" data-act="new">Start a plan ⚡</button>
    <div id="alerts"></div>
    <div id="dump"></div>
    <div id="myplans" class="plans"></div>
    <div id="crew"></div>
    </div>
    <div id="disc" ${homeView() === 'discover' ? '' : 'hidden'}></div>
    ${footer}</div>`;
  if (homeView() === 'discover') renderDiscover();
  app.onclick = async (e) => {
    const ht = e.target.closest('[data-ht]');
    if (ht) return setHomeView(ht.dataset.ht);
    if (e.target.closest('#disc')) return discClick(e);
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'new') { if (ME && crewsLoaded && !CREW) openNewCrew(); else renderCreate(); }
    if (a === 'crew') openCrewSheet();
    if (a === 'invite') openInvite();
    if (a === 'newCrew') openNewCrew();
    if (a === 'joinCode') openJoinCode();
    if (a === 'alertsOn') { if (await alertsOn()) { fillAlerts(); fillCrew(); } }
    if (a === 'alertsHow') openAlertsHow(e.target.closest('[data-st]')?.dataset.st);
    if (a === 'alertsX') { ls.set('alertsX', 1); $('#alerts').innerHTML = ''; }
    if (a === 'dumpX') { ls.set('picsX_' + e.target.closest('[data-id]').dataset.id, 1); $('#dump').innerHTML = ''; }
    if (a === 'board') openBoard();
    if (a === 'person') openPerson(CREW_PEOPLE.find((p) => p.id === e.target.closest('[data-id]')?.dataset.id));
    if (a === 'login') openSheet('<div class="authbox"></div>', (s, close) => bindAuth($('.authbox', s), { mode: 'login' }, () => { close(); renderHome(); }));
    if (a === 'me') openSheet(`<div class="center-s"><label class="av-pick">${av({ user_id: ME.id, name: ME.name }, 0, 'lg')}<span class="av-cam">📷</span><input type="file" accept="image/*" id="avFile" hidden></label>
      <small class="muted">Tap to ${AV.has(ME.id) ? 'change' : 'add'} your photo</small>
      <h2 class="sheet-h">You’re logged in ✅</h2><p class="muted">${esc(ME.name)}${ME.email ? ` · ${esc(ME.email)}` : ''}</p>
      <button class="btn big" data-act="close">Done</button>
      <details class="rn"><summary>Change your name</summary>
      <form class="form" id="rn"><input class="in" name="n" maxlength="20" value="${esc(ME.name)}" aria-label="New name"><button class="btn">Save name</button></form></details>
      <div class="alert-row" id="alertRow"></div>
      <div id="ownRow" hidden></div>
      ${AV.has(ME.id) ? '<button class="link" data-rmpic>Remove photo</button>' : ''}
      <button class="link" data-out>Log out</button>
      <button class="link del-plan" data-delacc>Delete account</button></div>`, (s, close) => {
      $('#avFile', s).onchange = (ev) => { const file = ev.target.files?.[0]; if (!file) return; close(); setTimeout(() => openCropper(file), 220); };
      $('[data-rmpic]', s)?.addEventListener('click', async () => { try { await B.setAvatar(null); AV.delete(ME.id); close(); renderHome(); } catch (er) { fail(er); } });
      $('#rn', s).onsubmit = async (ev) => { ev.preventDefault(); const n = ev.target.n.value.trim(); if (!n) return; try { await B.rename(n); ME = B.me(); close(); renderHome(); } catch (er) { fail(er); } };
      $('[data-out]', s).onclick = async () => { await alertsOff(); await B.signOut(); ME = null; CREWS = []; CREW = null; crewsLoaded = false; close(); renderHome(); };
      $('[data-delacc]', s).onclick = () => { close(); setTimeout(openDeleteAccount, 220); };
      fillAlertRow($('#alertRow', s));
      isOwner().then((o) => { const r = $('#ownRow', s); if (!o || !r) return; r.hidden = false; r.innerHTML = '<button class="btn ghost" data-accts>👑 Manage accounts</button>'; $('[data-accts]', r).onclick = () => { close(); setTimeout(openAccounts, 230); }; });
    });
    const card = e.target.closest('[data-plan]');
    if (card) go(`/p/${card.dataset.plan}`);
  };
  stopHomeWatch();
  if (!ME) { $('#myplans').innerHTML = `<p class="muted small home-hint">Log in to see your crew’s plans</p>`; return; }
  const tok = homeTok;
  if (crewsLoaded) fillCrewBar();
  try { await loadCrews(); } catch (e) { console.error(e); if (e?.message === 'needs-db-update') toast('Needs a quick database update first'); }
  if (tok !== homeTok || !$('#crewbar')) return;
  fillCrewBar();
  fillAlerts();
  syncAlerts();
  if (CREW) { await B.rollRepeats?.(CREW.id).catch(() => 0); if (tok !== homeTok) return; }
  loadAvatars().finally(() => {
    if (tok !== homeTok) return;
    fillCrew();
    const chip = $('.home-top [data-act="me"]');
    if (chip && ME) chip.innerHTML = `${av({ user_id: ME.id, name: ME.name }, 0, 'sm')} ${esc(ME.name)}`;
  });
  await fillPlans(true);
  if (tok !== homeTok || !$('#myplans')) return;
  let t = null;
  homeUnwatch = B.watchPlans?.(() => {
    clearTimeout(t);
    t = setTimeout(async () => { try { await loadCrews(); } catch {} if (tok !== homeTok) return; fillCrewBar(); fillPlans(false); fillCrew(); }, 400);
  }) || null;
}
// ---------- Discover: missions, epic drives and real places near you ----------
const homeView = () => (ls.get('homeView') === 'discover' ? 'discover' : 'plans');
function setHomeView(v) {
  ls.set('homeView', v);
  $$('#homeTabs button').forEach((b) => b.classList.toggle('on', b.dataset.ht === v));
  $('#homePlans').hidden = v === 'discover';
  $('#disc').hidden = v !== 'discover';
  buzz(6);
  if (v === 'discover') renderDiscover();
}
let DISC = null, discTok = 0;
const disc = { cat: null, mtag: '', band: '', surprise: null, list: null };
async function renderDiscover() {
  const box = $('#disc');
  if (!box) return;
  if (!DISC) {
    box.innerHTML = '<div class="dc-empty"><div class="logo pulse">FREE<span>?</span></div></div>';
    try { DISC = await import('./discover.js'); } catch (e) { console.error(e); box.innerHTML = '<div class="dc-empty"><div>📡</div><p>Couldn’t load — check your signal</p></div>'; return; }
    if (!$('#disc')) return;
  }
  disc.cat = disc.cat || (DISC.CATS.some((c) => c[0] === ls.get('discCat')) ? ls.get('discCat') : 'missions');
  const pl = ls.get('discPlace');
  box.innerHTML = `<div class="dc-loc"><span class="dc-pin">📍</span><span class="dc-where"><small>Things to do near</small><b>${pl ? esc(pl.name) : 'Set your area'}</b></span><button class="chip sm ${pl ? '' : 'acc'}" data-dact="where">${pl ? 'Change' : 'Set it'}</button></div>
    <div class="dc-cats">${DISC.CATS.map(([k, l]) => `<button class="dc-cat ${k === disc.cat ? 'on' : ''}" data-dcat="${k}">${l}</button>`).join('')}</div>
    <div id="dcBody"></div>`;
  fillDisc();
}
function fillDisc() {
  const body = $('#dcBody');
  if (!body || !DISC) return;
  const pl = ls.get('discPlace'), c = disc.cat;
  if (c === 'missions') { body.innerHTML = missionsHTML(); return; }
  if (c === 'drives') { body.innerHTML = drivesHTML(pl); return; }
  if (!pl) {
    body.innerHTML = `<div class="dc-empty"><div>📍</div><p><b>Where are you based?</b><br>Set your area to find real spots near you.</p><button class="btn" data-dact="where">Set your area</button></div>`;
    return;
  }
  loadNear(c, pl);
}
function missionsHTML() {
  const M = DISC.MISSIONS.map((m, i) => ({ i, e: m[0], t: m[1], b: m[2], c: m[3], len: m[4], tags: m[5].split(' ') }));
  const list = disc.mtag ? M.filter((m) => m.tags.includes(disc.mtag)) : M;
  const hero = disc.surprise != null ? M[disc.surprise] : null;
  const card = (m, big) => `<div class="ms ${big ? 'hero' : ''}"><span class="ms-e">${esc(m.e)}</span><div class="ms-m"><b>${esc(m.t)}</b><p>${esc(m.b)}</p><small>${m.c ? '£'.repeat(m.c) : 'Free'} · ${esc(m.len)}</small></div><button class="chip sm acc" data-pm="${m.i}">Plan it</button></div>`;
  return `<button class="btn big dc-roll" data-dact="roll">🎲 ${hero ? 'Another one' : 'Surprise us'}</button>
    ${hero ? card(hero, true) : ''}
    <div class="dc-tags">${DISC.MISSION_TAGS.map(([k, l]) => `<button class="chip sm ${k === disc.mtag ? 'on' : ''}" data-mtag="${k}">${l}</button>`).join('')}</div>
    <div class="ms-list">${list.map((m) => card(m)).join('')}</div>`;
}
function drivesHTML(pl) {
  const D = DISC.DRIVES.map((d, i) => ({ i, name: d[0], area: d[1], why: d[2], lat: d[3], lon: d[4], d: pl ? DISC.km(pl, { lat: d[3], lon: d[4] }) : null }));
  if (pl) D.sort((a, b) => a.d - b.d);
  return `${pl ? '' : '<p class="muted small dc-hint">Set your area to see how far away each one is.</p>'}
    <div class="pc-list">${D.map((x) => `<div class="pc"><span class="pc-e">🛣️</span><div class="pc-m"><b>${esc(x.name)}</b><small>${esc(x.area)}${x.d != null ? ` · ${esc(DISC.travel(x.d))}` : ''}</small><p>${esc(x.why)}</p></div>
      <div class="pc-a"><a class="chip sm" href="${DISC.coordsUrl(x.lat, x.lon)}" target="_blank" rel="noopener">Map</a><button class="chip sm acc" data-pd="${x.i}">Plan it</button></div></div>`).join('')}</div>`;
}
async function loadNear(cat, pl) {
  const body = $('#dcBody'), my = ++discTok;
  disc.list = null;
  body.innerHTML = `<div class="pc-list">${'<div class="pc sk"><span class="pc-e"></span><div class="pc-m"><b></b><small></small></div></div>'.repeat(5)}</div>`;
  try {
    const list = await DISC.nearby(cat, pl);
    if (my !== discTok || disc.cat !== cat || !$('#dcBody')) return;
    disc.list = list;
    drawNear();
  } catch (e) {
    console.error(e);
    if (my !== discTok || !$('#dcBody')) return;
    const why = String(e?.message || '').split(':')[1] || '';
    $('#dcBody').innerHTML = `<div class="dc-empty"><div>📡</div><p>Couldn’t load places right now${why === 'slow' || why === 'busy' || why === '429' || why === '504' ? ' — the map server is busy' : why === 'net' ? ' — check your signal' : ''}</p><button class="chip" data-dact="retry">Try again</button>${why ? `<small class="muted">code ${esc(why)}</small>` : ''}</div>`;
  }
}
function drawNear() {
  const body = $('#dcBody'), pl = ls.get('discPlace');
  if (!body || !disc.list) return;
  const spots = disc.cat === 'spots';
  let list = disc.list;
  if (spots && disc.band) list = list.filter((x) => { const m = DISC.driveMin(x.d); return disc.band === 'near' ? m < 30 : disc.band === 'mid' ? m >= 30 && m < 60 : m >= 60; });
  if (spots) list = list.slice(0, 40);
  const bands = spots ? `<div class="dc-tags">${[['', 'Any distance'], ['near', 'Under 30 min'], ['mid', '30–60 min'], ['far', '🚗 Road trip 1h+']].map(([k, l]) => `<button class="chip sm ${k === disc.band ? 'on' : ''}" data-band="${k}">${l}</button>`).join('')}</div>` : '';
  body.innerHTML = bands + (list.length
    ? `<div class="pc-list">${list.map((x) => `<div class="pc"><span class="pc-e">${esc(x.emoji)}</span><div class="pc-m"><b>${esc(x.name)}</b><small>${esc(x.kind)}${x.town ? ` · ${esc(x.town)}` : ''} · ${esc(DISC.travel(x.d))}</small></div>
      <div class="pc-a"><a class="chip sm" href="${DISC.mapUrl(x, pl?.name === 'Near you' ? '' : pl?.name)}" target="_blank" rel="noopener">Map</a><button class="chip sm acc" data-pp="${disc.list.indexOf(x)}">Plan it</button></div></div>`).join('')}</div>`
    : `<div class="dc-empty"><div>🤷</div><p>Nothing found${disc.band ? ' that far' : ''} near ${esc(pl?.name || 'you')}${disc.band ? '' : ' — try a bigger town nearby'}</p></div>`)
    + '<p class="dc-attr">Places from © OpenStreetMap contributors. No ratings here — tap Map to check reviews.</p>';
}
function openDiscWhere() {
  openSheet(`<h2 class="sheet-h">Where are you based?</h2><p class="muted small">So we can find spots near you. Only saved on this phone.</p>
    <button class="btn big" data-geo>📍 Use my location</button><p class="muted small dc-or">or search a town</p><div class="place-box" id="dwBox"></div>`, (s, close) => {
    const pick = (pl) => { ls.set('discPlace', pl); disc.list = null; close(); renderDiscover(); };
    placePicker($('#dwBox', s), (pl) => pick({ name: pl.name, area: placeArea(pl), lat: pl.lat, lon: pl.lon }));
    $('[data-geo]', s).onclick = (ev) => {
      const b = ev.currentTarget;
      const no = () => { b.disabled = false; b.textContent = '📍 Use my location'; toast('Couldn’t get your location — search a town instead'); };
      if (!navigator.geolocation) return no();
      b.disabled = true; b.textContent = 'Finding you…';
      navigator.geolocation.getCurrentPosition((p) => pick({ name: 'Near you', lat: Math.round(p.coords.latitude * 1e3) / 1e3, lon: Math.round(p.coords.longitude * 1e3) / 1e3 }), no, { timeout: 12000, maximumAge: 6e5 });
    };
  });
}
function planFromDisc(pre) {
  if (ME && crewsLoaded && !CREW) return openNewCrew();
  renderCreate(pre);
}
function discClick(e) {
  const t = e.target.closest('button');
  if (!t || !DISC) return;
  const d = t.dataset;
  if (d.dcat) {
    disc.cat = d.dcat; ls.set('discCat', d.dcat); disc.band = ''; disc.list = null;
    $$('#disc .dc-cat').forEach((b) => b.classList.toggle('on', b === t));
    t.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    fillDisc();
  } else if (d.dact === 'where') openDiscWhere();
  else if (d.dact === 'roll') {
    let n;
    do n = Math.floor(Math.random() * DISC.MISSIONS.length); while (n === disc.surprise && DISC.MISSIONS.length > 1);
    disc.surprise = n; fillDisc(); buzz(10);
    const h = $('#disc .ms.hero'); if (h) { pop(h); h.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  } else if (d.dact === 'retry') fillDisc();
  else if (d.mtag !== undefined) { disc.mtag = d.mtag; fillDisc(); }
  else if (d.band !== undefined) { disc.band = d.band; drawNear(); }
  else if (d.pm) { const m = DISC.MISSIONS[+d.pm]; if (m) planFromDisc({ name: m[1], emoji: m[0] }); }
  else if (d.pd) { const x = DISC.DRIVES[+d.pd]; if (x) planFromDisc({ name: x[0], emoji: '🚗', place: { name: x[0].slice(0, 60), area: x[1], cc: 'GB', lat: x[3], lon: x[4] } }); }
  else if (d.pp) { const x = disc.list?.[+d.pp]; if (x) planFromDisc({ name: x.name, emoji: x.emoji, place: { name: x.name, area: x.town || x.kind, cc: 'GB', lat: x.lat, lon: x.lon } }); }
}

// ---------- crews ----------
async function loadCrews() {
  CREWS = await B.myCrews();
  crewsLoaded = true;
  CREW = CREWS.find((c) => c.id === ls.get('crew')) || CREWS[0] || null;
  if (CREW) ls.set('crew', CREW.id);
  return CREWS;
}
function pickCrew(id) { ls.set('crew', id); CREW = CREWS.find((c) => c.id === id) || CREW; }
const crewAdmin = () => CREW?.role === 'admin';
// App owner: can delete anyone's account. Asked once per login.
let OWN = { id: null, p: null }, CREW_PEOPLE = [];
const isOwner = () => {
  if (!ME || !B?.amOwner) return Promise.resolve(false);
  if (OWN.id !== ME.id) OWN = { id: ME.id, p: B.amOwner().catch(() => false) };
  return OWN.p;
};
const firstName = (n) => String(n || 'them').trim().split(/\s+/)[0];
function fillCrewBar() {
  const bar = $('#crewbar'), start = $('.home [data-act="new"]');
  if (!bar) return;
  if (!CREW) {
    bar.innerHTML = `<div class="crew-empty"><div class="ce-emo">👥</div><b>Get your crew on here</b>
      <p class="muted small">Plans are private to your crew. Make one, then drop the invite link in the group chat.</p>
      <button class="btn big" data-act="newCrew">Make a crew</button><button class="link" data-act="joinCode">Got an invite code?</button></div>`;
    if (start) start.hidden = true;
    return;
  }
  if (start) start.hidden = false;
  bar.innerHTML = `<button class="crew-pick" data-act="crew"><span class="cp-ic">👥</span><b>${esc(CREW.name)}</b><span class="cp-more">▾</span></button>
    <button class="chip acc" data-act="invite">＋ Invite</button>`;
}
// Everyone in your crew — they're all in every plan.
async function fillCrew() {
  const box = $('#crew');
  if (!box) return;
  if (!CREW) { box.innerHTML = ''; return; }
  try {
    const [people, on] = await Promise.all([B.people(CREW.id), B.alertsOn(CREW.id).catch(() => null)]);
    if (!$('#crew') || !people.length) return;
    CREW_PEOPLE = people;
    const off = (id) => Array.isArray(on) && !on.includes(id);
    people.sort((a, b) => (b.id === ME.id) - (a.id === ME.id) || a.name.localeCompare(b.name));
    box.innerHTML = `<div class="sec-row"><h2 class="sec">In the crew · ${people.length}</h2><button class="chip sm" data-act="board">🏆 Flake board</button></div><div class="crew">${people.map((u, i) =>
      `<button class="crew-p tap" data-act="person" data-id="${esc(u.id)}" aria-label="See ${esc(u.name)}"><span class="av-w">${av({ user_id: u.id, name: u.name }, i)}${off(u.id) ? '<em class="mute" title="Alerts off">🔕</em>' : ''}</span><small>${esc(u.id === ME.id ? 'You' : u.name.split(' ')[0])}</small></button>`).join('')}</div>
      ${ls.get('personTip') ? '' : '<p class="muted small crew-k" id="personTip">Tap someone to see their plans 👀</p>'}
      ${Array.isArray(on) && people.some((u) => off(u.id)) ? '<p class="muted small crew-k">🔕 = alerts off, so nudges won’t reach them</p>' : ''}`;
  } catch (e) { console.error(e); }
}
async function openCrewSheet() {
  if (!CREW) return openNewCrew();
  let people = [];
  try { people = await B.people(CREW.id); } catch (e) { return fail(e); }
  const admin = crewAdmin(), owner = CREW.created_by, others = CREWS.filter((c) => c.id !== CREW.id), own = await isOwner();
  openSheet(`<div class="crew-s">
    <div class="cs-top"><span class="cs-emo">👥</span><h2 class="sheet-h">${esc(CREW.name)}</h2><button class="icon sm" data-rename aria-label="Rename crew">✏️</button></div>
    <form class="form cs-rename" id="crewRename" hidden><input class="in" name="n" maxlength="40" value="${esc(CREW.name)}" aria-label="Crew name" autocomplete="off"><button class="btn">Save</button></form>
    <button class="btn big" data-invite>Invite mates 🔗</button>
    <button class="btn ghost" data-board>🏆 Flake board</button>
    <div class="sec">In the crew · ${people.length}</div>
    <div class="cs-list">${people.map((p, i) => `<div class="mrow tap" data-pid="${esc(p.id)}" style="--i:${i}">${av({ user_id: p.id, name: p.name }, i)}
      <span class="m-main"><b>${esc(p.name)}${p.id === ME.id ? ' <small>(you)</small>' : ''}</b>${p.id === owner ? '<small>👑 Admin · made the crew</small>' : p.role === 'admin' ? '<small>⭐ Admin</small>' : ''}</span>
      ${p.id !== ME.id && (own || (admin && p.id !== owner)) ? `<button class="icon sm" data-man="${esc(p.id)}" aria-label="Manage ${esc(p.name)}">⋯</button>` : ''}</div>`).join('')}</div>
    ${admin ? '<button class="link" data-reset>Make a new invite link</button>' : ''}
    ${others.length ? `<div class="sec">Your other crews</div>${others.map((c) => `<button class="cs-switch" data-switch="${esc(c.id)}">👥 <b>${esc(c.name)}</b><span>Switch ›</span></button>`).join('')}` : ''}
    <div class="cs-more"><button class="chip" data-newcrew>＋ New crew</button><button class="chip" data-joincode>Join with a code</button></div>
    <button class="link" data-leave>Leave ${esc(CREW.name)}</button>
    ${admin ? '<button class="link del-plan" data-delcrew>Delete crew</button>' : ''}
  </div>`, (s, close) => {
    const then = (fn) => () => { close(); setTimeout(fn, 230); };
    $('[data-rename]', s).onclick = () => { const f = $('#crewRename', s); f.hidden = !f.hidden; if (!f.hidden) f.n.focus(); };
    $('#crewRename', s).onsubmit = async (ev) => {
      ev.preventDefault();
      const n = ev.target.n.value.trim();
      if (!n) return;
      try { await B.renameCrew(CREW.id, n); CREW.name = n; close(); renderHome(); toast('Crew renamed ✏️'); } catch (er) { fail(er); }
    };
    $('[data-invite]', s).onclick = then(() => openInvite());
    $('[data-board]', s).onclick = then(openBoard);
    $$('[data-man]', s).forEach((b) => { b.onclick = then(() => openManage(people.find((p) => p.id === b.dataset.man), openCrewSheet)); });
    $$('[data-pid]', s).forEach((r) => { r.onclick = (ev) => { if (ev.target.closest('[data-man]')) return; then(() => openPerson(people.find((p) => p.id === r.dataset.pid), openCrewSheet))(); }; });
    $('[data-reset]', s)?.addEventListener('click', async () => {
      try { CREW.code = await B.resetCode(CREW.id); close(); toast('New invite link made — old one’s dead 🔗'); setTimeout(() => openInvite(), 230); } catch (er) { fail(er); }
    });
    $$('[data-switch]', s).forEach((b) => { b.onclick = () => { pickCrew(b.dataset.switch); close(); renderHome(); }; });
    $('[data-newcrew]', s).onclick = then(openNewCrew);
    $('[data-joincode]', s).onclick = then(openJoinCode);
    $('[data-leave]', s).onclick = then(() => confirmSheet('👋', `Leave ${CREW.name}?`, 'You won’t see its plans any more. You can rejoin with an invite link.', 'Leave crew', async () => {
      await B.leaveCrew(CREW.id); ls.set('crew', null); toast('Left the crew 👋'); renderHome();
    }));
    $('[data-delcrew]', s)?.addEventListener('click', then(() => confirmSheet('🗑️', `Delete ${CREW.name}?`, 'Gone for everyone: the crew and all its plans. Can’t undo.', 'Delete crew', async () => {
      await B.deleteCrew(CREW.id); ls.set('crew', null); toast('Crew deleted 🗑️'); renderHome();
    })));
  });
}
function confirmSheet(emo, title, text, yes, action) {
  openSheet(`<div class="center-s"><div class="join-emo">${emo}</div><h2 class="sheet-h">${esc(title)}</h2><p class="muted">${esc(text)}</p>
    <button class="btn big danger-solid" data-yes>${esc(yes)}</button><button class="btn ghost" data-act="close">Cancel</button></div>`, (s, close) => {
    $('[data-yes]', s).onclick = async (ev) => {
      ev.currentTarget.disabled = true;
      try { await action(); close(); } catch (er) { close(); toast(er?.message === 'not-allowed' ? 'Only admins can do that' : 'Didn’t work — try again'); console.error(er); }
    };
  });
}
async function openManage(p, back) {
  if (!p || !CREW) return;
  const own = await isOwner(), maker = CREW.created_by, isAdm = p.role === 'admin';
  const canCrew = crewAdmin() && p.id !== ME.id && p.id !== maker, canDel = own && p.id !== ME.id;
  if (!canCrew && !canDel) return;
  openSheet(`<div class="center-s">${av({ user_id: p.id, name: p.name }, 0, 'lg')}<h2 class="sheet-h">${esc(p.name)}</h2>
    <p class="muted">${p.id === maker ? '👑 Made' : isAdm ? '⭐ Admin of' : 'In'} ${esc(CREW.name)}</p>
    ${canCrew ? `<button class="btn big danger-solid" data-kick>Remove from crew</button>
    <button class="btn big ghost" data-role>${isAdm ? 'Remove admin' : 'Make admin ⭐'}</button>` : ''}
    ${canDel ? '<button class="btn ghost del-acc" data-delacc>🗑️ Delete their account</button>' : ''}
    <button class="link" data-act="close">Cancel</button></div>`, (s, close) => {
    const then = (fn) => () => { close(); setTimeout(fn, 230); };
    $('[data-role]', s)?.addEventListener('click', async () => {
      try { await B.setRole(CREW.id, p.id, isAdm ? 'member' : 'admin'); close(); toast(isAdm ? `${p.name} isn’t admin now` : `${p.name} is an admin ⭐`); fillCrew(); if (back) setTimeout(back, 230); }
      catch (er) { close(); toast(er?.message === 'not-allowed' ? 'Only admins can do that' : 'Didn’t work — try again'); }
    });
    $('[data-kick]', s)?.addEventListener('click', then(() => confirmKick(p, back)));
    $('[data-delacc]', s)?.addEventListener('click', then(() => confirmDeleteAccount(p, back)));
  });
}
// Someone's profile: big photo, and where they're at with each plan.
async function openPerson(p, back) {
  if (!p || !CREW) return;
  if (!ls.get('personTip')) { ls.set('personTip', 1); const tip = $('#personTip'); if (tip) tip.hidden = true; }
  let plans = HOME_PLANS?.crew === CREW.id ? HOME_PLANS.plans : null;
  if (!plans) { try { plans = await B.allPlans(CREW.id); } catch (e) { console.error(e); return toast('Couldn’t load that — try again'); } }
  const own = await isOwner(), me = p.id === ME.id, maker = CREW.created_by, n = me ? 'You' : firstName(p.name);
  const canManage = !me && (own || (crewAdmin() && p.id !== maker));
  const { up, past } = orderPlans(plans), st = (pl) => pl.st?.[p.id] || '';
  const wait = up.filter((pl) => !st(pl)), yes = up.filter((pl) => st(pl) === 'in'), no = up.filter((pl) => st(pl) === 'out');
  const since = p.joined_at ? String(p.joined_at).slice(0, 10) : '';
  const was = past.filter((pl) => !since || pl.end_date >= since), wasIn = was.filter((pl) => st(pl) === 'in').length;
  const month = since ? new Date(since + 'T12:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
  const sent = (pl) => Date.now() - (nudged.get(pl.id + '|' + p.id) || 0) < 3 * 3600e3;
  const row = (pl, nudge) => `<div class="pp-plan" style="--pc:${ACCENTS[pl.accent] || ACCENTS.volt}"><button class="pp-open" data-plan="${esc(pl.id)}"><span class="pr-emo">${esc(pl.emoji)}</span>
      <span class="pp-m"><b>${esc(pl.name)}</b><small>${pl.locked ? `🔒 ${esc(pl.locked.when)}` : esc(fmtRange(pl.start_date, pl.end_date))}</small></span>${nudge ? '' : '<span class="pr-go">›</span>'}</button>
      ${nudge ? `<button class="chip sm pp-nudge" data-nudge="${esc(pl.id)}" ${sent(pl) ? 'disabled' : ''}>${sent(pl) ? 'Sent ✓' : '👉 Nudge'}</button>` : ''}</div>`;
  const sec = (title, list, nudge) => (list.length ? `<div class="sec pp-sec">${title} · ${list.length}</div>${list.map((pl) => row(pl, nudge)).join('')}` : '');
  openSheet(`<div class="pp">
    <div class="pp-top">${av({ user_id: p.id, name: p.name }, 0, 'xl')}<h2 class="sheet-h">${esc(p.name)}${me ? ' <small>(you)</small>' : ''}</h2>
      <p class="muted small">${p.id === maker ? '👑 Made' : p.role === 'admin' ? '⭐ Admin of' : 'In'} ${esc(CREW.name)}${month ? ` · since ${esc(month)}` : ''}</p></div>
    <div class="pp-stats"><span class="pp-st in"><b>${yes.length}</b>In ✅</span><span class="pp-st out"><b>${no.length}</b>Out ❌</span><span class="pp-st go"><b>${wait.length}</b>Waiting ⏳</span></div>
    ${sec(me ? '⏳ You haven’t answered' : `⏳ ${esc(n)} hasn’t answered`, wait, !me)}
    ${sec('✅ In', yes, false)}
    ${sec('❌ Can’t make it', no, false)}
    ${up.length ? '' : '<p class="muted pp-none">No plans on right now 💤</p>'}
    ${was.length ? `<p class="muted small pp-past">Past plans: in for ${wasIn} of ${was.length}</p>` : ''}
    ${me ? '<button class="btn ghost" data-editme>Edit your profile</button>' : ''}
    ${canManage ? '<button class="btn ghost" data-manage>Manage ⋯</button>' : ''}
    <button class="link" data-act="close">Close</button></div>`, (s, close) => {
    $$('[data-plan]', s).forEach((b) => { b.onclick = () => { close(); go(`/p/${b.dataset.plan}`); }; });
    $$('[data-nudge]', s).forEach((b) => {
      b.onclick = async () => {
        const pl = wait.find((x) => x.id === b.dataset.nudge); if (!pl || b.disabled) return;
        b.disabled = true; b.textContent = '…';
        let r = null; try { r = await B.nudge(pl.id, p.id); } catch (e) { console.error(e); }
        if (!r) { b.disabled = false; b.textContent = '👉 Nudge'; return toast('Couldn’t nudge — try again'); }
        if (r.pushed?.length || r.recent?.length) { nudged.set(pl.id + '|' + p.id, Date.now()); b.textContent = 'Sent ✓'; buzz(12); toast(r.pushed?.length ? `🔔 Nudged ${n} about ${pl.emoji} ${pl.name}` : `⏳ ${n} was nudged recently`); }
        else { b.disabled = false; b.textContent = '👉 Nudge'; toast(`🔕 ${n} hasn’t got alerts on — message them`, 3500); }
      };
    });
    $('[data-manage]', s)?.addEventListener('click', () => { close(); setTimeout(() => openManage(p, back), 230); });
    $('[data-editme]', s)?.addEventListener('click', () => { close(); setTimeout(() => $('.home-top [data-act="me"]')?.click(), 230); });
  });
}
function confirmKick(p, back) {
  const n = firstName(p.name);
  openSheet(`<div class="center-s"><div class="join-emo">👋</div><h2 class="sheet-h">Remove ${esc(n)} from ${esc(CREW.name)}?</h2>
    <p class="muted">They won’t see the crew or its plans any more.</p>
    <label class="kick-new"><input type="checkbox" id="kNew"><span>Also make a new invite link, so they can’t rejoin with the old one</span></label>
    <button class="btn big danger-solid" data-yes>Remove ${esc(n)}</button><button class="btn ghost" data-act="close">Cancel</button></div>`, (s, close) => {
    $('[data-yes]', s).onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try {
        await B.removeFromCrew(CREW.id, p.id);
        let msg = `${n} removed 👋`;
        if ($('#kNew', s).checked) { try { CREW.code = await B.resetCode(CREW.id); msg += ' · new invite link made 🔗'; } catch (er) { console.error(er); } }
        close(); toast(msg, 3000); renderHome(); if (back) setTimeout(back, 230);
      } catch (er) { close(); console.error(er); toast(er?.message === 'not-allowed' ? 'Only admins can do that' : 'Didn’t work — try again'); }
    };
  });
}
function confirmDeleteAccount(p, back) {
  const n = firstName(p.name);
  openSheet(`<div class="center-s"><div class="join-emo">🗑️</div><h2 class="sheet-h">Delete ${esc(n)}’s account?</h2>
    <p class="muted"><b>${esc(p.name)}</b> goes for good, from every crew: their times, ideas, comments, photos and any plans they started. Can’t undo.</p>
    <button class="btn big danger-solid" data-yes>Delete account</button><button class="btn ghost" data-act="close">Cancel</button></div>`, (s, close) => {
    $('[data-yes]', s).onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try { await B.deleteAccount(p.id); AV.delete(p.id); close(); toast(`${n}’s account deleted 🗑️`, 3000); await loadCrews().catch(() => {}); renderHome(); if (back) setTimeout(back, 230); }
      catch (er) {
        close(); console.error(er);
        toast(er?.message === 'not-allowed' ? 'Only the app owner can do that' : er?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Didn’t work — try again');
      }
    };
  });
}
// Owner only: everyone who's signed up.
async function openAccounts() {
  let list;
  try { list = await B.allAccounts(); } catch (er) { console.error(er); return toast(er?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Couldn’t load accounts'); }
  const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  openSheet(`<div class="crew-s"><div class="cs-top"><span class="cs-emo">👑</span><h2 class="sheet-h">Accounts · ${list.length}</h2></div>
    <p class="muted small">Everyone who’s signed up. Deleting someone removes them from every crew.</p>
    <div class="cs-list">${list.map((u, i) => `<div class="mrow" style="--i:${Math.min(i, 12)}">${av({ user_id: u.id, name: u.name }, i)}
      <span class="m-main"><b>${esc(u.name || '?')}${u.id === ME.id ? ' <small>(you)</small>' : ''}</b><small>${u.crews ? `👥 ${esc(u.crews)}` : 'No crew'}${u.joined ? ` · joined ${esc(day(u.joined))}` : ''}</small></span>
      ${u.id === ME.id ? '' : `<button class="icon sm" data-del="${esc(u.id)}" aria-label="Delete ${esc(u.name)}">🗑️</button>`}</div>`).join('')}</div>
    <button class="btn ghost" data-act="close">Done</button></div>`, (s, close) => {
    $$('[data-del]', s).forEach((b) => { b.onclick = () => { const u = list.find((x) => x.id === b.dataset.del); close(); setTimeout(() => confirmDeleteAccount(u, openAccounts), 230); }; });
  });
}
function openNewCrew() {
  openSheet(`<form class="form" id="newCrew" novalidate><div class="ce-emo">👥</div><h2 class="sheet-h">Name your crew</h2>
    <p class="muted">Only people in it see its plans. You’ll be the admin.</p>
    <input class="in huge" name="n" maxlength="40" placeholder="The Lads" autocomplete="off" enterkeyhint="done">
    <div class="err"></div><button class="btn big">Make crew 👥</button></form>`, (s, close) => {
    $('#newCrew', s).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target, n = f.n.value.trim();
      if (!n) { $('.err', f).textContent = 'Give it a name'; f.n.focus(); return; }
      const b = $('button', f); b.disabled = true;
      try { const id = await B.createCrew(n); await loadCrews(); pickCrew(id); close(); renderHome(); setTimeout(() => openInvite(true), 350); }
      catch (er) { b.disabled = false; $('.err', f).textContent = er?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Didn’t work — try again'; console.error(er); }
    };
  });
}
function openJoinCode() {
  openSheet(`<form class="form" id="joinCode" novalidate><h2 class="sheet-h">Join a crew</h2><p class="muted">Paste the invite link or type the code.</p>
    <input class="in big" name="c" placeholder="Link or code" autocomplete="off" autocapitalize="characters" enterkeyhint="go">
    <div class="err"></div><button class="btn big">Join 👊</button></form>`, (s, close) => {
    $('#joinCode', s).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target, v = f.c.value.trim();
      if (!v) return f.c.focus();
      const b = $('button', f); b.disabled = true;
      if (/^owner-/i.test(v)) {
        try {
          if (await B.claimOwner(v)) { OWN = { id: null, p: null }; close(); toast('👑 You’re the app owner — you can delete accounts now', 3500); renderHome(); }
          else { b.disabled = false; $('.err', f).textContent = 'That code didn’t work'; }
        } catch (er) { b.disabled = false; $('.err', f).textContent = er?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Didn’t work — try again'; console.error(er); }
        return;
      }
      try { const id = await B.joinCrew(v); await loadCrews(); pickCrew(id); close(); renderHome(); toast(`You’re in ${CREW?.name || 'the crew'} 👊`); }
      catch (er) { b.disabled = false; $('.err', f).textContent = /bad-code/.test(er?.message) ? 'That code doesn’t work — check it' : 'Didn’t work — try again'; }
    };
  });
}
function openInvite(fresh = false) {
  if (!CREW) return;
  const url = absLink(`/c/${CREW.code}`), text = `Join ${CREW.name} on FREE? 👥`;
  openSheet(`<div class="center-s share-s"><div class="lk-emo">👥</div>
    <h2 class="sheet-h">${fresh ? `${esc(CREW.name)} is live ⚡` : `Invite to ${esc(CREW.name)}`}</h2>
    <p class="muted">Drop this in the group chat. Anyone with the link can join.</p>
    <button class="btn big" data-sh>Share invite link</button>
    <button class="urlbox" data-cp>${esc(url.replace(/^https?:\/\//, ''))}<span>Copy</span></button>
    <p class="muted small">Or they type the code <b class="code">${esc(CREW.code)}</b></p></div>`, (s) => {
    $('[data-sh]', s).onclick = () => shareLink(url, text);
    $('[data-cp]', s).onclick = () => copy(url, 'Invite link copied 🔗');
  });
}
// Someone opened an invite link.
async function joinCrewLink(code) {
  app.innerHTML = `<div class="screen center"><div class="logo pulse">FREE<span>?</span></div></div>`;
  try {
    const id = await B.joinCrew(code);
    await loadCrews(); pickCrew(id);
    history.replaceState({}, '', link('/'));
    renderHome(); toast(`You’re in ${CREW?.name || 'the crew'} 👊`);
  } catch (e) {
    console.error(e);
    history.replaceState({}, '', link('/'));
    renderHome(); toast(/bad-code/.test(e?.message) ? 'That invite link’s old — ask for a new one' : 'Couldn’t join — try again');
  }
}
function renderCrewJoinScreen(c) {
  setAccent('volt');
  document.title = `👥 Join ${c.name}`;
  app.innerHTML = `<div class="screen join"><div class="join-glow"></div>
    <div class="join-hero"><div class="join-emo">👥</div><h1>${esc(c.name)}</h1>
    <p class="muted">${c.people ? `${c.people} ${c.people === 1 ? 'person' : 'people'} in the crew · ` : ''}join to see the plans</p></div>
    <div class="authbox"></div>${footer}</div>`;
  if (B) bindAuth($('.authbox'), {}, () => joinCrewLink(c.code));
  else $('.authbox').innerHTML = authFormHTML('signup');
}
async function renderCrewJoin(code) {
  const meta = window.__META?.crew?.code === code ? window.__META.crew : await B.crewPreview(code).catch(() => null);
  if (!meta) return renderNotFound('Invite not found', 'The link might be old — ask for a new one.');
  renderCrewJoinScreen(meta);
}
// ---------- nudge alerts (push) ----------
const VAPID = CONFIG.VAPID_PUBLIC || '';
const UA = navigator.userAgent;
const isIOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inAppBrowser = /Snapchat|Instagram|FBAN|FBAV|TikTok|musical_ly/i.test(UA);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function pushOK() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
async function alertStatus() {
  if (demo) return ls.get('demoAlerts') ? 'on' : 'off';
  if (!VAPID) return 'unsupported';
  if (!pushOK()) return isIOS ? (standalone() ? 'old-ios' : inAppBrowser ? 'open-safari' : 'add-home') : inAppBrowser ? 'open-browser' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'on' : 'off';
  } catch { return 'off'; }
}
function b64u(s) {
  const b = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
async function alertsOn() {
  if (demo) { ls.set('demoAlerts', 1); await B.savePush({}).catch(() => {}); toast('Alerts on 🔔'); return true; }
  try {
    const perm = await Notification.requestPermission(); // first, while it still counts as a tap (iPhone)
    if (perm !== 'granted') { toast(perm === 'denied' ? 'Alerts are blocked — allow them in Settings' : 'No worries'); return false; }
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
    await B.savePush(sub.toJSON());
    sessionStorage.setItem('freePush', ME.id);
    toast('Alerts on 🔔'); buzz(12); return true;
  } catch (e) { console.error(e); toast(e?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Couldn’t turn alerts on — try again'); return false; }
}
async function alertsOff() {
  if (demo) { ls.set('demoAlerts', 0); await B.dropPush('').catch(() => {}); return; }
  try {
    const sub = pushOK() ? await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() : null;
    if (sub) { await B.dropPush(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
  } catch (e) { console.error(e); }
}
// Keep the server's copy of this phone fresh (new login here, renewed subscription).
async function syncAlerts() {
  if (demo || !pushOK() || !ME || sessionStorage.getItem('freePush') === ME.id) return;
  try {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') { await B.savePush(sub.toJSON()); sessionStorage.setItem('freePush', ME.id); }
  } catch {}
}
async function fillAlerts() {
  const box = $('#alerts');
  if (!box || !ME || !CREW) return;
  const st = await alertStatus();
  if (!$('#alerts')) return;
  if (ls.get('alertsX') || !['off', 'add-home', 'open-safari', 'open-browser'].includes(st)) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="alert-card"><span class="ac-ic">🔔</span><span class="ac-m"><b>Get a ping when it matters</b><small>When a plan’s locked, the night before, and if you forget to answer. Nothing else.</small></span>
    ${st === 'off' ? '<button class="chip acc" data-act="alertsOn">Turn on</button>' : `<button class="chip acc" data-act="alertsHow" data-st="${st}">How?</button>`}
    <button class="ac-x" data-act="alertsX" aria-label="Hide">✕</button></div>`;
}
async function fillAlertRow(box) {
  if (!box) return;
  const st = await alertStatus();
  const txt = { on: 'On — locked plans, reminders, nudges', off: 'Off', denied: 'Blocked in your phone’s settings', unsupported: 'This browser can’t do alerts' }[st] || 'Needs one quick step';
  box.innerHTML = `<span class="ar-m"><b>🔔 Alerts</b><small>${txt}</small></span>
    ${st === 'on' ? '<button class="chip" data-al="off">Turn off</button>' : st === 'off' ? '<button class="chip acc" data-al="on">Turn on</button>' : st === 'unsupported' ? '' : `<button class="chip acc" data-al="how">How?</button>`}`;
  const b = $('[data-al]', box);
  if (b) b.onclick = async () => {
    if (b.dataset.al === 'on') await alertsOn();
    else if (b.dataset.al === 'off') { await alertsOff(); toast('Alerts off'); }
    else openAlertsHow(st);
    fillAlertRow(box); fillAlerts(); fillCrew();
  };
}
function openAlertsHow(st) {
  const finish = 'Open FREE? from your home screen, log in, then tap <b>Turn on</b>';
  const steps = {
    'open-safari': ['Tap <b>⋯</b> (or the share button) and pick <b>Open in Safari</b>', 'In Safari tap Share <b>⬆️</b> → <b>Add to Home Screen</b>', finish],
    'add-home': ['Tap Share <b>⬆️</b> at the bottom of Safari', 'Pick <b>Add to Home Screen</b>', finish],
    'open-browser': ['Tap <b>⋯</b> and pick <b>Open in browser</b>', 'Log in, then tap <b>Turn on</b>'],
    'old-ios': ['Update your iPhone: Settings → General → Software Update', 'Then come back and tap <b>Turn on</b>'],
    denied: ['Open your phone’s <b>Settings</b>', 'Find FREE? (or your browser) → <b>Notifications</b> → allow', 'Come back and tap <b>Turn on</b>'],
  }[st] || ['This browser can’t do alerts — try Safari on iPhone or Chrome on Android'];
  openSheet(`<div class="center-s"><div class="join-emo">🔔</div><h2 class="sheet-h">Get alerts</h2>
    <p class="muted">Only when a plan’s locked, the night before, and if you forget to answer.</p>
    <ol class="steps">${steps.map((x) => `<li>${x}</li>`).join('')}</ol><button class="btn big" data-act="close">Got it</button></div>`);
}
// Soonest first: a locked plan by its time, an open one by its first day (today at the earliest). Past: latest first.
function orderPlans(plans) {
  const today = londonToday(), t0 = Date.parse(today + 'T00:00:00Z'), day0 = (d) => Date.parse(d + 'T00:00:00Z');
  const at = (p) => { const x = Number(p.locked?.at); return Number.isFinite(x) && x > 0 ? x : null; };
  const soon = (p) => at(p) ?? Math.max(day0(p.start_date), t0), ago = (p) => at(p) ?? day0(p.end_date);
  return {
    up: plans.filter((p) => p.end_date >= today).sort((a, b) => soon(a) - soon(b) || a.end_date.localeCompare(b.end_date) || String(a.created_at).localeCompare(String(b.created_at))),
    past: plans.filter((p) => p.end_date < today).sort((a, b) => ago(b) - ago(a)),
  };
}
let HOME_PLANS = null;
const fewNames = (a) => (a.length <= 4 ? a.join(', ') : `${a.slice(0, 3).join(', ')} +${a.length - 3}`);
async function fillPlans(animate) {
  try {
    const box0 = $('#myplans');
    if (!CREW) { if (box0) box0.innerHTML = ''; return; }
    const plans = await B.allPlans(CREW.id);
    const box = $('#myplans');
    if (!box) return;
    const today = londonToday();
    HOME_PLANS = { crew: CREW.id, plans };
    const ord = orderPlans(plans), up = ord.up, past = ord.past.slice(0, 8);
    const tag = { in: '<span class="pr-me st-in">In ✅</span>', out: '<span class="pr-me st-out">Out ❌</span>', waiting: '<span class="pr-me st-go">Your go 👀</span>' };
    const row = (p, i) => `
      <button class="plan-row ${animate ? '' : 'still'} ${p.end_date < today ? 'past' : ''}" data-plan="${esc(p.id)}" style="--i:${i};--pc:${ACCENTS[p.accent] || ACCENTS.volt}">
        <span class="pr-emo">${esc(p.emoji)}</span>
        <span class="pr-main"><b>${esc(p.name)}</b><small>${p.locked ? `🔒 ${esc(p.locked.when)}` : `${esc(fmtRange(p.start_date, p.end_date))}`}${p.repeat && p.end_date >= today ? ` · 🔁 ${esc(repeatLabel(p))}` : ''}${p.creator === ME.id ? '' : ` · by ${esc((p.creator_name || 'someone').split(' ')[0])}`}</small>
          <small class="pr-count">✅ ${p.yes} in · ⏳ ${p.waiting} waiting${p.no ? ` · ❌ ${p.no} out` : ''}</small>
          ${p.end_date >= today && p.waitNames.length ? `<small class="pr-wait">Waiting on ${esc(fewNames(p.waitNames))}</small>` : ''}
          ${p.end_date >= today && p.outNames.length ? `<small class="pr-out">Can’t make it: ${esc(fewNames(p.outNames))}</small>` : ''}</span>
        ${p.end_date < today ? '' : tag[p.my]}<span class="pr-go">›</span></button>`;
    // Photo dump reminder: the day after a locked plan you were in.
    const due = plans.find((p) => p.locked && p.my === 'in' && !ls.get('picsX_' + p.id) && Date.now() > +p.locked.at + 3 * 3600e3 && Date.now() < +p.locked.at + 4 * 864e5);
    const dump = $('#dump');
    if (dump) dump.innerHTML = due ? `<div class="alert-card dump-card"><button class="dc-go" data-plan="${esc(due.id)}"><span class="ac-ic">📸</span><span class="ac-m"><b>${esc(due.emoji)} ${esc(due.name)} ${esc(wasWhen(+due.locked.at))}</b><small>Drop your pics in the photo dump</small></span><span class="pr-go">›</span></button><button class="ac-x" data-act="dumpX" data-id="${esc(due.id)}" aria-label="Hide">✕</button></div>` : '';
    box.innerHTML = (up.length ? `<h2 class="sec">Plans</h2>${up.map(row).join('')}` : '')
      + (past.length ? `<h2 class="sec">Past</h2>${past.map((p, i) => row(p, i + up.length)).join('')}` : '');
  } catch (e) { console.error(e); }
}

// ---------- create ----------
function renderCreate(pre = {}) {
  stopHomeWatch();
  const today = londonToday();
  const st = { emoji: pre.emoji || '🍻', accent: 'volt', style: 'parts', start: today, end: addDays(today, 13), crew: CREW?.id || null, place: pre.place || null };
  setAccent(st.accent);
  app.innerHTML = `<div class="screen create">
    <header class="bar"><button class="icon" data-act="back" aria-label="Back">‹</button><b>New plan</b><span></span></header>
    <form id="cf" class="form" novalidate>
      <label class="lbl" for="planName">What’s the plan?</label>
      <div class="name-row"><button type="button" class="emo-big" id="emoBtn" aria-label="Pick emoji">${st.emoji}</button>
        <input class="in huge" id="planName" name="name" maxlength="40" placeholder="Friday Sesh" autocomplete="off" enterkeyhint="done" required value="${esc(String(pre.name || '').slice(0, 40))}"></div>
      <div class="emo-row" id="emoRow">${PLAN_EMOJIS.map((e) => `<button type="button" class="emo ${e === st.emoji ? 'on' : ''}" data-emo="${e}">${e}</button>`).join('')}</div>
      <label class="emo-any" id="emoAny">Or any emoji<input class="in" id="emoIn" maxlength="16" placeholder="Tap, then 😀 on your keyboard" autocomplete="off" enterkeyhint="done"></label>
      <div class="lbl">When</div>
      <div class="seg" id="range">
        <button type="button" data-d="one">One day</button><button type="button" data-d="7">7 days</button><button type="button" data-d="14" class="on">14 days</button><button type="button" data-d="30">30 days</button><button type="button" data-d="x">Pick</button>
      </div>
      <div class="dates" id="dates" hidden>
        <label><span id="fromTxt">From</span><input class="in" type="date" name="start" value="${st.start}" min="${today}"></label>
        <label id="toLbl">To<input class="in" type="date" name="end" value="${st.end}" min="${today}"></label>
      </div>
      <div class="range-txt" id="rangeTxt"></div>
      <div id="repBox"><div class="lbl">Repeat</div>
      <div class="seg" id="rep"><button type="button" data-r="" class="on">Never</button><button type="button" data-r="week">Every week</button><button type="button" data-r="2weeks">Every 2 weeks</button></div></div>
      <div class="lbl">Where? <span class="opt">optional · for the weather</span></div>
      <div class="place-box" id="placeBox"></div>
      ${CREWS.length > 1 ? `<div class="lbl">Crew</div><div class="seg crew-seg" id="crewSeg">${CREWS.map((c) => `<button type="button" data-crew="${esc(c.id)}" class="${c.id === st.crew ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div>` : ''}
      <div id="slotsBox"><div class="lbl">Slots</div>
      <div class="seg" id="style"><button type="button" data-s="parts" class="on">Day · Aft · Eve · Late</button><button type="button" data-s="hourly">Hourly</button></div></div>
      <div class="err"></div>
      <button class="btn big" type="submit">Create plan →</button>
    </form>${footer}</div>`;
  const f = $('#cf');
  const rangeTxt = () => {
    // Repeating only makes sense for short plans (every Friday, a weekend, a week).
    const long = dateRange(st.start, st.end).length > 14;
    $('#repBox').hidden = long;
    if (long && st.repeat) { st.repeat = null; $$('#rep button').forEach((b) => b.classList.toggle('on', !b.dataset.r)); }
    const rep = st.repeat ? ` · 🔁 ${repeatLabel({ start_date: st.start, end_date: st.end, repeat: st.repeat })}` : '';
    $('#rangeTxt').textContent = (st.one ? `Just ${fmtDay(st.start)}` : `${fmtDay(st.start)} → ${fmtDay(st.end)}`) + rep;
  };
  rangeTxt();
  const drawPlace = () => {
    const box = $('#placeBox');
    if (!box) return;
    if (st.place) box.innerHTML = `<div class="pl-chip">📍 <span><b>${esc(st.place.name)}</b><small>${esc(placeArea(st.place))}</small></span><button type="button" class="ac-x" data-unplace aria-label="Remove place">✕</button></div>`;
    else placePicker(box, (pl) => { st.place = pl; drawPlace(); });
  };
  drawPlace();
  app.onclick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.act === 'back') return go('/');
    if (t.id === 'emoBtn') { const o = $('#emoRow').classList.toggle('open'); $('#emoAny').classList.toggle('open', o); return; }
    if (t.dataset.emo) { st.emoji = t.dataset.emo; $('#emoBtn').textContent = st.emoji; $$('#emoRow .emo').forEach((b) => b.classList.toggle('on', b === t)); pop(t); pop($('#emoBtn')); }
    if (t.dataset.d) {
      $$('#range button').forEach((b) => b.classList.toggle('on', b === t));
      st.one = t.dataset.d === 'one';
      $('#dates').hidden = !(st.one || t.dataset.d === 'x');
      $('#dates').classList.toggle('one', st.one);
      $('#toLbl').hidden = st.one;
      $('#fromTxt').textContent = st.one ? 'Which day?' : 'From';
      $('#slotsBox').hidden = st.one;
      if (st.one) { st.end = st.start; f.end.value = st.end; }
      else if (t.dataset.d !== 'x') { st.start = londonToday(); st.end = addDays(st.start, +t.dataset.d - 1); f.start.value = st.start; f.end.value = st.end; }
      rangeTxt();
    }
    if (t.dataset.r !== undefined) { st.repeat = t.dataset.r || null; $$('#rep button').forEach((b) => b.classList.toggle('on', b === t)); rangeTxt(); }
    if ('unplace' in t.dataset) { st.place = null; drawPlace(); $('#placeBox input')?.focus(); }
    if (t.dataset.crew) { st.crew = t.dataset.crew; $$('#crewSeg button').forEach((b) => b.classList.toggle('on', b === t)); }
    if (t.dataset.s) { st.style = t.dataset.s; $$('#style button').forEach((b) => b.classList.toggle('on', b === t)); }
  };
  $('#emoIn').oninput = (e) => {
    const emo = lastEmoji(e.target.value);
    e.target.value = emo;
    if (!emo) return;
    st.emoji = emo; $('#emoBtn').textContent = emo;
    $$('#emoRow .emo').forEach((b) => b.classList.toggle('on', b.dataset.emo === emo));
    pop($('#emoBtn'));
  };
  $('#emoIn').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
  f.start.onchange = f.end.onchange = () => {
    st.start = f.start.value || st.start; st.end = f.end.value || st.end;
    if (st.one || st.end < st.start) st.end = st.start;
    if (dateRange(st.start, st.end).length >= 62) st.end = addDays(st.start, 60);
    f.end.value = st.end; rangeTxt();
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const name = f.name.value.trim();
    if (!name) { f.name.focus(); $('.err', f).textContent = 'Give it a name'; return; }
    const doCreate = async () => {
      const btn = $('button[type=submit]', f);
      btn.disabled = true;
      try {
        let crewId = st.crew;
        if (!crewId) { await loadCrews().catch(() => {}); crewId = CREW?.id; }
        // First plan and no crew yet: make one for them (they can rename it and invite people).
        if (!crewId) { crewId = await B.createCrew(`${(ME?.name || 'My').split(' ')[0]}’s crew`); await loadCrews(); }
        pickCrew(crewId);
        const id = await B.createPlan({ name, emoji: st.emoji, accent: st.accent, start_date: st.start, end_date: st.end, slot_style: st.one ? 'hourly' : st.style, crew_id: crewId,
          ...(st.place ? { place: st.place } : {}), ...(st.repeat ? { repeat: st.repeat } : {}) });
        history.pushState({}, '', link(`/p/${id}`));
        await openPlan(id);
        openShare(true);
      } catch (er) { fail(er); btn.disabled = false; }
    };
    if (ME) return doCreate();
    openSheet(`<h2 class="sheet-h">Last bit — who are you?</h2><div class="authbox"></div>`, (s, close) =>
      bindAuth($('.authbox', s), { nameLabel: 'Your name', cta: 'Create plan →', open: true }, () => { close(); doCreate(); }));
  };
}
// The last emoji in some typed text ('' if none). Keeps flags and skin tones whole.
function lastEmoji(s) {
  const parts = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment)
    : Array.from(s);
  return parts.reverse().find((g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g)) || '';
}
function pop(el) { if (!el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

// ---------- weather (Open-Meteo: free, no key) ----------
const WX = new Map();
const wxKey = (pl) => `${(+pl.lat).toFixed(2)},${(+pl.lon).toFixed(2)}`;
const placeArea = (pl) => [pl.area !== pl.name ? pl.area : '', pl.cc && pl.cc !== 'GB' ? pl.cc : ''].filter(Boolean).join(', ');
function wxEmo(c) {
  return c === 0 ? '☀️' : c === 1 ? '🌤️' : c === 2 ? '⛅' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '🌨️' : c <= 82 ? '🌧️' : c <= 86 ? '🌨️' : '⛈️';
}
// Forecast for a day at the plan's place (null when there's no place, it's too far ahead, or it's still loading).
function wxDay(date, place = P?.plan.place) {
  if (!place || !Number.isFinite(+place.lat) || !Number.isFinite(+place.lon)) return null;
  const k = wxKey(place);
  let w = WX.get(k);
  if (!w) { try { w = JSON.parse(sessionStorage.getItem('wx_' + k) || 'null'); } catch {} if (w) WX.set(k, w); }
  if (!w || (!w.pending && Date.now() - w.at > 3 * 3600e3)) fetchWx(place);
  return w?.days?.[date] || null;
}
async function fetchWx(place) {
  const k = wxKey(place), old = WX.get(k);
  if (old?.pending) return;
  WX.set(k, { days: {}, at: 0, ...old, pending: true });
  let next;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${(+place.lat).toFixed(3)}&longitude=${(+place.lon).toFixed(3)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`);
    if (!r.ok) throw new Error('weather ' + r.status);
    const d = (await r.json()).daily || {};
    const days = {};
    (d.time || []).forEach((t, i) => {
      const c = d.weather_code?.[i], mx = d.temperature_2m_max?.[i];
      if (c != null && mx != null) days[t] = { c, max: Math.round(mx), min: Math.round(d.temperature_2m_min?.[i] ?? mx), rain: d.precipitation_probability_max?.[i] ?? null };
    });
    next = { at: Date.now(), days };
    try { sessionStorage.setItem('wx_' + k, JSON.stringify(next)); } catch {}
  } catch (e) { console.warn(e); next = { days: old?.days || {}, at: Date.now() - 2.5 * 3600e3 }; } // try again in half an hour
  WX.set(k, next);
  if (P?.plan.place && wxKey(P.plan.place) === k) scheduleRender();
}
function wxText(date, long = false) {
  const w = wxDay(date);
  if (!w) return '';
  return `${wxEmo(w.c)} ${w.max}°${long ? ` / ${w.min}°` : ''}${w.rain != null && w.rain >= 20 ? ` · ${w.rain}% rain` : ''}`;
}
async function geocode(q) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=en&format=json`);
  if (!r.ok) throw new Error('places ' + r.status);
  const rs = ((await r.json()).results || []).map((x) => ({
    name: String(x.name || '').slice(0, 60), area: String(x.admin1 || x.country || '').slice(0, 60), cc: String(x.country_code || '').slice(0, 2),
    lat: Math.round(x.latitude * 1e4) / 1e4, lon: Math.round(x.longitude * 1e4) / 1e4,
  }));
  // UK first (it's a UK crew), otherwise the search's own order.
  // The same town often comes back a few times (town, parish, district): keep one of each.
  const seen = new Set();
  return rs.filter((x) => x.name && Number.isFinite(x.lat) && Number.isFinite(x.lon))
    .filter((x) => { const k = `${x.name}|${x.area}|${x.cc}`.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (b.cc === 'GB') - (a.cc === 'GB')).slice(0, 6);
}
function placePicker(box, onPick) {
  box.innerHTML = `<input class="in" type="search" placeholder="Town or spot, e.g. Keswick" maxlength="60" autocomplete="off" enterkeyhint="search" aria-label="Search places"><div class="pl-res"></div>`;
  const inp = $('input', box), res = $('.pl-res', box);
  let t = null, tok = 0, list = [];
  const run = async () => {
    const q = inp.value.trim(), my = ++tok;
    if (q.length < 2) { res.innerHTML = ''; return; }
    res.innerHTML = '<div class="pl-msg">Searching…</div>';
    try { list = await geocode(q); } catch { list = null; }
    if (my !== tok) return;
    res.innerHTML = !list ? '<div class="pl-msg">Can’t search right now — try again</div>' : !list.length ? '<div class="pl-msg">Nothing found — try a nearby town</div>'
      : list.map((x, i) => `<button type="button" class="pl-opt" data-i="${i}"><span>📍</span><span><b>${esc(x.name)}</b><small>${esc(placeArea(x))}</small></span></button>`).join('');
  };
  inp.oninput = () => { clearTimeout(t); t = setTimeout(run, 350); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); run(); } };
  res.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b && list?.[+b.dataset.i]) onPick(list[+b.dataset.i]); };
  return inp;
}
function repeatLabel(p) {
  if (!p?.repeat) return '';
  if (p.start_date === p.end_date) {
    const wd = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(p.start_date + 'T12:00:00Z'));
    return p.repeat === 'week' ? `Every ${wd}` : `Every other ${wd}`;
  }
  return p.repeat === 'week' ? 'Every week' : 'Every 2 weeks';
}
function wasWhen(t) {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(t)), today = londonToday();
  return d === today ? 'was today' : d === addDays(today, -1) ? 'was yesterday' : `was on ${dayParts(d).wd}`;
}
async function saveBlob(blob, name) {
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  toast('Saved — or hold the image');
}

// ---------- join (friend opens the link) ----------
function renderJoinScreen(meta) {
  setAccent(meta.accent);
  document.title = `${meta.emoji} ${meta.name}`;
  app.innerHTML = `<div class="screen join">
    <div class="join-glow"></div>
    <div class="join-hero"><div class="join-emo">${esc(meta.emoji)}</div><h1>${esc(meta.name)}</h1>
    <p class="muted">${meta.locked ? `🔒 ${esc(meta.locked.when)}` : `${meta.creator_name ? `${esc(meta.creator_name)} · ` : ''}${esc(fmtRange(meta.start_date, meta.end_date))}`}</p>
    ${meta.crew_name ? `<p class="muted small">👥 ${esc(meta.crew_name)}</p>` : ''}</div>
    <div class="authbox"></div>${footer}</div>`;
  if (B) bindAuth($('.authbox'), {}, async () => { await B.joinPlanCrew(meta.id).catch(() => {}); openPlan(meta.id); });
  else $('.authbox').innerHTML = authFormHTML('signup');
}
async function renderJoin(id) {
  const meta = window.__META?.id === id ? window.__META : await B.planMeta(id).catch(() => null);
  if (!meta) return renderNotFound();
  renderJoinScreen(meta);
}
function renderNotFound(title = 'Plan not found', sub = 'The link might be wrong.') {
  setAccent('volt');
  app.innerHTML = `<div class="screen center"><div class="join-emo">🫥</div><h1>${esc(title)}</h1><p class="muted">${esc(sub)}</p><button class="btn" data-act="home">Go home</button>${footer}</div>`;
  app.onclick = (e) => { if (e.target.closest('[data-act=home]')) go('/'); };
}

// ---------- plan: load & live ----------
async function openPlan(id) {
  if (planId !== id) {
    leavePlan();
    planId = id;
    app.innerHTML = `<div class="screen center"><div class="logo pulse">FREE<span>?</span></div></div>`;
  }
  const slow = setTimeout(() => { if (!P) app.innerHTML = `<div class="screen center"><p class="muted">Can’t reach the server.</p><button class="btn" onclick="location.reload()">Try again</button></div>`; }, 10000);
  try {
    const data = await B.load(id);
    clearTimeout(slow);
    if (planId !== id) return;
    if (!data) {
      // Not in your crews: offer to join the plan's crew (the link is the invite).
      const meta = await B.planMeta(id).catch(() => null);
      if (planId !== id) return;
      return meta ? renderPlanGate(meta) : renderNotFound();
    }
    applyData(data, true);
    if (tab === 'when' && P.plan.locked && planPast()) tab = 'pics';
    renderPlanShell();
    picsUnwatch?.();
    picsUnwatch = B.watchPhotos?.(id, () => { if (planId !== id) return; if (tab === 'pics') loadPics(true); else PICS = null; }) || null;
    loadAvatars().then(() => { if (planId === id) scheduleRender(); });
    unwatch?.();
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(reload, 200); };
    unwatch = B.watch(id, refresh);
    const poll = setInterval(() => { if (document.visibilityState === 'visible') reload(); }, 25000);
    const vis = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', vis);
    const u0 = unwatch;
    unwatch = () => { u0?.(); clearInterval(poll); document.removeEventListener('visibilitychange', vis); };
  } catch (e) { clearTimeout(slow); fail(e); }
}
function renderPlanGate(meta) {
  setAccent(meta.accent);
  const crew = meta.crew_name || 'the crew';
  app.innerHTML = `<div class="screen center gate"><div class="join-emo">${esc(meta.emoji)}</div><h1>${esc(meta.name)}</h1>
    <p class="muted">This plan’s in 👥 <b>${esc(crew)}</b>. Join the crew to see it.</p>
    <button class="btn big" data-act="joinGate">Join ${esc(crew)} 👊</button><button class="link" data-act="home">Not now</button>${footer}</div>`;
  app.onclick = async (e) => {
    const b = e.target.closest('[data-act]'), a = b?.dataset.act;
    if (a === 'home') go('/');
    if (a === 'joinGate') {
      b.disabled = true;
      try { ls.set('crew', await B.joinPlanCrew(meta.id)); crewsLoaded = false; openPlan(meta.id); } catch (er) { b.disabled = false; fail(er); }
    }
  };
}
async function reload() {
  if (!planId) return;
  try { const d = await B.load(planId); if (d && d.plan.id === planId) { applyData(d); scheduleRender(); } } catch (e) { console.error(e); }
}
function applyData(d, first = false) {
  const wasLocked = P?.plan.locked?.locked_at;
  P = d;
  P.alerts = Array.isArray(d.alerts) ? new Set(d.alerts) : null;
  if (first && P.crew?.id) ls.set('crew', P.crew.id);
  const mine = P.members.find((m) => m.user_id === ME.id);
  if (first || (!dirty && !painting)) mySlots = { ...(mine?.slots || {}) };
  setAccent(P.plan.accent);
  document.title = `${P.plan.emoji} ${P.plan.name}`;
  const lk = P.plan.locked?.locked_at;
  if (lk && ls.get('seenlock_' + planId) !== lk) {
    ls.set('seenlock_' + planId, lk);
    if (!first || wasLocked !== lk) setTimeout(confetti, 250);
    if (!first) tab = 'plan';
  }
}
function scheduleRender() {
  const ae = document.activeElement;
  const typing = ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && $('#main')?.contains(ae);
  if (painting || typing || $('.sheet-wrap')) { pendingRender = true; return; }
  renderPlan();
}
function flushRender() { if (pendingRender && P) { pendingRender = false; setTimeout(scheduleRender, 50); } }
document.addEventListener('focusout', () => setTimeout(flushRender, 60));

// ---------- plan: maths ----------
const isCreator = () => P && ME && P.plan.creator === ME.id;
// The plan's maker or an admin of its crew: can lock, star, tidy ideas and delete.
const isBoss = () => isCreator() || P?.crew?.role === 'admin';
const me = () => P.members.find((m) => m.user_id === ME.id);
// Say you can't make it (everyone sees), or take it back.
async function setDeclined(v) {
  const m = me();
  if (!m) return;
  const patch = v ? { declined: true, done: false, slots: {} } : { declined: false };
  try {
    await B.saveMe(planId, patch);
    if (v) { mySlots = {}; undoStack.length = 0; dirty = false; clearTimeout(saveTimer); }
    Object.assign(m, patch);
    renderPlan(); buzz(8);
    toast(v ? 'You’re out ❌ (everyone can see)' : 'Back in 👊 Tap when you’re free');
    if (v) checkAllIn();
  } catch (e) {
    console.error(e);
    toast(e?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Didn’t save — try again');
  }
}
// After you answer: if you were the last one, the plan maker gets a ping with the best time (once per plan).
async function checkAllIn() {
  if (!P || P.plan.locked || P.plan.allin_pinged || !B.ping) return;
  const id = planId;
  const j = await B.ping(id, 'allin');
  if (!j?.allin || planId !== id) return;
  P.plan.allin_pinged = new Date().toISOString();
  try { await reload(); renderPlan(); } catch {}
  if (j.to_me) { const b = rankSlots()[0]; toast(`🙌 Everyone’s answered${b ? ` — ${slotLabel(b.key)} works best` : ''}`, 4000); }
  else toast(j.sent ? `🙌 You were the last one — told ${j.maker || 'the maker'} to lock it in` : `🙌 Everyone’s answered — tell ${j.maker || 'the maker'} to lock it in`, 4000);
}
const slotsOf = (m) => (m.user_id === ME.id ? mySlots : m.slots || {});
const memberName = (uid) => P.members.find((m) => m.user_id === uid)?.name || 'Someone';
const days = () => dateRange(P.plan.start_date, P.plan.end_date);
function gridKeys() {
  return days().flatMap((d) => (P.plan.slot_style === 'hourly' ? HOURS.map((h) => `${d}|h${h}`) : PARTS.map((p) => `${d}|${p[0]}`)));
}
const customKeys = () => P.slots.map((s) => s.key).sort((a, b) => slotStart(a) - slotStart(b));
function tally(k) {
  const free = [], maybe = [];
  for (const m of P.members) { if (m.declined) continue; const v = slotsOf(m)[k]; if (v === 1) free.push(m); else if (v === 2) maybe.push(m); }
  return { free, maybe };
}
const heatOf = (t) => (t.free.length + 0.5 * t.maybe.length) / Math.max(1, P.members.filter((m) => !m.declined).length);
function rankSlots() {
  const now = Date.now();
  const must = P.plan.must_come || [];
  return [...gridKeys(), ...customKeys()]
    .filter((k) => slotStart(k) + 3600e3 > now)
    .map((k) => {
      const t = tally(k);
      const inIds = new Set([...t.free, ...t.maybe].map((m) => m.user_id));
      const mc = must.filter((u) => inIds.has(u)).length;
      return { key: k, ...t, mc, score: t.free.length + 0.5 * t.maybe.length };
    })
    .filter((s) => s.free.length > 0)
    .sort((a, b) => b.mc - a.mc || b.score - a.score || slotStart(a.key) - slotStart(b.key));
}
function votesFor(ideaId) {
  const vs = P.votes.filter((v) => v.idea_id === ideaId);
  const by = (val) => vs.filter((v) => v.value === val).map((v) => ({ user_id: v.user_id, name: memberName(v.user_id) }));
  const fire = by(2), up = by(1), down = by(-1);
  return { fire, up, down, score: fire.length * 2 + up.length - down.length, mine: vs.find((v) => v.user_id === ME.id)?.value ?? null };
}
const rankIdeas = () => P.ideas.map((i) => ({ ...i, v: votesFor(i.id) }))
  .sort((a, b) => b.v.score - a.v.score || a.created_at.localeCompare(b.created_at));
// 🔕 = we know they haven't got alerts on (nothing shown if we can't tell).
const noAlerts = (uid) => !!P?.alerts && !String(uid).startsWith('x') && !P.alerts.has(uid);
const muteTag = (uid) => (noAlerts(uid) ? '<em class="mute" title="Alerts off">🔕</em>' : '');
const nudged = new Map(); // planId|userId -> when you nudged them (this visit)
const wasNudged = (uid) => Date.now() - (nudged.get(planId + '|' + uid) || 0) < 3 * 3600e3;
function waitingOn() {
  const waiting = P.members.filter((m) => !m.done && !m.declined && m.user_id !== ME.id);
  const joined = new Set(P.members.map((m) => m.name.trim().split(/\s+/)[0].toLowerCase()));
  const ghosts = (P.plan.expected || []).filter((n) => !joined.has(n.trim().split(/\s+/)[0].toLowerCase()))
    .map((n) => ({ user_id: 'x' + n, name: n, ghost: true }));
  return [...waiting, ...ghosts];
}
function hasNewIdeas() {
  const seen = ls.get('seen_' + planId, '');
  return [...P.ideas, ...P.comments].some((x) => x.user_id !== ME.id && x.created_at > seen);
}

// ---------- plan: shell ----------
function renderPlanShell() {
  app.innerHTML = `<div class="planapp">
    <header class="ph">
      <button class="icon" data-act="home" aria-label="Your plans">‹</button>
      <div class="ph-t"><span class="ph-emo"></span><b class="ph-name"></b></div>
      <button class="chip acc" data-act="share">Invite</button>
    </header>
    <div id="pin"></div>
    <main id="main"></main>
    <div id="dock"></div>
    <nav class="tabs">
      <button data-tab="when"><span>📅</span>When</button>
      <button data-tab="ideas"><span>💡</span>Ideas<i class="dot"></i></button>
      <button data-tab="plan"><span>🔥</span>Plan</button>
      <button data-tab="pics" hidden><span>📸</span>Pics</button>
    </nav></div>`;
  bindPlanEvents();
  renderPlan();
}

function renderPlan() {
  if (!P || !$('#main')) return;
  pendingRender = false;
  $('.ph-emo').textContent = P.plan.emoji;
  $('.ph-name').textContent = P.plan.name;
  const showPics = picsOpen();
  if (tab === 'pics' && !showPics) tab = 'when';
  $('.tabs [data-tab="pics"]').hidden = !showPics;
  $('.tabs').classList.toggle('four', showPics);
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'ideas') ls.set('seen_' + planId, new Date().toISOString());
  if (tab === 'pics') ls.set('picsX_' + planId, 1);
  $('.tabs .dot').classList.toggle('on', tab !== 'ideas' && hasNewIdeas());
  $('#pin').innerHTML = tab === 'when' || tab === 'ideas' ? pinHTML() : '';
  const main = $('#main');
  main.className = `tab-${tab}`;
  main.innerHTML = (tab === 'when' ? whenHTML() : tab === 'ideas' ? ideasHTML() : tab === 'pics' ? picsHTML() : planHTML()) + footer;
  $('#dock').innerHTML = tab === 'when' ? dockHTML() : '';
  document.body.classList.toggle('has-dock', tab === 'when');
  if (tab === 'when') { bindGrid(); applySpot(); }
  tickNumbers();
  startCountdown();
}

function tickNumbers() {
  const next = {};
  $$('[data-tk]').forEach((el) => {
    const k = el.dataset.tk, v = el.textContent;
    next[k] = v;
    if (prevNums[k] !== undefined && prevNums[k] !== v) pop(el);
  });
  prevNums = next;
}
function startCountdown() {
  clearInterval(cdTimer);
  const upd = () => $$('[data-cd]').forEach((el) => { el.textContent = countdown(+el.dataset.cd); });
  if ($('[data-cd]')) { upd(); cdTimer = setInterval(upd, 1000); }
}
function countdown(t) {
  const s = Math.floor((t - Date.now()) / 1000);
  if (s <= 0) return s > -3 * 3600 ? 'Happening now 🎉' : 'That was a good one';
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return d ? `in ${d}d ${p(h)}h ${p(m)}m` : `in ${p(h)}:${p(m)}:${p(sec)}`;
}

function pinHTML() {
  if (tab === 'when') return overviewHTML();
  const L = P.plan.locked;
  if (L) return `<button class="pin locked" data-tab="plan"><span class="pin-emo">${esc(L.emoji || P.plan.emoji)}</span><span><b>🔒 ${esc(L.title)}</b><small>${esc(L.when)} · <span data-cd="${L.at}"></span></small></span><span class="pr-go">›</span></button>`;
  if (tab !== 'when') return '';
  const s = rankSlots()[0];
  if (!s) return '';
  const idea = rankIdeas()[0];
  return `<button class="pin" data-tab="plan"><span class="pin-emo">${esc(idea?.emoji || '🔥')}</span><span><b>${idea ? esc(idea.title) : 'Best time so far'}</b><small>${esc(slotLabel(s.key))} · ${s.free.length} in</small></span>${avStack(s.free, 3, 'sm')}</button>`;
}

// Streamlined overview above the calendar: best time, who we're waiting on, who's out, top idea, you.
function overviewHTML() {
  const L = P.plan.locked;
  const slots = L ? [] : rankSlots();
  const ideas = rankIdeas();
  const w = waitingOn();
  const out = P.members.filter((m) => m.declined);
  const rows = [];
  if (L) {
    const wx = wxText(slotInfo(L.slot).date);
    rows.push(`<button class="ov-row ov-best locked" data-tab="plan"><span class="ov-ic">🔒</span><span class="ov-m"><b>${esc(L.title)}</b><small>${esc(L.when)}${wx ? ` · ${esc(wx)}` : ''} · <span data-cd="${L.at}"></span></small></span><span class="pr-go">›</span></button>`);
  } else if (slots[0]) {
    const s = slots[0], top = ideas[0] && ideas[0].v.score > 0 ? ideas[0] : null;
    const next = slots.slice(1, 3).map((x) => `${slotLabel(x.key)} (${x.free.length})`).join(' · ');
    const wx = wxText(slotInfo(s.key).date);
    const nope = P.members.filter((m) => !m.declined && m.done && !s.free.includes(m) && !s.maybe.includes(m));
    rows.push(`<div class="ov-row ov-best"><span class="ov-ic">🔥</span><span class="ov-m"><b>${esc(slotLabel(s.key))}</b><small>Best time · ${s.free.length} of ${P.members.filter((m) => !m.declined).length} free${wx ? ` · ${esc(wx)}` : ''}</small>
      <small class="ov-who">✅ ${esc(names(s.free.map((m) => (m.user_id === ME?.id ? { ...m, name: 'You' } : m))))}${s.maybe.length ? ` <span>· 🤷 ${esc(names(s.maybe))}</span>` : ''}${nope.length ? ` <span>· 🚫 ${esc(names(nope))}</span>` : ''}</small>
      ${next ? `<small class="ov-next">Backups: ${esc(next)}</small>` : ''}</span>
      ${isBoss() ? `<button class="chip acc" data-act="lock" data-k="${s.key}" data-idea="${top?.id || ''}">Lock 🔒</button>` : ''}</div>`);
  } else {
    rows.push(`<div class="ov-row ov-best"><span class="ov-ic">🔥</span><span class="ov-m"><b>No best time yet</b><small>Tap when you’re free below</small></span></div>`);
  }
  if (P.members.length > 1 || w.length) rows.push(ovSquadHTML(w, out, !!L));
  if (ideas[0]) rows.push(`<button class="ov-row" data-tab="ideas"><span class="ov-ic">${esc(ideas[0].emoji || '💡')}</span><span class="ov-m"><b>${esc(ideas[0].title)}</b><small>Top idea · by ${ideas[0].user_id === ME.id ? 'you' : esc(memberName(ideas[0].user_id).split(' ')[0])} · 🔥 ${ideas[0].v.fire.length} · 👍 ${ideas[0].v.up.length}${ideas.length > 1 ? ` · ${ideas.length - 1} more` : ''}</small></span><span class="pr-go">›</span></button>`);
  else rows.push(`<button class="ov-row" data-act="newIdea"><span class="ov-ic">💡</span><span class="ov-m"><b>Got an idea?</b><small>Add what to do</small></span><span class="pr-go">›</span></button>`);
  const you = respondHTML(me());
  if (you) rows.push(`<div class="ov-row ov-you">${you}</div>`);
  return `<div class="ov">${rows.join('')}</div>`;
}

// Everyone's face with how they answered. Tap a face to light up their picks on the calendar.
function ovSquadHTML(w, out, locked) {
  const picks = (m) => Object.values(slotsOf(m)).filter((v) => v).length;
  const ans = P.members.filter((m) => m.done && !m.declined).sort((a, b) => picks(b) - picks(a));
  const wait = w.filter((m) => !m.ghost), ghosts = w.filter((m) => m.ghost);
  const meWaiting = me() && !me().done && !me().declined ? [me()] : [];
  const person = (m, st) => {
    const first = m.user_id === ME?.id ? 'You' : m.name.trim().split(/\s+/)[0];
    const n = picks(m);
    const canNudge = st === 'wait' && !m.ghost && m.user_id !== ME?.id && !locked;
    const sub = st === 'in' ? `${n} pick${n === 1 ? '' : 's'}` : canNudge ? (wasNudged(m.user_id) ? 'sent ✓' : 'nudge') : st === 'wait' ? 'waiting' : st === 'out' ? 'can’t' : 'not on yet';
    const badge = st === 'in' ? '✅' : st === 'wait' ? '⏳' : st === 'out' ? '❌' : '👻';
    const inner = `<span class="sq-av">${m.ghost ? `<span class="av sm ghost">${esc(initials(m.name))}</span>` : av(m, 0, 'sm')}<i>${badge}</i>${m.ghost ? '' : muteTag(m.user_id)}</span><b>${esc(first)}</b><small>${sub}</small>`;
    if (m.ghost) return `<span class="sq-p sq-${st}">${inner}</span>`;
    if (canNudge) return `<button class="sq-p sq-${st} sq-nudge" data-act="nudge1" data-u="${esc(m.user_id)}" aria-label="Nudge ${esc(first)}">${inner}</button>`;
    return `<button class="sq-p sq-${st} ${spot === m.user_id ? 'on' : ''}" data-spot="${esc(m.user_id)}" aria-label="Show ${esc(first)}’s picks">${inner}</button>`;
  };
  const answered = ans.length, total = P.members.length + ghosts.length;
  const head = w.length ? `${answered} of ${total} answered` : meWaiting.length ? 'Everyone else has answered' : 'Everyone’s answered ✅';
  return `<div class="ov-row ov-squad"><div class="sq-top"><span class="ov-m"><b>👥 ${head}</b>${locked ? '' : `<small>${wait.length ? 'Tap a face for picks · ⏳ to nudge' : 'Tap a face to see their picks'}</small>`}</span>${w.length ? `<button class="chip" data-act="nudge">Nudge ${w.length}</button>` : ''}</div>
    <div class="sq-list">${[...ans.map((m) => person(m, 'in')), ...meWaiting.map((m) => person(m, 'wait')), ...wait.map((m) => person(m, 'wait')), ...out.map((m) => person(m, 'out')), ...ghosts.map((m) => person(m, 'ghost'))].join('')}</div></div>`;
}

// ---------- WHEN tab ----------
// Little faces of everyone else who picked this slot (free first, then maybe, faded). Your own pick is the big ✅.
function facesHTML(t, max) {
  const meId = ME?.id;
  const list = [...t.free.filter((m) => m.user_id !== meId).map((m) => [m, 1]), ...t.maybe.filter((m) => m.user_id !== meId).map((m) => [m, 2])];
  if (!list.length) return '';
  const shown = list.length > max ? list.slice(0, max - 1) : list;
  const more = list.length - shown.length;
  return `<span class="fc">${shown.map(([m, v]) => {
    const pic = AV.get(m.user_id);
    return `<span class="f${v === 2 ? ' mb' : ''}${pic ? ' pic' : ''}" style="--hu:${hue(m.user_id)}${pic ? `;background-image:url(${pic})` : ''}">${pic ? '' : esc(initials(m.name)[0])}</span>`;
  }).join('')}${more ? `<span class="f more">+${more}</span>` : ''}</span>`;
}
const facesMax = (el) => (el.closest('.hours') ? 9 : el.closest('.grid2') ? 6 : 4);
function cellHTML(k, top, label = '') {
  const t = tally(k);
  const st = mySlots[k] || 0;
  const h = heatOf(t);
  const past = slotStart(k) + 3600e3 < Date.now();
  const max = P.plan.slot_style === 'hourly' && !label ? 9 : label ? 6 : 4;
  const f = facesHTML(t, max);
  const sp = spotOf(k);
  return `<button class="cell s${st} ${h > 0.55 ? 'hot' : ''} ${k === top ? 'top' : ''} ${f ? 'has-f' : ''} ${sp ? 'sp' + sp : ''}" data-k="${k}" style="--h:${h.toFixed(3)}" ${past ? 'disabled' : ''} aria-label="${esc(slotLabel(k))}">${label}<i class="mk"></i>${f}</button>`;
}
let spot = null; // user id whose picks are lit up on the calendar
const spotMember = () => (spot && P?.members.find((m) => m.user_id === spot)) || null;
function spotOf(k) { const m = spotMember(); return m ? slotsOf(m)[k] || 0 : 0; }
function applySpot(scroll) {
  const m = spotMember();
  if (!m) spot = null;
  const main = $('#main');
  if (!main) return;
  main.classList.toggle('spotting', !!m);
  document.body.classList.toggle('spotting', !!m);
  if (m) main.style.setProperty('--sph', hue(m.user_id)); else main.style.removeProperty('--sph');
  const sl = m ? slotsOf(m) : {};
  $$('.cell', main).forEach((el) => { const v = sl[el.dataset.k] || 0; el.classList.toggle('sp1', v === 1); el.classList.toggle('sp2', v === 2); });
  $$('.dchip', main).forEach((el) => el.classList.toggle('sp', !!m && HOURS.some((h) => sl[`${el.dataset.day}|h${h}`])));
  $$('[data-spot]').forEach((el) => el.classList.toggle('on', el.dataset.spot === spot));
  const bar = $('#spotBar');
  if (bar) {
    bar.hidden = !m;
    if (m) {
      const n = Object.values(sl).filter((v) => v === 1).length, mb = Object.values(sl).filter((v) => v === 2).length;
      const who = m.user_id === ME?.id ? 'Your' : `${esc(m.name.trim().split(/\s+/)[0])}’s`;
      bar.innerHTML = `${av(m, 0, 'xs')}<span><b>${who} picks</b><small>${m.declined ? 'Can’t make it ❌' : n || mb ? `✅ ${n}${mb ? ` · 🤷 ${mb}` : ''}` : 'Nothing picked yet'}</small></span><button class="chip sm" data-act="unspot">Show everyone</button>`;
    }
  }
  if (m && scroll) {
    const first = $('.cell.sp1, .cell.sp2', main) || $('.dchip.sp', main);
    const r = first?.getBoundingClientRect();
    if (r && (r.top < 80 || r.bottom > innerHeight - 140)) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}
function whenHTML() {
  const top = rankSlots()[0]?.key;
  const mine = me();
  const first = !Object.keys(mySlots).length;
  let grid = '';
  if (P.plan.slot_style === 'hourly') {
    const ds = days();
    const today = londonToday();
    if (!hourDay || !ds.includes(hourDay)) hourDay = ds.find((d) => d >= today) || ds[0];
    grid = `<div class="daystrip">${ds.map((d) => {
      const p = dayParts(d);
      const best = Math.max(0, ...HOURS.map((h) => heatOf(tally(`${d}|h${h}`))));
      const mineN = HOURS.filter((h) => mySlots[`${d}|h${h}`]).length;
      return `<button class="dchip ${d === hourDay ? 'on' : ''} ${p.weekend ? 'we' : ''}" data-day="${d}" style="--h:${best.toFixed(2)}" ${d < today ? 'disabled' : ''}><small>${p.wd}</small><b>${p.d}</b>${mineN ? '<i></i>' : ''}</button>`;
    }).join('')}</div>
    <div class="hours grid" id="grid">${HOURS.map((h) => `<div class="hrow"><span class="hl">${fmtTime(`${h}:00`)}</span>${cellHTML(`${hourDay}|h${h}`, top)}</div>`).join('')}</div>`;
  } else {
    const today = londonToday();
    grid = `<div class="grid parts" id="grid"><span></span>${PARTS.map((p) => `<span class="gh">${p[3]}</span>`).join('')}
      ${days().map((d) => {
        const p = dayParts(d);
        return `<button class="gd ${p.weekend ? 'we' : ''} ${d === today ? 'today' : ''}" data-fill="${d}" ${d < today ? 'disabled' : ''} aria-label="Free all day ${p.wd} ${p.d}"><b>${p.wd}</b><small>${d === today ? 'Today' : `${p.d} ${p.mon}`}</small></button>${PARTS.map((x) => cellHTML(`${d}|${x[0]}`, top)).join('')}`;
      }).join('')}</div>`;
  }
  const cks = customKeys();
  return `
    <div class="me-row">${av({ user_id: ME.id, name: ME.name })}<input class="in note" id="note" maxlength="60" placeholder="Add a note… (free after 8, can drive)" value="${esc(mine?.note || '')}" enterkeyhint="done"></div>
    ${first ? `<div class="legend"><span>tap <b>✅</b></span><span>twice <b>🤷</b></span><span>${P.plan.slot_style === 'hourly' ? 'hold or swipe sideways to paint' : 'tap a day = all day'}</span></div>` : ''}
    ${grid}
    <div class="xtra">
      ${cks.length ? `<div class="sec">Suggested times</div><div class="xgrid grid2">${cks.map((k) => cellHTML(k, top, `<span class="xl"><b>${esc(fmtDay(slotInfo(k).date))}</b><small>${esc(fmtTime(slotInfo(k).time))}</small></span>`)).join('')}</div>` : ''}
      <button class="btn ghost" data-act="addSlot">＋ Suggest a time</button>
    </div>`;
}
function respondHTML(mine) {
  if (!mine) return '';
  if (mine.declined) return `<div class="outbar"><span>You said you can’t make it ❌</span><button class="chip" data-act="undecline">I’m back in</button></div>`;
  if (isCreator()) return '';
  return `<div class="respond"><span>${mine.done ? 'You’re in ✅' : 'Tap when you’re free 👇'}</span><button class="btn out-btn" data-act="decline">❌ Can’t make it</button></div>`;
}
function dockHTML() {
  const done = me()?.done && !dirty;
  return `<div class="spot-bar" id="spotBar" hidden></div><div class="dock-row"><button class="btn undo" data-act="undo" aria-label="Undo" ${undoStack.length ? '' : 'hidden'}>↩︎ Undo</button>
    <button class="btn big done ${done ? 'saved' : ''}" data-act="done">${done ? 'Saved ✓' : 'Done 👊'}</button></div>`;
}
function nextState(s) { return s === 0 ? 1 : s === 1 ? 2 : 0; }
function updateCellEl(el) {
  const k = el.dataset.k;
  const t = tally(k), st = mySlots[k] || 0, h = heatOf(t);
  el.classList.remove('s0', 's1', 's2');
  el.classList.add('s' + st);
  el.classList.toggle('hot', h > 0.55);
  el.style.setProperty('--h', h.toFixed(3));
  el.querySelector('.fc')?.remove();
  const f = facesHTML(t, facesMax(el));
  if (f) el.insertAdjacentHTML('beforeend', f);
  el.classList.toggle('has-f', !!f);
  pop(el);
}
function setSlot(k, st) {
  dirty = true; if (st) mySlots[k] = st; else delete mySlots[k];
  $$(`.cell[data-k="${CSS.escape(k)}"]`).forEach(updateCellEl);
}
// Touch rules (so scrolling never ticks anything):
//  - quick tap = cycle one slot
//  - finger moves up/down first = it's a scroll, nothing changes
//  - drag sideways, or hold ~0.3s then drag any way = paint
//  - touching to stop a scroll that's still gliding = ignored
let lastScroll = 0;
const undoStack = [];
document.addEventListener('scroll', () => {
  lastScroll = performance.now();
  if (painting && !painting.on) { clearTimeout(painting.timer); painting = null; }
}, { capture: true, passive: true });
function bindGrid() {
  const grid = $('#grid');
  if (!grid) return;
  const area = $('#main');
  const cellAt = (x, y) => { const el = document.elementFromPoint(x, y)?.closest?.('.cell'); return el && !el.disabled ? el : null; };
  const start = () => {
    painting.on = true; painting.before = { ...mySlots };
    painting.st = nextState(mySlots[painting.k] || 0); setSlot(painting.k, painting.st); painting.done.add(painting.k);
    grid.classList.add('painting'); buzz(8);
  };
  area.onpointerdown = (e) => {
    const c = e.target.closest('.cell');
    if (!c || c.disabled || e.button > 0) return;
    if (spot) { spot = null; applySpot(); painting = null; buzz(4); return; }
    if (performance.now() - lastScroll < 250) { painting = null; return; } // this touch just stops a glide
    painting = { k: c.dataset.k, on: false, st: 0, done: new Set(), x: e.clientX, y: e.clientY };
    painting.timer = setTimeout(() => { if (painting && !painting.on) start(); }, 300);
  };
  area.onpointermove = (e) => {
    if (!painting) return;
    if (!painting.on) {
      const dx = Math.abs(e.clientX - painting.x), dy = Math.abs(e.clientY - painting.y);
      if (dy > 8 && dy >= dx) { clearTimeout(painting.timer); painting = null; return; } // scrolling
      if (dx > 12 && dx > dy * 1.5) start(); // sideways drag
      else return;
    }
    const c = cellAt(e.clientX, e.clientY);
    if (c && !painting.done.has(c.dataset.k)) { painting.done.add(c.dataset.k); setSlot(c.dataset.k, painting.st); buzz(4); }
  };
  area.ontouchmove = null;
  area.addEventListener('touchmove', onTouchMove, { passive: false });
}
function onTouchMove(e) { if (painting?.on) e.preventDefault(); }
function endPaint(cancel) {
  if (!painting) return;
  clearTimeout(painting.timer);
  const p = painting;
  painting = null;
  $('#grid')?.classList.toggle('painting', false);
  if (!p.on && cancel) return;
  pushUndo(p.on ? p.before : { ...mySlots });
  if (!p.on) { setSlot(p.k, nextState(mySlots[p.k] || 0)); buzz(6); }
  slotsChanged();
}
addEventListener('pointerup', () => endPaint(false));
addEventListener('pointercancel', () => endPaint(true));
// Tap a day's name: free all day (or clear it if it's already all ✅).
function fillDay(d) {
  const ks = $$('#grid .cell:not([disabled])').map((el) => el.dataset.k).filter((k) => k.startsWith(d + '|'));
  if (!ks.length) return;
  const all = ks.every((k) => mySlots[k] === 1);
  pushUndo({ ...mySlots });
  ks.forEach((k) => setSlot(k, all ? 0 : 1));
  buzz(all ? 6 : 12); slotsChanged();
}
function pushUndo(snap) { undoStack.push(snap); if (undoStack.length > 30) undoStack.shift(); }
function undoSlots() {
  const snap = undoStack.pop();
  if (!snap) return;
  const keys = new Set([...Object.keys(snap), ...Object.keys(mySlots)]);
  mySlots = { ...snap };
  keys.forEach((k) => $$(`.cell[data-k="${CSS.escape(k)}"]`).forEach(updateCellEl));
  buzz(6); slotsChanged();
}

function slotsChanged() {
  dirty = true;
  const d = $('.done'); if (d) { d.classList.remove('saved'); d.textContent = 'Done 👊'; }
  $('.legend')?.remove();
  const u = $('.undo'); if (u) u.hidden = !undoStack.length;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(function later() { if (painting) saveTimer = setTimeout(later, 500); else saveSlots(false); }, 1200);
  setTimeout(() => { $('#pin').innerHTML = pinHTML(); applySpot(); }, 0);
}
async function saveSlots(markDone) {
  clearTimeout(saveTimer);
  const snapshot = { ...mySlots };
  try {
    const back = me()?.declined ? { declined: false } : {};
    await B.saveMe(planId, markDone ? { slots: snapshot, done: true, ...back } : { slots: snapshot, ...back });
    const m = me(); if (m) { m.slots = snapshot; if (markDone) m.done = true; if ('declined' in back) { m.declined = false; scheduleRender(); } }
    if (!painting && JSON.stringify(snapshot) === JSON.stringify(mySlots)) dirty = false;
    return true;
  } catch (e) { fail(e); return false; }
}

// ---------- IDEAS tab ----------
const costTxt = (c) => (c ? '£'.repeat(c) : '');
function ideasHTML() {
  const list = rankIdeas();
  return `<div class="sec-h"><h2>Ideas</h2></div>
    <div class="pitch-row"><button class="pitch" data-act="newIdea"><span>💡</span><b>Pitch an idea</b></button><button class="pitch dice" data-act="rollIdea" aria-label="Random idea"><span>🎲</span></button></div>
    ${list.length ? list.map(ideaCard).join('') : `<div class="empty"><div class="empty-emo">🦗</div><p>No ideas yet. Pitch one or roll the 🎲</p></div>`}`;
}
function ideaCard(i, ix) {
  const mine = i.user_id === ME.id;
  const v = i.v;
  const author = { user_id: i.user_id, name: memberName(i.user_id) };
  const place = i.place ? (/^https:\/\//.test(i.place)
    ? `<a class="tag" href="${esc(i.place)}" rel="noopener">🔗 ${esc(i.place.replace(/^https:\/\/(www\.)?/, '').split('/')[0])}</a>`
    : `<span class="tag">📍 ${esc(i.place)}</span>`) : '';
  const cmts = P.comments.filter((c) => c.idea_id === i.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const open = openComments.has(i.id);
  const btn = (val, e, list) => `<button class="vote ${v.mine === val ? 'on' : ''}" data-act="vote" data-id="${i.id}" data-v="${val}">${e}<b data-tk="v${i.id}${val}">${list.length}</b></button>`;
  const voters = [...v.fire, ...v.up];
  return `<article class="idea ${ix === 0 && v.score > 0 ? 'lead' : ''}" style="--i:${ix}">
    ${ix === 0 && v.score > 0 ? '<span class="rank">#1</span>' : ''}
    <div class="idea-top">
      <div class="idea-emo">${esc(i.emoji || '💡')}</div>
      <div class="idea-main"><h3>${esc(i.title)}</h3>
        <div class="idea-by">${av(author, 0, 'xs')}<span>Suggested by <b>${mine ? 'you' : esc(author.name.split(' ')[0])}</b></span></div>
        <div class="tags">${place}${i.cost ? `<span class="tag">${costTxt(i.cost)}</span>` : ''}${i.slot_key ? `<span class="tag">📅 ${esc(slotLabel(i.slot_key))}</span>` : ''}</div></div>
      ${mine || isBoss() ? `<button class="icon sm" data-act="editIdea" data-id="${i.id}" aria-label="Edit">⋯</button>` : ''}
    </div>
    <div class="votes">${btn(2, '🔥', v.fire)}${btn(1, '👍', v.up)}${btn(-1, '👎', v.down)}
      <button class="vote cm ${open ? 'on' : ''}" data-act="cm" data-id="${i.id}">💬<b data-tk="c${i.id}">${cmts.length}</b></button></div>
    <div class="idea-foot"><span class="by">${voters.length ? 'Into it:' : ''}</span>${voters.length ? avStack(voters, 5, 'xs') : ''}</div>
    ${open ? `<div class="cmts">${cmts.map(cmtHTML).join('')}
      <form class="cm-form" data-id="${i.id}"><input class="in" name="body" maxlength="140" placeholder="Say something…" autocomplete="off" enterkeyhint="send"><button class="send" aria-label="Send">↑</button></form></div>` : ''}
  </article>`;
}
function cmtHTML(c) {
  const rs = P.reactions.filter((r) => r.comment_id === c.id);
  const groups = REACTS.map((e) => ({ e, n: rs.filter((r) => r.emoji === e).length, mine: rs.some((r) => r.emoji === e && r.user_id === ME.id) })).filter((g) => g.n);
  const who = { user_id: c.user_id, name: memberName(c.user_id) };
  return `<div class="cmt">${av(who, 0, 'xs')}<div class="cmt-b"><b>${esc(who.name.split(' ')[0])}</b> ${esc(c.body)}
    <div class="reacts">${groups.map((g) => `<button class="rx ${g.mine ? 'on' : ''}" data-act="rx" data-c="${c.id}" data-e="${g.e}">${g.e} ${g.n}</button>`).join('')}
    <button class="rx add" data-act="rxmenu" data-c="${c.id}">＋</button>
    ${c.user_id === ME.id ? `<button class="rx del" data-act="delc" data-c="${c.id}" aria-label="Delete">✕</button>` : ''}</div>
    <div class="rxmenu" data-for="${c.id}" hidden>${REACTS.map((e) => `<button data-act="rx" data-c="${c.id}" data-e="${e}">${e}</button>`).join('')}</div></div></div>`;
}
function slotOptions(sel) {
  const groups = days().map((d) => {
    const ks = P.plan.slot_style === 'hourly' ? HOURS.map((h) => `${d}|h${h}`) : PARTS.map((p) => `${d}|${p[0]}`);
    return `<optgroup label="${esc(fmtDay(d))}">${ks.map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(slotLabel(k))}</option>`).join('')}</optgroup>`;
  }).join('');
  const cks = customKeys();
  return `<option value="">📅 Any time</option>${cks.length ? `<optgroup label="Suggested">${cks.map((k) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(slotLabel(k))}</option>`).join('')}</optgroup>` : ''}${groups}`;
}
// 🎲 Fill the idea form with a random mission from Discover (one nobody's pitched yet).
async function rollIdea() {
  try { DISC ||= await import('./discover.js'); } catch (e) { console.error(e); toast('Couldn’t load — check your signal'); return; }
  const taken = new Set(P.ideas.map((i) => i.title.toLowerCase()));
  const pool = DISC.MISSIONS.filter((m) => !taken.has(m[1].toLowerCase()));
  const [emoji, title, , cost] = (pool.length ? pool : DISC.MISSIONS)[(Math.random() * (pool.length || DISC.MISSIONS.length)) | 0];
  buzz(8); openIdeaForm({ emoji, title, cost }, 'How about… 🎲');
}
function openIdeaForm(idea = null, title = null) {
  const i = idea || {};
  let emoji = i.emoji || '';
  let cost = i.cost || 0;
  const emos = IDEA_EMOJIS.includes(emoji) || !emoji ? IDEA_EMOJIS : [emoji, ...IDEA_EMOJIS];
  openSheet(`<form class="form" id="ideaForm" novalidate>
    <h2 class="sheet-h">${title || (i.id ? 'Edit idea' : 'Pitch an idea 💡')}</h2>
    <div class="emo-row open">${emos.map((e) => `<button type="button" class="emo ${e === emoji ? 'on' : ''}" data-emo="${e}">${e}</button>`).join('')}</div>
    <input class="in big" name="title" maxlength="80" placeholder="Bowling then Bigg Market" value="${esc(i.title || '')}" autocomplete="off" required>
    <input class="in" name="place" maxlength="200" placeholder="📍 Place or link (optional)" value="${esc(i.place || '')}" autocomplete="off">
    <div class="seg" id="cost">${['Any £', '£', '££', '£££'].map((c, ix) => `<button type="button" data-c="${ix}" class="${cost === ix ? 'on' : ''}">${c}</button>`).join('')}</div>
    <select class="in" name="slot">${slotOptions(i.slot_key)}</select>
    <button class="btn big" type="submit">${i.id ? 'Save' : 'Pitch it 💡'}</button>
    ${i.id ? `<button type="button" class="btn ghost danger" data-del>Delete idea</button>` : ''}
    ${title ? `<button type="button" class="link" data-reroll>🎲 Another one</button>` : ''}
  </form>`, (s, close) => {
    const f = $('#ideaForm', s);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.emo) { emoji = emoji === b.dataset.emo ? '' : b.dataset.emo; $$('.emo', s).forEach((x) => x.classList.toggle('on', x.dataset.emo === emoji)); pop(b); }
      if (b.dataset.c) { cost = +b.dataset.c; $$('#cost button', s).forEach((x) => x.classList.toggle('on', x === b)); }
      if (b.hasAttribute('data-reroll')) { close(); setTimeout(rollIdea, 320); return; }
      if (b.hasAttribute('data-del')) { close(); B.deleteIdea(i.id).then(reload).catch(fail); toast('Idea deleted'); }
    });
    if (!i.id && !title) setTimeout(() => f.title.focus(), 280);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const t = f.title.value.trim();
      if (!t) { f.title.focus(); return; }
      let place = f.place.value.trim();
      if (/^www\./i.test(place)) place = 'https://' + place;
      if (/^http:\/\//i.test(place)) place = place.replace(/^http:/i, 'https:');
      const body = { title: t, emoji, place, cost, slot_key: f.slot.value || null };
      if (i.id) body.id = i.id;
      const btn = $('button[type=submit]', f); btn.disabled = true;
      try { await B.saveIdea(planId, body); close(); tab = 'ideas'; await reload(); renderPlan(); toast(i.id ? 'Saved ✓' : 'Idea pitched 💡'); }
      catch (er) { btn.disabled = false; fail(er); }
    };
  });
}

// ---------- PLAN tab ----------
function planHTML() {
  if (P.plan.locked) return lockedHTML();
  const slots = rankSlots(), ideas = rankIdeas();
  let top = '';
  if (!slots.length) {
    top = `<div class="best empty-best"><div class="best-emo">⏳</div><h2>No times yet</h2><p class="muted">Mark when you’re free and get the group in.</p>
      <div class="row"><button class="btn" data-tab="when">📅 Mark my times</button><button class="btn ghost" data-act="share">Invite</button></div></div>`;
  } else {
    const opts = slots.slice(0, 3).map((s, ix) => ({ s, idea: ideas[ix] && ideas[ix].v.score > 0 ? ideas[ix] : ideas[0] }));
    top = bestCard(opts[0], 0) + (opts.length > 1 ? `<div class="sec">Backups</div>${opts.slice(1).map((o, ix) => bestCard(o, ix + 1)).join('')}` : '');
  }
  return waitHTML() + top + extrasHTML() + squadHTML();
}
// Where it is (for the weather) and whether it repeats. The maker/admins can change both.
function extrasHTML() {
  const pl = P.plan.place, boss = isBoss(), rows = [];
  const row = (act, ic, b, sm) => (boss || act === 'nextPlan'
    ? `<button class="ov-row" data-act="${act}"><span class="ov-ic">${ic}</span><span class="ov-m"><b>${esc(b)}</b><small>${esc(sm)}</small></span><span class="pr-go">›</span></button>`
    : `<div class="ov-row"><span class="ov-ic">${ic}</span><span class="ov-m"><b>${esc(b)}</b><small>${esc(sm)}</small></span></div>`);
  if (pl) rows.push(row('place', '📍', pl.name, [placeArea(pl), 'weather’s for here'].filter(Boolean).join(' · ')));
  else if (boss) rows.push(row('place', '📍', 'Add a place', 'Shows the weather on the best day'));
  if (P.plan.next_plan) rows.push(row('nextPlan', '🔁', 'Next one’s up', repeatLabel(P.plan)));
  else if (P.plan.repeat) rows.push(row('repeat', '🔁', repeatLabel(P.plan), 'A new one pops up once this one’s done'));
  else if (boss && days().length <= 14) rows.push(row('repeat', '🔁', 'Make it repeat', 'Like every Friday, for the regular sesh'));
  return rows.length ? `<div class="ov extras">${rows.join('')}</div>` : '';
}
function openPlaceSheet() {
  const pl = P.plan.place;
  openSheet(`<div class="place-s"><h2 class="sheet-h">📍 Where’s it at?</h2><p class="muted small">So everyone sees the weather on the best day.</p>
    <div class="place-box" id="plBox"></div>${pl ? '<button class="link" data-unplace>Remove place</button>' : ''}</div>`, (s, close) => {
    const save = async (place) => {
      try { await B.updatePlan(planId, { place }); P.plan.place = place; close(); renderPlan(); toast(place ? `📍 ${place.name}` : 'Place removed'); } catch (e) { fail(e); }
    };
    placePicker($('#plBox', s), save);
    $('[data-unplace]', s)?.addEventListener('click', () => save(null));
  });
}
function openRepeatSheet() {
  const cur = P.plan.repeat || '';
  const lbl = (r) => repeatLabel({ ...P.plan, repeat: r });
  const opt = (r, t) => `<button class="btn ${cur === r ? '' : 'ghost'}" data-r="${r}">${esc(t)}${cur === r ? ' ✓' : ''}</button>`;
  openSheet(`<div class="center-s"><div class="join-emo">🔁</div><h2 class="sheet-h">Repeat this plan?</h2>
    <p class="muted">Once it’s over, the next one pops up for the crew. Everyone starts fresh.</p>
    <div class="rep-opts">${opt('week', lbl('week'))}${opt('2weeks', lbl('2weeks'))}${opt('', 'Don’t repeat')}</div></div>`, (s, close) => {
    $$('[data-r]', s).forEach((b) => {
      b.onclick = async () => {
        const repeat = b.dataset.r || null;
        try { await B.updatePlan(planId, { repeat }); P.plan.repeat = repeat; close(); renderPlan(); toast(repeat ? `🔁 ${repeatLabel(P.plan)}` : 'Won’t repeat'); } catch (e) { fail(e); }
      };
    });
  });
}
function bestCard({ s, idea }, ix) {
  const must = (P.plan.must_come || []).filter((u) => !s.free.concat(s.maybe).some((m) => m.user_id === u));
  const title = idea ? idea.title : P.plan.name;
  const emo = idea?.emoji || P.plan.emoji;
  const lockBtn = isBoss() ? `<button class="btn ${ix ? 'sm ghost' : ''}" data-act="lock" data-k="${s.key}" data-idea="${idea?.id || ''}">${ix ? 'Lock 🔒' : 'Lock it in 🔒'}</button>` : '';
  const wx = wxText(slotInfo(s.key).date);
  if (ix) return `<div class="backup" style="--i:${ix}"><span class="bk-emo">${esc(emo)}</span><span class="bk-main"><b>${esc(title)}</b><small>${esc(slotLabel(s.key))} · ${s.free.length} in${wx ? ` · ${esc(wx)}` : ''}</small></span>${lockBtn || avStack(s.free, 3, 'xs')}</div>`;
  return `<div class="best">
    <div class="best-tag">🔥 Best plan</div>
    <div class="best-emo">${esc(emo)}</div>
    <h2 class="${title.length > 28 ? 'long' : ''}">${esc(title)}</h2>
    <div class="best-when">${esc(fmtDay(slotInfo(s.key).date))} <span>· ${esc(slotWhen(s.key))}</span></div>
    ${wx ? `<div class="best-wx">${esc(wx)}<span> · 📍 ${esc(P.plan.place.name)}</span></div>` : ''}
    <div class="best-in">${avStack(s.free, 7)}<b><span data-tk="bestn">${s.free.length}</span> in</b>${s.maybe.length ? `<span class="muted">· ${s.maybe.length} maybe</span>` : ''}</div>
    ${must.length ? `<div class="warnline">⭐ ${esc(names(must.map((u) => ({ name: memberName(u) }))))} can’t make this one</div>` : ''}
    ${idea && idea.place ? `<div class="muted small">📍 ${esc(idea.place.replace(/^https:\/\/(www\.)?/, ''))}</div>` : ''}
    ${lockBtn}
  </div>`;
}
function waitHTML() {
  const w = waitingOn();
  const out = P.members.filter((m) => m.declined);
  const outLine = out.length ? `<div class="wait out"><span>Can’t make it: <b>${esc(names(out))}</b> ❌</span></div>` : '';
  if (!w.length) return (P.members.length > 1 ? `<div class="wait ok">${me() && !me().done && !me().declined ? 'Everyone else has answered ✅' : out.length ? 'Everyone’s answered ✅' : 'Everyone’s in ✅'}</div>` : '') + outLine;
  return `<div class="wait"><span>Waiting on <b>${esc(names(w))}</b> 👀</span><button class="chip acc" data-act="nudge">Nudge 🔔</button></div>` + outLine;
}
function squadHTML() {
  const must = new Set(P.plan.must_come || []);
  const nIn = P.members.filter((m) => m.done && !m.declined).length, nOut = P.members.filter((m) => m.declined).length;
  const rk = (m) => (m.declined ? 2 : m.done ? 0 : 1);
  const rows = [...P.members].sort((a, b) => (b.user_id === P.plan.creator) - (a.user_id === P.plan.creator) || rk(a) - rk(b) || a.name.localeCompare(b.name));
  const ghosts = (P.plan.expected || []);
  return `<div class="sec">Squad · ${P.members.length} <span class="sq-c">✅ ${nIn} · ⏳ ${P.members.length - nIn - nOut} · ❌ ${nOut}</span></div><div class="squad">
    ${rows.map((m, i) => `<div class="mrow ${m.declined ? 'out' : ''}" style="--i:${i}">${av(m)}<span class="m-main"><b>${esc(m.name)}${m.user_id === ME.id ? ' <small>(you)</small>' : ''}${m.user_id === P.plan.creator ? ' <small>👑</small>' : ''}${noAlerts(m.user_id) ? ' <small class="mute-s" title="Alerts off">🔕</small>' : ''}</b>${m.note ? `<small>${esc(m.note)}</small>` : m.declined ? '<small>Can’t make it</small>' : ''}</span>
      ${!m.done && !m.declined && m.user_id !== ME.id && !P.plan.locked ? `<button class="chip sm" data-act="nudge1" data-u="${esc(m.user_id)}" ${wasNudged(m.user_id) ? 'disabled' : ''}>${wasNudged(m.user_id) ? 'Nudged ✓' : 'Nudge'}</button>` : `<span class="m-st">${m.declined ? '❌' : m.done ? '✅' : '⏳'}</span>`}
      ${isBoss() ? `<button class="star ${must.has(m.user_id) ? 'on' : ''}" data-act="star" data-u="${m.user_id}" aria-label="Must come">★</button>` : must.has(m.user_id) ? '<span class="star on">★</span>' : ''}</div>`).join('')}
    ${isBoss() ? `<div class="expect">${ghosts.map((n) => `<span class="tag">${esc(n)} <button data-act="unexpect" data-n="${esc(n)}" aria-label="Remove">✕</button></span>`).join('')}
      <form class="cm-form" id="expectForm"><input class="in" name="n" maxlength="20" placeholder="Add someone you’re waiting on" autocomplete="off"><button class="send" aria-label="Add">＋</button></form>
      <p class="muted small">★ = must come. Best times rank around them.</p></div>` : ''}
  </div>
  <button class="btn ghost" data-act="share">🔗 Share plan link</button>
  ${isCreator() ? '' : declineBtn()}
  ${isBoss() ? `<button class="link del-plan" data-act="removePlan">Delete this plan${isCreator() ? '' : ' (admin)'}</button>` : ''}`;
}
function declineBtn() {
  return me()?.declined ? '<button class="link" data-act="undecline">I can make it after all 👊</button>'
    : '<button class="link del-plan" data-act="decline">Can’t make it ❌</button>';
}
function openDeleteAccount() {
  openSheet(`<div class="center-s"><div class="join-emo">🗑️</div>
    <h2 class="sheet-h">Delete your account?</h2>
    <p class="muted"><b>${esc(ME.name)}</b> goes for good: your times, ideas, comments and any plans you started. Can’t undo.</p>
    <button class="btn big danger-solid" data-yes>Delete my account</button>
    <button class="btn ghost" data-act="close">Keep it</button></div>`, (s, close) => {
    $('[data-yes]', s).onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try { const id = ME.id; await alertsOff(); await B.deleteMe(); CREWS = []; CREW = null; crewsLoaded = false; AV.delete(id); ME = null; close(); renderHome(); toast('Account deleted 👋'); }
      catch (er) { b.disabled = false; console.error(er); toast(er?.message === 'needs-db-update' ? 'Needs a quick database update first' : 'Didn’t work — try again'); }
    };
  });
}
function openRemovePlan() {
  const del = isBoss(), name = P.plan.name;
  openSheet(`<div class="center-s"><div class="join-emo">${del ? '🗑️' : '👋'}</div>
    <h2 class="sheet-h">${del ? 'Delete' : 'Leave'} “${esc(name)}”?</h2>
    <p class="muted">${del ? 'Gone for everyone: times, ideas, the lot. Can’t undo.' : 'It moves off your plans. Tap a time on it to rejoin.'}</p>
    <button class="btn big danger-solid" data-yes>${del ? 'Delete plan' : 'Leave plan'}</button>
    <button class="btn ghost" data-act="close">Keep it</button></div>`, (s, close) => {
    $('[data-yes]', s).onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try {
        const id = planId; dirty = false; clearTimeout(saveTimer);
        await (del ? B.deletePlan(id) : B.leavePlan(id));
        close(); go('/'); toast(del ? 'Plan deleted 🗑️' : 'Left the plan 👋');
      } catch (er) { b.disabled = false; close(); toast(er?.message?.startsWith('Only') ? er.message : 'Didn’t work — try again'); console.error(er); }
    };
  });
}
function lockedInfo() {
  const L = P.plan.locked;
  const t = tally(L.slot);
  return { L, coming: t.free, maybe: t.maybe };
}
function lockedHTML() {
  const { L, coming, maybe } = lockedInfo();
  const si = slotInfo(L.slot);
  const url = absLink(`/p/${planId}`);
  const icsHref = `/api/ics?${new URLSearchParams({ t: `${L.emoji ? L.emoji + ' ' : ''}${L.title}`, s: L.at, l: L.place || '', u: url, id: planId })}`;
  const g = new Date(+L.at).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const g2 = new Date(+L.at + 3 * 3600e3).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const gcal = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: L.title, dates: `${g}/${g2}`, details: `Plan: ${url}`, location: L.place || '' })}`;
  return `<div class="locked-card">
    <div class="lk-glow"></div>
    <div class="best-tag">🔒 Locked in</div>
    <div class="lk-emo">${esc(L.emoji || P.plan.emoji)}</div>
    <h2 class="${L.title.length > 28 ? 'long' : ''}">${esc(L.title)}</h2>
    <div class="lk-plan">${esc(P.plan.emoji)} ${esc(P.plan.name)}</div>
    <div class="lk-date">${esc(fmtDay(si.date))}</div>
    <div class="lk-time">${esc(si.kind === 'p' ? `${si.part} · ${fmtTime(si.time)}` : fmtTime(si.time))}</div>
    ${wxText(si.date) ? `<div class="lk-wx">${esc(wxText(si.date, true))}${P.plan.place ? ` · 📍 ${esc(P.plan.place.name)}` : ''}</div>` : ''}
    <div class="cd" data-cd="${L.at}"></div>
    ${L.place ? `<div class="muted">📍 ${/^https:\/\//.test(L.place) ? `<a href="${esc(L.place)}">${esc(L.place.replace(/^https:\/\/(www\.)?/, ''))}</a>` : esc(L.place)}</div>` : ''}
    <div class="best-in">${avStack(coming, 8)}<b>${coming.length} coming</b>${maybe.length ? `<span class="muted">· ${maybe.length} maybe</span>` : ''}</div>
    <div class="lk-btns">
      <a class="btn" href="${esc(icsHref)}">📅 Add to calendar</a>
      <button class="btn ghost" data-act="card">📸 Story card</button>
      <button class="btn ghost" data-act="copyMsg">💬 Copy message</button>
    </div>
    <a class="link small" href="${esc(gcal)}" rel="noopener">Using Google Calendar? Tap here</a>
    ${+L.at > Date.now() ? '<p class="muted small lk-remind">⏰ Everyone with alerts on gets a reminder the night before</p>' : ''}
    ${isBoss() ? `<button class="link small dim" data-act="unlock">Unlock plan</button>` : ''}
  </div>` + extrasHTML() + squadHTML();
}
function lockedMessage() {
  const { L, coming, maybe } = lockedInfo();
  return [
    `🔒 LOCKED IN: ${L.emoji ? L.emoji + ' ' : ''}${L.title}`,
    `📅 ${slotLabel(L.slot)}`,
    L.place ? `📍 ${L.place}` : '',
    wxText(slotInfo(L.slot).date) ? `🌤️ ${wxText(slotInfo(L.slot).date)}${!L.place && P.plan.place ? ` in ${P.plan.place.name}` : ''}` : '',
    `🙌 Coming: ${coming.map((m) => m.name).join(', ') || '—'}${maybe.length ? ` (+${maybe.length} maybe)` : ''}`,
    `👉 ${absLink(`/p/${planId}`)}`,
  ].filter(Boolean).join('\n');
}
function openLockConfirm(k, ideaId) {
  const idea = P.ideas.find((i) => i.id === ideaId);
  const title = idea?.title || P.plan.name, emoji = idea?.emoji || P.plan.emoji;
  openSheet(`<div class="center-s"><div class="lk-emo">${esc(emoji)}</div><h2 class="sheet-h">${esc(title)}</h2><p class="best-when">${esc(slotLabel(k))}</p>
    <button class="btn big" data-go>Lock it in 🔒</button><button class="link" data-act="close">Not yet</button></div>`, (s, close) => {
    $('[data-go]', s).onclick = async () => {
      const locked = { slot: k, idea_id: idea?.id || null, title, emoji, place: idea?.place || '', at: slotStart(k), when: slotLabel(k), locked_at: new Date().toISOString() };
      try {
        await B.updatePlan(planId, { locked });
        ls.set('seenlock_' + planId, locked.locked_at);
        const told = B.ping?.(planId, 'lock');
        close(); tab = 'plan'; await reload(); renderPlan(); confetti();
        told?.then((j) => { if (j?.sent) toast('🔒 Locked in — everyone’s been pinged 🔔', 3000); });
      } catch (e) { fail(e); }
    };
  });
}
function openShare(fresh = false) {
  const url = absLink(`/p/${planId}`);
  const text = `${P.plan.emoji} ${P.plan.name} — tap when you're free`;
  openSheet(`<div class="center-s share-s">
    <div class="lk-emo">${esc(P.plan.emoji)}</div>
    <h2 class="sheet-h">${fresh ? 'Plan’s live ⚡' : esc(P.plan.name)}</h2>
    <p class="muted">${fresh ? 'Drop the link in the group chat.' : 'Send this to the group.'}</p>
    <button class="btn big" data-sh>Share link</button>
    <button class="urlbox" data-cp>${esc(url.replace(/^https?:\/\//, ''))}<span>Copy</span></button>
    ${fresh ? `<button class="link" data-act="close">Mark my times first →</button>` : ''}
  </div>`, (s) => {
    $('[data-sh]', s).onclick = () => shareLink(url, text);
    $('[data-cp]', s).onclick = () => copy(url, 'Link copied 🔗');
  });
}

// ---------- story card ----------
async function makeCard() {
  const { L, coming } = lockedInfo();
  const si = slotInfo(L.slot);
  const W = 1080, H = 1920;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  try { await Promise.all([document.fonts.load('900 100px Unbounded'), document.fonts.load('600 40px Unbounded')]); } catch {}
  const ac = getComputedStyle(document.documentElement).getPropertyValue('--ac').trim();
  const acr = getComputedStyle(document.documentElement).getPropertyValue('--acr').trim();
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  let g = x.createRadialGradient(W / 2, 640, 40, W / 2, 640, 900);
  g.addColorStop(0, `rgba(${acr},0.55)`); g.addColorStop(0.45, `rgba(${acr},0.12)`); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // fine grid texture
  x.strokeStyle = 'rgba(255,255,255,0.04)'; x.lineWidth = 2;
  for (let i = 0; i <= W; i += 90) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let j = 0; j <= H; j += 90) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
  // frame
  x.strokeStyle = `rgba(${acr},0.6)`; x.lineWidth = 4; roundRect(x, 48, 48, W - 96, H - 96, 56); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.fillStyle = ac; x.font = '900 52px Unbounded, Arial Black, sans-serif'; x.fillText('FREE?', W / 2, 170);
  x.fillStyle = 'rgba(255,255,255,0.7)'; x.font = '600 38px Unbounded, Arial, sans-serif';
  x.fillText('🔒 LOCKED IN', W / 2, 240);
  // hero emoji
  x.save(); x.shadowColor = ac; x.shadowBlur = 90; x.fillStyle = '#fff';
  x.font = '400 300px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  x.fillText(L.emoji || P.plan.emoji, W / 2, 610); x.restore();
  // title (shrinks to fit 2–3 lines)
  let size = 92, lines = wrap(x, L.title, W - 200, size);
  while (lines.length > 2 && size > 64) { size -= 8; lines = wrap(x, L.title, W - 200, size); }
  lines = lines.slice(0, 3);
  const lh = Math.round(size * 1.12);
  let y = 770;
  x.fillStyle = '#fff';
  lines.forEach((ln) => { x.font = `900 ${size}px Unbounded, Arial Black, sans-serif`; x.fillText(ln, W / 2, y); y += lh; });
  x.fillStyle = 'rgba(255,255,255,0.55)'; x.font = '600 36px Unbounded, Arial, sans-serif';
  x.fillText(`${P.plan.emoji} ${P.plan.name}`, W / 2, y + 4);
  // date block
  y += 150;
  x.fillStyle = ac; x.font = '900 112px Unbounded, Arial Black, sans-serif';
  const dayTxt = fmtDay(si.date).toUpperCase();
  while (x.measureText(dayTxt).width > W - 160) x.font = `900 ${parseInt(x.font) - 6}px Unbounded, Arial Black, sans-serif`;
  x.fillText(dayTxt, W / 2, y);
  x.fillStyle = '#fff'; x.font = '900 64px Unbounded, Arial Black, sans-serif';
  x.fillText((si.kind === 'p' ? `${si.part} · ${fmtTime(si.time)}` : fmtTime(si.time)).toUpperCase(), W / 2, y + 92);
  // countdown pill
  const label = cardCountdown(+L.at);
  x.font = '800 40px Unbounded, Arial Black, sans-serif';
  const pw = x.measureText(label).width + 90;
  x.fillStyle = ac; roundRect(x, W / 2 - pw / 2, y + 140, pw, 88, 44); x.fill();
  x.fillStyle = '#000'; x.fillText(label, W / 2, y + 199);
  // avatars
  const show = coming.slice(0, 7), R = 54, step = 88;
  const total = show.length + (coming.length > 7 ? 1 : 0);
  let ax = W / 2 - ((total - 1) * step) / 2;
  const ay = Math.min(y + 340, 1640);
  show.forEach((m) => {
    x.beginPath(); x.arc(ax, ay, R + 6, 0, Math.PI * 2); x.fillStyle = '#000'; x.fill();
    x.beginPath(); x.arc(ax, ay, R, 0, Math.PI * 2); x.fillStyle = `hsl(${hue(m.user_id)} 75% 62%)`; x.fill();
    x.fillStyle = '#000'; x.font = '800 38px Unbounded, Arial Black, sans-serif'; x.fillText(initials(m.name), ax, ay + 13);
    ax += step;
  });
  if (coming.length > 7) { x.beginPath(); x.arc(ax, ay, R, 0, Math.PI * 2); x.fillStyle = '#222'; x.fill(); x.fillStyle = '#fff'; x.fillText(`+${coming.length - 7}`, ax, ay + 13); }
  x.fillStyle = 'rgba(255,255,255,0.8)'; x.font = '600 34px Unbounded, Arial, sans-serif';
  const who = coming.map((m) => m.name.split(' ')[0]);
  x.fillText(who.length ? (who.length > 4 ? `${who.slice(0, 3).join(', ')} + ${who.length - 3} more` : names(coming)) + (who.length === 1 ? ' is in' : ' are in') : 'Who’s in?', W / 2, ay + 118);
  x.fillStyle = 'rgba(255,255,255,0.35)'; x.font = '600 28px Unbounded, Arial, sans-serif';
  x.fillText('built with Claude ✦', W / 2, H - 96);
  return c;
}
function cardCountdown(t) {
  const m = Math.round((t - Date.now()) / 60000);
  if (m <= 0) return 'HAPPENING NOW';
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  if (d >= 1) return `IN ${d} DAY${d > 1 ? 'S' : ''}${d < 3 && h ? ` ${h}H` : ''}`;
  if (h >= 1) return `IN ${h}H ${m % 60}M`;
  return `IN ${m} MIN${m > 1 ? 'S' : ''}`;
}
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function wrap(x, text, max, size) {
  x.font = `900 ${size}px Unbounded, Arial Black, sans-serif`;
  const words = String(text).split(/\s+/); const lines = []; let ln = '';
  for (const w of words) { const t = ln ? ln + ' ' + w : w; if (x.measureText(t).width > max && ln) { lines.push(ln); ln = w; } else ln = t; }
  if (ln) lines.push(ln);
  return lines;
}
async function openCard() {
  const close = openSheet(`<div class="center-s"><div class="card-load logo pulse">FREE<span>?</span></div></div>`);
  const c = await makeCard();
  close();
  const url = c.toDataURL('image/png');
  openSheet(`<div class="center-s card-s"><img class="story" src="${url}" alt="Story card">
    <button class="btn big" data-save>Save image</button><p class="muted small">or press and hold the image</p></div>`, (s) => {
    $('[data-save]', s).onclick = async () => saveBlob(await new Promise((r) => c.toBlob(r, 'image/png')), `${P.plan.name.replace(/[^\w]+/g, '-')}.png`);
  });
}

// ---------- events ----------
function bindPlanEvents() {
  app.onclick = async (e) => {
    const t = e.target.closest('[data-tab],[data-act],[data-day],[data-spot],[data-fill]');
    if (!t) return;
    if (t.dataset.fill) { if (spot) { spot = null; applySpot(); } fillDay(t.dataset.fill); return; }
    if (t.dataset.spot) { spot = spot === t.dataset.spot ? null : t.dataset.spot; buzz(6); applySpot(true); return; }
    if (t.dataset.act === 'unspot') { spot = null; applySpot(); return; }
    if (t.dataset.tab) { tab = t.dataset.tab; renderPlan(); window.scrollTo({ top: 0 }); return; }
    if (t.dataset.day) { hourDay = t.dataset.day; renderPlan(); return; }
    const a = t.dataset.act, id = t.dataset.id;
    try {
      if (a === 'home') { if (dirty) await saveSlots(false); go('/'); }
      else if (a === 'share') openShare();
      else if (a === 'done') {
        t.disabled = true;
        const okSave = await saveSlots(true);
        t.disabled = false;
        if (!okSave) return;
        renderPlan(); buzz(12);
        toast('Saved 👊');
        checkAllIn();
      }
      else if (a === 'addSlot') openAddSlot();
      else if (a === 'newIdea') openIdeaForm();
      else if (a === 'rollIdea') rollIdea();
      else if (a === 'editIdea') openIdeaForm(P.ideas.find((i) => i.id === id));
      else if (a === 'vote') {
        const v = +t.dataset.v;
        const cur = P.votes.find((x) => x.idea_id === id && x.user_id === ME.id);
        const nv = cur?.value === v ? null : v;
        P.votes = P.votes.filter((x) => !(x.idea_id === id && x.user_id === ME.id));
        if (nv != null) P.votes.push({ plan_id: planId, idea_id: id, user_id: ME.id, value: nv });
        buzz(8); renderPlan();
        await B.vote(planId, id, nv);
      }
      else if (a === 'cm') { openComments.has(id) ? openComments.delete(id) : openComments.add(id); renderPlan(); if (openComments.has(id)) $(`.cm-form[data-id="${id}"] input`)?.focus(); }
      else if (a === 'rxmenu') { const m = $(`.rxmenu[data-for="${t.dataset.c}"]`); if (m) m.hidden = !m.hidden; }
      else if (a === 'rx') {
        const c = t.dataset.c, em = t.dataset.e;
        const on = !P.reactions.some((r) => r.comment_id === c && r.user_id === ME.id && r.emoji === em);
        P.reactions = P.reactions.filter((r) => !(r.comment_id === c && r.user_id === ME.id && r.emoji === em));
        if (on) P.reactions.push({ plan_id: planId, comment_id: c, user_id: ME.id, emoji: em });
        renderPlan(); buzz(6);
        await B.react(planId, c, em, on);
      }
      else if (a === 'delc') { P.comments = P.comments.filter((c) => c.id !== t.dataset.c); renderPlan(); await B.deleteComment(t.dataset.c); }
      else if (a === 'nudge') doNudge(t);
      else if (a === 'nudge1') doNudge(t, t.dataset.u);
      else if (a === 'star') {
        const u = t.dataset.u; const set = new Set(P.plan.must_come || []);
        set.has(u) ? set.delete(u) : set.add(u);
        P.plan.must_come = [...set]; renderPlan(); buzz(8);
        await B.updatePlan(planId, { must_come: P.plan.must_come });
      }
      else if (a === 'unexpect') {
        P.plan.expected = (P.plan.expected || []).filter((n) => n !== t.dataset.n); renderPlan();
        await B.updatePlan(planId, { expected: P.plan.expected });
      }
      else if (a === 'lock') openLockConfirm(t.dataset.k, t.dataset.idea);
      else if (a === 'removePlan') openRemovePlan();
      else if (a === 'undo') undoSlots();
      else if (a === 'decline') setDeclined(true);
      else if (a === 'undecline') setDeclined(false);
      else if (a === 'unlock') { await B.updatePlan(planId, { locked: null }); await reload(); renderPlan(); }
      else if (a === 'copyMsg') copy(lockedMessage(), 'Message copied 💬');
      else if (a === 'card') openCard();
      else if (a === 'place') openPlaceSheet();
      else if (a === 'repeat') openRepeatSheet();
      else if (a === 'nextPlan') go(`/p/${P.plan.next_plan}`);
      else if (a === 'pic') openPic(id);
    } catch (er) { fail(er); reload(); }
  };
  app.onsubmit = async (e) => {
    const f = e.target;
    if (f.classList.contains('cm-form') && f.dataset.id) {
      e.preventDefault();
      const body = f.body.value.trim(); if (!body) return;
      f.body.value = '';
      const tmp = { id: 'tmp' + Date.now(), plan_id: planId, idea_id: f.dataset.id, user_id: ME.id, body, created_at: new Date().toISOString() };
      P.comments.push(tmp); f.body.blur(); renderPlan();
      try { await B.comment(planId, f.dataset.id, body); reload(); } catch (er) { fail(er); }
    }
    if (f.id === 'expectForm') {
      e.preventDefault();
      const n = f.n.value.trim(); if (!n) return;
      const list = [...new Set([...(P.plan.expected || []), n])].slice(0, 30);
      P.plan.expected = list; f.n.value = ''; f.n.blur(); renderPlan();
      try { await B.updatePlan(planId, { expected: list }); } catch (er) { fail(er); }
    }
  };
  app.onchange = async (e) => {
    if (e.target.id === 'picIn') { const files = [...(e.target.files || [])]; e.target.value = ''; uploadPics(files); return; }
    if (e.target.id === 'note') {
      const note = e.target.value.trim().slice(0, 60);
      const m = me(); if (m) m.note = note;
      try { await B.saveMe(planId, { note }); toast('Note saved'); } catch (er) { fail(er); }
    }
  };
  app.onkeydown = (e) => { if (e.target.id === 'note' && e.key === 'Enter') e.target.blur(); };
}
// ---------- photo dump ----------
// Over = an hour or so after the locked time, or the plan's last day has gone.
function planPast() { const L = P.plan.locked; return L ? Date.now() > +L.at + 3 * 3600e3 : P.plan.end_date < londonToday(); }
const picsOpen = () => { const L = P.plan.locked; return planPast() || (!!L && Date.now() > +L.at - 3600e3); };
const thumbOf = (path) => path.replace(/\.jpg$/, '_t.jpg');
async function loadPics(force = false) {
  const pid = planId;
  if (!pid || !B?.photos) return;
  if (PICS?.plan === pid && PICS.loading) { if (force) PICS.again = true; return; }
  if (PICS?.plan === pid && PICS.list && !force) return;
  PICS = { plan: pid, list: PICS?.plan === pid ? PICS.list : null, loading: true };
  let list = null, err = null;
  try {
    const rows = await B.photos(pid);
    const now = Date.now();
    const need = rows.flatMap((r) => [thumbOf(r.path), r.path]).filter((p) => !(PURL.get(p)?.exp > now));
    if (need.length) { const m = await B.photoUrls(need); for (const [p, u] of Object.entries(m)) PURL.set(p, { u, exp: now + 50 * 60e3 }); }
    list = rows.map((r) => ({ ...r, thumb: PURL.get(thumbOf(r.path))?.u || PURL.get(r.path)?.u, url: PURL.get(r.path)?.u })).filter((r) => r.url);
  } catch (e) { console.error(e); err = e?.message || 'error'; }
  if (planId !== pid) return;
  const again = PICS?.again;
  PICS = { plan: pid, list: list || PICS?.list || [], err, loading: false };
  if (again) return loadPics(true);
  if (tab === 'pics') scheduleRender();
}
function picsHTML() {
  const pk = PICS?.plan === planId ? PICS : null;
  if (!pk?.list) loadPics();
  const list = pk?.list || [], who = new Set(list.map((p) => p.user_id)).size;
  const up = UPL?.plan === planId ? UPL : null;
  const head = `<div class="pics-head"><div class="best-tag">📸 Photo dump</div>
    <h2>${list.length ? `${list.length} pic${list.length > 1 ? 's' : ''}` : 'No pics yet'}</h2>
    <p class="muted">${list.length ? `From ${who} ${who > 1 ? 'people' : 'person'}. Only your crew can see them.` : 'Drop your pics from the day. Only your crew can see them.'}</p>
    <label class="btn big pics-add ${up ? 'busy' : ''}">${up ? `Uploading ${up.done + 1 > up.n ? up.n : up.done + 1}/${up.n}…` : '＋ Add pics'}<input type="file" accept="image/*" multiple id="picIn" hidden ${up ? 'disabled' : ''}></label></div>`;
  if (!pk?.list) return head + '<p class="pics-msg muted">Loading pics…</p>';
  if (pk.err === 'needs-db-update') return head + '<p class="pics-msg muted">Needs a quick database update first</p>';
  if (!list.length) return head + '<div class="pics-empty"><span>🖼️</span><p class="muted">Be the first. The group will thank you.</p></div>';
  return head + `<div class="pics">${list.map((p, i) => `<button class="pic" data-act="pic" data-id="${esc(p.id)}" style="--i:${Math.min(i, 12)}" aria-label="Pic ${i + 1}"><img src="${esc(p.thumb)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>`;
}
function loadImg(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => res({ img, done: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad-image')); };
    img.src = url;
  });
}
async function jpegOf(img, max, q) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  for (let qq = q; ; qq -= 0.15) {
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', qq));
    if (!b) throw new Error('bad-image');
    if (b.size < 2.8e6 || qq < 0.4) return b;
  }
}
async function uploadPics(files) {
  const pid = planId;
  files = files.slice(0, 30);
  if (!files.length || UPL) return;
  UPL = { plan: pid, n: files.length, done: 0 };
  scheduleRender();
  let good = 0, err = null;
  for (const file of files) {
    try {
      const { img, done } = await loadImg(file);
      try { const full = await jpegOf(img, 1600, 0.82), thumb = await jpegOf(img, 480, 0.72); await B.addPhoto(pid, full, thumb); good++; } finally { done(); }
    } catch (e) { console.error(e); err = e; if (e?.message === 'needs-db-update') break; }
    UPL.done++;
    if (planId === pid) scheduleRender();
  }
  UPL = null;
  ls.set('picsX_' + pid, 1);
  if (planId === pid) { await loadPics(true); scheduleRender(); }
  if (good) { toast(`${good} pic${good > 1 ? 's' : ''} added 📸${good < files.length ? ` · ${files.length - good} didn’t work` : ''}`); buzz(12); }
  else toast(err?.message === 'needs-db-update' ? 'Needs a quick database update first' : err?.message === 'bad-image' ? 'Couldn’t read that pic — try a different one' : 'Didn’t upload — try again');
}
function openPic(id) {
  const list = PICS?.list || [];
  let i = list.findIndex((p) => p.id === id);
  if (i < 0) return;
  openSheet(`<div class="pic-s"><div class="pic-view"><img id="picBig" alt="">
      <button class="pic-nav prev" data-nav="-1" aria-label="Previous">‹</button><button class="pic-nav next" data-nav="1" aria-label="Next">›</button></div>
    <div class="pic-meta"><span class="pic-who" id="picWho"></span><span class="pic-acts"><button class="chip" data-save>Save</button><button class="chip danger" data-del hidden>Delete</button></span></div></div>`, (s, close) => {
    const del = $('[data-del]', s);
    const show = () => {
      const p = list[i];
      $('#picBig', s).src = p.url;
      if (!p.blob) p.blob = fetch(p.url).then((r) => r.blob()).catch(() => null);
      $('#picWho', s).innerHTML = `${av({ user_id: p.user_id, name: memberName(p.user_id) }, 0, 'xs')}<b>${esc(p.user_id === ME.id ? 'You' : memberName(p.user_id).split(' ')[0])}</b><small class="muted">${i + 1} / ${list.length}</small>`;
      del.hidden = !(p.user_id === ME.id || isBoss());
      del.textContent = 'Delete'; delete del.dataset.sure;
      $$('[data-nav]', s).forEach((b) => { b.hidden = list.length < 2; });
    };
    const step = (d) => { i = (i + d + list.length) % list.length; show(); };
    show();
    $$('[data-nav]', s).forEach((b) => { b.onclick = () => step(+b.dataset.nav); });
    let x0 = null;
    const view = $('.pic-view', s);
    view.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    view.addEventListener('touchend', (e) => { if (x0 == null || list.length < 2) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1); });
    $('[data-save]', s).onclick = async () => { const b = await list[i].blob; if (b) saveBlob(b, `${P.plan.name.replace(/[^\w]+/g, '-')}-${i + 1}.jpg`); else toast('Didn’t download — try again'); };
    del.onclick = async () => {
      if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Tap again to delete'; return; }
      const p = list[i];
      del.disabled = true;
      try {
        await B.deletePhoto(p);
        if (PICS?.list) PICS.list = PICS.list.filter((x) => x.id !== p.id);
        close(); renderPlan(); toast('Pic deleted 🗑️'); loadPics(true);
      } catch (e) { del.disabled = false; fail(e); }
    };
  });
}

// ---------- flake board ----------
// Counts plans at least a day old (or locked/over). You're judged on plans made after you joined.
function boardRows({ plans, people }) {
  const now = Date.now(), today = londonToday();
  const settled = plans.filter((p) => p.locked || p.end_date < today || now - Date.parse(p.created_at) > 864e5);
  const rows = people.map((pp) => {
    let n = 0, yes = 0, no = 0;
    for (const p of settled) {
      const m = p.members.find((x) => x.user_id === pp.id);
      if (!m && Date.parse(p.created_at) < Date.parse(pp.joined_at) - 36e5) continue;
      n++;
      if (m?.declined) no++; else if (m?.done || p.creator === pp.id) yes++;
    }
    const ideas = plans.reduce((t, p) => t + (p.ideas || []).filter((x) => x.user_id === pp.id).length, 0);
    const made = plans.filter((p) => p.creator === pp.id).length;
    return { ...pp, n, yes, no, ghost: n - yes - no, ideas, made, score: n ? (yes + 0.35 * no) / n : -1 };
  });
  const most = (k, min) => { const top = Math.max(0, ...rows.map((r) => r[k])); return top >= min ? top : Infinity; };
  const mi = most('ideas', 3), mp = most('made', 2);
  for (const r of rows) {
    r.badge = badgeOf(r);
    r.extra = [r.ideas === mi ? '💡 Ideas' : '', r.made === mp ? '🗓️ Planner' : ''].filter(Boolean);
  }
  return rows.sort((a, b) => (b.n >= 2) - (a.n >= 2) || b.score - a.score || b.yes - a.yes || a.name.localeCompare(b.name));
}
function badgeOf(r) {
  if (r.n < 2) return ['🐣', 'New'];
  const y = r.yes / r.n, g = r.ghost / r.n, o = r.no / r.n;
  if (y >= 0.9) return ['💯', 'Always in'];
  if (g >= 0.5) return ['👻', 'Ghost'];
  if (o >= 0.4) return ['🫠', 'Flaky'];
  if (y >= 0.65) return ['🫡', 'Solid'];
  if (g >= 0.25) return ['🐢', 'Slow'];
  return ['🤷', 'Hit or miss'];
}
const medal = (i, r) => (r.n < 2 ? '·' : ['🥇', '🥈', '🥉'][i] || String(i + 1));
async function openBoard() {
  if (!CREW) return;
  let rows;
  try { rows = boardRows(await B.crewStats(CREW.id)); } catch (e) { return fail(e); }
  const crewName = CREW.name, ready = rows.some((r) => r.n >= 2);
  openSheet(`<div class="board-s"><div class="center-s"><div class="join-emo">🏆</div><h2 class="sheet-h">Flake board</h2><p class="muted small">👥 ${esc(crewName)} · who actually answers</p></div>
    <div class="bd-list">${rows.map((r, i) => `<div class="bd-row ${r.n < 2 ? 'new' : ''}" style="--i:${i}"><span class="bd-rk">${medal(i, r)}</span>${av({ user_id: r.id, name: r.name }, i, 'sm')}
      <span class="bd-m"><b>${esc(r.name)}${r.id === ME.id ? ' <small>(you)</small>' : ''}</b><small>${r.n ? `✅ ${r.yes}/${r.n} in${r.no ? ` · ❌ ${r.no}` : ''}${r.ghost ? ` · 👻 ${r.ghost}` : ''}` : 'No plans yet'}${r.extra.length ? ` · ${r.extra.join(' · ')}` : ''}</small></span>
      <span class="bd-badge"><i>${r.badge[0]}</i><small>${esc(r.badge[1])}</small></span></div>`).join('')}</div>
    ${ready ? '<button class="btn big" data-img>Share as image 📸</button>' : '<p class="muted small bd-note">Needs a couple of plans before it gets spicy 🌶️</p>'}
    <p class="muted small bd-note">✅ in · ❌ can’t make it · 👻 never answered. Plans count once they’re a day old.</p></div>`, (s, close) => {
    $('[data-img]', s)?.addEventListener('click', async () => {
      close();
      const c = await makeBoardCard(rows, crewName);
      setTimeout(() => showCanvas(c, `${crewName.replace(/[^\w]+/g, '-')}-flake-board.png`, 'Flake board'), 240);
    });
  });
}
function showCanvas(c, fname, alt) {
  openSheet(`<div class="center-s card-s"><img class="story" src="${c.toDataURL('image/png')}" alt="${esc(alt)}">
    <button class="btn big" data-save>Save image</button><p class="muted small">or press and hold the image</p></div>`, (s) => {
    $('[data-save]', s).onclick = async () => saveBlob(await new Promise((r) => c.toBlob(r, 'image/png')), fname);
  });
}
function fitText(x, t, max) {
  if (x.measureText(t).width <= max) return t;
  while (t.length > 1 && x.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}
async function makeBoardCard(rows, crewName) {
  const W = 1080, H = 1920, EMO = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  try { await Promise.all([document.fonts.load('900 100px Unbounded'), document.fonts.load('600 40px Unbounded')]); } catch {}
  const ac = ACCENTS.volt, acr = hexRgb(ac);
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W / 2, 330, 40, W / 2, 330, 820);
  g.addColorStop(0, `rgba(${acr},0.5)`); g.addColorStop(0.45, `rgba(${acr},0.1)`); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,0.04)'; x.lineWidth = 2;
  for (let i = 0; i <= W; i += 90) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let j = 0; j <= H; j += 90) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
  x.strokeStyle = `rgba(${acr},0.6)`; x.lineWidth = 4; roundRect(x, 48, 48, W - 96, H - 96, 56); x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.fillStyle = ac; x.font = '900 52px Unbounded, Arial Black, sans-serif'; x.fillText('FREE?', W / 2, 170);
  x.save(); x.shadowColor = ac; x.shadowBlur = 80; x.fillStyle = '#fff'; x.font = `400 190px ${EMO}`; x.fillText('🏆', W / 2, 400); x.restore();
  x.fillStyle = '#fff'; x.font = '900 96px Unbounded, Arial Black, sans-serif'; x.fillText('FLAKE BOARD', W / 2, 540);
  x.fillStyle = 'rgba(255,255,255,0.6)'; x.font = '600 38px Unbounded, Arial, sans-serif'; x.fillText(fitText(x, crewName, W - 240), W / 2, 605);
  const list = rows.slice(0, 10), top = 670, room = H - 200 - top;
  const rh = Math.min(122, Math.floor(room / Math.max(1, list.length)));
  list.forEach((r, i) => {
    const y = top + i * rh, h = rh - 14, mid = y + h / 2;
    x.fillStyle = i < 3 && r.n >= 2 ? `rgba(${acr},0.12)` : 'rgba(255,255,255,0.05)'; roundRect(x, 100, y, W - 200, h, 28); x.fill();
    const rk = medal(i, r);
    x.textAlign = 'center'; x.fillStyle = '#fff';
    x.font = /\d|·/.test(rk) ? '900 40px Unbounded, Arial Black, sans-serif' : `400 54px ${EMO}`; x.fillText(rk, 160, mid + 16);
    const R = Math.min(38, h / 2 - 6);
    x.beginPath(); x.arc(250, mid, R, 0, Math.PI * 2); x.fillStyle = `hsl(${hue(r.id)} 75% 62%)`; x.fill();
    x.fillStyle = '#000'; x.font = `800 ${Math.round(R * 0.75)}px Unbounded, Arial Black, sans-serif`; x.fillText(initials(r.name), 250, mid + R * 0.27);
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = '800 40px Unbounded, Arial Black, sans-serif';
    x.fillText(fitText(x, r.name.split(' ')[0], 330), 310, mid - 2);
    x.fillStyle = 'rgba(255,255,255,0.55)'; x.font = '600 26px Unbounded, Arial, sans-serif';
    x.fillText(r.n ? `${r.yes}/${r.n} in${r.ghost ? ` · ${r.ghost} ghosted` : ''}` : 'new', 310, mid + 36);
    x.textAlign = 'right'; x.fillStyle = ac; x.font = '800 30px Unbounded, Arial Black, sans-serif';
    x.fillText(r.badge[1].toUpperCase(), W - 210, mid + 11);
    x.textAlign = 'center'; x.font = `400 60px ${EMO}`; x.fillStyle = '#fff'; x.fillText(r.badge[0], W - 155, mid + 21);
  });
  x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,0.35)'; x.font = '600 28px Unbounded, Arial, sans-serif';
  x.fillText('built with Claude ✦', W / 2, H - 96);
  return c;
}

// Nudge everyone who hasn't answered: one tap sends the pings, a toast says how it went. No sheet.
const nameList = (arr) => names(arr.map((n) => ({ name: n })));
async function doNudge(btn, who = null) {
  const w = waitingOn().filter((m) => !who || m.user_id === who);
  if (!w.length || btn.disabled) return;
  const face = btn.querySelector('.sq-av') ? btn.querySelector('small') : null;
  const label = face || btn, orig = label.textContent;
  btn.disabled = true; label.textContent = face ? 'nudging…' : 'Nudging…';
  let r = null;
  try { r = await B.nudge(planId, who); } catch (e) { console.error(e); }
  if (!r) { btn.disabled = false; label.textContent = orig; toast('Couldn’t nudge — try again'); return; }
  const first = (n) => String(n).trim().split(/\s+/)[0].toLowerCase();
  const hit = new Set([...r.pushed, ...r.recent].map(first));
  w.forEach((m) => { if (!m.ghost && hit.has(first(m.name))) nudged.set(planId + '|' + m.user_id, Date.now()); });
  const bits = [];
  if (r.pushed.length) bits.push(`🔔 Nudged ${nameList(r.pushed)}`);
  if (r.nopush.length) bits.push(`🔕 ${nameList(r.nopush)} ${r.nopush.length === 1 ? 'hasn’t' : 'haven’t'} got alerts on${who ? ' — message them' : ''}`);
  if (r.recent.length) bits.push(`⏳ ${nameList(r.recent)} already nudged`);
  const ok = r.pushed.length > 0;
  label.textContent = ok ? (face ? 'sent ✓' : 'Nudged ✓') : orig;
  btn.disabled = ok && !face;
  if (ok) buzz(12);
  toast(bits.join(' · ') || 'Nudged ✓', bits.length > 1 || r.nopush.length ? 4000 : 2600);
}
function openAddSlot() {
  const today = londonToday();
  const ds = days().filter((d) => d >= today);
  openSheet(`<form class="form" id="slotForm"><h2 class="sheet-h">Suggest a time ⏰</h2>
    <div class="dates"><label>Day<input class="in" type="date" name="d" value="${ds[0] || today}" min="${today}"></label>
    <label>Time<input class="in" type="time" name="t" value="19:30" step="900"></label></div>
    <button class="btn big">Add to the grid</button></form>`, (s, close) => {
    $('#slotForm', s).onsubmit = async (e) => {
      e.preventDefault();
      const d = e.target.d.value, t = e.target.t.value;
      if (!d || !t) return;
      const key = `c|${d}|${t.slice(0, 5)}`;
      try {
        await B.addSlot(planId, key);
        mySlots[key] = 1; close(); await saveSlots(false); await reload(); renderPlan(); toast('Time added ✅');
      } catch (er) { fail(er); }
    };
  });
}
addEventListener('pagehide', () => { if (dirty && planId) saveSlots(false); });

// New version out? Reload when the app comes back on screen (not mid-edit).
const BUILD = document.documentElement.dataset.v || '';
let lastCheck = 0;
async function checkUpdate() {
  if (!BUILD || BUILD === 'dev' || Date.now() - lastCheck < 20000) return;
  lastCheck = Date.now();
  try {
    const { v } = await (await fetch('/api/v', { cache: 'no-store' })).json();
    if (!v || v === BUILD || sessionStorage.getItem('freeV') === v) return;
    if (dirty || painting || document.querySelector('.sheet-wrap')) return;
    sessionStorage.setItem('freeV', v); location.reload();
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
addEventListener('pageshow', (e) => { if (e.persisted) checkUpdate(); });
setTimeout(checkUpdate, 1500);
