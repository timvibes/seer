-- 0027_lockdown.sql — close the server to cheating (DECISIONS D22).
--
-- Found while writing the automated security tests (e2e/security.spec.ts):
--  1. Every host check read `if v_host <> auth.uid()`. For a caller with NO login,
--     auth.uid() is null, `x <> null` is null, and `if null` is false — so the check
--     silently passed. Anyone with a game's id could run any GM action, including
--     preview_state, which returns every card's role.
--  2. Supabase grants EXECUTE on every new function to everyone by default, so the
--     internal helpers record_death (kill anyone) and materialize_game (rewrite the
--     game state) were callable from any phone.
--  3. set_active_card had no status check: a player could swap their active card
--     mid-game (e.g. a wolf flipping to a villager card before the Seer looks).
--  4. join_game had no status check: anyone with the 4-character code could join a
--     game already in progress (and see its players), or rename themselves mid-game.
-- Also: direct table writes were blocked only by RLS having no write policy; now the
-- privileges themselves are revoked too, so a missing policy can't open a table.

-- ── 1. Functions: nothing is callable without a login. ──
-- The app always signs every phone in (anonymously) before its first call, so the
-- `anon` role (public key, no login) never needs a function.
revoke execute on all functions in schema public from public, anon;

-- Internal helpers: called only from inside other security-definer functions.
revoke execute on function public.record_death(uuid, uuid, text) from authenticated;
revoke execute on function public.materialize_game(uuid, int)    from authenticated;

-- Future functions start closed: each migration must `grant execute … to
-- authenticated` for what the app calls (every migration already does).
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;

-- ── 2. Null-safe host checks (defence in depth behind section 1). ──
-- `is distinct from` treats null as a real value, so "no login" can never equal the
-- host. Rewrites every existing check in place; create-or-replace keeps the grants.
do $$
declare
  r record;
begin
  for r in
    -- Materialized first, so the definition is only ever read for our own plain
    -- functions (pg_get_functiondef errors on built-in aggregates).
    with ours as materialized (
      select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f'
    )
    select oid from ours where pg_get_functiondef(oid) like '%<> auth.uid()%'
  loop
    execute replace(pg_get_functiondef(r.oid), '<> auth.uid()', 'is distinct from auth.uid()');
  end loop;
end $$;

-- ── 3. The active card is the player's choice only before the game starts. ──
create or replace function public.set_active_card(p_card_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player_id uuid;
  v_status    text;
  v_owner     uuid;
begin
  select c.player_id, g.status into v_player_id, v_status
    from cards c join games g on g.id = c.game_id
    where c.id = p_card_id;
  if v_player_id is null then raise exception 'Card not found'; end if;

  select user_id into v_owner from players where id = v_player_id;
  if v_owner is distinct from auth.uid() then raise exception 'Not your card'; end if;
  if v_status <> 'dealing' then
    raise exception 'Your active card is locked once the game starts';
  end if;

  update cards set is_active = (id = p_card_id) where player_id = v_player_id;
end;
$$;

-- ── 4. New players join only in the lobby; names are 1–24 characters. ──
-- An existing player calling again just gets the game back (no rename after the
-- lobby), so a repeated join is harmless.
create or replace function public.join_game(p_code text, p_display_name text)
returns public.games
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.games;
  v_name text := btrim(coalesce(p_display_name, ''));
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if length(v_name) < 1 or length(v_name) > 24 then
    raise exception 'Name must be 1–24 characters';
  end if;

  select * into target from games where code = upper(btrim(p_code));
  if target.id is null then
    raise exception 'No game with code %', p_code;
  end if;

  if exists (select 1 from players where game_id = target.id and user_id = auth.uid()) then
    if target.status = 'lobby' then
      update players set display_name = v_name
        where game_id = target.id and user_id = auth.uid();
    end if;
    return target;
  end if;

  if target.status <> 'lobby' then
    raise exception 'That game has already started';
  end if;

  insert into players (game_id, user_id, display_name, seat)
  values (target.id, auth.uid(), v_name,
          (select coalesce(max(seat), 0) + 1 from players where game_id = target.id));

  return target;
end;
$$;

-- ── 5. Tables: phones may only read (RLS decides which rows); all writes go
-- through the functions above. The roles list stays readable before sign-in. ──
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;
revoke select on public.games, public.players, public.cards, public.game_events from anon;

-- Future tables start closed too: a migration must grant what clients may read.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
