// Data layer. Real backend = Supabase (accounts + shared live data).
// Add ?demo to any URL to use a local, single-device demo store instead (for trying the UI only).

const SUPABASE_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';

export const genId = (n = 8) => {
  const a = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(r, (x) => a[x % a.length]).join('');
};

// Everyone in the plan's crew is in the plan. A members row only records what they've done
// (times, note, done, declined); people without one show as "waiting". People who left the crew drop out.
function everyone(planId, profiles, members) {
  const byId = new Map(members.map((m) => [m.user_id, m]));
  return profiles.map((pr) => ({ plan_id: planId, user_id: pr.id, note: '', done: false, declined: false, slots: {}, ...(byId.get(pr.id) || {}), name: pr.name || 'Someone' }));
}
const codeFrom = (s) => (String(s || '').match(/\/c\/([A-Za-z0-9]{4,16})/)?.[1] || String(s || '')).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 16);
function summarize(p, members, people, meId) {
  const byId = new Map(members.map((m) => [m.user_id, m]));
  const mine = byId.get(meId);
  const yes = members.filter((m) => m.done && !m.declined).length;
  const no = members.filter((m) => m.declined).length;
  const first = (n) => (n || 'Someone').trim().split(/\s+/)[0];
  const answered = (id) => byId.get(id)?.done || byId.get(id)?.declined;
  const waitNames = people.filter((pr) => pr.id !== meId && !answered(pr.id)).map((pr) => first(pr.name));
  const outNames = people.filter((pr) => byId.get(pr.id)?.declined).map((pr) => first(pr.name));
  return { ...p, yes, no, waiting: Math.max(0, people.length - yes - no), waitNames, outNames, my: mine?.declined ? 'out' : mine?.done ? 'in' : 'waiting' };
}

export const isDemo = () => new URLSearchParams(location.search).has('demo');

export function configured(cfg) {
  return !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/YOUR_/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));
}

export async function createBackend(cfg) {
  if (isDemo()) return demoBackend();
  if (!configured(cfg)) return null;
  return supabaseBackend(cfg);
}

