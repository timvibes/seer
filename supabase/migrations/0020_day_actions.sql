-- 0020_day_actions.sql
-- Day actions (D12 → E4b): the Priest's one-time inquisition and the wolf's
-- daytime sacrifice. Both record deaths through record_death (0019), so the
-- Recluse protection and owed on-death shots keep working.

-- ---------------------------------------------------------------------------
-- Priest: one-time, during the day. Points at a player — if their ACTIVE card
-- is a Werewolf that card dies; otherwise the Priest dies instead. Either way
-- the death's cause is 'priest'. Usage is tracked by the 'priest' event, so it
-- reverses cleanly with the timeline.
-- ---------------------------------------------------------------------------
create or replace function public.use_priest(p_game_id uuid, p_target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host         uuid;
  v_status       text;
  v_kind         text;
  v_used         boolean;
  v_priest_player uuid;
  v_target_role  text;
  v_target_team  text;
  v_died         uuid;
  v_next_seq     int;
begin
  select host_user_id, status, phase_kind into v_host, v_status, v_kind
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can use the Priest'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'day' then raise exception 'The Priest acts during the day'; end if;

  select exists (select 1 from game_events where game_id = p_game_id and type = 'priest')
    into v_used;
  if v_used then raise exception 'The Priest has already used their ability'; end if;

  select c.player_id into v_priest_player
    from cards c join players p on p.id = c.player_id
    where p.game_id = p_game_id and c.role = 'priest'
      and c.is_active = true and c.killed = false
    limit 1;
  if v_priest_player is null then raise exception 'No active Priest in this game'; end if;

  select c.role into v_target_role
    from cards c where c.player_id = p_target and c.is_active = true and c.killed = false;
  if v_target_role is null then raise exception 'Target has no active card'; end if;
  select team into v_target_team from roles where key = v_target_role;

  -- Right target removes a wolf; wrong target costs the Priest.
  if v_target_team = 'werewolf' then v_died := p_target; else v_died := v_priest_player; end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'priest',
            jsonb_build_object('target', p_target, 'died', v_died,
                               'hit_wolf', v_target_team = 'werewolf'));
  update games set committed_seq = v_next_seq where id = p_game_id;

  perform record_death(p_game_id, v_died, 'priest');
end;
$$;

-- ---------------------------------------------------------------------------
-- Wolf sacrifice: a wolf (Werewolf card active) declares self-death during the
-- day. It ENDS THE DAY IMMEDIATELY — no vote — and play goes straight to night.
-- Nothing fires: 'day_sacrifice' is in no role's fires_on list (by design).
-- ---------------------------------------------------------------------------
create or replace function public.wolf_sacrifice(p_game_id uuid, p_player_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host     uuid;
  v_status   text;
  v_kind     text;
  v_number   int;
  v_role     text;
  v_team     text;
  v_next_seq int;
begin
  select host_user_id, status, phase_kind, phase_number
    into v_host, v_status, v_kind, v_number from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can record a sacrifice'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'day' then raise exception 'A sacrifice is a daytime action'; end if;

  select c.role into v_role
    from cards c where c.player_id = p_player_id and c.is_active = true and c.killed = false;
  if v_role is null then raise exception 'Player has no active card'; end if;
  select team into v_team from roles where key = v_role;
  if v_team is distinct from 'werewolf' then
    raise exception 'Only a wolf with its Werewolf card active can sacrifice';
  end if;

  perform record_death(p_game_id, p_player_id, 'day_sacrifice');

  -- The day ends at once; straight to night.
  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'phase',
            jsonb_build_object('kind', 'night', 'number', v_number + 1));
  perform materialize_game(p_game_id, v_next_seq);
  update games set phase_kind = 'night', phase_number = v_number + 1, committed_seq = v_next_seq
    where id = p_game_id;
end;
$$;

grant execute on function public.use_priest(uuid, uuid)      to authenticated;
grant execute on function public.wolf_sacrifice(uuid, uuid)  to authenticated;
