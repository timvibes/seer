-- 0033_gravewatch_roles.sql — the Gravewatch theme's two roles (DECISIONS D24).
--
--  * Gargoyle — a lone wolf (not a special role). Its nightly check and when it joins
--    the pack's kill are console-side; the private reveal lands in 0034.
--  * Gravekeeper — Village; a special role. Reads the team of the card that died in the
--    previous day's vote.
--  * deal_game: the Gargoyle is never dealt onto a player holding another wolf card (a
--    lone wolf can't also sit in the pack) — always, not a setting.
--  * record_death: every death now records the ROLE of the card that died. The
--    Gravekeeper needs it, and once a card has died the cards table can't say which of a
--    player's two it was at that moment. (game_events is GM-only — D19.)

insert into public.roles (key, name, emoji, team, is_special) values
  ('gargoyle',    'Gargoyle',    '🗿', 'werewolf', false),
  ('gravekeeper', 'Gravekeeper', '⚰️', 'village',  true)
on conflict (key) do nothing;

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
  v_wolves      text[];
  v_guarded     text[]; -- roles that may not share a player with a wolf card
  a             text;
  b             text;
  i             int;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can deal'; end if;
  if v_status not in ('lobby', 'dealing') then raise exception 'Game already started'; end if;

  if exists (select 1 from unnest(p_roles) k where k not in (select key from roles)) then
    raise exception 'Unknown role in composition';
  end if;

  select array_agg(key) into v_wolves from roles where team = 'werewolf';
  -- The Gargoyle is a lone wolf: never paired with another wolf card.
  v_guarded := array['gargoyle'];
  if coalesce((p_settings->>'forbid_seer_wolf')::boolean, true) then
    v_guarded := array_append(v_guarded, 'seer');
  end if;
  if coalesce((p_settings->>'forbid_ga_wolf')::boolean, true) then
    v_guarded := array_append(v_guarded, 'guardian_angel');
  end if;
  if coalesce((p_settings->>'forbid_dh_wolf')::boolean, true) then
    v_guarded := array_append(v_guarded, 'demon_hunter');
  end if;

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
      if (a = any(v_guarded) and b = any(v_wolves)) or (b = any(v_guarded) and a = any(v_wolves)) then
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

  -- Player 1 (random) is the guaranteed Double Villager.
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

-- record_death as of 0011/0015 (Recluse protection), now stamping the dying card's role.
-- Still internal: not callable by clients (0027).
create or replace function public.record_death(p_game uuid, p_player uuid, p_cause text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_role  text;
  v_recluse_used boolean;
  v_deaths       int;
  v_next_seq     int;
begin
  select role into v_active_role
    from cards where player_id = p_player and is_active = true and killed = false;

  if p_cause = 'day_vote' and v_active_role = 'village_recluse' then
    select exists (select 1 from game_events
                   where game_id = p_game and type = 'recluse_reveal'
                     and (payload->>'player_id')::uuid = p_player)
      into v_recluse_used;
    if not v_recluse_used then
      select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game;
      insert into game_events (game_id, seq, type, payload)
        values (p_game, v_next_seq, 'recluse_reveal', jsonb_build_object('player_id', p_player));
      update games set committed_seq = v_next_seq where id = p_game;
      return;
    end if;
  end if;

  select count(*) into v_deaths from game_events
    where game_id = p_game and type = 'death' and (payload->>'player_id')::uuid = p_player;
  if v_deaths >= 2 then raise exception 'Player already out'; end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game;
  insert into game_events (game_id, seq, type, payload)
    values (p_game, v_next_seq, 'death',
            jsonb_build_object('player_id', p_player, 'cause', p_cause, 'role', v_active_role));

  perform materialize_game(p_game, v_next_seq);
  update games set committed_seq = v_next_seq where id = p_game;
end;
$$;

revoke execute on function public.record_death(uuid, uuid, text) from public, anon, authenticated;
