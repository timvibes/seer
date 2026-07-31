-- 0026_events_host_only.sql
-- SECURITY FIX (RLS audit, 2026-07-31). game_events was readable by any game
-- MEMBER (policy from 0004), on the original assumption that "secrets never go in
-- the payload." Later migrations invalidated that: night / death / vote events now
-- carry the wolves' victim, the Seer's target AND read, the Witch's actions, the
-- charm target, deaths, and full vote tallies. So every player could read the
-- entire hidden-role log — by direct query OR realtime subscription — a D1 secrecy
-- break. Restrict reads to the HOST (the trusted referee).
--
-- No player feature needs the log: the phase lives on `games`; a player learns of
-- their own death only via their own `cards` (owner/host RLS); and a player-facing
-- event log was explicitly ruled out (D1 refinement). The security-definer
-- functions (materialize/preview/commit, etc.) bypass RLS and are unaffected.

drop policy if exists "members can read game events" on public.game_events;

create policy "host can read game events"
  on public.game_events for select
  using (
    exists (
      select 1 from public.games g
      where g.id = game_events.game_id and g.host_user_id = auth.uid()
    )
  );
