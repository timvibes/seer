-- 0005_reversal.sql
-- Phase spine (DECISIONS D11, Step B): deaths join the event log, and the GM
-- gains accept-gated reversal — step back through the unified timeline as a
-- private preview, then Accept to commit (phones stay frozen until then).
--
-- Core trick: with two cards, a player's live state is fully determined by how
-- many 'death' events they have up to a given line (0 = pick active, reserve
-- alive; 1 = pick killed, reserve flipped up; 2 = out) — given their original
-- pick. We snapshot that pick as cards.base_active at start, and derive the
-- rest by counting death events. So "state at line N" is a pure function of the
-- log, which is what makes preview + reversal possible.

alter table public.cards add column base_active boolean;

-- ---------------------------------------------------------------------------
-- Rebuild the committed (materialized) state to match the log up to p_seq:
-- the current phase, and every card's killed/is_active. Internal helper, called
-- only from the security-definer functions below (never granted to clients).
-- ---------------------------------------------------------------------------
create or replace function public.materialize_game(p_game_id uuid, p_seq int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phase jsonb;
begin
  select payload into v_phase
    from game_events
    where game_id = p_game_id and type = 'phase' and seq <= p_seq
    order by seq desc limit 1;

  update games
    set phase_kind = v_phase->>'kind', phase_number = (v_phase->>'number')::int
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
-- Start the game: dealing -> in_play, snapshot each player's pick as the base,
-- open on Night 1. (Replaces the 0004 version; adds the base_active snapshot.)
-- ---------------------------------------------------------------------------
create or replace function public.start_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host   uuid;
  v_status text;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can start'; end if;
  if v_status <> 'dealing' then raise exception 'Game is not in the dealing state'; end if;

  update cards set base_active = is_active where game_id = p_game_id;

  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, 1, 'phase', jsonb_build_object('kind', 'night', 'number', 1));

  update games
    set status = 'in_play', phase_kind = 'night', phase_number = 1, committed_seq = 1
    where id = p_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Host records a hit: appends a 'death' event, then materializes. (Replaces the
-- 0003 direct-mutation version — a hit is now a line on the log.)
-- ---------------------------------------------------------------------------
create or replace function public.kill_active_card(p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_game     uuid;
  v_host     uuid;
  v_deaths   int;
  v_next_seq int;
begin
  select game_id into v_game from players where id = p_player_id;
  if v_game is null then raise exception 'Player not found'; end if;
  select host_user_id into v_host from games where id = v_game;
  if v_host <> auth.uid() then raise exception 'Only the host can record deaths'; end if;

  select count(*) into v_deaths from game_events
    where game_id = v_game and type = 'death' and (payload->>'player_id')::uuid = p_player_id;
  if v_deaths >= 2 then raise exception 'Player already out'; end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = v_game;
  insert into game_events (game_id, seq, type, payload)
    values (v_game, v_next_seq, 'death', jsonb_build_object('player_id', p_player_id));

  perform materialize_game(v_game, v_next_seq);
  update games set committed_seq = v_next_seq where id = v_game;
end;
$$;

-- ---------------------------------------------------------------------------
-- Host preview: the derived state at line p_seq, WITHOUT touching committed
-- state (phones stay frozen). Host-only; returns all cards (the GM sees all).
-- ---------------------------------------------------------------------------
create or replace function public.preview_state(p_game_id uuid, p_seq int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host  uuid;
  v_phase jsonb;
  v_cards jsonb;
begin
  select host_user_id into v_host from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can preview'; end if;

  select payload into v_phase
    from game_events
    where game_id = p_game_id and type = 'phase' and seq <= p_seq
    order by seq desc limit 1;

  select jsonb_agg(jsonb_build_object(
      'id', c.id, 'player_id', c.player_id, 'role', c.role,
      'killed', (case when d.deaths >= 2 then true when d.deaths = 1 then c.base_active else false end),
      'is_active', (case when d.deaths = 0 then c.base_active when d.deaths = 1 then not c.base_active else false end)
    ))
    into v_cards
    from cards c
    join (
      select p.id as player_id,
             (select count(*) from game_events e
               where e.game_id = p_game_id and e.type = 'death'
                 and (e.payload->>'player_id')::uuid = p.id and e.seq <= p_seq) as deaths
      from players p where p.game_id = p_game_id
    ) d on d.player_id = c.player_id
    where c.game_id = p_game_id;

  return jsonb_build_object('phase', v_phase, 'cards', coalesce(v_cards, '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Host accept: commit the timeline to line p_seq. Erases the abandoned tail
-- (events after p_seq), re-materializes, and moves the committed marker — the
-- one moment phones update during a reversal.
-- ---------------------------------------------------------------------------
create or replace function public.commit_to(p_game_id uuid, p_seq int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host      uuid;
  v_committed int;
begin
  select host_user_id, committed_seq into v_host, v_committed from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can accept'; end if;
  if p_seq < 1 or p_seq > v_committed then raise exception 'Invalid step to commit'; end if;

  delete from game_events where game_id = p_game_id and seq > p_seq;
  perform materialize_game(p_game_id, p_seq);
  update games set committed_seq = p_seq where id = p_game_id;
end;
$$;

grant execute on function public.preview_state(uuid, int) to authenticated;
grant execute on function public.commit_to(uuid, int)     to authenticated;
