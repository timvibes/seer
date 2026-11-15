-- 0039_players_ready.sql
-- "I'm ready" (DESIGN.md §0, the setup; DECISIONS D27, redesign stage 2c). After the
-- deal each player chooses their top card and taps "I'm ready"; they can un-ready to
-- change it until the GM starts the night. The GM sees "5 of 8 ready" and can start
-- anyway. Public within the game (like names and seats): it says nothing about cards.
-- Additive: the current app never reads or writes this column.

alter table public.players add column if not exists ready boolean not null default false;

-- A player marks themselves ready (or not). Only their own row, only while the cards
-- are being chosen ('dealing').
create or replace function public.set_ready(p_game_id uuid, p_ready boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select status into v_status from games where id = p_game_id;
  if v_status is null then raise exception 'Game not found'; end if;
  if v_status <> 'dealing' then raise exception 'Ready only counts while the cards are being chosen'; end if;
  update players set ready = coalesce(p_ready, false)
    where game_id = p_game_id and user_id = auth.uid();
  if not found then raise exception 'You are not in this game'; end if;
end;
$$;

grant execute on function public.set_ready(uuid, boolean) to authenticated;

-- New cards mean choosing again: dealing (or redealing) a player's cards clears their
-- ready mark. An internal trigger, not callable by anyone.
create or replace function public.clear_ready_on_deal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update players set ready = false where id = new.player_id and ready;
  return new;
end;
$$;

revoke execute on function public.clear_ready_on_deal() from public, anon, authenticated;

drop trigger if exists clear_ready_on_deal on public.cards;
create trigger clear_ready_on_deal
  after insert on public.cards
  for each row execute function public.clear_ready_on_deal();
