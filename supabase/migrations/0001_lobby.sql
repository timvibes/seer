-- 0001_lobby.sql
-- Lobby foundation: games + players tables, Row-Level Security, and the
-- secure create/join functions. This establishes the membership-based access
-- pattern (DECISIONS D7) that will later protect secret card data (D1).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per room a GM creates.
create table public.games (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  host_user_id uuid not null references auth.users (id) default auth.uid(),
  status       text not null default 'lobby',
  created_at   timestamptz not null default now()
);

-- One row per person who joins a game.
create table public.players (
  id           uuid primary key default gen_random_uuid(),
  game_id      uuid not null references public.games (id) on delete cascade,
  user_id      uuid not null references auth.users (id) default auth.uid(),
  display_name text not null,
  created_at   timestamptz not null default now(),
  unique (game_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Row-Level Security: deny by default, then grant read access to members only.
-- ---------------------------------------------------------------------------

alter table public.games   enable row level security;
alter table public.players enable row level security;

-- Is the current user a member (host or player) of this game?
-- SECURITY DEFINER so it can look past RLS and avoid recursive policy checks.
create or replace function public.is_game_member(g uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from games   where id = g       and host_user_id = auth.uid())
      or exists (select 1 from players where game_id = g and user_id      = auth.uid());
$$;

-- Read policies (writes happen only through the functions below).
create policy "members can read their game"
  on public.games for select
  using (is_game_member(id));

create policy "members can read players in their game"
  on public.players for select
  using (is_game_member(game_id));

-- ---------------------------------------------------------------------------
-- Secure actions (functions), so codes can't be forged or enumerated.
-- ---------------------------------------------------------------------------

-- Create a game with a server-generated unique 4-character code.
create or replace function public.create_game()
returns public.games
language plpgsql
security definer
set search_path = public
as $$
declare
  new_code text;
  new_game public.games;
begin
  loop
    new_code := upper(substr(md5(random()::text), 1, 4));
    exit when not exists (select 1 from games where code = new_code);
  end loop;

  insert into games (code, host_user_id)
  values (new_code, auth.uid())
  returning * into new_game;

  return new_game;
end;
$$;

-- Join a game by code; adds the caller as a player. Re-joining just updates the name.
create or replace function public.join_game(p_code text, p_display_name text)
returns public.games
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.games;
begin
  select * into target from games where code = upper(p_code);
  if target.id is null then
    raise exception 'No game with code %', p_code;
  end if;

  insert into players (game_id, user_id, display_name)
  values (target.id, auth.uid(), p_display_name)
  on conflict (game_id, user_id) do update set display_name = excluded.display_name;

  return target;
end;
$$;

grant execute on function public.create_game()            to authenticated;
grant execute on function public.join_game(text, text)    to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: let the GM's lobby update live as players join.
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.games;
