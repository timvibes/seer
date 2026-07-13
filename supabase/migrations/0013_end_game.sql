-- 0013_end_game.sql
-- End game (E6 follow-up): the GM confirms a win and ends the game. Stores the
-- result text (who won + why) on the game row so EVERY player sees it — a
-- player's phone can't compute the winner (it only holds its own cards). The
-- result is the public outcome, not secret. Full recap screen is BACKLOG.

alter table public.games add column if not exists result text;

drop function if exists public.end_game(uuid);

create or replace function public.end_game(p_game_id uuid, p_result text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host   uuid;
  v_status text;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can end the game'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  update games set status = 'ended', result = p_result where id = p_game_id;
end;
$$;

grant execute on function public.end_game(uuid, text) to authenticated;
