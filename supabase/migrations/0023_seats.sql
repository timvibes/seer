-- 0023_seats.sql
-- Seating order / player numbers (D12 → E5b). Players get a `seat` = the number
-- they're known by at the table (what they hand-signal when voting) and the
-- order the speaking round walks around the circle. Join assigns the next seat;
-- the GM reorders in the lobby to match how people are actually sitting.
--
-- No unique constraint on (game_id, seat): reordering would transiently clash,
-- and a player quitting simply leaves a gap — numbers stay stable, which is
-- what matters when people are signalling them.

alter table public.players add column seat int;

-- Backfill existing players in join order.
with ordered as (
  select id, row_number() over (partition by game_id order by created_at) as rn
  from players
)
update players p set seat = o.rn from ordered o where o.id = p.id;

-- Join now takes the next free seat. Re-joining keeps the seat you had.
create or replace function public.join_game(p_code text, p_display_name text)
returns public.games
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.games;
begin
  select * into target from games where code = upper(p_code);
  if target.id is null then
    raise exception 'No game with code %', p_code;
  end if;

  insert into players (game_id, user_id, display_name, seat)
  values (target.id, auth.uid(), p_display_name,
          (select coalesce(max(seat), 0) + 1 from players where game_id = target.id))
  on conflict (game_id, user_id) do update set display_name = excluded.display_name;

  return target;
end;
$$;

-- Host reorders the table: seats become 1..N in the given order.
create or replace function public.set_seat_order(p_game_id uuid, p_player_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host uuid;
  i      int;
begin
  select host_user_id into v_host from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can set the seating order'; end if;

  for i in 1 .. coalesce(array_length(p_player_ids, 1), 0) loop
    update players set seat = i where id = p_player_ids[i] and game_id = p_game_id;
  end loop;
end;
$$;

-- Host records a finished speaking round. p_data carries the first speaker,
-- direction, the per-turn allowance, and each player's used seconds:
--   {"first":"<id>","direction":"cw","allotted":60,"times":{"<id>":57, ...}}
-- Cumulative speaking time per player is just a sum over these events, and it
-- reverses with the timeline like everything else.
create or replace function public.record_speaking_round(p_game_id uuid, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host     uuid;
  v_next_seq int;
begin
  select host_user_id into v_host from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can record a speaking round'; end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'speaking_round', p_data);
  update games set committed_seq = v_next_seq where id = p_game_id;
end;
$$;

grant execute on function public.set_seat_order(uuid, uuid[])        to authenticated;
grant execute on function public.record_speaking_round(uuid, jsonb)  to authenticated;
