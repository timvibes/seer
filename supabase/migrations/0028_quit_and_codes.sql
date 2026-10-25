-- 0028_quit_and_codes.sql — two anti-griefing changes for playing with strangers
-- (DECISIONS D22, follow-up).
--
-- 1. Quitting deletes the player's seat — and with it (cascade) their cards. Mid-game
--    that rips a player out of the GM's record, so a sore loser could wreck the game.
--    Quitting is now allowed only before the game starts (lobby / dealing); during
--    play a player can still Leave (keeps the seat) and come back.
-- 2. Room codes were 4 hex characters (65,536 codes) — a script could find open
--    lobbies in minutes. Now 6 letters from a 24-letter alphabet without I and O
--    (191 million codes), drawn from gen_random_uuid's cryptographic randomness
--    rather than random(). Existing 4-character codes keep working.
-- create-or-replace keeps both functions' existing `authenticated` grants.

create or replace function public.quit_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from games where id = p_game_id;
  if v_status is null then raise exception 'Game not found'; end if;
  if v_status not in ('lobby', 'dealing') then
    raise exception 'You can''t quit a game in progress — use Leave instead';
  end if;
  delete from players where game_id = p_game_id and user_id = auth.uid();
end;
$$;

create or replace function public.create_game()
returns public.games
language plpgsql
security definer
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  b        bytea;
  new_code text;
  new_game public.games;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;

  loop
    -- The first 6 bytes of a v4 UUID are fully random (the version bits sit later).
    b := uuid_send(gen_random_uuid());
    new_code := '';
    for i in 0..5 loop
      new_code := new_code || substr(alphabet, get_byte(b, i) % 24 + 1, 1);
    end loop;
    exit when not exists (select 1 from games where code = new_code);
  end loop;

  insert into games (code, host_user_id)
  values (new_code, auth.uid())
  returning * into new_game;

  return new_game;
end;
$$;