async function supabaseBackend(cfg) {
  const { createClient } = await import(SUPABASE_ESM);
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  let cur = null;
  const profile = async (u) => {
    if (!u) return null;
    const { data } = await sb.from('profiles').select('name').eq('id', u.id).maybeSingle();
    return { id: u.id, name: data?.name || u.user_metadata?.name || 'You', email: u.email || '' };
  };
  cur = await profile((await sb.auth.getSession()).data.session?.user);

  const need = () => { if (!cur) throw new Error('Not signed in'); };
  const crewPeople = async (crewId) => ok(await sb.from('crew_members').select('user_id, role, joined_at, profile:profiles(name)').eq('crew_id', crewId).order('joined_at'))
    .map((m) => ({ id: m.user_id, name: m.profile?.name || 'Someone', role: m.role, joined_at: m.joined_at }));
  const rpc = async (fn, args) => {
    const r = await sb.rpc(fn, args);
    if (r.error) throw (r.error.code === 'PGRST202' ? new Error('needs-db-update') : r.error);
    return r.data;
  };

  return {
    demo: false,
    me: () => cur,
    async signUp(name, email, password) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name } } });
      if (error) throw error;
      if (!data.session) return { confirm: true };
      cur = { id: data.user.id, name, email: data.user.email || email };
      return cur;
    },
    async signIn(email, password) {
      const data = ok(await sb.auth.signInWithPassword({ email, password }));
      cur = await profile(data.user);
      return cur;
    },
    async signOut() { await sb.auth.signOut(); cur = null; },
    async deleteMe() {
      need();
      const r = await sb.rpc('delete_me');
      if (r.error) throw (r.error.code === 'PGRST202' || /delete_me/.test(r.error.message || '') ? new Error('needs-db-update') : r.error);
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});
      cur = null;
    },
    async rename(name) {
      need(); ok(await sb.from('profiles').update({ name }).eq('id', cur.id)); cur = { ...cur, name };
    },
    async allPlans(crewId) {
      need();
      const [rows, people] = await Promise.all([
        sb.from('plans').select('*, members(user_id, done, declined)').eq('crew_id', crewId).order('created_at', { ascending: false }).limit(100).then(ok),
        crewPeople(crewId),
      ]);
      return rows.map(({ members, ...p }) => summarize(p, members, people, cur.id));
    },
    async people(crewId) { need(); return crewPeople(crewId); },
    // ---- crews ----
    async myCrews() {
      need();
      const r = await sb.from('crew_members').select('role, crew:crews(id, name, code, created_by, created_at)').eq('user_id', cur.id);
      if (r.error) throw (/crew/.test(r.error.message || '') ? new Error('needs-db-update') : r.error);
      return r.data.filter((x) => x.crew).map(({ role, crew }) => ({ ...crew, role })).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async createCrew(name) { need(); return rpc('create_crew', { crew_name: name }); },
    async joinCrew(code) { need(); return rpc('join_crew', { invite: codeFrom(code) }); },
    async joinPlanCrew(planId) { need(); return rpc('join_plan_crew', { plan: planId }); },
    async crewPreview(code) { const r = await rpc('crew_preview', { invite: codeFrom(code) }); return r?.[0] ? { code: codeFrom(code), name: r[0].crew_name, people: r[0].people } : null; },
    async renameCrew(id, name) { need(); ok(await sb.from('crews').update({ name }).eq('id', id)); },
    async setRole(crewId, userId, role) {
      need();
      const rows = ok(await sb.from('crew_members').update({ role }).eq('crew_id', crewId).eq('user_id', userId).select('user_id'));
      if (!rows.length) throw new Error('not-allowed');
    },
    async removeFromCrew(crewId, userId) {
      need();
      const rows = ok(await sb.from('crew_members').delete().eq('crew_id', crewId).eq('user_id', userId).select('user_id'));
      if (!rows.length) throw new Error('not-allowed');
    },
    async leaveCrew(crewId) { need(); ok(await sb.from('crew_members').delete().eq('crew_id', crewId).eq('user_id', cur.id)); },
    async resetCode(crewId) { need(); return rpc('reset_crew_code', { c: crewId }); },
    async deleteCrew(crewId) {
      need();
      const rows = ok(await sb.from('crews').delete().eq('id', crewId).select('id'));
      if (!rows.length) throw new Error('not-allowed');
    },
    // ---- nudge alerts ----
    async savePush(sub) { need(); await rpc('save_push', { ep: sub.endpoint, k256: sub.keys.p256dh, kauth: sub.keys.auth }); },
    async dropPush(ep) { await sb.rpc('drop_push', { ep }); },
    async nudge(planId) {
      need();
      const token = (await sb.auth.getSession()).data.session?.access_token;
      const r = await fetch('/api/nudge', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ plan: planId }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'nudge-failed');
      return j;
    },
    async avatars() {
      const r = await sb.from('profiles').select('id, avatar').not('avatar', 'is', null);
      if (r.error) { if (/avatar/.test(r.error.message || '')) return []; throw r.error; } // before the database update
      return r.data;
    },
    async setAvatar(avatar) {
      need();
      const r = await sb.from('profiles').update({ avatar }).eq('id', cur.id);
      if (r.error) throw (/avatar/.test(r.error.message || '') ? new Error('needs-db-update') : r.error);
    },
    watchPlans(cb) {
      const ch = sb.channel('home-' + Math.random().toString(36).slice(2));
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'plans' }, cb);
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, cb);
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'crew_members' }, cb);
      ch.subscribe();
      return () => sb.removeChannel(ch);
    },
    async myPlans() {
      need();
      const rows = ok(await sb.from('members').select('plan:plans(*)').eq('user_id', cur.id));
      return rows.map((r) => r.plan).filter(Boolean).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async planMeta(id) { const r = await rpc('plan_preview', { plan: id }); return r?.[0] || null; },
    async load(id) {
      const plan = ok(await sb.from('plans').select('*').eq('id', id).maybeSingle());
      if (!plan) return null; // not there, or not in your crews
      const q = (t, sel = '*') => sb.from(t).select(sel).eq('plan_id', id);
      const [[members, slots, ideas, votes, comments, reactions, crew], people] = await Promise.all([
        Promise.all([q('members'), q('custom_slots'), q('ideas'), q('votes'), q('comments'), q('reactions'),
          sb.from('crews').select('id, name, created_by').eq('id', plan.crew_id).maybeSingle()]).then((rs) => rs.map(ok)),
        crewPeople(plan.crew_id),
      ]);
      return {
        plan, slots, ideas, votes, comments, reactions,
        crew: { ...crew, role: people.find((p) => p.id === cur.id)?.role || null },
        members: everyone(id, people, members),
      };
    },
    watch(id, cb) {
      const ch = sb.channel(`plan-${id}`);
      for (const t of ['members', 'custom_slots', 'ideas', 'votes', 'comments', 'reactions']) {
        ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `plan_id=eq.${id}` }, cb);
      }
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'plans', filter: `id=eq.${id}` }, cb);
      ch.subscribe();
      return () => sb.removeChannel(ch);
    },
    async createPlan(p) {
      need();
      const id = genId();
      ok(await sb.from('plans').insert({ ...p, id, creator: cur.id, creator_name: cur.name }));
      ok(await sb.from('members').insert({ plan_id: id, user_id: cur.id }));
      return id;
    },
    async join(id) {
      need();
      ok(await sb.from('members').upsert({ plan_id: id, user_id: cur.id }, { onConflict: 'plan_id,user_id', ignoreDuplicates: true }));
    },
    async saveMe(id, patch) {
      need();
      const r = await sb.from('members').upsert({ plan_id: id, user_id: cur.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'plan_id,user_id' });
      if (r.error && 'declined' in patch && /declined/.test(r.error.message || '')) throw new Error('needs-db-update');
      ok(r);
    },
    async updatePlan(id, patch) { need(); ok(await sb.from('plans').update(patch).eq('id', id)); },
    async addSlot(id, key) {
      need();
      ok(await sb.from('custom_slots').upsert({ plan_id: id, key, user_id: cur.id }, { onConflict: 'plan_id,key', ignoreDuplicates: true }));
    },
    async deleteSlot(id, key) { ok(await sb.from('custom_slots').delete().eq('plan_id', id).eq('key', key)); },
    async saveIdea(id, idea) {
      need();
      const { id: ideaId, ...body } = idea;
      if (ideaId) ok(await sb.from('ideas').update({ ...body, updated_at: new Date().toISOString() }).eq('id', ideaId));
      else ok(await sb.from('ideas').insert({ ...body, plan_id: id, user_id: cur.id }));
    },
    async deleteIdea(ideaId) { ok(await sb.from('ideas').delete().eq('id', ideaId)); },
    async deletePlan(id) {
      need();
      const rows = ok(await sb.from('plans').delete().eq('id', id).select('id'));
      if (!rows?.length) throw new Error('Only the plan’s maker or a crew admin can delete it');
    },
    async leavePlan(id) { need(); ok(await sb.from('members').delete().eq('plan_id', id).eq('user_id', cur.id)); },
    async vote(planId, ideaId, value) {
      need();
      if (value == null) ok(await sb.from('votes').delete().eq('idea_id', ideaId).eq('user_id', cur.id));
      else ok(await sb.from('votes').upsert({ plan_id: planId, idea_id: ideaId, user_id: cur.id, value }, { onConflict: 'idea_id,user_id' }));
    },
    async comment(planId, ideaId, body) {
      need(); ok(await sb.from('comments').insert({ plan_id: planId, idea_id: ideaId, user_id: cur.id, body }));
    },
    async deleteComment(cid) { ok(await sb.from('comments').delete().eq('id', cid)); },
    async react(planId, commentId, emoji, on) {
      need();
      if (on) ok(await sb.from('reactions').upsert({ plan_id: planId, comment_id: commentId, user_id: cur.id, emoji }, { onConflict: 'comment_id,user_id,emoji', ignoreDuplicates: true }));
      else ok(await sb.from('reactions').delete().eq('comment_id', commentId).eq('user_id', cur.id).eq('emoji', emoji));
    },
  };
}

