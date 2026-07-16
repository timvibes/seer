-- 0022_speaking.sql
-- Speaking rights / timers (D12 → E5b) settings. The timers themselves are a
-- GM stopwatch (ephemeral, client-side — nothing to persist); only the
-- durations + discussion mode are pre-game settings.
--   discussion_mode: 'round_robin' (default, the usual) | 'free'
--   speaking_seconds: per-speaker countdown (default 60)
--   round_seconds:    overall round countdown (default 600)
-- Existing games fall back to these via the client's settings merge.

alter table public.games alter column settings set default
  '{"forbid_ga_wolf":true,"forbid_seer_wolf":true,"witch_told_when_protected":false,'
  '"specials_remaining_to_win":1,"quiet_nights_to_win":3,"no_first_night_kill":false,'
  '"discussion_mode":"round_robin","speaking_seconds":60,"round_seconds":600}'::jsonb;
