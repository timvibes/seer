-- 0017_close_game.sql
-- Host can close/abandon a game (part of the "your active games" chooser): sets
-- status to 'ended' from any state, so stale hosted games can be cleared from
-- the list. Distinct from end_game (which records a win result); close_game is
-- just "shut this one down".

create or replace function public.close_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host uuid;
begin
  select host_user_id into v_host from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can close the game'; end if;
  update games set status = 'ended' where id = p_game_id and status <> 'ended';
end;
$$;

grant execute on function public.close_game(uuid) to authenticated;
