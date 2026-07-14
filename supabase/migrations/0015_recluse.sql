-- 0015_recluse.sql
-- Village Recluse protection: the FIRST time the Recluse is voted out (cause
-- day_vote) while its Recluse card is active, it is NOT killed — instead a
-- 'recluse_reveal' event is logged (reversible) and its identity is revealed
-- (GM announces). The protection is then spent; later votes kill normally.
-- Applies to day_vote only. Replaces the 0009 kill_active_card.

create or replace function public.kill_active_card(p_player_id uuid, p_cause text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game         uuid;
  v_host         uuid;
  v_deaths       int;
  v_next_seq     int;
  v_active_role  text;
  v_recluse_used boolean;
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

  -- Village Recluse survives its first day vote-out: log a reveal, no kill.
  if p_cause = 'day_vote' then
    select role into v_active_role
      from cards where player_id = p_player_id and is_active = true and killed = false;
    if v_active_role = 'village_recluse' then
      select exists (select 1 from game_events
                     where game_id = v_game and type = 'recluse_reveal'
                       and (payload->>'player_id')::uuid = p_player_id)
        into v_recluse_used;
      if not v_recluse_used then
        select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = v_game;
        insert into game_events (game_id, seq, type, payload)
          values (v_game, v_next_seq, 'recluse_reveal',
                  jsonb_build_object('player_id', p_player_id));
        update games set committed_seq = v_next_seq where id = v_game;
        return;
      end if;
    end if;
  end if;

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
