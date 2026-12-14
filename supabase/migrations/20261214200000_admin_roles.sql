-- Roles and a sign-in log. Passwords and sessions stay in Supabase's auth.users;
-- this adds the app's own data next to it.
--
-- The first admin is made once, by hand, in the SQL editor:
--   update public.profiles set role = 'admin' where email = 'you@example.com';
-- From then on, admins promote and demote each other in the app.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  last_sign_in_at timestamptz
);

-- One row per successful sign-in. No IP address or browser is kept.
create table public.login_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
create index login_events_created_idx on public.login_events (created_at desc);

-- The role is read from this table, never from user-editable token metadata.
create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.login_events enable row level security;

create policy "read own profile, or all as admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

-- Admins change other people's roles. Nobody changes their own, so the admin who
-- acts always stays an admin and the last admin cannot lock everyone out.
create policy "admins change other roles" on public.profiles
  for update to authenticated
  using (public.is_admin() and id <> (select auth.uid()))
  with check (public.is_admin() and id <> (select auth.uid()));

create policy "admins read the sign-in log" on public.login_events
  for select to authenticated using (public.is_admin());

revoke all on public.profiles, public.login_events from anon, authenticated;
grant select on public.profiles, public.login_events to authenticated;
-- Column grant: the only thing a client can ever change is the role.
grant update (role) on public.profiles to authenticated;

-- A profile for every new account...
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ...and one log row per sign-in. Supabase sets last_sign_in_at on every sign-in, by
-- password or by confirmation link, so the log cannot be written or skipped by a client.
create function public.log_sign_in()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.login_events (user_id, email)
  values (new.id, coalesce(new.email, ''));
  update public.profiles set last_sign_in_at = new.last_sign_in_at where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_signed_in
  after update of last_sign_in_at on auth.users
  for each row
  when (new.last_sign_in_at is distinct from old.last_sign_in_at)
  execute function public.log_sign_in();

revoke all on function public.handle_new_user(), public.log_sign_in() from public;

-- Accounts that exist already.
insert into public.profiles (id, email, last_sign_in_at)
select id, coalesce(email, ''), last_sign_in_at from auth.users
on conflict (id) do nothing;
