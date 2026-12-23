-- Shopping bills, one row per bill. `data` holds the store, date, total and lines.
-- Bill photos stay on the phone that took them and are never uploaded here.
create table if not exists public.bills (
  user_id text not null default 'default_user',
  id text not null,
  month_key text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- The app has no per-user login: it talks to Supabase with the anon key.
alter table public.bills enable row level security;

drop policy if exists "bills app access" on public.bills;
create policy "bills app access" on public.bills
  for all to anon, authenticated
  using (user_id = 'default_user')
  with check (user_id = 'default_user');

grant select, insert, update, delete on public.bills to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bills'
  ) then
    alter publication supabase_realtime add table public.bills;
  end if;
end $$;
