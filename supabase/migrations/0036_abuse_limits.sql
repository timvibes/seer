-- 0036_abuse_limits.sql — volume limits against bots and griefers (DECISIONS D25).
--
-- Bot protection's server half (the other half is the human check on sign-in,
-- Supabase "Attack Protection" + Cloudflare Turnstile):
--  * create_game: a GM may have at most 3 OPEN games (lobby / dealing / in play)
--    created in the last 24 hours — so a script can't fill the database with games.
--    Older forgotten games don't count, so a GM is never locked out by stale tests.
--  * join_game: at most 20 players per game — so a script can't flood a lobby with
--    fake players. Players already seated still rejoin freely.
-- Both functions are as of 0028 / 0027 otherwise; create-or-replace keeps their grants.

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

  if (select count(*) from games
      where host_user_id = auth.uid()
        and status in ('lobby', 'dealing', 'in_play')
        and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'You already have 3 open games — close one first';
  end if;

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
  if (select count(*) from players where game_id = target.id) >= 20 then
    raise exception 'This game is full (20 players)';
  end if;

  insert into players (game_id, user_id, display_name, seat)
  values (target.id, auth.uid(), v_name,
          (select coalesce(max(seat), 0) + 1 from players where game_id = target.id));

  return target;
end;
$$;
