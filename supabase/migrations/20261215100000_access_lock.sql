-- Lockout for the access code: after 3 wrong codes a visitor is locked out for an hour.
--
-- The counter has to live in a shared place. A counter in the memory of one server instance starts
-- again whenever the host starts another instance, which would let a script keep guessing.
--
-- `client` is never an address: the app stores an HMAC of it, made with a secret that only the server
-- knows. The functions below can be called with the public key, but nobody can build a key for
-- somebody else's address, so nobody can lock others out or reset their own count.

create table public.access_failures (
  client text primary key check (char_length(client) = 64),
  failures integer not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz
);

alter table public.access_failures enable row level security;
-- No policies and no grants: the table is reached only through the functions below.
revoke all on public.access_failures from anon, authenticated;

-- Until when is this client locked out? Null when it is not.
create function public.access_locked(p_client text)
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select locked_until from public.access_failures
  where client = p_client and locked_until > now();
$$;

-- Counts one wrong code. After p_max of them within p_minutes the client is locked for p_minutes.
create function public.access_failed(p_client text, p_max integer, p_minutes integer)
returns table (failures integer, locked_until timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  r public.access_failures;
begin
  if char_length(p_client) <> 64 or p_max not between 1 and 100 or p_minutes not between 1 and 1440 then
    raise exception 'invalid arguments';
  end if;

  -- Old entries are not needed; clearing them here keeps the table small without a scheduled job.
  delete from public.access_failures as f
  where f.window_start < now() - interval '1 day' and (f.locked_until is null or f.locked_until < now());

  insert into public.access_failures as a (client, failures, window_start)
  values (p_client, 1, now())
  on conflict (client) do update set
    failures = case when a.window_start < now() - make_interval(mins => p_minutes) then 1 else a.failures + 1 end,
    window_start = case when a.window_start < now() - make_interval(mins => p_minutes) then now() else a.window_start end,
    -- A new window starts without the lockout of the old one.
    locked_until = case when a.window_start < now() - make_interval(mins => p_minutes) then null else a.locked_until end
  returning * into r;

  if r.failures >= p_max then
    update public.access_failures as a
    set locked_until = now() + make_interval(mins => p_minutes)
    where a.client = p_client
    returning * into r;
  end if;

  return query select r.failures, case when r.locked_until > now() then r.locked_until end;
end;
$$;

-- A right code clears the count of that client.
create function public.access_cleared(p_client text)
returns void
language sql security definer set search_path = ''
as $$
  delete from public.access_failures where client = p_client;
$$;

revoke all on function public.access_locked(text), public.access_failed(text, integer, integer),
  public.access_cleared(text) from public;
grant execute on function public.access_locked(text), public.access_failed(text, integer, integer),
  public.access_cleared(text) to anon, authenticated;
