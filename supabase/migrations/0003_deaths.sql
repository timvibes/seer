-- 0003_deaths.sql
-- Death-recording (v1, GM-driven): the host records a hit on a player, which
-- kills their active card and flips the reserve up; a second hit ends them.
-- Plus an undo, and a start_game transition (dealing -> in_play).

-- Order kills so undo knows which to reverse.
alter table public.cards add column killed_at timestamptz;

-- Host records a hit: active card dies, reserve flips up (or player is fully out).
create or replace function public.kill_active_card(p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game    uuid;
  v_host    uuid;
  v_active  uuid;
  v_reserve uuid;
begin
  select game_id into v_game from players where id = p_player_id;
  if v_game is null then raise exception 'Player not found'; end if;
  select host_user_id into v_host from games where id = v_game;
  if v_host <> auth.uid() then raise exception 'Only the host can record deaths'; end if;

  select id into v_active
  from cards where player_id = p_player_id and is_active = true and killed = false;
  if v_active is null then raise exception 'No active card (player already out?)'; end if;

  update cards set killed = true, is_active = false, killed_at = now() where id = v_active;

  -- Flip the reserve up if one is still alive; otherwise the player is fully out.
  select id into v_reserve
  from cards where player_id = p_player_id and killed = false limit 1;
  if v_reserve is not null then
    update cards set is_active = true where id = v_reserve;
  end if;
end;
$$;

-- Host undoes the most recent hit on a player.
create or replace function public.undo_last_kill(p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game uuid;
  v_host uuid;
  v_last uuid;
begin
  select game_id into v_game from players where id = p_player_id;
  if v_game is null then raise exception 'Player not found'; end if;
  select host_user_id into v_host from games where id = v_game;
  if v_host <> auth.uid() then raise exception 'Only the host can undo'; end if;

  select id into v_last
  from cards where player_id = p_player_id and killed = true
  order by killed_at desc nulls last limit 1;
  if v_last is null then raise exception 'Nothing to undo'; end if;

  -- Whatever is active now goes back to reserve; the last-killed card returns as active.
  update cards set is_active = false where player_id = p_player_id and is_active = true;
  update cards set killed = false, is_active = true, killed_at = null where id = v_last;
end;
$$;

-- Host starts the game: dealing -> in_play (locks the deal).
create or replace function public.start_game(p_game_id uuid)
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
  if v_host <> auth.uid() then raise exception 'Only the host can start'; end if;
  if v_status <> 'dealing' then raise exception 'Game is not in the dealing state'; end if;
  update games set status = 'in_play' where id = p_game_id;
end;
$$;

grant execute on function public.kill_active_card(uuid) to authenticated;
grant execute on function public.undo_last_kill(uuid)   to authenticated;
grant execute on function public.start_game(uuid)       to authenticated;
