-- 0040_seat_claims_and_plan.sql
-- Players pick their own seat, and the tale's cards + house rules reach phones while
-- everyone gathers (Tim, 2026-11-15; DECISIONS D27, redesign stage 2d).
--
-- What becomes public within the game:
--   games.player_count  — how many seats the GM planned (so phones can offer 1..N);
--   games.settings      — the house rules, from Gather on (they were already readable
--                         after the deal; nothing secret in them);
--   players.claimed_seat — the seat number a player tapped (or the GM gave them).
-- The deck's counts (0038) can now be published at Gather: they are checked against
-- the PLANNED number of players, since not everyone has joined yet.
-- Additive for the current app: it never reads these, and join_game is unchanged.

alter table public.games add column if not exists player_count int;
alter table public.players add column if not exists claimed_seat int;

-- One player per seat: two phones tapping the same number at once can't both win.
create unique index if not exists players_claimed_seat_unique
  on public.players (game_id, claimed_seat) where claimed_seat is not null;

-- Host publishes the plan when the players gather: the number of seats and the house
-- rules. Lobby only.
create or replace function public.publish_setup(p_game_id uuid, p_player_count int, p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host   uuid;
  v_status text;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can set up the game'; end if;
  if v_status <> 'lobby' then raise exception 'The setup is fixed once the cards are dealt'; end if;
  if p_player_count is null or p_player_count < 2 or p_player_count > 20 then
    raise exception 'Between 2 and 20 players';
  end if;
  if p_settings is not null and jsonb_typeof(p_settings) <> 'object' then
    raise exception 'House rules must be a list of settings';
  end if;
  update games set player_count = p_player_count, settings = coalesce(p_settings, settings)
    where id = p_game_id;
end;
$$;

-- A player claims a seat (the number in front of them), or clears it with null. The
-- host may also place any player (p_player_id), to fix a wrong claim. Lobby only, a
-- seat within the plan, and never a seat someone else holds.
create or replace function public.claim_seat(p_game_id uuid, p_seat int, p_player_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host   uuid;
  v_status text;
  v_count  int;
  v_player uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select host_user_id, status, player_count into v_host, v_status, v_count from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_status <> 'lobby' then raise exception 'Seats are fixed once the cards are dealt'; end if;

  if p_player_id is null then
    select id into v_player from players where game_id = p_game_id and user_id = auth.uid();
    if v_player is null then raise exception 'You are not in this game'; end if;
  else
    if v_host is distinct from auth.uid() then raise exception 'Only the host can seat another player'; end if;
    select id into v_player from players where game_id = p_game_id and id = p_player_id;
    if v_player is null then raise exception 'No such player in this game'; end if;
  end if;

  if p_seat is not null then
    if p_seat < 1 or p_seat > coalesce(v_count, 20) then raise exception 'No seat %', p_seat; end if;
    if exists (select 1 from players where game_id = p_game_id and claimed_seat = p_seat and id <> v_player) then
      raise exception 'Seat % is taken', p_seat;
    end if;
  end if;
  update players set claimed_seat = p_seat where id = v_player;
end;
$$;

-- The deck for phones (as 0038), but checked against the planned number of seats when
-- there is one — so it can be shown while players are still arriving. Phones no longer
-- move on when it arrives: the deck is simply there to browse.
create or replace function public.publish_deck(p_game_id uuid, p_deck jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host    uuid;
  v_status  text;
  v_players int;
  v_total   int;
begin
  select host_user_id, status, player_count into v_host, v_status, v_players from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can introduce the tale'; end if;
  if v_status <> 'lobby' then raise exception 'The tale is introduced before the deal'; end if;
  if jsonb_typeof(p_deck) is distinct from 'object' then raise exception 'The deck must be a list of counts'; end if;
  if exists (select 1 from jsonb_object_keys(p_deck) k where k not in (select key from roles)) then
    raise exception 'Unknown role in the deck';
  end if;
  if exists (
    select 1 from jsonb_each(p_deck) e
    where jsonb_typeof(e.value) <> 'number' or (e.value)::numeric <> floor((e.value)::numeric) or (e.value)::int < 0
  ) then
    raise exception 'Deck counts must be whole numbers';
  end if;

  if v_players is null then
    select count(*) into v_players from players where game_id = p_game_id;
  end if;
  select coalesce(sum((e.value)::int), 0) into v_total from jsonb_each(p_deck) e;
  if v_total <> 2 * v_players then
    raise exception 'The deck has % cards; % players need %', v_total, v_players, 2 * v_players;
  end if;

  update games set deck = p_deck where id = p_game_id;
end;
$$;

-- Confirming the seats (as 0038) now always marks the table seated.
create or replace function public.set_seat_order(p_game_id uuid, p_player_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host uuid;
  i      int;
begin
  select host_user_id into v_host from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can set the seating order'; end if;

  for i in 1 .. coalesce(array_length(p_player_ids, 1), 0) loop
    update players set seat = i where id = p_player_ids[i] and game_id = p_game_id;
  end loop;
  update games set setup_stage = 'seated' where id = p_game_id;
end;
$$;

grant execute on function public.publish_setup(uuid, int, jsonb) to authenticated;
grant execute on function public.claim_seat(uuid, int, uuid) to authenticated;
