-- Safe to run on a new project and on the existing one.

create table if not exists months (
  id serial primary key,
  user_id text not null default 'default_user',
  month_key text not null,
  items text not null default '[]',
  budget real,
  updated_at timestamptz default now(),
  unique (user_id, month_key)
);

create table if not exists prices (
  id serial primary key,
  user_id text not null default 'default_user' unique,
  prices text not null default '{}',
  updated_at timestamptz default now()
);

create table if not exists catalog (
  id serial primary key,
  user_id text not null default 'default_user',
  marathi_name text not null,
  english_name text not null,
  category text not null,
  typical_quantity text,
  created_at timestamptz default now()
);

-- item_id is the app's own id for the item. Rows without one are from the old app,
-- which gets them converted the first time a device syncs.
alter table catalog add column if not exists item_id bigint;
alter table catalog add column if not exists hidden boolean not null default false;
alter table catalog add column if not exists suggested_quantities text;
create unique index if not exists catalog_user_item on catalog (user_id, item_id);

do $$
declare t text;
begin
  foreach t in array array['months', 'prices', 'catalog'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
