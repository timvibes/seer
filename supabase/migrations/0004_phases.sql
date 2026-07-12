-- 0004_phases.sql
-- Phase spine (DECISIONS D11, Step A): the game advances through numbered
-- Night/Day phases, recorded as an append-only event log — the reversible
-- timeline D9 calls for. Step A is forward-only: the GM advances the phase.
-- Reversal (step back + Accept) and deaths-on-the-log come in Step B.

-- ---------------------------------------------------------------------------
-- Append-only ledger of everything that happens in a game, in order. Secrets
-- never go in the payload, so the whole log is readable by any game member.
-- ---------------------------------------------------------------------------
create table public.game_events (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games (id) on delete cascade,
  seq        int  not null,                 -- per-game order: 1, 2, 3, …
  type       text not null,                 -- 'phase' (Step B adds 'death')
  payload    jsonb not null,                -- phase: {"kind":"night"|"day","number":N}
  created_at timestamptz not null default now(),
  unique (game_id, seq)
);

alter table public.game_events enable row level security;

create policy "members can read game events"
  on public.game_events for select
  using (is_game_member(game_id));

-- ---------------------------------------------------------------------------
-- Materialized "committed" state phones read: the current phase, plus how far
-- the log has been applied (committed_seq — Step B uses it to gate reversal).
-- ---------------------------------------------------------------------------
alter table public.games add column committed_seq int not null default 0;
alter table public.games add column phase_kind    text;   -- 'night' | 'day'
alter table public.games add column phase_number  int;

-- ---------------------------------------------------------------------------
-- Start the game: dealing -> in_play, opening on Night 1 (the first event).
-- (Replaces the 0003 version, which only flipped status.)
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

  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, 1, 'phase', jsonb_build_object('kind', 'night', 'number', 1));

  update games
    set status = 'in_play', phase_kind = 'night', phase_number = 1, committed_seq = 1
    where id = p_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Host advances to the next phase: Night N -> Day N -> Night N+1 -> Day N+1 …
-- ---------------------------------------------------------------------------
create or replace function public.advance_phase(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host     uuid;
  v_status   text;
  v_kind     text;
  v_number   int;
  v_next_seq int;
  v_new_kind text;
  v_new_num  int;
begin
  select host_user_id, status, phase_kind, phase_number
    into v_host, v_status, v_kind, v_number
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can advance the phase'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;

  if v_kind = 'night' then
    v_new_kind := 'day';   v_new_num := v_number;
  else
    v_new_kind := 'night'; v_new_num := v_number + 1;
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;

  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'phase',
            jsonb_build_object('kind', v_new_kind, 'number', v_new_num));

  update games
    set phase_kind = v_new_kind, phase_number = v_new_num, committed_seq = v_next_seq
    where id = p_game_id;
end;
$$;

grant execute on function public.advance_phase(uuid) to authenticated;

-- Realtime: the log is part of the live spine (Step B / the public log read it).
alter publication supabase_realtime add table public.game_events;
