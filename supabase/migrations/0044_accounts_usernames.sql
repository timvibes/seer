-- 0044 — Accounts, step 2 of the accounts plan (DECISIONS D41): usernames.
--
-- An account (email confirmed, not a guest) has one username, unique across all
-- accounts ignoring upper and lower case ("Anna" = "anna"): 3–20 letters, numbers,
-- dots or underscores. Joining a game takes an account holder's name from here;
-- the name a phone sends is used only for guests. Guests are anonymous logins, as
-- before, and their names only need to fit their game.
--
-- Secrecy: a profile is readable only by its owner. Other players see a username only
-- as `players.display_name`, copied in when they join, as today's typed names are.
-- Email addresses stay in Supabase's own user table and are never exposed.

create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text not null check (username ~ '^[A-Za-z0-9._]{3,20}$'),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_lower_idx on public.profiles (lower(username));

alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles
  for select to authenticated using (user_id = auth.uid());
-- Read only: names are set through set_username below, never written directly.
grant select on public.profiles to authenticated;

-- A guest is an anonymous login; an account has confirmed its email.
create or replace function public.is_account()
returns boolean
language sql
stable
set search_path = public
as $$
  select auth.uid() is not null and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

-- Is this username free (for me)? Also says why a name can't be used.
-- Returns 'free', 'taken' or 'invalid'.
create or replace function public.check_username(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_name !~ '^[A-Za-z0-9._]{3,20}$' then return 'invalid'; end if;
  if exists (select 1 from profiles where lower(username) = lower(v_name) and user_id <> auth.uid()) then
    return 'taken';
  end if;
  return 'free';
end;
$$;

-- Up to three free usernames close to a taken one ("anna" → anna_, anna.7, anna42).
create or replace function public.suggest_usernames(p_name text)
returns setof text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_base text := left(regexp_replace(btrim(coalesce(p_name, '')), '[^A-Za-z0-9._]', '', 'g'), 17);
  v_try text;
  v_found int := 0;
  v_tries int := 0;
begin
  if length(v_base) < 1 then return; end if;
  while v_found < 3 and v_tries < 30 loop
    v_tries := v_tries + 1;
    v_try := case v_tries
      when 1 then v_base || '_'
      when 2 then v_base || '.' || (1 + floor(random() * 9))::int
      else v_base || (10 + floor(random() * 990))::int
    end;
    if length(v_try) between 3 and 20
       and not exists (select 1 from profiles where lower(username) = lower(v_try)) then
      v_found := v_found + 1;
      return next v_try;
    end if;
  end loop;
end;
$$;

-- Choose or change my username (accounts only).
create or replace function public.set_username(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if not public.is_account() then raise exception 'Only accounts have a username'; end if;
  if v_name !~ '^[A-Za-z0-9._]{3,20}$' then
    raise exception 'A username is 3 to 20 letters, numbers, dots or underscores';
  end if;
  begin
    insert into profiles (user_id, username) values (auth.uid(), v_name)
      on conflict (user_id) do update set username = excluded.username;
  exception when unique_violation then
    raise exception 'That username is taken';
  end;
  return v_name;
end;
$$;

-- join_game (from 0043): an account holder joins under their username; a guest under
-- the name they typed. An account without a username yet can't join.
create or replace function public.join_game(p_code text, p_display_name text)
returns public.games
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.games;
  v_name text := btrim(coalesce(p_display_name, ''));
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if public.is_account() then
    select username into v_name from profiles where user_id = auth.uid();
    if v_name is null then raise exception 'Choose a username first'; end if;
  end if;
  if length(v_name) < 1 or length(v_name) > 24 then
    raise exception 'Name must be 1–24 characters';
  end if;

  select * into target from games where code = upper(btrim(p_code));
  if target.id is null then
    raise exception 'No game with code %', p_code;
  end if;

  if exists (select 1 from players where game_id = target.id and user_id = auth.uid() and left_at is not null) then
    raise exception 'You left this game';
  end if;

  if exists (select 1 from players where game_id = target.id and user_id = auth.uid()) then
    if target.status = 'lobby' then
      update players set display_name = v_name
        where game_id = target.id and user_id = auth.uid();
    end if;
    return target;
  end if;

  if target.status <> 'lobby' then
    raise exception 'That game has already started';
  end if;
  if (select count(*) from players where game_id = target.id) >= 20 then
    raise exception 'This game is full (20 players)';
  end if;

  insert into players (game_id, user_id, display_name, seat)
  values (target.id, auth.uid(), v_name,
          (select coalesce(max(seat), 0) + 1 from players where game_id = target.id));

  return target;
end;
$$;

grant execute on function public.is_account() to authenticated;
grant execute on function public.check_username(text) to authenticated;
grant execute on function public.suggest_usernames(text) to authenticated;
grant execute on function public.set_username(text) to authenticated;
