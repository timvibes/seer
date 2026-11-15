-- 0041_day_news_mayor_counts.sql — the redesigned day, first half (D27 stage 4a).
--
-- 1. The night's news (DESIGN.md §0, the day): "In the night, the first card of
--    player 1 was killed. The second card of player 6 was killed, therefore player 6
--    is out." Seat numbers and first/second card only: never names, roles or causes.
--    day_news() works it out on the server from the night's deaths, so the GM's screen
--    and every phone say the same thing. The GM always gets it; a player only once the
--    GM has opened the news (publish_news), so on Day I it stays hidden until after the
--    Mayor election, as the rules say.
-- 2. The Mayor election, counted (Tim chose counting hands over naming voters,
--    2026-11-14): elect_mayor_counts() takes the candidates and a count per candidate.
--    It checks the hands never exceed the people who may vote (the living
--    non-candidates) and that the Mayor really has the most votes. The old
--    elect_mayor stays, so the live app keeps working until the switch.

alter table public.games add column if not exists news_seq int; -- the night event whose news is published

-- The phase event that opened the current day, and the night event just before it
-- (resolve_night writes them back to back). Null when the day didn't come from a
-- resolved night.
create or replace function public.current_night_event(p_game_id uuid)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select e.seq from game_events e
  where e.game_id = p_game_id and e.type = 'night'
    and e.seq = (select max(m.seq) from game_events m join games g on g.id = m.game_id
                 where m.game_id = p_game_id and m.type = 'phase' and m.seq <= g.committed_seq) - 1;
$$;
revoke execute on function public.current_night_event(uuid) from public, anon, authenticated;

