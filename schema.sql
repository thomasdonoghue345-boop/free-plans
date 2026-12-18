-- FREE? database schema. Paste into Supabase → SQL Editor → Run. Safe to run more than once.

create extension if not exists pgcrypto;

-- Profiles (one per account) -------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);
alter table public.profiles add column if not exists avatar text check (avatar is null or char_length(avatar) < 150000);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), 'Mate'), 30))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Plans ----------------------------------------------------------------------
create table if not exists public.plans (
  id text primary key check (id ~ '^[A-Za-z0-9]{6,16}$'),
  creator uuid not null references public.profiles(id) on delete cascade,
  creator_name text not null default '',
  name text not null check (char_length(name) between 1 and 60),
  emoji text not null default '🎉',
  accent text not null default 'volt',
  start_date date not null,
  end_date date not null,
  slot_style text not null default 'parts' check (slot_style in ('parts','hourly')),
  must_come uuid[] not null default '{}',
  expected text[] not null default '{}',
  locked jsonb,
  created_at timestamptz not null default now()
);

-- Members: one row per person per plan, holds their availability + note -------
create table if not exists public.members (
  plan_id text not null references public.plans on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 60),
  done boolean not null default false,
  declined boolean not null default false,
  slots jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (plan_id, user_id)
);
alter table public.members add column if not exists declined boolean not null default false;

-- Extra suggested times -------------------------------------------------------
create table if not exists public.custom_slots (
  plan_id text not null references public.plans on delete cascade,
  key text not null check (key ~ '^c\|\d{4}-\d{2}-\d{2}\|\d{2}:\d{2}$'),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (plan_id, key)
);

-- Ideas, votes, comments, reactions ------------------------------------------
create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references public.plans on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  emoji text not null default '',
  place text not null default '' check (char_length(place) <= 200),
  cost smallint not null default 0 check (cost between 0 and 3),
  slot_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.votes (
  plan_id text not null references public.plans on delete cascade,
  idea_id uuid not null references public.ideas on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  value smallint not null check (value in (-1, 1, 2)),
  primary key (idea_id, user_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references public.plans on delete cascade,
  idea_id uuid not null references public.ideas on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 140),
  created_at timestamptz not null default now()
);

create table if not exists public.reactions (
  plan_id text not null references public.plans on delete cascade,
  comment_id uuid not null references public.comments on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) <= 8),
  primary key (comment_id, user_id, emoji)
);

create index if not exists members_user on public.members (user_id);
create index if not exists ideas_plan on public.ideas (plan_id);
create index if not exists votes_plan on public.votes (plan_id);
create index if not exists comments_plan on public.comments (plan_id);
create index if not exists reactions_plan on public.reactions (plan_id);

-- Row level security ---------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.members enable row level security;
alter table public.custom_slots enable row level security;
alter table public.ideas enable row level security;
alter table public.votes enable row level security;
alter table public.comments enable row level security;
alter table public.reactions enable row level security;

-- Profiles: signed-in people see names; you edit your own.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Plans: anyone with the link can read the name (for previews); creator edits.
drop policy if exists "plans read" on public.plans;
create policy "plans read" on public.plans for select to anon, authenticated using (true);
drop policy if exists "plans insert" on public.plans;
create policy "plans insert" on public.plans for insert to authenticated with check (creator = auth.uid());
drop policy if exists "plans update" on public.plans;
create policy "plans update" on public.plans for update to authenticated using (creator = auth.uid()) with check (creator = auth.uid());
drop policy if exists "plans delete" on public.plans;
create policy "plans delete" on public.plans for delete to authenticated using (creator = auth.uid());

