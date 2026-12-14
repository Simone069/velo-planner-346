-- Saved cycling routes. Users live in Supabase's auth.users.
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 32 hex characters (122 random bits): the unguessable part of the public link.
  share_id text not null unique default replace(gen_random_uuid()::text, '-', ''),
  name text not null check (char_length(name) between 1 and 120),
  start_label text not null check (char_length(start_label) <= 200),
  start_lng double precision not null check (start_lng between -180 and 180),
  start_lat double precision not null check (start_lat between -90 and 90),
  target_distance_m integer not null check (target_distance_m between 1000 and 100000),
  distance_m integer not null check (distance_m > 0),
  duration_s integer not null check (duration_s > 0),
  ascent_m integer check (ascent_m >= 0),
  -- Array of [lng, lat] or [lng, lat, elevation].
  geometry jsonb not null check (
    jsonb_typeof(geometry) = 'array'
    and jsonb_array_length(geometry) between 2 and 20000
    and pg_column_size(geometry) <= 1000000
    -- every entry is an array that starts with two numbers
    and not jsonb_path_exists(geometry,
      'strict $[*] ? (@.type() != "array" || @.size() < 2 || @[0].type() != "number" || @[1].type() != "number")')
  ),
  -- Metres per way category, for the "what you ride on" breakdown.
  surfaces jsonb not null default '{}'::jsonb check (
    jsonb_typeof(surfaces) = 'object' and pg_column_size(surfaces) <= 2000
  ),
  created_at timestamptz not null default now()
);

create index routes_user_created_idx on public.routes (user_id, created_at desc);

alter table public.routes enable row level security;

-- Owners only. There is deliberately no public select policy: it would let
-- anyone list every saved route. Link sharing goes through the function below.
create policy "read own routes" on public.routes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own routes" on public.routes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "delete own routes" on public.routes
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.routes from anon, authenticated;
grant select, delete on public.routes to authenticated;
-- Column grant: clients cannot choose id, share_id or created_at.
grant insert (user_id, name, start_label, start_lng, start_lat, target_distance_m,
  distance_m, duration_s, ascent_m, geometry, surfaces)
  on public.routes to authenticated;

-- Returns exactly one route for a known share id, without owner identity.
create function public.get_shared_route(p_share_id text)
returns table (
  share_id text, name text, start_label text,
  start_lng double precision, start_lat double precision,
  target_distance_m integer, distance_m integer, duration_s integer,
  ascent_m integer, geometry jsonb, surfaces jsonb, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select r.share_id, r.name, r.start_label, r.start_lng, r.start_lat,
         r.target_distance_m, r.distance_m, r.duration_s, r.ascent_m,
         r.geometry, r.surfaces, r.created_at
  from public.routes r
  where r.share_id = p_share_id;
$$;

revoke all on function public.get_shared_route(text) from public;
grant execute on function public.get_shared_route(text) to anon, authenticated;
