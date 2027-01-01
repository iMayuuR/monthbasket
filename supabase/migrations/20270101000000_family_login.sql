-- Family login: only signed-in members of a family can read or change its lists.
--
-- Every data table keeps its `user_id` column, which now holds the family's id.
-- The family that owns the existing lists keeps the old id 'default_user', so no row moves.
-- Its invite code is made here; read it with
--   select invite_code from public.families where id = 'default_user';
-- The first person who joins a family that has no owner becomes its owner.

create schema if not exists private;
grant usage on schema private to authenticated;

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

revoke all on function private.new_invite_code() from public;
revoke all on function private.is_family_member(text) from public;
revoke all on function private.is_family_owner(text) from public;
grant execute on function private.is_family_member(text) to authenticated;
grant execute on function private.is_family_owner(text) to authenticated;

-- The family that already owns every list.
insert into public.families (id, name, invite_code)
values ('default_user', 'Our family', private.new_invite_code())
on conflict (id) do nothing;

alter table public.families enable row level security;
alter table public.family_members enable row level security;

drop policy if exists "members read their family" on public.families;
create policy "members read their family" on public.families
  for select to authenticated using (private.is_family_member(id));

drop policy if exists "owners rename their family" on public.families;
create policy "owners rename their family" on public.families
  for update to authenticated using (private.is_family_owner(id)) with check (private.is_family_owner(id));

drop policy if exists "members see each other" on public.family_members;
create policy "members see each other" on public.family_members
  for select to authenticated using (private.is_family_member(family_id));

drop policy if exists "members change their own name" on public.family_members;
create policy "members change their own name" on public.family_members
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Anyone may leave; an owner may also remove others.
drop policy if exists "leave or remove" on public.family_members;
create policy "leave or remove" on public.family_members
  for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_family_owner(family_id));

revoke all on public.families, public.family_members from anon;
grant select, update (name) on public.families to authenticated;
grant select, delete on public.family_members to authenticated;
grant update (display_name) on public.family_members to authenticated;

-- Joining and starting a family go through these two, so nobody can add themselves to a family
-- without its code, or make themselves owner.
create or replace function public.join_family(code text, display_name text default null)
returns public.families
language plpgsql volatile security definer set search_path = '' as $$
declare
  fam public.families;
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  select * into fam from public.families f
  where f.invite_code = upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  if fam.id is null then
    raise exception 'That family code is not right' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.family_members m where m.user_id = me and m.family_id <> fam.id) then
    raise exception 'You are already in another family' using errcode = '23505';
  end if;
  insert into public.family_members (family_id, user_id, role, display_name)
  values (
    fam.id, me,
    case when exists (select 1 from public.family_members m where m.family_id = fam.id and m.role = 'owner')
      then 'member' else 'owner' end,
    nullif(left(trim(display_name), 60), '')
  )
  on conflict (family_id, user_id) do nothing;
  return fam;
end;
$$;

create or replace function public.create_family(family_name text, display_name text default null)
returns public.families
language plpgsql volatile security definer set search_path = '' as $$
declare
  fam public.families;
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  if exists (select 1 from public.family_members m where m.user_id = me) then
    raise exception 'You are already in a family' using errcode = '23505';
  end if;
  insert into public.families (name, invite_code, created_by)
  values (coalesce(nullif(left(trim(family_name), 60), ''), 'Our family'), private.new_invite_code(), me)
  returning * into fam;
  insert into public.family_members (family_id, user_id, role, display_name)
  values (fam.id, me, 'owner', nullif(left(trim(display_name), 60), ''));
  return fam;
end;
$$;

-- A new code stops the old one from working, for when it was shared too widely.
create or replace function public.new_family_code()
returns text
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

revoke all on function public.join_family(text, text) from public, anon;
revoke all on function public.create_family(text, text) from public, anon;
revoke all on function public.new_family_code() from public, anon;
grant execute on function public.join_family(text, text) to authenticated;
grant execute on function public.create_family(text, text) to authenticated;
grant execute on function public.new_family_code() to authenticated;

-- The lists, prices, catalog and bills: family members only, and nobody signed out.
do $$
declare t text;
begin
  foreach t in array array['months', 'prices', 'catalog', 'bills'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "bills app access" on public.%I', t);
    execute format('drop policy if exists "family members" on public.%I', t);
    execute format(
      'create policy "family members" on public.%I for all to authenticated
         using (private.is_family_member(user_id)) with check (private.is_family_member(user_id))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Supabase's helper that turns on row security for new tables runs by itself.
-- Nobody needs to call it through the API.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- Other devices hear about changes through Realtime, which applies the policies above.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'family_members'
  ) then
    alter publication supabase_realtime add table public.family_members;
  end if;
end $$;
