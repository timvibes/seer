-- 0009_death_cause.sql
-- Cross-cutting foundation for the engine (D12): every death now records its
-- `cause`, stored in the death event's payload. This is what the on-death
-- abilities (E3) and win conditions (E6) key off. Card-state derivation
-- (materialize_game / preview_state) counts deaths regardless of cause, so it
-- is unchanged — only the recorded payload grows a field.

drop function if exists public.kill_active_card(uuid);

create or replace function public.kill_active_card(p_player_id uuid, p_cause text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game     uuid;
  v_host     uuid;
  v_deaths   int;
  v_next_seq int;
begin
  if p_cause not in (
    'day_vote', 'day_sacrifice', 'wolf_pack_night', 'witch_kill',
    'priest', 'hunter_shot', 'bbw_shot', 'charm_link'
  ) then
    raise exception 'Unknown death cause: %', p_cause;
  end if;

  select game_id into v_game from players where id = p_player_id;
  if v_game is null then raise exception 'Player not found'; end if;
  select host_user_id into v_host from games where id = v_game;
  if v_host <> auth.uid() then raise exception 'Only the host can record deaths'; end if;

  select count(*) into v_deaths from game_events
    where game_id = v_game and type = 'death' and (payload->>'player_id')::uuid = p_player_id;
  if v_deaths >= 2 then raise exception 'Player already out'; end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = v_game;
  insert into game_events (game_id, seq, type, payload)
    values (v_game, v_next_seq, 'death',
            jsonb_build_object('player_id', p_player_id, 'cause', p_cause));

  perform materialize_game(v_game, v_next_seq);
  update games set committed_seq = v_next_seq where id = v_game;
end;
$$;

grant execute on function public.kill_active_card(uuid, text) to authenticated;
