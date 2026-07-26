-- 0024_shot_decline.sql
-- Guided shot resolver (DECISIONS D16, step 3 slice 2). An owed on-death shot
-- (Hunter / Big Bad Wolf) can be DECLINED — the shooter chooses not to fire.
-- Nothing dies, but "owed" is derived from the log (shooters that fired minus
-- shots resolved), so a decline must leave a mark or the resolver re-prompts
-- forever. This appends a 'shot_declined' { cause } marker, reversible with the
-- timeline exactly like a death. Hits still go through kill_active_card (0009).

create or replace function public.decline_shot(p_game_id uuid, p_cause text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host     uuid;
  v_status   text;
  v_next_seq int;
begin
  select host_user_id, status into v_host, v_status from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host <> auth.uid() then raise exception 'Only the host can resolve shots'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if p_cause not in ('hunter_shot', 'bbw_shot') then
    raise exception 'Not a declinable shot cause';
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'shot_declined', jsonb_build_object('cause', p_cause));
  update games set committed_seq = v_next_seq where id = p_game_id;
end;
$$;

grant execute on function public.decline_shot(uuid, text) to authenticated;
