-- The Android app: families, people who join with only a code, shared API keys and market prices.
--
-- Lists, prices, catalog and bills stay in the web app's tables, so both apps show the same list. `user_id`
-- there holds the family's id. The web app has no login yet, so its own family, 'default_user', stays open
-- to the web app's key exactly as it is today. Every other family is closed to that key.
--
-- Families and members have the shape that the web app's family login (branch claude/family-login) uses.
-- The two migrations can run in either order.
--
-- Functions remove rows with `merge … then delete`. The connection that applied this file asks about the plain
-- statement in a dialog that does not work on a phone.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function pg_temp.add_policy(target text, policy text, rule text) returns void
language plpgsql as $$
begin
  if not exists (select 1 from pg_policy where polrelid = target::regclass and polname = policy) then
    execute format('create policy %I on %s %s', policy, target, rule);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Families and the people in them
-- ---------------------------------------------------------------------------

create table if not exists public.families (
  id text primary key default gen_random_uuid()::text,
  name text not null default 'Our family' check (char_length(name) between 1 and 60),
  invite_code text not null unique,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One family per person, so the app never has to ask which one.
create table if not exists public.family_members (
  family_id text not null references public.families (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  display_name text check (char_length(display_name) <= 60),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);

alter table public.families
  -- Where the family shops, for market prices.
  add column if not exists store text not null default 'JioMart' check (char_length(store) between 1 and 30),
  add column if not exists pincode text check (pincode ~ '^[1-9][0-9]{5}$'),
  add column if not exists currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  -- 'plus' is for families that pay one day. It turns ads off.
  add column if not exists plan text not null default 'free' check (plan in ('free', 'plus'));

alter table public.family_members
  add column if not exists avatar smallint not null default 0 check (avatar between 0 and 99),
  -- Joined with only a name and the family code, so there is no email to sign in with on another phone.
  add column if not exists guest boolean not null default false;

-- 8 letters and digits with no look-alikes (0/O, 1/I). 32 symbols, so every byte maps evenly.
create or replace function private.new_invite_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(b, i) % 32) + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) as b) r, generate_series(0, 7) as i;
$$;

