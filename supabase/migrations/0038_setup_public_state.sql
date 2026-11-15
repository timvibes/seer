-- 0038_setup_public_state.sql
-- What players' phones may know during the setup (DECISIONS D27, redesign stage 2b).
-- All three are PUBLIC to everyone in the game, by design:
--   scenario     — the tale, so every phone wears its look (Gravewatch → Grimm);
--   deck         — the deck's role counts, published when the GM introduces the tale
--                  (DESIGN.md §0, the setup: the deck list is public because the night
--                  calls already name every role). Counts only: never who holds what,
--                  never which cards have died;
--   setup_stage  — where the setup is, so phones move on with the GM:
--                  null → 'seated' (seats confirmed) → 'introduced' (deck shown).
-- Additive: the current app never reads or writes these columns.

alter table public.games add column if not exists scenario text;
alter table public.games add column if not exists deck jsonb;
alter table public.games add column if not exists setup_stage text;

-- Host sets the tale (on "Next" from the tale screen). Lobby only.
create or replace function public.set_game_scenario(p_game_id uuid, p_scenario text)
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
  if v_host is distinct from auth.uid() then raise exception 'Only the host can choose the tale'; end if;
  if v_status <> 'lobby' then raise exception 'The tale is set before the deal'; end if;
  if p_scenario not in ('standard', 'blood_moon', 'gravewatch') then raise exception 'Unknown tale'; end if;
  update games set scenario = p_scenario where id = p_game_id;
end;
$$;

-- Host publishes the deck for "Introduce the tale": {"werewolf":2,"seer":1,…,"villager":6}.
-- Every key must be a role, every count a whole number, and the cards must add up to
-- two per player in the game right now. Lobby only.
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
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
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

  select count(*) into v_players from players where game_id = p_game_id;
  select coalesce(sum((e.value)::int), 0) into v_total from jsonb_each(p_deck) e;
  if v_total <> 2 * v_players then
    raise exception 'The deck has % cards; % players need %', v_total, v_players, 2 * v_players;
  end if;

  update games set deck = p_deck, setup_stage = 'introduced' where id = p_game_id;
end;
$$;

-- Host reorders the table: seats become 1..N in the given order (as 0023), and the
-- setup moves to 'seated' so players' phones show their seat. Kept by create-or-replace:
-- its grant. The host check now uses `is distinct from` (D22).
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
  update games set setup_stage = coalesce(setup_stage, 'seated') where id = p_game_id;
end;
$$;

grant execute on function public.set_game_scenario(uuid, text) to authenticated;
grant execute on function public.publish_deck(uuid, jsonb) to authenticated;
