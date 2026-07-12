-- 0008_preview_base.sql
-- Include base_active in preview_state's cards so the GM console can order each
-- player's cards by their original pick (fixed positions), matching the player
-- screen — cards never swap sides when one is killed. Only adds a field to the
-- returned JSON; the derivation is unchanged from 0005.

create or replace function public.preview_state(p_game_id uuid, p_seq int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host  uuid;
  v_phase jsonb;
  v_cards jsonb;
begin
  select host_user_id into v_host from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can preview'; end if;

  select payload into v_phase
    from game_events
    where game_id = p_game_id and type = 'phase' and seq <= p_seq
    order by seq desc limit 1;

  select jsonb_agg(jsonb_build_object(
      'id', c.id, 'player_id', c.player_id, 'role', c.role, 'base_active', c.base_active,
      'killed', (case when d.deaths >= 2 then true when d.deaths = 1 then c.base_active else false end),
      'is_active', (case when d.deaths = 0 then c.base_active when d.deaths = 1 then not c.base_active else false end)
    ))
    into v_cards
    from cards c
    join (
      select p.id as player_id,
             (select count(*) from game_events e
               where e.game_id = p_game_id and e.type = 'death'
                 and (e.payload->>'player_id')::uuid = p.id and e.seq <= p_seq) as deaths
      from players p where p.game_id = p_game_id
    ) d on d.player_id = c.player_id
    where c.game_id = p_game_id;

  return jsonb_build_object('phase', v_phase, 'cards', coalesce(v_cards, '[]'::jsonb));
end;
$$;
