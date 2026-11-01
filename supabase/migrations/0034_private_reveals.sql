-- 0034_private_reveals.sql — "Send to their phone" (DECISIONS D24).
--
-- A night result that belongs to ONE player (the Gargoyle's check, the Gravekeeper's
-- answer) can be shown on that player's own phone. The one hard constraint applies in
-- full: the answer is written to `reveals`, which only that player can read — RLS
-- withholds it from every other phone (and Realtime honours RLS, so no other phone is
-- even pushed it). The GM never supplies the text: `send_reveal` works it out on the
-- server from the cards and the log, and only for the player who really holds the
-- active role, so a GM-side mistake can't send a secret to the wrong phone.
--
-- Closed by default (0027): the table gets SELECT for authenticated only, the function
-- EXECUTE for authenticated only.

create table if not exists public.reveals (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete cascade,
  kind       text not null,
  text       text not null,
  created_at timestamptz not null default now()
);

alter table public.reveals enable row level security;

create policy "a player reads only their own reveals" on public.reveals
  for select using (
    exists (select 1 from public.players p
            where p.id = reveals.player_id and p.user_id = auth.uid())
  );

grant select on public.reveals to authenticated;
alter publication supabase_realtime add table public.reveals;

create or replace function public.send_reveal(p_game_id uuid, p_kind text, p_target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host         uuid;
  v_status       text;
  v_kind         text;
  v_number       int;
  v_committed    int;
  v_viewer       uuid;
  v_seat         int;
  v_role         text;
  v_night_marker int;
  v_day_marker   int;
  v_text         text;
begin
  select host_user_id, status, phase_kind, phase_number, committed_seq
    into v_host, v_status, v_kind, v_number, v_committed
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can send a reveal'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'night' then raise exception 'Reveals happen at night'; end if;

  if p_kind = 'gargoyle' then
    -- To the player whose active card is the Gargoyle: the exact role of the
    -- target's active card, as it stands going into the night.
    select player_id into v_viewer from cards
      where game_id = p_game_id and role = 'gargoyle' and is_active and not killed;
    if v_viewer is null then raise exception 'No active Gargoyle'; end if;
    if p_target is null or p_target = v_viewer then raise exception 'Pick another player to check'; end if;
    select c.role, p.seat into v_role, v_seat
      from cards c join players p on p.id = c.player_id
      where c.player_id = p_target and c.game_id = p_game_id and c.is_active and not c.killed;
    if v_role is null then raise exception 'That player is out'; end if;
    select 'Player ' || v_seat || ' — ' || name into v_text from roles where key = v_role;

  elsif p_kind = 'gravekeeper' then
    -- To the active Gravekeeper, from night 2: the team of the card that died in the
    -- previous day's vote (the death records the card's role — 0033).
    if v_number < 2 then raise exception 'The Gravekeeper learns from night 2'; end if;
    select player_id into v_viewer from cards
      where game_id = p_game_id and role = 'gravekeeper' and is_active and not killed;
    if v_viewer is null then raise exception 'No active Gravekeeper'; end if;
    select max(seq) into v_night_marker from game_events
      where game_id = p_game_id and type = 'phase' and seq <= v_committed;
    select coalesce(max(seq), 0) into v_day_marker from game_events
      where game_id = p_game_id and type = 'phase' and seq < v_night_marker;
    select payload->>'role' into v_role from game_events
      where game_id = p_game_id and type = 'death' and payload->>'cause' = 'day_vote'
        and seq > v_day_marker and seq < v_night_marker
      limit 1;
    v_text := 'Yesterday''s vote: ' || case
      when v_role is null then 'no card died'
      when (select team from roles where key = v_role) = 'werewolf' then 'a Wolf card'
      else 'a Villager card'
    end;

  else
    raise exception 'Unknown reveal';
  end if;

  insert into reveals (game_id, player_id, kind, text) values (p_game_id, v_viewer, p_kind, v_text);
end;
$$;

grant execute on function public.send_reveal(uuid, text, uuid) to authenticated;
