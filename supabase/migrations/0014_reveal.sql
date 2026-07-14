-- 0014_reveal.sql
-- End-game recap reveal: once a game is 'ended', every member may read all of
-- that game's cards, so the recap can show everyone's roles. During play the
-- owner/host-only policy (0002) still applies in full — this only ADDS read
-- access, and only when the host has ended the game (server-authoritative, so
-- players can't force an early reveal). DECISIONS D1 holds: no secret reaches a
-- player's phone until the game is genuinely over.

create policy "members read all cards after game ends"
  on public.cards for select
  using (
    is_game_member(game_id)
    and exists (select 1 from games g where g.id = cards.game_id and g.status = 'ended')
  );
