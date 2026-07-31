-- 0025_night_reveal.sql
-- Day-1 dawn gate. On the first day the GM elects the Mayor BEFORE announcing the
-- night's deaths, but night deaths commit at resolution — which would flip player
-- phones straight to the day (and a killed player's struck card) before the GM has
-- said a word. A new games.night_shown flag gates the PLAYER view only:
--   * resolve_night leaves it FALSE when it opens Day 1 (reveal is held);
--   * elect_mayor sets it TRUE the moment the election concludes (elected OR
--     skipped — both go through elect_mayor).
-- Default TRUE, so day 2+ and existing games reveal immediately as before. The
-- death model is unchanged; this only delays what the player screen shows.

alter table public.games add column if not exists night_shown boolean not null default true;

-- ---------------------------------------------------------------------------
-- resolve_night — identical to 0016, except the final update sets night_shown to
-- false only when it opens Day 1 (v_number = 1); every later day reveals at once.
-- ---------------------------------------------------------------------------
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
  v_deaths       jsonb := '[]'::jsonb;
  v_death        jsonb;
begin
  select host_user_id, status, phase_kind, phase_number, committed_seq, settings
    into v_host, v_status, v_kind, v_number, v_committed, v_settings
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can resolve the night'; end if;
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

  -- Pack kill lands unless protected, saved, or suppressed by a quiet first night.
  v_pack_dies := v_wolf is not null
                 and (v_guardian is distinct from v_wolf)
                 and not v_witch_save
                 and not (v_no_first_kill and v_number = 1);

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
  update games set phase_kind = 'day', phase_number = v_number, committed_seq = v_seq,
                   night_shown = (v_number <> 1)
    where id = p_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- elect_mayor — identical to 0021, except the final update also flips night_shown
-- to true: on Day 1, the election concluding is what lets players see the night.
-- ---------------------------------------------------------------------------
create or replace function public.elect_mayor(p_game_id uuid, p_votes jsonb, p_mayor uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host     uuid;
  v_status   text;
  v_done     boolean;
  v_top      int;
  v_tied     int;
  v_for      int;
  v_next_seq int;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can run the election'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;

  select exists (select 1 from game_events where game_id = p_game_id and type = 'mayor')
    into v_done;
  if v_done then raise exception 'The Mayor election has already been held'; end if;

  -- The winner must be the outright top vote-getter (a tie means no winner).
  if p_mayor is not null then
    select max(jsonb_array_length(value)) into v_top from jsonb_each(p_votes);
    if v_top is null then raise exception 'No votes were cast'; end if;
    select count(*) into v_tied from jsonb_each(p_votes)
      where jsonb_array_length(value) = v_top;
    select coalesce(jsonb_array_length(p_votes->(p_mayor::text)), 0) into v_for;
    if v_for <> v_top or v_tied > 1 then
      raise exception 'That candidate is not the outright top vote-getter';
    end if;
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'mayor',
            jsonb_build_object('mayor', p_mayor, 'votes', p_votes));

  perform materialize_game(p_game_id, v_next_seq);
  update games set committed_seq = v_next_seq, night_shown = true where id = p_game_id;
end;
$$;

grant execute on function public.resolve_night(uuid, jsonb)      to authenticated;
grant execute on function public.elect_mayor(uuid, jsonb, uuid)  to authenticated;
