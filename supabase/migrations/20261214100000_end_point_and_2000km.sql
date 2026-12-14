-- Optional end point, and target distances up to 2000 km.
alter table public.routes
  add column end_label text check (char_length(end_label) <= 200),
  add column end_lng double precision check (end_lng between -180 and 180),
  add column end_lat double precision check (end_lat between -90 and 90),
  add constraint routes_end_complete check (num_nulls(end_label, end_lng, end_lat) in (0, 3));

alter table public.routes drop constraint routes_target_distance_m_check;
alter table public.routes add constraint routes_target_distance_m_check
  check (target_distance_m between 1000 and 2000000);

grant insert (end_label, end_lng, end_lat) on public.routes to authenticated;

drop function public.get_shared_route(text);
create function public.get_shared_route(p_share_id text)
returns table (
  share_id text, name text, start_label text,
  start_lng double precision, start_lat double precision,
  end_label text, end_lng double precision, end_lat double precision,
  target_distance_m integer, distance_m integer, duration_s integer,
  ascent_m integer, geometry jsonb, surfaces jsonb, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select r.share_id, r.name, r.start_label, r.start_lng, r.start_lat,
         r.end_label, r.end_lng, r.end_lat,
         r.target_distance_m, r.distance_m, r.duration_s, r.ascent_m,
         r.geometry, r.surfaces, r.created_at
  from public.routes r
  where r.share_id = p_share_id;
$$;

revoke all on function public.get_shared_route(text) from public;
grant execute on function public.get_shared_route(text) to anon, authenticated;
