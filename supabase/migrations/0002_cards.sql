-- 0002_cards.sql
-- Secret cards: two per player, readable ONLY by their owner (and the GM/host,
-- the trusted referee). This is the core secrecy guarantee (DECISIONS D1) —
-- a card is never *sent* to a phone that shouldn't see it, enforced by RLS.

-- ---------------------------------------------------------------------------
-- Table: two rows per player (their active + reserve card).
-- ---------------------------------------------------------------------------
create table public.cards (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games (id) on delete cascade,
  player_id  uuid not null references public.players (id) on delete cascade,
  role       text not null,                 -- 'villager' | 'werewolf' | 'seer' | ...
  is_active  boolean not null default false, -- true = the top/active card
  killed     boolean not null default false, -- used later for death-recording
  created_at timestamptz not null default now()
);

alter table public.cards enable row level security;

-- Read: the card's OWNER, or the game's HOST. Nobody else — not even other
-- players in the same game. (Writes happen only through the functions below.)
create policy "owner or host can read cards"
  on public.cards for select
  using (
    exists (select 1 from games   g where g.id = cards.game_id   and g.host_user_id = auth.uid())
    or exists (select 1 from players p where p.id = cards.player_id and p.user_id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Deal: host-only, server-side. Phones send only the intent ("deal now").
-- Composition: p_werewolves wolves + 1 seer + villagers across 2*N cards,
-- with one player guaranteed two villagers (the required Double Villager).
-- ---------------------------------------------------------------------------
create or replace function public.deal_game(p_game_id uuid, p_werewolves int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host      uuid;
  v_status    text;
  v_players   uuid[];
  v_n         int;
  v_deck      text[];
  v_villagers int;
  v_idx       int;
  i           int;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can deal'; end if;
  if v_status not in ('lobby', 'dealing') then raise exception 'Game already started'; end if;

  select array_agg(id order by random()) into v_players from players where game_id = p_game_id;
  v_n := coalesce(array_length(v_players, 1), 0);
  if v_n < 2 then raise exception 'Need at least 2 players to deal'; end if;

  if p_werewolves < 0 or p_werewolves > (2 * v_n - 3) then
    raise exception 'Werewolf count must be between 0 and %', (2 * v_n - 3);
  end if;

  -- Deck for everyone EXCEPT the forced double-villager player: 2*(n-1) cards.
  v_villagers := (2 * (v_n - 1)) - p_werewolves - 1;  -- remaining villagers
  v_deck := array[]::text[];
  for i in 1 .. p_werewolves loop v_deck := array_append(v_deck, 'werewolf'); end loop;
  v_deck := array_append(v_deck, 'seer');
  for i in 1 .. v_villagers loop v_deck := array_append(v_deck, 'villager'); end loop;
  select array_agg(x order by random()) into v_deck from unnest(v_deck) as x;

  -- Fresh deal (idempotent re-deal).
  delete from cards where game_id = p_game_id;

  -- Player 1 (random order) is the guaranteed Double Villager.
  insert into cards (game_id, player_id, role, is_active) values
    (p_game_id, v_players[1], 'villager', true),
    (p_game_id, v_players[1], 'villager', false);

  -- Everyone else gets two cards off the shuffled deck.
  v_idx := 1;
  for i in 2 .. v_n loop
    insert into cards (game_id, player_id, role, is_active) values
      (p_game_id, v_players[i], v_deck[v_idx],     true),
      (p_game_id, v_players[i], v_deck[v_idx + 1], false);
    v_idx := v_idx + 2;
  end loop;

  update games set status = 'dealing' where id = p_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Player picks which of their two cards is active (top). Own cards only.
-- ---------------------------------------------------------------------------
create or replace function public.set_active_card(p_card_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player_id uuid;
  v_owner     uuid;
begin
  select player_id into v_player_id from cards where id = p_card_id;
  if v_player_id is null then raise exception 'Card not found'; end if;

  select user_id into v_owner from players where id = v_player_id;
  if v_owner <> auth.uid() then raise exception 'Not your card'; end if;

  update cards set is_active = (id = p_card_id) where player_id = v_player_id;
end;
$$;

grant execute on function public.deal_game(uuid, int)     to authenticated;
grant execute on function public.set_active_card(uuid)    to authenticated;

-- Realtime: players see their cards appear the moment the GM deals.
alter publication supabase_realtime add table public.cards;
