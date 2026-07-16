-- 0019_vote.sql
-- Day voting (D12 → E4a). Voting itself happens offline (players hand-signal a
-- number); the GM enters who voted for whom, and the server resolves it:
-- tally → ⌈living ÷ 3⌉ threshold → unique top vote-getter → elimination.
--
-- Also extracts the death-recording body of kill_active_card into a shared
-- internal helper (record_death) so the vote applies eliminations through the
-- exact same path — Village Recluse protection and owed on-death shots keep
-- working, with no duplicated logic.

-- ---------------------------------------------------------------------------
-- Internal: record a death for a player with a cause. Honours the Village
-- Recluse's first-day-vote protection (logs a reveal instead of killing).
-- Not granted to clients — only called from the security-definer functions.
-- ---------------------------------------------------------------------------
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
  if p_cause = 'day_vote' then
    select role into v_active_role
      from cards where player_id = p_player and is_active = true and killed = false;
    if v_active_role = 'village_recluse' then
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
  end if;

  select count(*) into v_deaths from game_events
    where game_id = p_game and type = 'death' and (payload->>'player_id')::uuid = p_player;
  if v_deaths >= 2 then raise exception 'Player already out'; end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game;
  insert into game_events (game_id, seq, type, payload)
    values (p_game, v_next_seq, 'death',
            jsonb_build_object('player_id', p_player, 'cause', p_cause));

  perform materialize_game(p_game, v_next_seq);
  update games set committed_seq = v_next_seq where id = p_game;
end;
$$;

-- ---------------------------------------------------------------------------
-- Host records a hit — now just auth + validation over record_death.
-- (Replaces the 0015 body; behaviour unchanged.)
-- ---------------------------------------------------------------------------
create or replace function public.kill_active_card(p_player_id uuid, p_cause text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game uuid;
  v_host uuid;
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

  perform record_death(v_game, p_player_id, p_cause);
end;
$$;

-- ---------------------------------------------------------------------------
-- Host resolves the day vote. p_votes maps target -> array of voter ids:
--   {"<targetId>": ["<voterId>", ...], ...}
-- A player is out only with the most votes AND >= ceil(living/3); ties or a
-- top below the threshold mean no elimination.
-- ---------------------------------------------------------------------------
create or replace function public.resolve_vote(p_game_id uuid, p_votes jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host      uuid;
  v_status    text;
  v_kind      text;
  v_living    int;
  v_threshold int;
  v_top       int;
  v_winners   uuid[];
  v_elim      uuid;
  v_next_seq  int;
begin
  select host_user_id, status, phase_kind into v_host, v_status, v_kind
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can resolve the vote'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'day' then raise exception 'Voting happens during the day'; end if;

  -- Living players = at least one card still standing.
  select count(*) into v_living from players p
    where p.game_id = p_game_id
      and exists (select 1 from cards c where c.player_id = p.id and c.killed = false);
  v_threshold := ceil(v_living::numeric / 3);

  select max(jsonb_array_length(value)) into v_top from jsonb_each(p_votes);
  select array_agg(key::uuid) into v_winners
    from jsonb_each(p_votes) where jsonb_array_length(value) = v_top;

  if v_top is not null and v_top >= v_threshold and array_length(v_winners, 1) = 1 then
    v_elim := v_winners[1];
  else
    v_elim := null;
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'vote',
            jsonb_build_object('votes', p_votes, 'eliminated', v_elim,
                               'threshold', v_threshold, 'living', v_living));
  update games set committed_seq = v_next_seq where id = p_game_id;

  if v_elim is not null then
    perform record_death(p_game_id, v_elim, 'day_vote');
  end if;
end;
$$;

grant execute on function public.resolve_vote(uuid, jsonb) to authenticated;