-- Everything else: signed-in people read; each person writes their own rows.
do $$
declare t text;
begin
  foreach t in array array['members','custom_slots','ideas','votes','comments','reactions'] loop
    execute format('drop policy if exists "%1$s read" on public.%1$I; drop policy if exists "%1$s insert" on public.%1$I; drop policy if exists "%1$s update" on public.%1$I; drop policy if exists "%1$s delete" on public.%1$I', t);
    execute format('create policy "%1$s read" on public.%1$I for select to authenticated using (true)', t);
    execute format('create policy "%1$s insert" on public.%1$I for insert to authenticated with check (user_id = auth.uid())', t);
    execute format('create policy "%1$s update" on public.%1$I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('create policy "%1$s delete" on public.%1$I for delete to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

-- The plan's creator can also remove ideas and suggested times (moderation).
drop policy if exists "ideas delete by creator" on public.ideas;
create policy "ideas delete by creator" on public.ideas for delete to authenticated
  using (exists (select 1 from public.plans p where p.id = plan_id and p.creator = auth.uid()));
drop policy if exists "slots delete by creator" on public.custom_slots;
create policy "slots delete by creator" on public.custom_slots for delete to authenticated
  using (exists (select 1 from public.plans p where p.id = plan_id and p.creator = auth.uid()));

-- Live updates ---------------------------------------------------------------
alter table public.plans replica identity full;
alter table public.members replica identity full;
alter table public.custom_slots replica identity full;
alter table public.ideas replica identity full;
alter table public.votes replica identity full;
alter table public.comments replica identity full;
alter table public.reactions replica identity full;

do $$
declare t text;
begin
  foreach t in array array['plans','members','custom_slots','ideas','votes','comments','reactions'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Delete your own account. Everything of yours goes with it via the cascades.
create or replace function public.delete_me() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;

-- Crews: private groups. You only see the plans and people of crews you're in. ----------
create table if not exists public.crews (
  id text primary key default substr(md5(gen_random_uuid()::text), 1, 10),
  name text not null check (char_length(name) between 1 and 40),
  code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.crew_members (
  crew_id text not null references public.crews on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (crew_id, user_id)
);
create index if not exists crew_members_user on public.crew_members (user_id);
alter table public.plans add column if not exists crew_id text references public.crews on delete cascade;
create index if not exists plans_crew on public.plans (crew_id);

-- Who's who (used by the rules below). They only answer about the signed-in person.
create or replace function public.in_crew(c text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members where crew_id = c and user_id = auth.uid());
$$;
create or replace function public.crew_admin(c text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members where crew_id = c and user_id = auth.uid() and role = 'admin');
$$;
create or replace function public.crew_owner(c text) returns uuid
language sql stable security definer set search_path = '' as $$
  select created_by from public.crews where id = c;
$$;
create or replace function public.in_plan(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plans pl join public.crew_members cm on cm.crew_id = pl.crew_id
                 where pl.id = p and cm.user_id = auth.uid());
$$;
-- The plan's maker or an admin of its crew.
create or replace function public.plan_boss(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plans pl where pl.id = p and (pl.creator = auth.uid() or public.crew_admin(pl.crew_id)));
$$;
create or replace function public.shares_crew(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select u = auth.uid() or exists (select 1 from public.crew_members a join public.crew_members b on b.crew_id = a.crew_id
                                   where a.user_id = auth.uid() and b.user_id = u);
$$;

alter table public.crews enable row level security;
alter table public.crew_members enable row level security;

-- Crews: members see their crew; anyone in it can rename it; admins can delete it.
drop policy if exists "crews read" on public.crews;
create policy "crews read" on public.crews for select to authenticated using (public.in_crew(id));
drop policy if exists "crews rename" on public.crews;
create policy "crews rename" on public.crews for update to authenticated using (public.in_crew(id)) with check (public.in_crew(id));
drop policy if exists "crews delete" on public.crews;
create policy "crews delete" on public.crews for delete to authenticated using (public.crew_admin(id));
revoke insert, update on public.crews from anon, authenticated;
grant update (name) on public.crews to authenticated;

-- Crew members: members see each other; you can leave; admins can remove people and set roles
-- (nobody but the crew's creator can remove or demote the creator).
drop policy if exists "crew members read" on public.crew_members;
create policy "crew members read" on public.crew_members for select to authenticated using (public.in_crew(crew_id));
drop policy if exists "crew members remove" on public.crew_members;
create policy "crew members remove" on public.crew_members for delete to authenticated
  using (user_id = auth.uid() or (public.crew_admin(crew_id) and user_id is distinct from public.crew_owner(crew_id)));
drop policy if exists "crew members role" on public.crew_members;
create policy "crew members role" on public.crew_members for update to authenticated
  using (public.crew_admin(crew_id) and user_id is distinct from public.crew_owner(crew_id)) with check (public.crew_admin(crew_id));
revoke insert, update on public.crew_members from anon, authenticated;
grant update (role) on public.crew_members to authenticated;

-- Make a crew (you're its admin), or join one with an invite code or a plan link.
create or replace function public.create_crew(crew_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare cid text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.crews (name, created_by) values (left(trim(crew_name), 40), auth.uid()) returning id into cid;
  insert into public.crew_members (crew_id, user_id, role) values (cid, auth.uid(), 'admin');
  return cid;
end $$;
create or replace function public.join_crew(invite text) returns text
language plpgsql security definer set search_path = '' as $$
declare cid text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into cid from public.crews where code = upper(trim(invite));
  if cid is null then raise exception 'bad-code'; end if;
  insert into public.crew_members (crew_id, user_id) values (cid, auth.uid()) on conflict do nothing;
  return cid;
end $$;
create or replace function public.join_plan_crew(plan text) returns text
language plpgsql security definer set search_path = '' as $$
declare cid text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select crew_id into cid from public.plans where id = plan;
  if cid is null then raise exception 'no-plan'; end if;
  insert into public.crew_members (crew_id, user_id) values (cid, auth.uid()) on conflict do nothing;
  return cid;
end $$;
create or replace function public.reset_crew_code(c text) returns text
language plpgsql security definer set search_path = '' as $$
declare nc text;
begin
  if not public.crew_admin(c) then raise exception 'admins only'; end if;
  update public.crews set code = upper(substr(md5(gen_random_uuid()::text), 1, 8)) where id = c returning code into nc;
  return nc;
end $$;
-- What an invite link or plan link shows before you've joined (link previews, the join screen).
create or replace function public.crew_preview(invite text) returns table (crew_name text, people int)
language sql stable security definer set search_path = '' as $$
  select c.name, (select count(*) from public.crew_members m where m.crew_id = c.id)::int
  from public.crews c where c.code = upper(trim(invite));
$$;
create or replace function public.plan_preview(plan text)
returns table (id text, name text, emoji text, accent text, start_date date, end_date date, slot_style text, creator_name text, locked jsonb, crew_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.emoji, p.accent, p.start_date, p.end_date, p.slot_style, p.creator_name, p.locked, c.name
  from public.plans p left join public.crews c on c.id = p.crew_id where p.id = plan;
$$;
revoke all on function public.create_crew(text), public.join_crew(text), public.join_plan_crew(text), public.reset_crew_code(text) from public, anon;
grant execute on function public.create_crew(text), public.join_crew(text), public.join_plan_crew(text), public.reset_crew_code(text) to authenticated;
grant execute on function public.crew_preview(text), public.plan_preview(text) to anon, authenticated;

-- When someone leaves: an empty crew goes; a crew with no admin gets its longest-standing member as admin.
create or replace function public.crew_after_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
declare next_admin uuid;
begin
  if not exists (select 1 from public.crew_members where crew_id = old.crew_id) then
    delete from public.crews where id = old.crew_id;
    return null;
  end if;
  if not exists (select 1 from public.crew_members where crew_id = old.crew_id and role = 'admin') then
    select user_id into next_admin from public.crew_members where crew_id = old.crew_id order by joined_at limit 1;
    update public.crew_members set role = 'admin' where crew_id = old.crew_id and user_id = next_admin;
  end if;
  update public.crews c set created_by = (select user_id from public.crew_members where crew_id = old.crew_id and role = 'admin' order by joined_at limit 1)
  where c.id = old.crew_id and (c.created_by is null or c.created_by = old.user_id);
  return null;
end $$;
drop trigger if exists crew_after_leave on public.crew_members;
create trigger crew_after_leave after delete on public.crew_members for each row execute procedure public.crew_after_leave();

-- A plan made without a crew goes in your first crew.
create or replace function public.plan_default_crew() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.crew_id is null then
    select crew_id into new.crew_id from public.crew_members where user_id = auth.uid() order by joined_at limit 1;
  end if;
  return new;
end $$;
drop trigger if exists plan_default_crew on public.plans;
create trigger plan_default_crew before insert on public.plans for each row execute procedure public.plan_default_crew();

-- Plans and everything in them: only your crews.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (public.shares_crew(id));
drop policy if exists "plans read" on public.plans;
create policy "plans read" on public.plans for select to authenticated using (public.in_crew(crew_id));
drop policy if exists "plans insert" on public.plans;
create policy "plans insert" on public.plans for insert to authenticated with check (creator = auth.uid() and public.in_crew(crew_id));
drop policy if exists "plans update" on public.plans;
create policy "plans update" on public.plans for update to authenticated
  using (creator = auth.uid() or public.crew_admin(crew_id)) with check (public.in_crew(crew_id));
drop policy if exists "plans delete" on public.plans;
create policy "plans delete" on public.plans for delete to authenticated using (creator = auth.uid() or public.crew_admin(crew_id));

do $$
declare t text;
begin
  foreach t in array array['members','custom_slots','ideas','votes','comments','reactions'] loop
    execute format('drop policy if exists "%1$s read" on public.%1$I; drop policy if exists "%1$s insert" on public.%1$I', t);
    execute format('create policy "%1$s read" on public.%1$I for select to authenticated using (public.in_plan(plan_id))', t);
    execute format('create policy "%1$s insert" on public.%1$I for insert to authenticated with check (user_id = auth.uid() and public.in_plan(plan_id))', t);
  end loop;
end $$;
drop policy if exists "ideas delete by creator" on public.ideas;
create policy "ideas delete by creator" on public.ideas for delete to authenticated using (public.plan_boss(plan_id));
drop policy if exists "slots delete by creator" on public.custom_slots;
create policy "slots delete by creator" on public.custom_slots for delete to authenticated using (public.plan_boss(plan_id));

do $$
declare t text;
begin
  foreach t in array array['crews','crew_members'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Nudge alerts ------------------------------------------------------------------------
-- Phones that turned alerts on. Only reachable through the functions below.
create table if not exists public.push_subs (
  endpoint text primary key check (char_length(endpoint) < 1000),
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) < 200),
  auth text not null check (char_length(auth) < 100),
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
create table if not exists public.nudges (
  plan_id text not null references public.plans on delete cascade,
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists nudges_plan_to on public.nudges (plan_id, to_user, at);
alter table public.nudges enable row level security;

create or replace function public.save_push(ep text, k256 text, kauth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.push_subs where endpoint = ep;
  insert into public.push_subs (endpoint, user_id, p256dh, auth) values (ep, auth.uid(), k256, kauth);
end $$;
create or replace function public.drop_push(ep text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = ep and public.shares_crew(user_id);
$$;
-- Nudge everyone in the plan's crew who hasn't answered. Each person gets at most one nudge per plan
-- every 3 hours (fresh = false means they were nudged recently). Returns where to send the alerts.
create or replace function public.nudge(plan text)
returns table (uid uuid, uname text, fresh boolean, ep text, k256 text, kauth text, from_name text, plan_name text, plan_emoji text)
language plpgsql security definer set search_path = '' as $$
declare cid text; pname text; pemoji text; mname text;
begin
  select p.crew_id, p.name, p.emoji into cid, pname, pemoji from public.plans p where p.id = plan;
  if cid is null or not public.in_crew(cid) then raise exception 'not-in-crew'; end if;
  select pr.name into mname from public.profiles pr where pr.id = auth.uid();
  return query
  with waiting as (
    select cm.user_id as w_id, pr.name as w_name,
      not exists (select 1 from public.nudges n where n.plan_id = plan and n.to_user = cm.user_id and n.at > now() - interval '3 hours') as w_fresh
    from public.crew_members cm join public.profiles pr on pr.id = cm.user_id
    where cm.crew_id = cid and cm.user_id <> auth.uid()
      and not exists (select 1 from public.members m where m.plan_id = plan and m.user_id = cm.user_id and (m.done or m.declined))
  ), logged as (
    insert into public.nudges (plan_id, from_user, to_user) select plan, auth.uid(), w.w_id from waiting w where w.w_fresh returning to_user
  )
  select w.w_id, w.w_name, w.w_fresh, s.endpoint, s.p256dh, s.auth, mname, pname, pemoji
  from waiting w left join public.push_subs s on s.user_id = w.w_id and w.w_fresh;
end $$;
revoke all on function public.save_push(text, text, text), public.drop_push(text), public.nudge(text) from public, anon;
grant execute on function public.save_push(text, text, text), public.drop_push(text), public.nudge(text) to authenticated;

-- ================= Weather place, repeating plans, photo dump =================

-- Plan extras: where it is (for the weather) and whether it repeats. ------------------
alter table public.plans add column if not exists place jsonb check (place is null or (jsonb_typeof(place) = 'object' and length(place::text) < 400));
alter table public.plans add column if not exists repeat text check (repeat in ('week', '2weeks'));
alter table public.plans add column if not exists next_plan text;

-- Once a repeating plan is over, the next one appears (same crew, same maker, everyone starts fresh).
-- Anyone in the crew opening the app sets this off; it only ever makes each next plan once.
create or replace function public.roll_repeats(c text) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; made int := 0; step int; k int; nid text; today date := (now() at time zone 'Europe/London')::date;
begin
  if not public.in_crew(c) then return 0; end if;
  for r in select * from public.plans
           where crew_id = c and repeat is not null and next_plan is null and end_date < today
           for update skip locked loop
    step := case r.repeat when '2weeks' then 14 else 7 end;
    k := greatest(1, ceil((today - r.end_date)::numeric / step)::int);
    nid := substr(md5(gen_random_uuid()::text), 1, 10);
    insert into public.plans (id, creator, creator_name, name, emoji, accent, start_date, end_date, slot_style, crew_id, repeat, place)
    values (nid, r.creator, r.creator_name, r.name, r.emoji, r.accent, r.start_date + k * step, r.end_date + k * step, r.slot_style, r.crew_id, r.repeat, r.place);
    update public.plans set next_plan = nid where id = r.id;
    made := made + 1;
  end loop;
  return made;
end $$;
revoke all on function public.roll_repeats(text) from public, anon;
grant execute on function public.roll_repeats(text) to authenticated;

-- Photo dump: pics from the plan, only the plan's crew can see them. ------------------
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references public.plans on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  path text not null unique check (char_length(path) < 200),
  created_at timestamptz not null default now()
);
create index if not exists photos_plan on public.photos (plan_id);
alter table public.photos enable row level security;
drop policy if exists "photos read" on public.photos;
create policy "photos read" on public.photos for select to authenticated using (public.in_plan(plan_id));
drop policy if exists "photos add" on public.photos;
create policy "photos add" on public.photos for insert to authenticated
  with check (user_id = auth.uid() and public.in_plan(plan_id) and path like plan_id || '/' || auth.uid()::text || '/%');
drop policy if exists "photos remove" on public.photos;
create policy "photos remove" on public.photos for delete to authenticated using (user_id = auth.uid() or public.plan_boss(plan_id));
alter table public.photos replica identity full;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'photos') then
    alter publication supabase_realtime add table public.photos;
  end if;
end $$;

-- The files: a private bucket, folders are plan/person/photo.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 3145728, array['image/jpeg']) on conflict (id) do nothing;
drop policy if exists "free photos read" on storage.objects;
create policy "free photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.in_plan((storage.foldername(name))[1]));
drop policy if exists "free photos add" on storage.objects;
create policy "free photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.in_plan((storage.foldername(name))[1]) and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "free photos remove" on storage.objects;
create policy "free photos remove" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[2] = auth.uid()::text or public.plan_boss((storage.foldername(name))[1])));

-- ================= Nudge one person, who has alerts on, "happening tomorrow" alerts =================

-- Nudge one person (who), or everyone who hasn't answered (who = null). Each person gets at most one
-- nudge per plan every 3 hours (fresh = false means they were nudged recently). Returns where to send.
drop function if exists public.nudge(text);
create or replace function public.nudge(plan text, who uuid default null)
returns table (uid uuid, uname text, fresh boolean, ep text, k256 text, kauth text, from_name text, plan_name text, plan_emoji text)
language plpgsql security definer set search_path = '' as $$
declare cid text; pname text; pemoji text; mname text;
begin
  select p.crew_id, p.name, p.emoji into cid, pname, pemoji from public.plans p where p.id = plan;
  if cid is null or not public.in_crew(cid) then raise exception 'not-in-crew'; end if;
  select pr.name into mname from public.profiles pr where pr.id = auth.uid();
  return query
  with waiting as (
    select cm.user_id as w_id, pr.name as w_name,
      not exists (select 1 from public.nudges n where n.plan_id = plan and n.to_user = cm.user_id and n.at > now() - interval '3 hours') as w_fresh
    from public.crew_members cm join public.profiles pr on pr.id = cm.user_id
    where cm.crew_id = cid and cm.user_id <> auth.uid() and (who is null or cm.user_id = who)
      and not exists (select 1 from public.members m where m.plan_id = plan and m.user_id = cm.user_id and (m.done or m.declined))
  ), logged as (
    insert into public.nudges (plan_id, from_user, to_user) select plan, auth.uid(), w.w_id from waiting w where w.w_fresh returning to_user
  )
  select w.w_id, w.w_name, w.w_fresh, s.endpoint, s.p256dh, s.auth, mname, pname, pemoji
  from waiting w left join public.push_subs s on s.user_id = w.w_id and w.w_fresh;
end $$;
revoke all on function public.nudge(text, uuid) from public, anon;
grant execute on function public.nudge(text, uuid) to authenticated;

-- Who in a crew has alerts on, so the app can show 🔕 next to the rest. Crew members only.
create or replace function public.alerts_on(c text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct s.user_id from public.push_subs s
  join public.crew_members cm on cm.user_id = s.user_id and cm.crew_id = c
  where public.in_crew(c);
$$;
revoke all on function public.alerts_on(text) from public, anon;
grant execute on function public.alerts_on(text) to authenticated;

-- "Happening tomorrow": once a day the server asks for plans locked for tomorrow (London time) and gets
-- the phones of everyone in the crew, except people who said they can't make it. Each locked time is
-- only ever sent once. Only the server knows the key (CRON_SECRET in Vercel); the database keeps
-- just its fingerprint:  insert into public.app_keys values ('remind', '<sha256 hex of the key>');
alter table public.plans add column if not exists reminded text;
create table if not exists public.app_keys (name text primary key, hash text not null);
alter table public.app_keys enable row level security;
revoke all on public.app_keys from public, anon, authenticated;
create or replace function public.due_reminders(key text, dry boolean default false)
returns table (plan_id text, title text, emoji text, slot_when text, place text, ep text, k256 text, kauth text)
language plpgsql security definer set search_path = '' as $$
declare tmrw date := (now() at time zone 'Europe/London')::date + 1;
begin
  if key is null or not exists (select 1 from public.app_keys k where k.name = 'remind'
      and k.hash = encode(sha256(convert_to(key, 'UTF8')), 'hex')) then
    raise exception 'bad-key';
  end if;
  return query
  with due as (
    select p.id, p.crew_id, p.locked, p.place as pplace from public.plans p
    where p.locked is not null and p.reminded is distinct from (p.locked->>'at')
      and (to_timestamp((p.locked->>'at')::double precision / 1000) at time zone 'Europe/London')::date = tmrw
  ), marked as (
    update public.plans p set reminded = p.locked->>'at' from due where p.id = due.id and not dry returning p.id
  )
  select d.id, d.locked->>'title', d.locked->>'emoji', d.locked->>'when',
    coalesce(nullif(d.locked->>'place', ''), d.pplace->>'name'), s.endpoint, s.p256dh, s.auth
  from due d
  join public.crew_members cm on cm.crew_id = d.crew_id
  join public.push_subs s on s.user_id = cm.user_id
  where not exists (select 1 from public.members m where m.plan_id = d.id and m.user_id = cm.user_id and m.declined);
end $$;
revoke all on function public.due_reminders(text, boolean) from public;
grant execute on function public.due_reminders(text, boolean) to anon, authenticated;

-- ================= "It's locked" ping, auto-nudge, "everyone's in" ping =================

alter table public.plans add column if not exists lock_pinged text;
alter table public.plans add column if not exists auto_nudged timestamptz;
alter table public.plans add column if not exists allin_pinged timestamptz;

-- "It's locked": right after someone locks a plan, their app asks for everyone else's phones (not people
-- who said they can't make it). Each locked time is only sent once; locking a different time later says
-- it moved. Crew members only, and only for a time that hasn't happened yet.
create or replace function public.lock_ping(plan text)
returns table (title text, emoji text, slot_when text, place text, by_name text, moved boolean, ep text, k256 text, kauth text)
language plpgsql security definer set search_path = '' as $$
declare p public.plans; prev text;
begin
  select * into p from public.plans pl where pl.id = plan for update;
  if p.crew_id is null or not public.in_crew(p.crew_id) then raise exception 'not-in-crew'; end if;
  if p.locked is null or p.lock_pinged is not distinct from (p.locked->>'at') then return; end if;
  if (p.locked->>'at') !~ '^\d{10,15}$' or (p.locked->>'at')::bigint < extract(epoch from now()) * 1000 then return; end if;
  prev := p.lock_pinged;
  update public.plans pl set lock_pinged = p.locked->>'at' where pl.id = plan;
  return query
  select p.locked->>'title', p.locked->>'emoji', p.locked->>'when', coalesce(nullif(p.locked->>'place', ''), p.place->>'name'),
    (select pr.name from public.profiles pr where pr.id = auth.uid()), prev is not null, s.endpoint, s.p256dh, s.auth
  from public.crew_members cm join public.push_subs s on s.user_id = cm.user_id
  where cm.crew_id = p.crew_id and cm.user_id <> auth.uid()
    and not exists (select 1 from public.members m where m.plan_id = plan and m.user_id = cm.user_id and m.declined);
end $$;
revoke all on function public.lock_ping(text) from public, anon;
grant execute on function public.lock_ping(text) to authenticated;

-- "Everyone's in": after someone answers, their app asks if that was the last one. If everyone in the crew
-- (and everyone the plan is waiting on by name) has answered, this says so once per plan, with the
-- tally of who's free when, and the plan maker's phones (none if the maker is the one asking).
-- No rows = not everyone has answered yet (or it was already said).
create or replace function public.allin_ping(plan text)
returns table (to_me boolean, maker text, plan_name text, plan_emoji text, tally jsonb, ep text, k256 text, kauth text)
language plpgsql security definer set search_path = '' as $$
declare p public.plans; t jsonb;
begin
  select * into p from public.plans pl where pl.id = plan for update;
  if p.crew_id is null or not public.in_crew(p.crew_id) then raise exception 'not-in-crew'; end if;
  if p.locked is not null or p.allin_pinged is not null then return; end if;
  if (select count(*) from public.crew_members cm where cm.crew_id = p.crew_id) < 2 then return; end if;
  if exists (select 1 from public.crew_members cm where cm.crew_id = p.crew_id and not exists (
      select 1 from public.members m where m.plan_id = plan and m.user_id = cm.user_id and (m.done or m.declined))) then return; end if;
  if not exists (select 1 from public.members m join public.crew_members cm on cm.user_id = m.user_id and cm.crew_id = p.crew_id
      where m.plan_id = plan and m.done and not m.declined) then return; end if;
  if exists (select 1 from unnest(p.expected) n where lower((regexp_split_to_array(btrim(n), '\s+'))[1]) not in (
      select lower((regexp_split_to_array(btrim(pr.name), '\s+'))[1]) from public.crew_members cm
      join public.profiles pr on pr.id = cm.user_id where cm.crew_id = p.crew_id)) then return; end if;
  update public.plans pl set allin_pinged = now() where pl.id = plan;
  select coalesce(jsonb_object_agg(x.k, jsonb_build_array(x.f, x.mb, x.mc)), '{}') into t from (
    select e.key as k, count(*) filter (where e.value = '1') as f, count(*) filter (where e.value = '2') as mb,
      count(*) filter (where m.user_id = any(p.must_come) and e.value in ('1', '2')) as mc
    from public.members m
    join public.crew_members cm on cm.user_id = m.user_id and cm.crew_id = p.crew_id
    cross join lateral jsonb_each(m.slots) e
    where m.plan_id = plan and not m.declined
      and (case when e.key like 'c|%' then exists (select 1 from public.custom_slots c where c.plan_id = plan and c.key = e.key)
           else split_part(e.key, '|', 1) between p.start_date::text and p.end_date::text end)
    group by e.key) x;
  return query
  select p.creator = auth.uid(), pr.name, p.name, p.emoji, t, s.endpoint, s.p256dh, s.auth
  from (select 1) one
  left join public.profiles pr on pr.id = p.creator
  left join public.push_subs s on s.user_id = p.creator and p.creator <> auth.uid()
    and exists (select 1 from public.crew_members cm where cm.crew_id = p.crew_id and cm.user_id = p.creator);
end $$;
revoke all on function public.allin_ping(text) from public, anon;
grant execute on function public.allin_ping(text) to authenticated;

-- Auto-nudge: once a day (same server run and key as the "happening tomorrow" alerts) every open plan
-- made at least 20 hours ago nudges the people who still haven't answered. Once per plan, and not
-- anyone a mate nudged in the last 3 hours.
create or replace function public.due_nudges(key text, dry boolean default false)
returns table (plan_id text, plan_name text, plan_emoji text, ep text, k256 text, kauth text)
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'Europe/London')::date;
begin
  if key is null or not exists (select 1 from public.app_keys k where k.name = 'remind'
      and k.hash = encode(sha256(convert_to(key, 'UTF8')), 'hex')) then
    raise exception 'bad-key';
  end if;
  return query
  with due as (
    select p.id, p.crew_id, p.name, p.emoji from public.plans p
    where p.locked is null and p.auto_nudged is null and p.crew_id is not null
      and p.created_at < now() - interval '20 hours' and p.end_date >= today
  ), marked as (
    update public.plans p set auto_nudged = now() from due where p.id = due.id and not dry returning p.id
  )
  select d.id, d.name, d.emoji, s.endpoint, s.p256dh, s.auth
  from due d
  join public.crew_members cm on cm.crew_id = d.crew_id
  join public.push_subs s on s.user_id = cm.user_id
  where not exists (select 1 from public.members m where m.plan_id = d.id and m.user_id = cm.user_id and (m.done or m.declined))
    and not exists (select 1 from public.nudges n where n.plan_id = d.id and n.to_user = cm.user_id and n.at > now() - interval '3 hours');
end $$;
revoke all on function public.due_nudges(text, boolean) from public;
grant execute on function public.due_nudges(text, boolean) to anon, authenticated;

-- ================= App owner: sees every account and can delete any of them =================
-- To make someone the owner, put a one-time code's fingerprint in app_keys:
--   insert into public.app_keys values ('owner', '<sha256 hex of the code in capitals>');
-- then they type the code in the app (Join with a code). The code works once.
create table if not exists public.app_owner (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  since timestamptz not null default now()
);
alter table public.app_owner enable row level security;
revoke all on public.app_owner from public, anon, authenticated;

create or replace function public.am_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_owner o where o.user_id = auth.uid());
$$;

create or replace function public.claim_owner(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or code is null then return false; end if;
  if exists (select 1 from public.app_owner o where o.user_id = auth.uid()) then return true; end if;
  delete from public.app_keys k where k.name = 'owner'
    and k.hash = encode(sha256(convert_to(upper(trim(code)), 'UTF8')), 'hex');
  if not found then return false; end if;
  insert into public.app_owner (user_id) values (auth.uid()) on conflict do nothing;
  return true;
end $$;

create or replace function public.all_accounts()
returns table (id uuid, name text, joined timestamptz, seen timestamptz, crews text, plans int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_owner o where o.user_id = auth.uid()) then raise exception 'not-allowed'; end if;
  return query
  select p.id, p.name, u.created_at, u.last_sign_in_at,
    (select string_agg(c.name, ', ' order by c.name) from public.crew_members cm join public.crews c on c.id = cm.crew_id where cm.user_id = p.id),
    (select count(*)::int from public.plans pl where pl.creator = p.id)
  from public.profiles p join auth.users u on u.id = p.id
  order by u.created_at desc;
end $$;

-- Their photo files, so the app can clear them out of storage first.
create or replace function public.account_photos(who uuid) returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_owner o where o.user_id = auth.uid()) then raise exception 'not-allowed'; end if;
  return query select ph.path from public.photos ph where ph.user_id = who;
end $$;

create or replace function public.delete_account(who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_owner o where o.user_id = auth.uid()) then raise exception 'not-allowed'; end if;
  if who is null or who = auth.uid() then raise exception 'not-allowed'; end if;
  delete from auth.users where id = who;
end $$;

revoke all on function public.am_owner(), public.claim_owner(text), public.all_accounts(), public.account_photos(uuid), public.delete_account(uuid) from public, anon;
grant execute on function public.am_owner(), public.claim_owner(text), public.all_accounts(), public.account_photos(uuid), public.delete_account(uuid) to authenticated;

drop policy if exists "free photos remove" on storage.objects;
create policy "free photos remove" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[2] = auth.uid()::text or public.plan_boss((storage.foldername(name))[1]) or public.am_owner()));

-- The app owner can put any account straight into a crew (no invite link needed).
create or replace function public.owner_add_to_crew(who uuid, c text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_owner o where o.user_id = auth.uid()) then raise exception 'not-allowed'; end if;
  if not exists (select 1 from public.crews cr where cr.id = c) or not exists (select 1 from public.profiles p where p.id = who) then raise exception 'not-found'; end if;
  insert into public.crew_members (crew_id, user_id, role) values (c, who, 'member') on conflict do nothing;
end $$;
revoke all on function public.owner_add_to_crew(uuid, text) from public, anon;
grant execute on function public.owner_add_to_crew(uuid, text) to authenticated;

-- New plan ping: right after someone makes a plan, their app asks for everyone else in the crew's phones.
-- Only the plan's maker, only once, and only for a plan made in the last hour.
alter table public.plans add column if not exists new_pinged timestamptz;
create or replace function public.new_ping(plan text)
returns table (plan_name text, plan_emoji text, by_name text, start_day text, end_day text, ep text, k256 text, kauth text)
language plpgsql security definer set search_path = '' as $$
declare p public.plans;
begin
  select * into p from public.plans pl where pl.id = plan for update;
  if p.id is null or p.crew_id is null or not public.in_crew(p.crew_id) then raise exception 'not-in-crew'; end if;
  if p.creator is distinct from auth.uid() or p.new_pinged is not null or p.created_at < now() - interval '1 hour' then return; end if;
  update public.plans pl set new_pinged = now() where pl.id = plan;
  return query
  select p.name, p.emoji, (select pr.name from public.profiles pr where pr.id = auth.uid()), p.start_date::text, p.end_date::text,
    s.endpoint, s.p256dh, s.auth
  from public.crew_members cm join public.push_subs s on s.user_id = cm.user_id
  where cm.crew_id = p.crew_id and cm.user_id <> auth.uid();
end $$;
revoke all on function public.new_ping(text) from public, anon;
grant execute on function public.new_ping(text) to authenticated;
