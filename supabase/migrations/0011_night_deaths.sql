-- 0011_night_deaths.sql
-- Day-start reveal summary (D12 → E2 capstone): stamp the resolved deaths into
-- the 'night' event's payload, so the GM console can show exactly what to
-- announce at day-start (who lost a card / who's out / no one) without having
-- to reverse-engineer which death events belonged to that night. Replaces the
-- 0010 resolve_night; behaviour is identical except payload.deaths is recorded.

create or replace function public.resolve_night(p_game_id uuid, p_inputs jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host       uuid;
  v_status     text;
  v_kind       text;
  v_number     int;
  v_committed  int;
  v_seq        int;
  v_guardian   uuid;
  v_wolf       uuid;
  v_witch_save boolean;
  v_witch_kill uuid;
  v_save_used  boolean;
  v_kill_used  boolean;
  v_last_guard text;
  v_pack_dies  boolean;
  v_deaths     jsonb := '[]'::jsonb;
  v_death      jsonb;
begin
  select host_user_id, status, phase_kind, phase_number, committed_seq
    into v_host, v_status, v_kind, v_number, v_committed
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can resolve the night'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'night' then raise exception 'Not a night phase'; end if;

  v_guardian   := nullif(p_inputs->>'guardian_target', '')::uuid;
  v_wolf       := nullif(p_inputs->>'wolf_victim', '')::uuid;
  v_witch_save := coalesce((p_inputs->>'witch_save')::boolean, false);
  v_witch_kill := nullif(p_inputs->>'witch_kill_target', '')::uuid;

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

  v_pack_dies := v_wolf is not null
                 and (v_guardian is distinct from v_wolf)
                 and not v_witch_save;

  if v_pack_dies then
    v_deaths := v_deaths || jsonb_build_array(
      jsonb_build_object('player_id', v_wolf, 'cause', 'wolf_pack_night'));
  end if;
  if v_witch_kill is not null then
    v_deaths := v_deaths || jsonb_build_array(
      jsonb_build_object('player_id', v_witch_kill, 'cause', 'witch_kill'));
  end if;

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
  update games set phase_kind = 'day', phase_number = v_number, committed_seq = v_seq
    where id = p_game_id;
end;
$$;
