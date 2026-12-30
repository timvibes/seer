-- The launch wipe (accounts plan decision 4; DECISIONS D45). Deletes every game and every
-- login on the project it runs on, so accounts start on a clean database. Keeps the
-- rules data (roles). Can't be undone. Run only through the "Wipe live data" run, after
-- Tim's go-ahead at the launch.
begin;
truncate public.game_events, public.reveals, public.cards, public.players, public.games;
delete from auth.users; -- logins, guests included; profiles go with them
commit;
select
  (select count(*) from public.games) as games_left,
  (select count(*) from auth.users) as logins_left,
  (select count(*) from public.roles) as roles_kept;
