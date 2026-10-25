-- 0029_one_card_per_night.sql — a player loses at most one card per night
-- (DECISIONS D23, GAME_RULES "At most one card per player per night").
--
-- Every night attack hits the player's active card, and a card can only die once:
-- the FIRST hit in night order kills it and sets the cause; later hits on that
-- player are dropped. A Witch kill potion spent on an already-hit player is still
-- used up (the night payload keeps witch_kill_target, which is what marks it spent).
-- Previously wolves + Witch on one player removed both of their cards.
--
-- Only the death list changes; everything else is resolve_night as of 0025, with
-- the null-safe host check from 0027.

create or replace function public.resolve_night(p_game_id uuid, p_inputs jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host         uuid;
  v_status       text;
  v_kind         text;
  v_number       int;
  v_committed    int;
  v_settings     jsonb;
  v_seq          int;
  v_guardian     uuid;
  v_wolf         uuid;
  v_witch_save   boolean;
  v_witch_kill   uuid;
  v_save_used    boolean;
  v_kill_used    boolean;
  v_last_guard   text;
  v_no_first_kill boolean;
  v_pack_dies    boolean;
  v_hits         jsonb := '[]'::jsonb; -- every hit, in night order
  v_hit          jsonb;
  v_deaths       jsonb := '[]'::jsonb; -- the first hit per player only
  v_death        jsonb;
begin
  select host_user_id, status, phase_kind, phase_number, committed_seq, settings
    into v_host, v_status, v_kind, v_number, v_committed, v_settings
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can resolve the night'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'night' then raise exception 'Not a night phase'; end if;

  v_guardian   := nullif(p_inputs->>'guardian_target', '')::uuid;
  v_wolf       := nullif(p_inputs->>'wolf_victim', '')::uuid;
  v_witch_save := coalesce((p_inputs->>'witch_save')::boolean, false);
  v_witch_kill := nullif(p_inputs->>'witch_kill_target', '')::uuid;
  v_no_first_kill := coalesce((v_settings->>'no_first_night_kill')::boolean, false);

  select exists (select 1 from game_events where game_id = p_game_id and type = 'night'
                   and (payload->>'witch_save')::boolean is true) into v_save_used;
  select exists (select 1 from game_events where game_id = p_game_id and type = 'night'
                   and coalesce(payload->>'witch_kill_target', '') <> '') into v_kill_used;
  if v_witch_save and v_save_used then raise exception 'Witch save potion already used'; end if;
  if v_witch_kill is not null and v_kill_used then raise exception 'Witch kill potion already used'; end if;
  if v_witch_save and v_witch_kill is not null then
    raise exception 'Witch may use only one potion per night';
  end if;

  select payload->>'guardian_target' into v_last_guard
    from game_events where game_id = p_game_id and type = 'night' order by seq desc limit 1;
  if v_guardian is not null and v_last_guard is not null and v_guardian::text = v_last_guard then
    raise exception 'Guardian cannot protect the same player two nights running';
  end if;

  -- The night's hits, in night order: the pack (step ②), then the Witch (④).
  v_pack_dies := v_wolf is not null
                 and (v_guardian is distinct from v_wolf)
                 and not v_witch_save
                 and not (v_no_first_kill and v_number = 1);
  if v_pack_dies then
    v_hits := v_hits || jsonb_build_array(
      jsonb_build_object('player_id', v_wolf, 'cause', 'wolf_pack_night'));
  end if;
  if v_witch_kill is not null then
    v_hits := v_hits || jsonb_build_array(
      jsonb_build_object('player_id', v_witch_kill, 'cause', 'witch_kill'));
  end if;

  -- One card per player per night: keep only the first hit on each player.
  for v_hit in select * from jsonb_array_elements(v_hits) loop
    if not v_deaths @> jsonb_build_array(jsonb_build_object('player_id', v_hit->'player_id')) then
      v_deaths := v_deaths || jsonb_build_array(v_hit);
    end if;
  end loop;

  v_seq := v_committed;

  v_seq := v_seq + 1;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_seq, 'night', p_inputs || jsonb_build_object('deaths', v_deaths));

  v_seq := v_seq + 1;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_seq, 'phase', jsonb_build_object('kind', 'day', 'number', v_number));

  for v_death in select * from jsonb_array_elements(v_deaths) loop
    v_seq := v_seq + 1;
    insert into game_events (game_id, seq, type, payload)
      values (p_game_id, v_seq, 'death', v_death);
  end loop;

  perform materialize_game(p_game_id, v_seq);
  update games set phase_kind = 'day', phase_number = v_number, committed_seq = v_seq,
                   night_shown = (v_number <> 1)
    where id = p_game_id;
end;
$$;
