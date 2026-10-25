-- 0030_blood_moon_roles.sql — the Blood Moon theme's two roles (DECISIONS D23).
--
-- Their abilities land in later migrations (Demon Hunter hunt; Apostle seal + curse);
-- this adds the cards themselves and the dealing rules around them:
--  * Blood Moon Apostle — a wolf; not a special role.
--  * Demon Hunter — Village; a special role (counts toward the wolves' special-role win).
--  * The Big Bad Wolf's dying shot also fires when the Demon Hunter hunts it.
--  * deal_game: the forbidden [X + wolf] pairings now recognise ANY wolf-team card (the
--    list of wolf keys was hardcoded, so a new wolf would have slipped through), and the
--    Demon Hunter joins the Seer and Guardian Angel as forbidden with a wolf by default
--    (setting `forbid_dh_wolf`, default on — Tim, 2026-10-25).

insert into public.roles (key, name, emoji, team, is_special) values
  ('blood_moon_apostle', 'Blood Moon Apostle', '🌘', 'werewolf', false),
  ('demon_hunter',       'Demon Hunter',       '🗡️', 'village',  true)
on conflict (key) do nothing;

update public.roles
  set on_death_fires_on = array['day_vote', 'witch_kill', 'priest', 'demon_hunt',
                                'hunter_shot', 'bbw_shot', 'charm_link']
  where key = 'big_bad_wolf';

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
  v_guarded := array[]::text[];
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
