-- 0021_mayor.sql
-- Mayor (D12 → E5a): the election, and the 1.5-weighted accusation vote.
--
-- The elected Mayor is materialized onto games.mayor_player_id from the latest
-- 'mayor' event, so reversing past the election clears it (same pattern as the
-- phase). resolve_vote gains the accusation: if it stands and the Mayor votes
-- for the accused, their vote counts 1.5 — feeding both "most votes" and the
-- threshold, and able to break a tie.

alter table public.games add column if not exists mayor_player_id uuid;

-- ---------------------------------------------------------------------------
-- materialize_game now also derives the Mayor from the log. (Replaces 0005;
-- the phase + card derivation is unchanged.)
-- ---------------------------------------------------------------------------
create or replace function public.materialize_game(p_game_id uuid, p_seq int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phase jsonb;
  v_mayor uuid;
begin
  select payload into v_phase
    from game_events
    where game_id = p_game_id and type = 'phase' and seq <= p_seq
    order by seq desc limit 1;

  select nullif(payload->>'mayor', '')::uuid into v_mayor
    from game_events
    where game_id = p_game_id and type = 'mayor' and seq <= p_seq
    order by seq desc limit 1;

  update games
    set phase_kind = v_phase->>'kind',
        phase_number = (v_phase->>'number')::int,
        mayor_player_id = v_mayor
    where id = p_game_id;

  update cards c set
    killed = (case when d.deaths >= 2 then true
                   when d.deaths = 1 then c.base_active
                   else false end),
    is_active = (case when d.deaths = 0 then c.base_active
                      when d.deaths = 1 then not c.base_active
                      else false end),
    killed_at = (case when d.deaths >= 2 or (d.deaths = 1 and c.base_active)
                      then now() else null end)
  from (
    select p.id as player_id,
           (select count(*) from game_events e
             where e.game_id = p_game_id and e.type = 'death'
               and (e.payload->>'player_id')::uuid = p.id and e.seq <= p_seq) as deaths
    from players p where p.game_id = p_game_id
  ) d
  where c.player_id = d.player_id and c.game_id = p_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Host records the Mayor election result. p_votes maps candidate -> voter ids.
-- The candidate with the MOST votes wins — a simple plurality, no threshold.
-- A tie for the most means no winner (the table runs another round of talk and
-- re-votes); p_mayor null = no Mayor for this game (still tied / exhausted).
-- Rounds are GM-driven; only the final result is recorded.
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
  update games set committed_seq = v_next_seq where id = p_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Day vote, now with the Mayor's accusation. p_accused = the player the Mayor
-- accused when the accusation stands (else null): the Mayor's vote for THAT
-- player counts 1.5. (Replaces the 0019 two-arg version.)
-- ---------------------------------------------------------------------------
drop function if exists public.resolve_vote(uuid, jsonb);

create or replace function public.resolve_vote(p_game_id uuid, p_votes jsonb, p_accused uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host      uuid;
  v_status    text;
  v_kind      text;
  v_mayor     uuid;
  v_living    int;
  v_threshold int;
  v_top       numeric;
  v_winners   uuid[];
  v_elim      uuid;
  v_next_seq  int;
begin
  select host_user_id, status, phase_kind, mayor_player_id
    into v_host, v_status, v_kind, v_mayor from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can resolve the vote'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'day' then raise exception 'Voting happens during the day'; end if;

  select count(*) into v_living from players p
    where p.game_id = p_game_id
      and exists (select 1 from cards c where c.player_id = p.id and c.killed = false);
  v_threshold := ceil(v_living::numeric / 3);

  with tally as (
    select key::uuid as t,
           jsonb_array_length(value)::numeric
             + case when p_accused is not null and key::uuid = p_accused
                         and v_mayor is not null and value ? v_mayor::text
                    then 0.5 else 0 end as cnt
    from jsonb_each(p_votes)
  )
  select max(cnt) into v_top from tally;

  with tally as (
    select key::uuid as t,
           jsonb_array_length(value)::numeric
             + case when p_accused is not null and key::uuid = p_accused
                         and v_mayor is not null and value ? v_mayor::text
                    then 0.5 else 0 end as cnt
    from jsonb_each(p_votes)
  )
  select array_agg(t) into v_winners from tally where cnt = v_top;

  if v_top is not null and v_top >= v_threshold and array_length(v_winners, 1) = 1 then
    v_elim := v_winners[1];
  else
    v_elim := null;
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'vote',
            jsonb_build_object('votes', p_votes, 'eliminated', v_elim,
                               'threshold', v_threshold, 'living', v_living,
                               'accused', p_accused));
  update games set committed_seq = v_next_seq where id = p_game_id;

  if v_elim is not null then
    perform record_death(p_game_id, v_elim, 'day_vote');
  end if;
end;
$$;

grant execute on function public.elect_mayor(uuid, jsonb, uuid)   to authenticated;
grant execute on function public.resolve_vote(uuid, jsonb, uuid)  to authenticated;
