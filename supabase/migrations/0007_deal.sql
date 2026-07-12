-- 0007_deal.sql
-- Generalized deal (D12 → E1b): the GM chooses the exact role composition
-- (specials + wolf makeup) and the server deals two cards per player from it,
-- filling the remainder with villagers, guaranteeing >=1 Double Villager, and
-- never producing a forbidden pairing ([Guardian Angel | Seer] + any Wolf).
-- Replaces the 0003 version, which hardcoded "N wolves + 1 seer + villagers".

drop function if exists public.deal_game(uuid, int);

create or replace function public.deal_game(p_game_id uuid, p_roles text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host     uuid;
  v_status   text;
  v_players  uuid[];
  v_n        int;
  v_max      int;
  v_fillers  int;
  v_deck     text[];
  v_shuf     text[];
  v_ok       boolean;
  v_idx      int;
  v_attempts int := 0;
  a          text;
  b          text;
  i          int;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can deal'; end if;
  if v_status not in ('lobby', 'dealing') then raise exception 'Game already started'; end if;

  if exists (select 1 from unnest(p_roles) k where k not in (select key from roles)) then
    raise exception 'Unknown role in composition';
  end if;

  select array_agg(id order by random()) into v_players from players where game_id = p_game_id;
  v_n := coalesce(array_length(v_players, 1), 0);
  if v_n < 2 then raise exception 'Need at least 2 players to deal'; end if;

  -- One player is the forced Double Villager (2 villagers). The other 2*(n-1)
  -- cards hold the chosen roles plus filler villagers.
  v_max := 2 * (v_n - 1);
  if coalesce(array_length(p_roles, 1), 0) > v_max then
    raise exception 'Too many role cards for % players (max %)', v_n, v_max;
  end if;

  v_fillers := v_max - coalesce(array_length(p_roles, 1), 0);
  v_deck := coalesce(p_roles, array[]::text[]);
  for i in 1 .. v_fillers loop v_deck := array_append(v_deck, 'villager'); end loop;

  -- Reshuffle until no player holds a forbidden [info-role + wolf] pairing.
  loop
    v_attempts := v_attempts + 1;
    select array_agg(x order by random()) into v_shuf from unnest(v_deck) as x;

    v_ok := true;
    v_idx := 1;
    for i in 2 .. v_n loop
      a := v_shuf[v_idx];
      b := v_shuf[v_idx + 1];
      if (a in ('seer', 'guardian_angel') and b in ('werewolf', 'big_bad_wolf', 'charming_wolf'))
         or (b in ('seer', 'guardian_angel') and a in ('werewolf', 'big_bad_wolf', 'charming_wolf'))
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

  -- Fresh deal (idempotent re-deal).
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

  update games set status = 'dealing' where id = p_game_id;
end;
$$;

grant execute on function public.deal_game(uuid, text[]) to authenticated;
