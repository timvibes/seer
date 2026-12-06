-- 0043_your_games.sql — Your games, quitting, and ending idle games (DECISIONS D40).
--
-- The start screen lists every game you're in instead of jumping into one, and
-- each game can be quit from there (Tim, 2026-12-06):
--   * games.last_activity_at: the last time anything happened in the game: any
--     change to the game row (every recorded step moves committed_seq; status and
--     setup changes too).
--   * my_games(): the caller's games with their status, for the list (read-only).
--   * end_idle_games(), hourly via pg_cron: games idle for 24 hours end
--     ("Ended · 24 h without play"). Only the
--     caller's own cards come back (as the cards table already allows them), with
--     night_shown so the list never shows a card lost before the GM's news.
--   * quit_game(): in the lobby or deal, you leave (as before). In a running game
--     your remaining cards die with the cause 'left', which is in no role's
--     on_death_fires_on, so nothing triggers: no shot, no link, no curse. You're
--     marked as left and can't rejoin.
--   * join_game(): refuses a player who left.
-- Additive for the current app: it never reads the new columns.

alter table public.games add column if not exists last_activity_at timestamptz not null default now();
alter table public.players add column if not exists left_at timestamptz;

-- my_games() finds a caller's games by who runs them and who plays in them.
create index if not exists games_host_user_id_idx on public.games (host_user_id);
create index if not exists players_user_id_idx on public.players (user_id);

create or replace function public.games_touch()
returns trigger
language plpgsql
as $$
begin
  new.last_activity_at := now();
  return new;
end;
$$;
drop trigger if exists games_touch on public.games;
create trigger games_touch before update on public.games
  for each row execute function public.games_touch();

-- (Not on players: touching the game row from a player change made a player's
-- seat claim or card pick wait on the GM's deal and deadlock. Every step that
-- matters already changes the game row.)
drop trigger if exists players_touch_game on public.players;
drop function if exists public.players_touch_game();

drop function if exists public.my_games();
create or replace function public.my_games()
returns table (
  id uuid,
  code text,
  status text,
  scenario text,
  phase_kind text,
  phase_number int,
  is_host boolean,
  seat int,
  joined int,
  player_count int,
  result text,
  night_shown boolean,
  last_activity_at timestamptz,
  my_cards jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;

  return query
  with mine as (
    select g.*, true as host, null::uuid as player_id, null::int as my_seat
      from games g where g.host_user_id = auth.uid()
    union all
    select g.*, false, p.id, p.seat
      from players p join games g on g.id = p.game_id
      where p.user_id = auth.uid() and p.left_at is null
  ),
  ranked as (
    select m.*, row_number() over (partition by (m.status = 'ended') order by m.last_activity_at desc) as rn
      from mine m
  )
  select r.id, r.code, r.status, r.scenario, r.phase_kind, r.phase_number::int, r.host, r.my_seat,
         (select count(*)::int from players p where p.game_id = r.id and p.left_at is null),
         r.player_count, r.result, r.night_shown, r.last_activity_at,
         case when r.player_id is null then null else
           (select coalesce(jsonb_agg(jsonb_build_object('role', c.role, 'is_active', c.is_active,
                                                         'killed', c.killed, 'base_active', c.base_active)
                                      order by c.base_active desc), '[]'::jsonb)
              from cards c where c.player_id = r.player_id)
         end
    from ranked r
    where r.status <> 'ended' or r.rn <= 10
    order by (r.status = 'ended'), r.last_activity_at desc;
end;
$$;
grant execute on function public.my_games() to authenticated;

-- Games with nothing for 24 hours end on their own, checked once an hour by the
-- database's scheduler (pg_cron). (A first version did this inside my_games, on
-- every start screen; those writes slowed the database for everyone else.)
create or replace function public.end_idle_games()
returns void
language sql
security definer
set search_path = public
as $$
  update games set status = 'ended', result = 'Ended · 24 h without play'
    where status <> 'ended' and last_activity_at < now() - interval '24 hours';
$$;
revoke execute on function public.end_idle_games() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('end-idle-games', '23 * * * *', 'select public.end_idle_games()');

create or replace function public.quit_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_player uuid;
begin
  select status into v_status from games where id = p_game_id;
  if v_status is null then raise exception 'Game not found'; end if;
  select id into v_player from players
    where game_id = p_game_id and user_id = auth.uid() and left_at is null;
  if v_player is null then raise exception 'You''re not in this game'; end if;

  if v_status in ('lobby', 'dealing') then
    delete from players where id = v_player;
    return;
  end if;
  if v_status = 'ended' then raise exception 'This game has ended'; end if;

  -- In play: every card still alive dies, cause 'left'. Nothing triggers.
  for i in 1..2 loop
    exit when not exists (select 1 from cards where player_id = v_player and not killed);
    perform record_death(p_game_id, v_player, 'left');
  end loop;
  update players set left_at = now() where id = v_player;
end;
$$;
grant execute on function public.quit_game(uuid) to authenticated;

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