-- The news for the day in progress: [{seat, card: 1|2, out}] by seat ([] = no one was
-- killed). Null = not a day, or (for a player) not published yet.
create or replace function public.day_news(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_host    uuid;
  v_kind    text;
  v_news    int;
  v_night   int;
  v_deaths  jsonb;
  v_is_host boolean;
  v_out     jsonb;
begin
  select host_user_id, phase_kind, news_seq into v_host, v_kind, v_news from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  v_is_host := v_host is not distinct from auth.uid();
  if not v_is_host and not exists (select 1 from players where game_id = p_game_id and user_id = auth.uid()) then
    raise exception 'Not a player in this game';
  end if;
  if v_kind is distinct from 'day' then return null; end if;

  v_night := current_night_event(p_game_id);
  if v_night is null then return '[]'::jsonb; end if;
  if not v_is_host and v_news is distinct from v_night then return null; end if;

  select payload->'deaths' into v_deaths from game_events where game_id = p_game_id and seq = v_night;
  -- A player's card number = their deaths before this night, plus one.
  select coalesce(jsonb_agg(jsonb_build_object('seat', p.seat, 'card', d.card, 'out', d.card >= 2) order by p.seat), '[]'::jsonb)
    into v_out
    from (select (x->>'player_id')::uuid as pid,
                 1 + (select count(*) from game_events g
                      where g.game_id = p_game_id and g.type = 'death' and g.seq < v_night
                        and (g.payload->>'player_id')::uuid = (x->>'player_id')::uuid) as card
          from jsonb_array_elements(coalesce(v_deaths, '[]'::jsonb)) x) d
    join players p on p.id = d.pid;
  return v_out;
end;
$$;
grant execute on function public.day_news(uuid) to authenticated;

-- The GM opens the news: from now on the players' phones may show it too.
create or replace function public.publish_news(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host   uuid;
  v_status text;
  v_kind   text;
  v_night  int;
begin
  select host_user_id, status, phase_kind into v_host, v_status, v_kind from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can read the news'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind is distinct from 'day' then raise exception 'The news is read during the day'; end if;
  v_night := current_night_event(p_game_id);
  if v_night is null then return; end if;
  update games set news_seq = v_night where id = p_game_id and news_seq is distinct from v_night;
end;
$$;
grant execute on function public.publish_news(uuid) to authenticated;

-- The Mayor election, counted. p_candidates = everyone who ran (they don't vote);
-- p_counts = {candidate id: hands} for the final round; p_mayor = the winner, or null
-- for no Mayor (no one ran, or still tied after the second vote).
create or replace function public.elect_mayor_counts(p_game_id uuid, p_candidates uuid[], p_counts jsonb, p_mayor uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host     uuid;
  v_status   text;
  v_kind     text;
  v_cands    uuid[] := coalesce(p_candidates, '{}');
  v_counts   jsonb := coalesce(p_counts, '{}'::jsonb);
  v_voters   int;
  v_sum      numeric;
  v_top      numeric;
  v_tied     int;
  v_for      numeric;
  v_next_seq int;
begin
  select host_user_id, status, phase_kind into v_host, v_status, v_kind from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can run the election'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind is distinct from 'day' then raise exception 'The Mayor is elected during the day'; end if;
  if exists (select 1 from game_events where game_id = p_game_id and type = 'mayor') then
    raise exception 'The Mayor election has already been held';
  end if;
  if jsonb_typeof(v_counts) <> 'object' then raise exception 'The counts must be one number per candidate'; end if;

  -- The candidates: each a different living player of this game.
  if (select count(distinct c) from unnest(v_cands) c) <> cardinality(v_cands) then
    raise exception 'A candidate is listed twice';
  end if;
  if exists (select 1 from unnest(v_cands) c
             where not exists (select 1 from players p
                               where p.id = c and p.game_id = p_game_id
                                 and exists (select 1 from cards k where k.player_id = p.id and not k.killed))) then
    raise exception 'Every candidate must be a living player in this game';
  end if;

  -- The counts: whole numbers of hands, and only for candidates.
  if exists (select 1 from jsonb_each(v_counts) e
             where jsonb_typeof(e.value) <> 'number'
                or (e.value::text)::numeric < 0
                or (e.value::text)::numeric <> trunc((e.value::text)::numeric)) then
    raise exception 'Each count must be a whole number of hands';
  end if;
  if exists (select 1 from jsonb_each(v_counts) e where not (e.key = any(v_cands::text[]))) then
    raise exception 'Only candidates can receive votes';
  end if;

  -- No more hands than the people who may vote: the living non-candidates.
  select count(*) into v_voters from players p
    where p.game_id = p_game_id and not (p.id = any(v_cands))
      and exists (select 1 from cards k where k.player_id = p.id and not k.killed);
  select coalesce(sum((value::text)::numeric), 0) into v_sum from jsonb_each(v_counts);
  if v_sum > v_voters then
    raise exception 'More hands than people who may vote (% of %)', v_sum, v_voters;
  end if;

  -- The Mayor: a candidate with strictly the most votes (a lone candidate wins as is).
  if p_mayor is not null then
    if not (p_mayor = any(v_cands)) then raise exception 'The Mayor must be a candidate'; end if;
    if cardinality(v_cands) > 1 then
      select max((value::text)::numeric) into v_top from jsonb_each(v_counts);
      select count(*) into v_tied from jsonb_each(v_counts) where (value::text)::numeric = v_top;
      v_for := coalesce((v_counts->>(p_mayor::text))::numeric, 0);
      if v_top is null or v_top < 1 or v_for <> v_top or v_tied > 1 then
        raise exception 'That candidate does not have the most votes';
      end if;
    end if;
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'mayor',
            jsonb_build_object('mayor', p_mayor, 'counts', v_counts, 'candidates', to_jsonb(v_cands)));

  perform materialize_game(p_game_id, v_next_seq);
  update games set committed_seq = v_next_seq, night_shown = true where id = p_game_id;
end;
$$;
grant execute on function public.elect_mayor_counts(uuid, uuid[], jsonb, uuid) to authenticated;
