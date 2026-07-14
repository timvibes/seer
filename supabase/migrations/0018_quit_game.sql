-- 0018_quit_game.sql
-- A player can quit a game for good: removes their own player row. Their cards
-- cascade-delete (cards.player_id references players on delete cascade, 0002),
-- so they leave the game entirely. Distinct from "Leave" (client-only, keeps
-- the seat). Security-definer so it works despite no delete RLS policy; only
-- ever deletes the caller's own row.

create or replace function public.quit_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from players where game_id = p_game_id and user_id = auth.uid();
end;
$$;

grant execute on function public.quit_game(uuid) to authenticated;
