-- What the launch wipe (D45) would delete: counts only, changes nothing.
select
  (select count(*) from public.games) as games,
  (select count(*) from public.players) as seats,
  (select count(*) from public.cards) as cards,
  (select count(*) from public.game_events) as game_events,
  (select count(*) from public.reveals) as reveals,
  (select count(*) from public.profiles) as profiles,
  (select count(*) from auth.users) as logins,
  (select count(*) from public.roles) as roles_kept;
