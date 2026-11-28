-- 0042_day_vote_counts.sql — the day vote, counted (D27 stage 4b, DECISIONS D30).
--
-- The redesigned vote counts hands per seat instead of naming who voted for whom
-- (Tim picked counting, 2026-11-14, like the Mayor election in 0041).
-- resolve_vote_counts() takes a count per player, the Mayor's accused (if any) and
-- whether the Mayor's +½ applies, and the server still decides:
--   * hands are whole numbers, only for living players of this game, and never more
--     than the living players (everyone alive may vote);
--   * the +½ only with a Mayor who is alive, only on the accused, and only when the
--     accused got at least one hand (the Mayor's own);
--   * the bar is ⌈living ÷ 3⌉; only a single strict leader at or above it is cast out;
--   * one vote per day.
-- It writes the same 'vote' event as resolve_vote (with counts instead of names), so
-- the timeline, Rewind and the Gravekeeper read it unchanged. The old resolve_vote
-- stays, so the live app keeps working until the switch.

create or replace function public.resolve_vote_counts(p_game_id uuid, p_counts jsonb, p_accused uuid, p_mayor_half boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host      uuid;
  v_status    text;
  v_kind      text;
  v_committed int;
  v_mayor     uuid;
  v_counts    jsonb := coalesce(p_counts, '{}'::jsonb);
  v_half      boolean := coalesce(p_mayor_half, false);
  v_living    int;
  v_threshold int;
  v_sum       numeric;
  v_top       numeric;
  v_winners   uuid[];
  v_elim      uuid;
  v_next_seq  int;
begin
  select host_user_id, status, phase_kind, committed_seq, mayor_player_id
    into v_host, v_status, v_kind, v_committed, v_mayor from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can resolve the vote'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind is distinct from 'day' then raise exception 'Voting happens during the day'; end if;

  -- One vote per day: none since the phase event that opened this day.
  if exists (select 1 from game_events e
             where e.game_id = p_game_id and e.type = 'vote' and e.seq <= v_committed
               and e.seq > (select coalesce(max(m.seq), 0) from game_events m
                            where m.game_id = p_game_id and m.type = 'phase' and m.seq <= v_committed)) then
    raise exception 'Today''s vote has already been held';
  end if;

  if jsonb_typeof(v_counts) <> 'object' then raise exception 'The counts must be one number per player'; end if;
  if exists (select 1 from jsonb_each(v_counts) e
             where jsonb_typeof(e.value) <> 'number'
                or (e.value::text)::numeric < 0
                or (e.value::text)::numeric <> trunc((e.value::text)::numeric)) then
    raise exception 'Each count must be a whole number of hands';
  end if;
  if exists (select 1 from jsonb_each(v_counts) e
             where not exists (select 1 from players p
                               where p.id::text = e.key and p.game_id = p_game_id
                                 and exists (select 1 from cards k where k.player_id = p.id and not k.killed))) then
    raise exception 'Only living players in this game can receive votes';
  end if;

  -- Everyone alive may vote, so no more hands than living players.
  select count(*) into v_living from players p
    where p.game_id = p_game_id
      and exists (select 1 from cards c where c.player_id = p.id and c.killed = false);
  select coalesce(sum((value::text)::numeric), 0) into v_sum from jsonb_each(v_counts);
  if v_sum > v_living then
    raise exception 'More hands than living players (% of %)', v_sum, v_living;
  end if;

  -- The accusation: only the Mayor accuses, never themselves, and only a living player.
  if p_accused is not null then
    if v_mayor is null then raise exception 'Only the Mayor can accuse'; end if;
    if p_accused = v_mayor then raise exception 'The Mayor cannot accuse themselves'; end if;
    if not exists (select 1 from players p where p.id = p_accused and p.game_id = p_game_id
                     and exists (select 1 from cards k where k.player_id = p.id and not k.killed)) then
      raise exception 'The accused must be a living player in this game';
    end if;
  end if;
  -- The +½: the Mayor's own hand on the accused, after the accusation stood.
  if v_half then
    if p_accused is null then raise exception 'The Mayor''s extra half needs an accusation that stands'; end if;
    if not exists (select 1 from cards k where k.player_id = v_mayor and not k.killed) then
      raise exception 'The Mayor is out and cannot vote';
    end if;
    if coalesce((v_counts->>(p_accused::text))::numeric, 0) < 1 then
      raise exception 'The Mayor''s hand must be one of the hands on the accused';
    end if;
  end if;

  v_threshold := ceil(v_living::numeric / 3);
  with tally as (
    select key::uuid as t,
           (value::text)::numeric + case when v_half and key::uuid = p_accused then 0.5 else 0 end as cnt
    from jsonb_each(v_counts)
  )
  select max(cnt), (select array_agg(t) from tally where cnt = (select max(cnt) from tally))
    into v_top, v_winners from tally;

  if v_top is not null and v_top > 0 and v_top >= v_threshold and array_length(v_winners, 1) = 1 then
    v_elim := v_winners[1];
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'vote',
            jsonb_build_object('counts', v_counts, 'eliminated', v_elim,
                               'threshold', v_threshold, 'living', v_living,
                               'accused', p_accused, 'mayor_half', v_half));
  update games set committed_seq = v_next_seq where id = p_game_id;

  if v_elim is null then return; end if;

  -- The last-wolf curse (as in resolve_vote, 0032): the Apostle, as the last living
  -- wolf card, survives until dawn.
  if exists (select 1 from cards where player_id = v_elim and is_active and not killed
                                   and role = 'blood_moon_apostle')
     and not exists (select 1 from cards c join roles r on r.key = c.role
                     where c.game_id = p_game_id and r.team = 'werewolf' and not c.killed
                       and not (c.player_id = v_elim and c.is_active)) then
    v_next_seq := v_next_seq + 1;
    insert into game_events (game_id, seq, type, payload)
      values (p_game_id, v_next_seq, 'blood_moon_curse', jsonb_build_object('player_id', v_elim));
    update games set committed_seq = v_next_seq where id = p_game_id;
    return;
  end if;

  perform record_death(p_game_id, v_elim, 'day_vote');
end;
$$;
grant execute on function public.resolve_vote_counts(uuid, jsonb, uuid, boolean) to authenticated;
