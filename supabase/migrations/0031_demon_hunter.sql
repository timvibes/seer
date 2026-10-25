-- 0031_demon_hunter.sql — the Demon Hunter's night hunt (Blood Moon theme, DECISIONS D23).
--
-- From night 2 the GM may send `hunt_target`. The SERVER decides the outcome from the
-- target's active card as it stands going into the night (night deaths only apply at
-- dawn, so the cards table is still start-of-night here):
--   a wolf-team card  -> that card dies          (cause `demon_hunt`)
--   anything else     -> the Demon Hunter's dies  (cause `demon_hunt_backfire`)
-- Passive: while the Demon Hunter card is active, the Witch's kill potion does nothing
-- to it (the potion is still spent — the night payload keeps witch_kill_target).
-- Night order for hits: pack (②) → Witch (④) → Demon Hunter (⑤); one card per player
-- per night, first hit wins (0029).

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
  v_hunt         uuid;
  v_hunter       uuid; -- the player whose active card is the Demon Hunter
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
  v_hunt       := nullif(p_inputs->>'hunt_target', '')::uuid;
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

  select player_id into v_hunter from cards
    where game_id = p_game_id and role = 'demon_hunter' and is_active and not killed;
  if v_hunt is not null then
    if v_number < 2 then raise exception 'The Demon Hunter hunts from night 2'; end if;
    if v_hunter is null then raise exception 'No active Demon Hunter'; end if;
    if v_hunt = v_hunter then raise exception 'The Demon Hunter cannot hunt themselves'; end if;
  end if;

  -- The night's hits, in night order. ② the pack:
  v_pack_dies := v_wolf is not null
                 and (v_guardian is distinct from v_wolf)
                 and not v_witch_save
                 and not (v_no_first_kill and v_number = 1);
  if v_pack_dies then
    v_hits := v_hits || jsonb_build_array(
      jsonb_build_object('player_id', v_wolf, 'cause', 'wolf_pack_night'));
  end if;
  -- ④ the Witch's poison — nothing happens to an active Demon Hunter:
  if v_witch_kill is not null and v_witch_kill is distinct from v_hunter then
    v_hits := v_hits || jsonb_build_array(
      jsonb_build_object('player_id', v_witch_kill, 'cause', 'witch_kill'));
  end if;
  -- ⑤ the Demon Hunter, judged on the target's active card at the start of the night:
  if v_hunt is not null then
    if exists (select 1 from cards c join roles r on r.key = c.role
               where c.player_id = v_hunt and c.is_active and not c.killed
                 and r.team = 'werewolf') then
      v_hits := v_hits || jsonb_build_array(
        jsonb_build_object('player_id', v_hunt, 'cause', 'demon_hunt'));
    else
      v_hits := v_hits || jsonb_build_array(
        jsonb_build_object('player_id', v_hunter, 'cause', 'demon_hunt_backfire'));
    end if;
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