create or replace function private.is_family_member(fid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_family_owner(fid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members m
    where m.family_id = fid and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

-- The family that already owns every list of the web app. Whoever joins it first becomes its owner.
insert into public.families (id, name, invite_code)
values ('default_user', 'Our family', private.new_invite_code())
on conflict (id) do nothing;

/** A family always has an owner. It goes away with its last person, and its data with it. */
create function private.after_member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.family_members m where m.family_id = old.family_id) then
    -- The web app uses this family without a login.
    if old.family_id <> 'default_user' then
      merge into public.months m using (select 1) one on m.user_id = old.family_id when matched then delete;
      merge into public.prices p using (select 1) one on p.user_id = old.family_id when matched then delete;
      merge into public.catalog c using (select 1) one on c.user_id = old.family_id when matched then delete;
      merge into public.bills b using (select 1) one on b.user_id = old.family_id when matched then delete;
      merge into public.families f using (select 1) one on f.id = old.family_id when matched then delete;
    end if;
  elsif not exists (select 1 from public.family_members m where m.family_id = old.family_id and m.role = 'owner') then
    update public.family_members set role = 'owner' where user_id = (
      select m.user_id from public.family_members m
      where m.family_id = old.family_id order by m.guest, m.joined_at limit 1
    );
  end if;
  return null;
end $$;

create trigger after_member_left after delete on public.family_members
  for each row execute function private.after_member_left();

-- ---------------------------------------------------------------------------
-- API keys. A family's key is encrypted in the vault and only the server reads it.
-- Everyone in the family uses it, and nobody can see it again, not even the owner.
-- ---------------------------------------------------------------------------

create table public.family_keys (
  family_id text not null references public.families (id) on delete cascade,
  kind text not null check (kind in ('ai', 'prices')),
  provider text not null check (char_length(provider) between 1 and 30),
  -- The last characters, so that people can tell which key it is.
  hint text not null check (char_length(hint) <= 8),
  secret_id uuid not null,
  added_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (family_id, kind)
);

create function private.forget_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  merge into vault.secrets s using (select 1) one on s.id = old.secret_id when matched then delete;
  return null;
end $$;

create trigger forget_secret after delete on public.family_keys
  for each row execute function private.forget_secret();

/** How often a family used AI on a day, with its own key or with MonthBasket's. */
create table public.ai_usage (
  family_id text not null references public.families (id) on delete cascade,
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  source text not null check (source in ('own', 'monthbasket')),
  uses integer not null default 0,
  primary key (family_id, day, source)
);

-- ---------------------------------------------------------------------------
-- Settings that reach every phone without a new version of the app
-- ---------------------------------------------------------------------------

create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_config (key, value) values
  -- MonthBasket's own AI, for families without a key. Set the PLATFORM_AI_* secrets first, then turn it on here.
  ('platform_ai', '{"enabled": false, "uses_per_month": 10}'),
  -- AdMob unit ids. While one is empty the app shows Google's test ad in its place.
  ('ads', '{"enabled": true, "banner": "", "native": "", "interstitial": "", "interstitial_hours": 24}'),
  -- Turn email on once Supabase can send mail to everyone (custom SMTP). Google shows up by itself.
  ('login', '{"email": false}'),
  ('app', '{"min_build": 1, "download_url": "https://github.com/iMayuuR/monthbasket/releases"}');

-- ---------------------------------------------------------------------------
-- Market prices, shared by all families that shop at the same store in the same area
-- ---------------------------------------------------------------------------

create table public.market_prices (
  -- Store and the first three digits of the pincode, such as "JioMart:401".
  region text not null,
  -- "kg:rice" or "pack:bread", as in the app's price book.
  key text not null,
  rate numeric not null check (rate > 0),
  product text not null default '',
  updated_at timestamptz not null default now(),
  primary key (region, key)
);

-- ---------------------------------------------------------------------------
-- Who may read and change what
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  -- Without row rules the web app has no login yet.
  web_has_login constant boolean := (select relrowsecurity from pg_class where oid = 'public.months'::regclass);
begin
  foreach t in array array['families', 'family_members', 'family_keys', 'ai_usage', 'app_config', 'market_prices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;

  foreach t in array array['months', 'prices', 'catalog', 'bills'] loop
    execute format('alter table public.%I enable row level security', t);
    perform pg_temp.add_policy('public.' || t, 'family members',
      'for all to authenticated using (private.is_family_member(user_id)) with check (private.is_family_member(user_id))');
    if t <> 'bills' and not web_has_login then
      perform pg_temp.add_policy('public.' || t, 'web app without login',
        'for all to anon using (user_id = ''default_user'') with check (user_id = ''default_user'')');
    end if;
  end loop;

  -- Bills had such a rule from the start, but for signed-in people too. Those now need to be in the family.
  if exists (select 1 from pg_policy where polrelid = 'public.bills'::regclass and polname = 'bills app access') then
    alter policy "bills app access" on public.bills to anon;
  end if;
end $$;

grant select, update (name, store, pincode, currency) on public.families to authenticated;
select pg_temp.add_policy('public.families', 'members read their family',
  'for select to authenticated using (private.is_family_member(id))');
select pg_temp.add_policy('public.families', 'owners rename their family',
  'for update to authenticated using (private.is_family_owner(id)) with check (private.is_family_owner(id))');

grant select, delete, update (display_name, avatar) on public.family_members to authenticated;
select pg_temp.add_policy('public.family_members', 'members see each other',
  'for select to authenticated using (private.is_family_member(family_id))');
select pg_temp.add_policy('public.family_members', 'members change their own name',
  'for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))');
select pg_temp.add_policy('public.family_members', 'leave or remove',
  'for delete to authenticated using (user_id = (select auth.uid()) or private.is_family_owner(family_id))');

grant select (family_id, kind, provider, hint, added_by, added_at), delete on public.family_keys to authenticated;
create policy "members see which key is set" on public.family_keys
  for select to authenticated using (private.is_family_member(family_id));
create policy "owners remove a key" on public.family_keys
  for delete to authenticated using (private.is_family_owner(family_id));

grant select on public.ai_usage to authenticated;
create policy "members see their usage" on public.ai_usage
  for select to authenticated using (private.is_family_member(family_id));

grant select on public.app_config to anon, authenticated;
create policy "everyone reads" on public.app_config for select to anon, authenticated using (true);

-- market_prices is only for the server, so it has no policy.

-- ---------------------------------------------------------------------------
-- Telling the family's phones that something changed. They then ask for it themselves.
-- ---------------------------------------------------------------------------

create function private.announce() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fid text;
begin
  for fid in
    select distinct coalesce(row_data ->> 'family_id', row_data ->> 'user_id', row_data ->> 'id')
    from (select to_jsonb(c) - 'items' - 'prices' - 'data' as row_data from changed c) rows
  loop
    -- `device` lets the phone that made the change ignore its own news.
    perform realtime.send(
      jsonb_build_object('device', current_setting('app.device', true)), 'changed', 'family:' || fid, true
    );
  end loop;
  return null;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array['months', 'prices', 'catalog', 'bills', 'family_members', 'family_keys'] loop
    execute format('create trigger announce_new after insert on public.%I referencing new table as changed for each statement execute function private.announce()', t);
    execute format('create trigger announce_change after update on public.%I referencing new table as changed for each statement execute function private.announce()', t);
    execute format('create trigger announce_gone after delete on public.%I referencing old table as changed for each statement execute function private.announce()', t);
  end loop;
  create trigger announce_change after update on public.families
    referencing new table as changed for each statement execute function private.announce();
end $$;

-- Phones may listen to their own family's channel only, and say there who is shopping right now.
create policy "family hears changes" on realtime.messages for select to authenticated
  using (
    extension in ('broadcast', 'presence')
    and (select realtime.topic()) = (
      select 'family:' || m.family_id from public.family_members m where m.user_id = (select auth.uid())
    )
  );
create policy "family shows who is shopping" on realtime.messages for insert to authenticated
  with check (
    extension = 'presence'
    and (select realtime.topic()) = (
      select 'family:' || m.family_id from public.family_members m where m.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Starting, joining and running a family
-- ---------------------------------------------------------------------------

/** Wrong codes and new families by person or network address, so that nobody can try every code. */
create table private.tries (
  who text not null,
  what text not null,
  at timestamptz not null default now()
);
create index tries_who on private.tries (who, what, at);

create function private.too_many(who text, what text, allowed integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  merge into private.tries t using (select 1) one on t.at < now() - interval '1 day' when matched then delete;
  return (
    select count(*) from private.tries t
    where t.who = too_many.who and t.what = too_many.what and t.at > now() - interval '1 hour'
  ) >= allowed;
end $$;

/** Answers with an error instead of raising one, because that would also undo the count of wrong codes. */
create function private.find_family(code text, who text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fam public.families;
begin
  if private.too_many(who, 'code', 10) then return '{"error": "too_many_tries"}'; end if;
  select * into fam from public.families f
  where f.invite_code = upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  if fam.id is null then
    insert into private.tries (who, what) values (find_family.who, 'code');
    return '{"error": "wrong_code"}';
  end if;
  if (select count(*) from public.family_members m where m.family_id = fam.id) >= 20 then
    return '{"error": "family_full"}';
  end if;
  return jsonb_build_object('family_id', fam.id, 'name', fam.name);
end $$;

create function private.add_member(fid text, person uuid, person_name text, person_avatar integer, is_guest boolean)
returns void
language sql security definer set search_path = '' as $$
  insert into public.family_members (family_id, user_id, display_name, avatar, guest, role)
  values (
    fid, person, nullif(left(btrim(person_name), 60), ''), person_avatar, is_guest,
    case when exists (select 1 from public.family_members m where m.family_id = fid and m.role = 'owner')
      then 'member' else 'owner' end
  );
$$;

create function private.start_family(person uuid, family_name text, person_name text, person_avatar integer, is_guest boolean)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  fid text;
begin
  insert into public.families (name, invite_code, created_by)
  values (coalesce(nullif(left(btrim(family_name), 60), ''), 'Our family'), private.new_invite_code(), person)
  returning id into fid;
  perform private.add_member(fid, person, person_name, person_avatar, is_guest);
  return fid;
end $$;

-- These two are for people who signed in. Without an account, the "app" function does the same.

create function public.start_family(family_name text, person_name text, person_avatar integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return '{"error": "not_signed_in"}'; end if;
  if exists (select 1 from public.family_members m where m.user_id = me) then return '{"error": "already_in_family"}'; end if;
  return jsonb_build_object('family_id', private.start_family(me, family_name, person_name, person_avatar, false));
end $$;

create function public.enter_family(code text, person_name text, person_avatar integer default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  answer jsonb;
begin
  if me is null then return '{"error": "not_signed_in"}'; end if;
  if exists (select 1 from public.family_members m where m.user_id = me) then return '{"error": "already_in_family"}'; end if;
  answer := private.find_family(code, me::text);
  if not answer ? 'error' then
    perform private.add_member(answer ->> 'family_id', me, person_name, person_avatar, false);
  end if;
  return answer;
end $$;

/** A new code stops the old one from working, for when it was shared too widely. */
create or replace function public.new_family_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  fid text;
  code text := private.new_invite_code();
begin
  select m.family_id into fid from public.family_members m
  where m.user_id = auth.uid() and m.role = 'owner';
  if fid is null then
    raise exception 'Only the family owner can make a new code' using errcode = '42501';
  end if;
  update public.families set invite_code = code where id = fid;
  return code;
end;
$$;

create function public.hand_over_family(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  fid text;
begin
  select m.family_id into fid from public.family_members m where m.user_id = auth.uid() and m.role = 'owner';
  if fid is null or not exists (select 1 from public.family_members m where m.family_id = fid and m.user_id = person) then
    raise exception 'Only the family owner can choose a new owner from the family' using errcode = '42501';
  end if;
  update public.family_members m set role = case when m.user_id = person then 'owner' else 'member' end
  where m.family_id = fid;
end $$;

/** Google Play asks for this in every app with accounts. */
create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  merge into auth.users u using (select 1) one on u.id = (select auth.uid()) when matched then delete;
$$;

/**
 * Lets a guest keep their place in the family when they sign in with Google or an email later:
 * the phone makes this code as the guest, and uses it as the new account.
 */
create table private.move_codes (
  code_hash text primary key,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  made_at timestamptz not null default now()
);

create function public.make_move_code() returns text
language plpgsql security definer set search_path = '' as $$
declare
  code text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into private.move_codes (code_hash, user_id)
  values (encode(extensions.digest(code, 'sha256'), 'hex'), auth.uid())
  on conflict (user_id) do update set code_hash = excluded.code_hash, made_at = now();
  return code;
end $$;

create function public.use_move_code(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  guest_id uuid;
begin
  select c.user_id into guest_id from private.move_codes c
  where c.code_hash = encode(extensions.digest(code, 'sha256'), 'hex') and c.made_at > now() - interval '1 day';
  if me is null or guest_id is null or guest_id = me then return '{"error": "wrong_code"}'; end if;
  if exists (select 1 from public.family_members m where m.user_id = me) then return '{"error": "already_in_family"}'; end if;
  update public.family_members set user_id = me, guest = false where user_id = guest_id and guest;
  merge into auth.users u using (select 1) one
    on u.id = guest_id and u.email like '%@guest.monthbasket.invalid' when matched then delete;
  return '{}';
end $$;

-- ---------------------------------------------------------------------------
-- Keeping phones in step
-- ---------------------------------------------------------------------------

/**
 * Applies a phone's changes to a list. Each change is null for "removed", or has the changed fields in `set` and
 * the whole entry in `full`, in case another phone removed it meanwhile: an edit beats a delete, as in the web app.
 */
create function private.patch_items(items jsonb, patches jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with before as (
    select e.item, e.pos, patches -> (e.item ->> 'id') as patch
    from jsonb_array_elements(items) with ordinality e(item, pos)
  ),
  after as (
    select case when patch is null then item else jsonb_strip_nulls(item || (patch -> 'set')) end as item, pos
    from before where patch is null or jsonb_typeof(patch) = 'object'
    union all
    select jsonb_strip_nulls((p.patch -> 'full') || (p.patch -> 'set')), 1000000 + row_number() over (order by p.patch -> 'full' ->> 'addedAt', p.id)
    from jsonb_each(patches) p(id, patch)
    where jsonb_typeof(p.patch) = 'object' and not exists (select 1 from before b where b.item ->> 'id' = p.id)
  )
  select coalesce(jsonb_agg(item order by pos), '[]') from after;
$$;

/**
 * Saves a phone's changes and answers with everything that phone does not have yet, in one request.
 * `known` holds the version the phone has of each part. A part it already has comes back as only its version.
 * Rows are locked while they change, so two phones at the same moment cannot undo each other.
 */
create function public.app_sync(known jsonb default '{}', changes jsonb default '{}', device text default '') returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  me public.family_members;
  fid text;
  k text;
  v jsonb;
  config jsonb;
begin
  select * into me from public.family_members m where m.user_id = (select auth.uid());
  fid := me.family_id;
  if fid is null then return '{"family": null}'; end if;
  perform set_config('app.device', device, true);

  for k, v in select * from jsonb_each(coalesce(changes -> 'months', '{}')) loop
    if k !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'bad month %', k; end if;
    insert into public.months (user_id, month_key) values (fid, k) on conflict (user_id, month_key) do nothing;
    perform 1 from public.months m where m.user_id = fid and m.month_key = k for update;
    update public.months m set
      items = private.patch_items(m.items::jsonb, coalesce(v -> 'items', '{}'))::text,
      budget = case when v ? 'budget' then (v ->> 'budget')::real else m.budget end,
      updated_at = now()
    where m.user_id = fid and m.month_key = k;
    if (select length(m.items) from public.months m where m.user_id = fid and m.month_key = k) > 400000 then
      raise exception 'list too long';
    end if;
  end loop;

  if changes ? 'prices' then
    insert into public.prices (user_id) values (fid) on conflict (user_id) do nothing;
    perform 1 from public.prices p where p.user_id = fid for update;
    update public.prices p set prices = jsonb_strip_nulls(p.prices::jsonb || (changes -> 'prices'))::text, updated_at = now()
    where p.user_id = fid;
  end if;

  for k, v in select * from jsonb_each(coalesce(changes -> 'catalog', '{}')) loop
    if jsonb_typeof(v) = 'null' then
      merge into public.catalog c using (select 1) one on c.user_id = fid and c.item_id = k::bigint when matched then delete;
    else
      insert into public.catalog as c (user_id, item_id, marathi_name, english_name, category, typical_quantity, suggested_quantities, hidden)
      values (fid, k::bigint, v ->> 'marathiName', v ->> 'englishName', v ->> 'category', coalesce(v ->> 'typicalQuantity', ''),
        v ->> 'suggestedQuantities', coalesce((v ->> 'hidden')::boolean, false))
      on conflict (user_id, item_id) do update set
        marathi_name = excluded.marathi_name, english_name = excluded.english_name, category = excluded.category,
        typical_quantity = excluded.typical_quantity, suggested_quantities = excluded.suggested_quantities, hidden = excluded.hidden;
    end if;
  end loop;

  for k, v in select * from jsonb_each(coalesce(changes -> 'bills', '{}')) loop
    if jsonb_typeof(v) = 'null' then
      merge into public.bills b using (select 1) one on b.user_id = fid and b.id = k when matched then delete;
    else
      insert into public.bills as b (user_id, id, month_key, data) values (fid, k, v ->> 'monthKey', v)
      on conflict (user_id, id) do update set month_key = excluded.month_key, data = excluded.data, updated_at = now();
    end if;
  end loop;

  select c.value into config from public.app_config c where c.key = 'platform_ai';
  return jsonb_build_object(
    'family', (
      select jsonb_build_object('id', f.id, 'name', f.name, 'code', f.invite_code, 'store', f.store, 'pincode', f.pincode,
        'currency', f.currency, 'plan', f.plan)
      from public.families f where f.id = fid
    ),
    'members', (
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(m.display_name, ''), 'avatar', m.avatar,
        'owner', m.role = 'owner', 'guest', m.guest) order by m.joined_at)
      from public.family_members m where m.family_id = fid
    ),
    'keys', (
      select coalesce(jsonb_object_agg(fk.kind, jsonb_build_object('provider', fk.provider, 'hint', fk.hint)), '{}')
      from public.family_keys fk where fk.family_id = fid
    ),
    -- How often the family can still use MonthBasket's own AI this month.
    'free_ai', case when (config ->> 'enabled')::boolean then greatest(0, (config ->> 'uses_per_month')::integer - (
      select coalesce(sum(u.uses), 0) from public.ai_usage u
      where u.family_id = fid and u.source = 'monthbasket'
        and u.day >= date_trunc('month', now() at time zone 'Asia/Kolkata')::date
    )) else 0 end,
    'months', (
      select coalesce(jsonb_object_agg(m.month_key, case when x.version = known -> 'months' ->> m.month_key then to_jsonb(x.version)
        else jsonb_build_object('version', x.version, 'items', m.items::jsonb, 'budget', m.budget) end), '{}')
      from public.months m, lateral (select md5(m.items || coalesce(m.budget::text, '')) as version) x
      where m.user_id = fid
    ),
    'prices', (
      select case when x.version = known ->> 'prices' then to_jsonb(x.version)
        else jsonb_build_object('version', x.version, 'value', x.value) end
      from (select md5(y.value::text) as version, y.value from (
        select coalesce((select p.prices::jsonb from public.prices p where p.user_id = fid), '{}') as value) y) x
    ),
    'catalog', (
      select case when x.version = known ->> 'catalog' then to_jsonb(x.version)
        else jsonb_build_object('version', x.version, 'value', x.value) end
      from (select md5(y.value::text) as version, y.value from (
        select coalesce(jsonb_object_agg(c.item_id, jsonb_strip_nulls(jsonb_build_object(
          'marathiName', c.marathi_name, 'englishName', c.english_name, 'category', c.category,
          'typicalQuantity', nullif(c.typical_quantity, ''), 'suggestedQuantities', c.suggested_quantities, 'hidden', c.hidden))), '{}') as value
        from public.catalog c where c.user_id = fid and c.item_id is not null) y) x
    ),
    'bills', (
      select case when x.version = known ->> 'bills' then to_jsonb(x.version)
        else jsonb_build_object('version', x.version, 'value', x.value) end
      from (select md5(y.value::text) as version, y.value from (
        select coalesce(jsonb_object_agg(b.id, b.data), '{}') as value from public.bills b where b.user_id = fid) y) x
    )
  );
end $$;

-- ---------------------------------------------------------------------------
-- Only for the "app" function, which uses the service role
-- ---------------------------------------------------------------------------

/** False when this network address started too many families in the last hour. */
create function public.server_may_start(who text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if private.too_many(who, 'start', 5) then return false; end if;
  insert into private.tries (who, what) values (server_may_start.who, 'start');
  return true;
end $$;

create function public.server_start_family(person uuid, family_name text, person_name text, person_avatar integer) returns void
language sql security definer set search_path = '' as $$
  select private.start_family(person, family_name, person_name, person_avatar, true);
$$;

create function public.server_find_family(code text, who text) returns jsonb
language sql security definer set search_path = '' as $$ select private.find_family(code, who); $$;

create function public.server_add_guest(fid text, person uuid, person_name text, person_avatar integer) returns void
language sql security definer set search_path = '' as $$
  select private.add_member(fid, person, person_name, person_avatar, true);
$$;

/** Saves a family's key. False when the person is not the owner. */
create function public.server_save_key(person uuid, key_kind text, key_provider text, secret text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  fid text;
begin
  select m.family_id into fid from public.family_members m where m.user_id = person and m.role = 'owner';
  if fid is null then return false; end if;
  merge into public.family_keys fk using (select 1) one on fk.family_id = fid and fk.kind = key_kind when matched then delete;
  insert into public.family_keys (family_id, kind, provider, hint, secret_id, added_by)
  values (fid, key_kind, key_provider, right(secret, 4), vault.create_secret(secret), person);
  return true;
end $$;

/** Which AI a person may use now: the family's key first, then MonthBasket's when that is turned on. */
create function public.server_ai_grant(person uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  fid text;
  own record;
  config jsonb;
  used bigint;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select m.family_id into fid from public.family_members m where m.user_id = person;
  if fid is null then return '{"error": "no_family"}'; end if;

  select fk.provider, s.decrypted_secret as secret into own
  from public.family_keys fk join vault.decrypted_secrets s on s.id = fk.secret_id
  where fk.family_id = fid and fk.kind = 'ai';
  if own.secret is not null then
    -- A mistake in the app must not use up a family's money.
    select coalesce(sum(u.uses), 0) into used from public.ai_usage u
    where u.family_id = fid and u.source = 'own' and u.day = today;
    if used >= 200 then return '{"error": "limit"}'; end if;
    return jsonb_build_object('family', fid, 'source', 'own', 'provider', own.provider, 'key', own.secret);
  end if;

  select c.value into config from public.app_config c where c.key = 'platform_ai';
  if not coalesce((config ->> 'enabled')::boolean, false) then return '{"error": "no_key"}'; end if;
  select coalesce(sum(u.uses), 0) into used from public.ai_usage u
  where u.family_id = fid and u.source = 'monthbasket' and u.day >= date_trunc('month', today)::date;
  if used >= (config ->> 'uses_per_month')::integer then return '{"error": "limit"}'; end if;
  return jsonb_build_object('family', fid, 'source', 'monthbasket');
end $$;

create function public.server_ai_used(fid text, ai_source text) returns void
language sql security definer set search_path = '' as $$
  insert into public.ai_usage as u (family_id, source, uses) values (fid, ai_source, 1)
  on conflict (family_id, day, source) do update set uses = u.uses + 1;
$$;

/** Where a person's family shops, and its own key for the price service if it has one. */
create function public.server_price_grant(person uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('store', f.store, 'pincode', f.pincode, 'key', (
    select s.decrypted_secret from public.family_keys fk join vault.decrypted_secrets s on s.id = fk.secret_id
    where fk.family_id = f.id and fk.kind = 'prices'
  ))
  from public.family_members m join public.families f on f.id = m.family_id
  where m.user_id = person;
$$;

/**
 * What families in an area really paid lately, from their bills. Only the middle of at least three families'
 * prices leaves this function, so nobody can tell what one family bought.
 */
create function public.server_area_prices(pin3 text) returns table (key text, rate numeric, families bigint)
language sql stable security definer set search_path = '' as $$
  select paid.key, percentile_cont(0.5) within group (order by paid.rate)::numeric, count(*)
  from (
    -- One price per family, so that a family with many bills does not count more.
    select b.user_id, (line ->> 'per') || ':' || (line ->> 'itemKey') as key, avg((line ->> 'rate')::numeric) as rate
    from public.bills b
    join public.families f on f.id = b.user_id and left(f.pincode, 3) = pin3 and f.currency = 'INR'
    cross join lateral jsonb_array_elements(b.data -> 'lines') line
    where b.updated_at > now() - interval '60 days' and jsonb_typeof(line -> 'rate') = 'number'
      and line ->> 'per' in ('kg', 'pack') and line ->> 'itemKey' not like 'name:%'
    group by 1, 2
  ) paid
  group by paid.key having count(*) >= 3;
$$;

-- New functions are open to everyone until this.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as name, n.nspname as schema, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (n.nspname = 'public' and (p.proname like 'server\_%' or p.proname in (
      'start_family', 'enter_family', 'new_family_code', 'hand_over_family', 'delete_my_account',
      'make_move_code', 'use_move_code', 'app_sync')))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.name);
    if f.proname like 'server\_%' then
      execute format('grant execute on function %s to service_role', f.name);
    elsif f.schema = 'public' or f.proname in ('is_family_member', 'is_family_owner', 'patch_items') then
      execute format('grant execute on function %s to authenticated', f.name);
    end if;
  end loop;
end $$;
