-- 0016_settings.sql
-- GM pre-game settings (v1): a per-game settings blob, chosen at setup, that
-- makes selected balancing rules configurable. Defaults match today's fixed
-- behaviour. Consumers: deal_game (forbidden pairings), resolve_night (quiet
-- first night), and client-side WinCheck (thresholds) + NightPanel (Witch).

alter table public.games add column settings jsonb not null default
  '{"forbid_ga_wolf":true,"forbid_seer_wolf":true,"witch_told_when_protected":false,'
  '"specials_remaining_to_win":1,"quiet_nights_to_win":3,"no_first_night_kill":false}'::jsonb;

-- ---------------------------------------------------------------------------
-- Deal now takes + stores the settings, and honours the forbidden-pairing
-- toggles. (Replaces the 0007 deal_game.)
-- ---------------------------------------------------------------------------
drop function if exists public.deal_game(uuid, text[]);

create or replace function public.deal_game(p_game_id uuid, p_roles text[], p_settings jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host        uuid;
  v_status      text;
  v_players     uuid[];
  v_n           int;
  v_max         int;
  v_fillers     int;
  v_deck        text[];
  v_shuf        text[];
  v_ok          boolean;
  v_idx         int;
  v_attempts    int := 0;
  v_forbid_ga   boolean;
  v_forbid_seer boolean;
  a             text;
  b             text;
  i             int;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can deal'; end if;
  if v_status not in ('lobby', 'dealing') then raise exception 'Game already started'; end if;

  if exists (select 1 from unnest(p_roles) k where k not in (select key from roles)) then
    raise exception 'Unknown role in composition';
  end if;

  v_forbid_ga   := coalesce((p_settings->>'forbid_ga_wolf')::boolean, true);
  v_forbid_seer := coalesce((p_settings->>'forbid_seer_wolf')::boolean, true);

  select array_agg(id order by random()) into v_players from players where game_id = p_game_id;
  v_n := coalesce(array_length(v_players, 1), 0);
  if v_n < 2 then raise exception 'Need at least 2 players to deal'; end if;

  v_max := 2 * (v_n - 1);
  if coalesce(array_length(p_roles, 1), 0) > v_max then
    raise exception 'Too many role cards for % players (max %)', v_n, v_max;
  end if;

  v_fillers := v_max - coalesce(array_length(p_roles, 1), 0);
  v_deck := coalesce(p_roles, array[]::text[]);
  for i in 1 .. v_fillers loop v_deck := array_append(v_deck, 'villager'); end loop;

  loop
    v_attempts := v_attempts + 1;
    select array_agg(x order by random()) into v_shuf from unnest(v_deck) as x;

    v_ok := true;
    v_idx := 1;
    for i in 2 .. v_n loop
      a := v_shuf[v_idx];
      b := v_shuf[v_idx + 1];
      if (v_forbid_seer and (
            (a = 'seer' and b in ('werewolf', 'big_bad_wolf', 'charming_wolf'))
            or (b = 'seer' and a in ('werewolf', 'big_bad_wolf', 'charming_wolf'))))
         or (v_forbid_ga and (
            (a = 'guardian_angel' and b in ('werewolf', 'big_bad_wolf', 'charming_wolf'))
            or (b = 'guardian_angel' and a in ('werewolf', 'big_bad_wolf', 'charming_wolf'))))
      then
        v_ok := false;
        exit;
      end if;
      v_idx := v_idx + 2;
    end loop;

    exit when v_ok;
    if v_attempts > 200 then
      raise exception 'Could not find a legal deal — adjust the role mix';
    end if;
  end loop;

  delete from cards where game_id = p_game_id;

  insert into cards (game_id, player_id, role, is_active) values
    (p_game_id, v_players[1], 'villager', true),
    (p_game_id, v_players[1], 'villager', false);

  v_idx := 1;
  for i in 2 .. v_n loop
    insert into cards (game_id, player_id, role, is_active) values
      (p_game_id, v_players[i], v_shuf[v_idx],     true),
      (p_game_id, v_players[i], v_shuf[v_idx + 1], false);
    v_idx := v_idx + 2;
  end loop;

  update games set status = 'dealing', settings = coalesce(p_settings, settings)
    where id = p_game_id;
end;
$$;

grant execute on function public.deal_game(uuid, text[], jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Night resolution honours the "quiet first night" setting (no pack kill on
-- night 1). (Replaces the 0011 resolve_night; only the pack-death condition
-- and the settings read are new.)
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
  update games set phase_kind = 'day', phase_number = v_number, committed_seq = v_seq
    where id = p_game_id;
end;
$$;