// ---- Demo store (this device only; for previewing the UI) ----------------------------
function demoBackend() {
  const K = 'free_demo_v1', KM = 'free_demo_me';
  const blank = () => ({ users: [], profiles: {}, plans: [], members: [], custom_slots: [], ideas: [], votes: [], comments: [], reactions: [], crews: [], crew_members: [], nudges: [] });
  const read = () => { try { return { ...blank(), ...JSON.parse(localStorage.getItem(K) || '{}') }; } catch { return blank(); } };
  let db = read();
  const subs = new Set();
  const fire = () => subs.forEach((f) => setTimeout(f, 30));
  let bc = null;
  try { bc = new BroadcastChannel('free_demo'); bc.onmessage = () => { db = read(); fire(); }; } catch {}
  const save = () => { localStorage.setItem(K, JSON.stringify(db)); bc?.postMessage(1); fire(); };
  const now = () => new Date().toISOString();
  const uid = () => crypto.randomUUID();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const meId = localStorage.getItem(KM);
  let cur = meId && db.profiles[meId] ? { id: meId, name: db.profiles[meId] } : null;
  const need = () => { if (!cur) throw new Error('Not signed in'); };
  const mem = (id) => db.members.find((m) => m.plan_id === id && m.user_id === cur.id);
  const inCrew = (c, u = cur?.id) => db.crew_members.some((m) => m.crew_id === c && m.user_id === u);
  const isAdmin = (c, u = cur?.id) => db.crew_members.some((m) => m.crew_id === c && m.user_id === u && m.role === 'admin');
  const crewOf = (planId) => db.plans.find((p) => p.id === planId)?.crew_id;
  const crewPeople = (c) => db.crew_members.filter((m) => m.crew_id === c).sort((a, b) => a.joined_at.localeCompare(b.joined_at))
    .map((m) => ({ id: m.user_id, name: db.profiles[m.user_id] || 'Someone', role: m.role, joined_at: m.joined_at }));
  const newCode = () => genId(8).toUpperCase();
  const addToCrew = (c, u, role = 'member') => { if (!inCrew(c, u)) db.crew_members.push({ crew_id: c, user_id: u, role, joined_at: now() }); };
  const dropCrew = (c) => {
    const gone = new Set(db.plans.filter((p) => p.crew_id === c).map((p) => p.id));
    db.plans = db.plans.filter((p) => !gone.has(p.id));
    for (const t of ['members', 'custom_slots', 'ideas', 'votes', 'comments', 'reactions', 'nudges']) db[t] = db[t].filter((r) => !gone.has(r.plan_id));
    db.crews = db.crews.filter((x) => x.id !== c); db.crew_members = db.crew_members.filter((m) => m.crew_id !== c);
  };
  // Same as the database: empty crews go; a crew left without an admin gets its longest-standing member.
  const leave = (c, u) => {
    db.crew_members = db.crew_members.filter((m) => !(m.crew_id === c && m.user_id === u));
    const left = db.crew_members.filter((m) => m.crew_id === c).sort((a, b) => a.joined_at.localeCompare(b.joined_at));
    if (!left.length) return dropCrew(c);
    if (!left.some((m) => m.role === 'admin')) left[0].role = 'admin';
    const crew = db.crews.find((x) => x.id === c);
    if (crew && (!crew.created_by || crew.created_by === u)) crew.created_by = left.find((m) => m.role === 'admin').user_id;
  };

  return {
    demo: true,
    me: () => cur,
    async signUp(name, email, password) {
      email = email.toLowerCase();
      if (db.users.find((u) => u.email === email)) throw new Error('User already registered');
      const id = uid();
      db.users.push({ id, email, password }); db.profiles[id] = name;
      localStorage.setItem(KM, id); cur = { id, name }; save(); return cur;
    },
    async signIn(email, password) {
      const u = db.users.find((x) => x.email === email.toLowerCase() && x.password === password);
      if (!u) throw new Error('Invalid login credentials');
      localStorage.setItem(KM, u.id); cur = { id: u.id, name: db.profiles[u.id] }; return cur;
    },
    async signOut() { localStorage.removeItem(KM); cur = null; },
    async deleteMe() {
      need(); const id = cur.id;
      for (const m of db.crew_members.filter((x) => x.user_id === id)) leave(m.crew_id, id);
      const gone = new Set(db.plans.filter((p) => p.creator === id).map((p) => p.id));
      db.plans = db.plans.filter((p) => !gone.has(p.id));
      for (const t of ['members', 'custom_slots', 'ideas', 'votes', 'comments', 'reactions']) db[t] = db[t].filter((r) => !gone.has(r.plan_id) && r.user_id !== id);
      const ideas = new Set(db.ideas.map((i) => i.id));
      db.votes = db.votes.filter((v) => ideas.has(v.idea_id));
      db.comments = db.comments.filter((c) => ideas.has(c.idea_id));
      const coms = new Set(db.comments.map((c) => c.id));
      db.reactions = db.reactions.filter((r) => coms.has(r.comment_id));
      db.users = db.users.filter((u) => u.id !== id); delete db.profiles[id]; if (db.avatars) delete db.avatars[id];
      localStorage.removeItem(KM); cur = null; save();
    },
    async rename(name) { need(); db.profiles[cur.id] = name; cur = { ...cur, name }; save(); },
    async allPlans(crewId) {
      need();
      if (!inCrew(crewId)) return [];
      const people = crewPeople(crewId);
      return clone(db.plans.filter((p) => p.crew_id === crewId).sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((p) => summarize(p, db.members.filter((m) => m.plan_id === p.id), people, cur.id)));
    },
    watchPlans(cb) { subs.add(cb); return () => subs.delete(cb); },
    async people(crewId) { need(); return inCrew(crewId) ? crewPeople(crewId) : []; },
    async myCrews() {
      need();
      return clone(db.crew_members.filter((m) => m.user_id === cur.id).map((m) => ({ ...db.crews.find((c) => c.id === m.crew_id), role: m.role }))
        .filter((c) => c.id).sort((a, b) => a.created_at.localeCompare(b.created_at)));
    },
    async createCrew(name) {
      need();
      const c = { id: genId(10), name: name.trim().slice(0, 40), code: newCode(), created_by: cur.id, created_at: now() };
      db.crews.push(c); addToCrew(c.id, cur.id, 'admin'); save(); return c.id;
    },
    async joinCrew(code) {
      need();
      const c = db.crews.find((x) => x.code === codeFrom(code));
      if (!c) throw new Error('bad-code');
      addToCrew(c.id, cur.id); save(); return c.id;
    },
    async joinPlanCrew(planId) {
      need();
      const c = crewOf(planId);
      if (!c) throw new Error('no-plan');
      addToCrew(c, cur.id); save(); return c;
    },
    async crewPreview(code) {
      const c = db.crews.find((x) => x.code === codeFrom(code));
      return c ? { code: c.code, name: c.name, people: crewPeople(c.id).length } : null;
    },
    async renameCrew(id, name) { need(); if (!inCrew(id)) throw new Error('not-allowed'); db.crews.find((c) => c.id === id).name = name.slice(0, 40); save(); },
    async setRole(crewId, userId, role) {
      need();
      const c = db.crews.find((x) => x.id === crewId);
      if (!isAdmin(crewId) || c.created_by === userId) throw new Error('not-allowed');
      db.crew_members.find((m) => m.crew_id === crewId && m.user_id === userId).role = role; save();
    },
    async removeFromCrew(crewId, userId) {
      need();
      const c = db.crews.find((x) => x.id === crewId);
      if (userId !== cur.id && (!isAdmin(crewId) || c.created_by === userId)) throw new Error('not-allowed');
      leave(crewId, userId); save();
    },
    async leaveCrew(crewId) { need(); leave(crewId, cur.id); save(); },
    async resetCode(crewId) { need(); if (!isAdmin(crewId)) throw new Error('admins only'); const c = db.crews.find((x) => x.id === crewId); c.code = newCode(); save(); return c.code; },
    async deleteCrew(crewId) { need(); if (!isAdmin(crewId)) throw new Error('not-allowed'); dropCrew(crewId); save(); },
    async savePush() {},
    async dropPush() {},
    async nudge(planId) {
      need();
      const plan = db.plans.find((p) => p.id === planId);
      if (!plan || !inCrew(plan.crew_id)) throw new Error('not-in-crew');
      const answered = (u) => db.members.some((m) => m.plan_id === planId && m.user_id === u && (m.done || m.declined));
      const waiting = crewPeople(plan.crew_id).filter((p) => p.id !== cur.id && !answered(p.id));
      const recent = (u) => db.nudges.some((n) => n.plan_id === planId && n.to_user === u && Date.now() - n.at < 3 * 3600e3);
      const fresh = waiting.filter((p) => !recent(p.id));
      for (const p of fresh) db.nudges.push({ plan_id: planId, from_user: cur.id, to_user: p.id, at: Date.now() });
      save();
      return { pushed: [], nopush: fresh.map((p) => p.name), recent: waiting.filter((p) => !fresh.includes(p)).map((p) => p.name) };
    },
    async avatars() { return Object.entries(db.avatars || {}).map(([id, avatar]) => ({ id, avatar })); },
    async setAvatar(avatar) { need(); db.avatars = { ...(db.avatars || {}) }; if (avatar) db.avatars[cur.id] = avatar; else delete db.avatars[cur.id]; save(); },
    async myPlans() {
      need();
      const ids = new Set(db.members.filter((m) => m.user_id === cur.id).map((m) => m.plan_id));
      return clone(db.plans.filter((p) => ids.has(p.id)).sort((a, b) => b.created_at.localeCompare(a.created_at)));
    },
    async planMeta(id) {
      const p = db.plans.find((x) => x.id === id);
      return p ? clone({ ...p, crew_name: db.crews.find((c) => c.id === p.crew_id)?.name || '' }) : null;
    },
    async load(id) {
      const plan = db.plans.find((p) => p.id === id);
      if (!plan || !inCrew(plan.crew_id)) return null;
      const f = (t) => clone(db[t].filter((r) => r.plan_id === id));
      const crew = db.crews.find((c) => c.id === plan.crew_id);
      return {
        plan: clone(plan), slots: f('custom_slots'), ideas: f('ideas'), votes: f('votes'),
        comments: f('comments'), reactions: f('reactions'),
        crew: { id: crew.id, name: crew.name, created_by: crew.created_by, role: isAdmin(crew.id) ? 'admin' : 'member' },
        members: everyone(id, crewPeople(plan.crew_id), f('members')),
      };
    },
    watch(id, cb) { subs.add(cb); return () => subs.delete(cb); },
    async createPlan(p) {
      need();
      if (!inCrew(p.crew_id)) throw new Error('not-in-crew');
      const plan = { ...p, id: genId(), creator: cur.id, creator_name: cur.name, must_come: [], expected: [], locked: null, created_at: now() };
      db.plans.push(plan);
      db.members.push({ plan_id: plan.id, user_id: cur.id, note: '', done: false, slots: {}, updated_at: now() });
      save(); return plan.id;
    },
    async join(id) {
      need();
      if (!mem(id)) { db.members.push({ plan_id: id, user_id: cur.id, note: '', done: false, slots: {}, updated_at: now() }); save(); }
    },
    async saveMe(id, patch) {
      need();
      let m = mem(id);
      if (!m) { m = { plan_id: id, user_id: cur.id, note: '', done: false, slots: {} }; db.members.push(m); }
      Object.assign(m, clone(patch), { updated_at: now() }); save();
    },
    async updatePlan(id, patch) {
      need();
      const p = db.plans.find((x) => x.id === id);
      if (p.creator !== cur.id && !isAdmin(p.crew_id)) throw new Error('Only the creator can do that');
      Object.assign(p, clone(patch)); save();
    },
    async addSlot(id, key) {
      need();
      if (!db.custom_slots.find((s) => s.plan_id === id && s.key === key)) db.custom_slots.push({ plan_id: id, key, user_id: cur.id, created_at: now() });
      save();
    },
    async deleteSlot(id, key) { db.custom_slots = db.custom_slots.filter((s) => !(s.plan_id === id && s.key === key)); save(); },
    async deletePlan(id) {
      need();
      const p = db.plans.find((x) => x.id === id);
      if (!p || (p.creator !== cur.id && !isAdmin(p.crew_id))) throw new Error('Only the plan’s maker or a crew admin can delete it');
      db.plans = db.plans.filter((x) => x.id !== id);
      for (const t of ['members', 'custom_slots', 'ideas', 'votes', 'comments', 'reactions']) db[t] = db[t].filter((r) => r.plan_id !== id);
      save();
    },
    async leavePlan(id) { need(); db.members = db.members.filter((m) => !(m.plan_id === id && m.user_id === cur.id)); save(); },
    async saveIdea(id, idea) {
      need();
      if (idea.id) Object.assign(db.ideas.find((i) => i.id === idea.id), idea, { updated_at: now() });
      else db.ideas.push({ ...idea, id: uid(), plan_id: id, user_id: cur.id, created_at: now(), updated_at: now() });
      save();
    },
    async deleteIdea(ideaId) {
      db.ideas = db.ideas.filter((i) => i.id !== ideaId);
      db.votes = db.votes.filter((v) => v.idea_id !== ideaId);
      db.comments = db.comments.filter((c) => c.idea_id !== ideaId);
      save();
    },
    async vote(planId, ideaId, value) {
      need();
      db.votes = db.votes.filter((v) => !(v.idea_id === ideaId && v.user_id === cur.id));
      if (value != null) db.votes.push({ plan_id: planId, idea_id: ideaId, user_id: cur.id, value });
      save();
    },
    async comment(planId, ideaId, body) {
      need(); db.comments.push({ id: uid(), plan_id: planId, idea_id: ideaId, user_id: cur.id, body, created_at: now() }); save();
    },
    async deleteComment(cid) { db.comments = db.comments.filter((c) => c.id !== cid); save(); },
    async react(planId, commentId, emoji, on) {
      need();
      db.reactions = db.reactions.filter((r) => !(r.comment_id === commentId && r.user_id === cur.id && r.emoji === emoji));
      if (on) db.reactions.push({ plan_id: planId, comment_id: commentId, user_id: cur.id, emoji });
      save();
    },
  };
}
