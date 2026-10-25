-- 0032_blood_moon_seal_curse.sql — the Blood Moon Apostle's two powers (DECISIONS D23).
--
-- THE SEAL. When the Apostle card dies by wolf sacrifice and another wolf card is
-- still alive, its death event carries `seal: true`, and the night that follows is
-- sealed: resolve_night drops every Village night action (Guardian, Witch save and
-- kill, Demon Hunter) and records `sealed: true` in the night. (The Seer's read is
-- GM-side information; the console blocks it too.) A last wolf's sacrifice seals
-- nothing — it just dies, and the Village wins.
--
-- THE LAST-WOLF CURSE. When the day vote eliminates a player whose active card is the
-- Apostle and it is the last living wolf card, the card does not die: a
-- `blood_moon_curse` event is recorded instead (the GM announces that nothing
-- happens). The pack — this player — makes one more kill that night, then the card
-- dies at dawn (cause `day_vote`, `curse: true`), after every other hit of the night.
--
-- Both are read from the day just before the night: the events between the previous
-- phase marker and this night's marker.

-- ── Sacrifice: mark the seal. ──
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
  v_seal     boolean;
  v_next_seq int;
begin
  select host_user_id, status, phase_kind, phase_number
    into v_host, v_status, v_kind, v_number from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can record a sacrifice'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'day' then raise exception 'A sacrifice is a daytime action'; end if;

  select c.role into v_role
    from cards c where c.player_id = p_player_id and c.is_active = true and c.killed = false;
  if v_role is null then raise exception 'Player has no active card'; end if;
  select team into v_team from roles where key = v_role;
  if v_team is distinct from 'werewolf' then
    raise exception 'Only a wolf with its Werewolf card active can sacrifice';
  end if;

  -- The Apostle seals the next night — unless it is the last wolf card standing.
  v_seal := v_role = 'blood_moon_apostle' and exists (
    select 1 from cards c join roles r on r.key = c.role
    where c.game_id = p_game_id and r.team = 'werewolf' and not c.killed
      and not (c.player_id = p_player_id and c.is_active));

  perform record_death(p_game_id, p_player_id, 'day_sacrifice');
  if v_seal then
    update game_events set payload = payload || jsonb_build_object('seal', true)
      where game_id = p_game_id
        and seq = (select max(seq) from game_events where game_id = p_game_id and type = 'death');
  end if;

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

-- ── Vote: hold the last wolf's death until dawn. ──
create or replace function public.resolve_vote(p_game_id uuid, p_votes jsonb, p_accused uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host      uuid;
  v_status    text;
  v_kind      text;
  v_mayor     uuid;
  v_living    int;
  v_threshold int;
  v_top       numeric;
  v_winners   uuid[];
  v_elim      uuid;
  v_next_seq  int;
begin
  select host_user_id, status, phase_kind, mayor_player_id
    into v_host, v_status, v_kind, v_mayor from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can resolve the vote'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'day' then raise exception 'Voting happens during the day'; end if;

  select count(*) into v_living from players p
    where p.game_id = p_game_id
      and exists (select 1 from cards c where c.player_id = p.id and c.killed = false);
  v_threshold := ceil(v_living::numeric / 3);

  with tally as (
    select key::uuid as t,
           jsonb_array_length(value)::numeric
             + case when p_accused is not null and key::uuid = p_accused
                         and v_mayor is not null and value ? v_mayor::text
                    then 0.5 else 0 end as cnt
    from jsonb_each(p_votes)
  )
  select max(cnt) into v_top from tally;

  with tally as (
    select key::uuid as t,
           jsonb_array_length(value)::numeric
             + case when p_accused is not null and key::uuid = p_accused
                         and v_mayor is not null and value ? v_mayor::text
                    then 0.5 else 0 end as cnt
    from jsonb_each(p_votes)
  )
  select array_agg(t) into v_winners from tally where cnt = v_top;

  if v_top is not null and v_top >= v_threshold and array_length(v_winners, 1) = 1 then
    v_elim := v_winners[1];
  else
    v_elim := null;
  end if;

  select coalesce(max(seq), 0) + 1 into v_next_seq from game_events where game_id = p_game_id;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_next_seq, 'vote',
            jsonb_build_object('votes', p_votes, 'eliminated', v_elim,
                               'threshold', v_threshold, 'living', v_living,
                               'accused', p_accused));
  update games set committed_seq = v_next_seq where id = p_game_id;

  if v_elim is null then return; end if;

  -- The last-wolf curse: the Apostle, as the last living wolf card, survives until dawn.
  if exists (select 1 from cards where player_id = v_elim and is_active and not killed
                                   and role = 'blood_moon_apostle')
     and not exists (select 1 from cards c join roles r on r.key = c.role
                     where c.game_id = p_game_id and r.team = 'werewolf' and not c.killed
                       and not (c.player_id = v_elim and c.is_active)) then
    v_next_seq := v_next_seq + 1;
    insert into game_events (game_id, seq, type, payload)
      values (p_game_id, v_next_seq, 'blood_moon_curse', jsonb_build_object('player_id', v_elim));
    update games set committed_seq = v_next_seq where id = p_game_id;
    return;
  end if;

  perform record_death(p_game_id, v_elim, 'day_vote');
end;
$$;

-- ── Night: apply the seal and the curse. ──
create or replace function public.resolve_night(p_game_id uuid, p_inputs jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host         uuid;
  v_status       text;
  v_kind         text;
  v_number       int;
  v_committed    int;
  v_settings     jsonb;
  v_seq          int;
  v_inputs       jsonb := p_inputs;
  v_night_marker int;  -- this night's phase event
  v_day_marker   int;  -- the phase event before it (the day just played)
  v_sealed       boolean;
  v_cursed       uuid; -- the last wolf held over from the day's vote
  v_guardian     uuid;
  v_wolf         uuid;
  v_witch_save   boolean;
  v_witch_kill   uuid;
  v_hunt         uuid;
  v_hunter       uuid; -- the player whose active card is the Demon Hunter
  v_save_used    boolean;
  v_kill_used    boolean;
  v_last_guard   text;
  v_no_first_kill boolean;
  v_pack_dies    boolean;
  v_hits         jsonb := '[]'::jsonb; -- every hit, in night order
  v_hit          jsonb;
  v_deaths       jsonb := '[]'::jsonb; -- the first hit per player only
  v_death        jsonb;
begin
  select host_user_id, status, phase_kind, phase_number, committed_seq, settings
    into v_host, v_status, v_kind, v_number, v_committed, v_settings
    from games where id = p_game_id;
  if v_host is null then raise exception 'Game not found'; end if;
  if v_host is distinct from auth.uid() then raise exception 'Only the host can resolve the night'; end if;
  if v_status <> 'in_play' then raise exception 'Game is not in play'; end if;
  if v_kind <> 'night' then raise exception 'Not a night phase'; end if;

  -- The day just played: between the previous phase marker and this night's.
  select max(seq) into v_night_marker from game_events
    where game_id = p_game_id and type = 'phase' and seq <= v_committed;
  select coalesce(max(seq), 0) into v_day_marker from game_events
    where game_id = p_game_id and type = 'phase' and seq < v_night_marker;
  select exists (select 1 from game_events
                 where game_id = p_game_id and type = 'death' and (payload->>'seal')::boolean is true
                   and seq > v_day_marker and seq < v_night_marker) into v_sealed;
  select (payload->>'player_id')::uuid into v_cursed from game_events
    where game_id = p_game_id and type = 'blood_moon_curse'
      and seq > v_day_marker and seq < v_night_marker
    limit 1;

  -- A sealed night: every Village night action is void, whatever the GM sent.
  if v_sealed then
    v_inputs := v_inputs || jsonb_build_object(
      'sealed', true, 'guardian_target', null, 'witch_save', false,
      'witch_kill_target', null, 'hunt_target', null, 'seer_target', null, 'seer_read', null);
  end if;

  v_guardian   := nullif(v_inputs->>'guardian_target', '')::uuid;
  v_wolf       := nullif(v_inputs->>'wolf_victim', '')::uuid;
  v_witch_save := coalesce((v_inputs->>'witch_save')::boolean, false);
  v_witch_kill := nullif(v_inputs->>'witch_kill_target', '')::uuid;
  v_hunt       := nullif(v_inputs->>'hunt_target', '')::uuid;
  v_no_first_kill := coalesce((v_settings->>'no_first_night_kill')::boolean, false);

  select exists (select 1 from game_events where game_id = p_game_id and type = 'night'
                   and (payload->>'witch_save')::boolean is true) into v_save_used;
  select exists (select 1 from game_events where game_id = p_game_id and type = 'night'
                   and coalesce(payload->>'witch_kill_target', '') <> '') into v_kill_used;
  if v_witch_save and v_save_used then raise exception 'Witch save potion already used'; end if;
  if v_witch_kill is not null and v_kill_used then raise exception 'Witch kill potion already used'; end if;
  if v_witch_save and v_witch_kill is not null then
    raise exception 'Witch may use only one potion per night';
  end if;

  select payload->>'guardian_target' into v_last_guard
    from game_events where game_id = p_game_id and type = 'night' order by seq desc limit 1;
  if v_guardian is not null and v_last_guard is not null and v_guardian::text = v_last_guard then
    raise exception 'Guardian cannot protect the same player two nights running';
  end if;

  select player_id into v_hunter from cards
    where game_id = p_game_id and role = 'demon_hunter' and is_active and not killed;
  if v_hunt is not null then
    if v_number < 2 then raise exception 'The Demon Hunter hunts from night 2'; end if;
    if v_hunter is null then raise exception 'No active Demon Hunter'; end if;
    if v_hunt = v_hunter then raise exception 'The Demon Hunter cannot hunt themselves'; end if;
  end if;

  -- The night's hits, in night order. ② the pack:
  v_pack_dies := v_wolf is not null
                 and (v_guardian is distinct from v_wolf)
                 and not v_witch_save
                 and not (v_no_first_kill and v_number = 1);
  if v_pack_dies then
    v_hits := v_hits || jsonb_build_array(
      jsonb_build_object('player_id', v_wolf, 'cause', 'wolf_pack_night'));
  end if;
  -- ④ the Witch's poison — nothing happens to an active Demon Hunter:
  if v_witch_kill is not null and v_witch_kill is distinct from v_hunter then
    v_hits := v_hits || jsonb_build_array(
      jsonb_build_object('player_id', v_witch_kill, 'cause', 'witch_kill'));
  end if;
  -- ⑤ the Demon Hunter, judged on the target's active card at the start of the night:
  if v_hunt is not null then
    if exists (select 1 from cards c join roles r on r.key = c.role
               where c.player_id = v_hunt and c.is_active and not c.killed
                 and r.team = 'werewolf') then
      v_hits := v_hits || jsonb_build_array(
        jsonb_build_object('player_id', v_hunt, 'cause', 'demon_hunt'));
    else
      v_hits := v_hits || jsonb_build_array(
        jsonb_build_object('player_id', v_hunter, 'cause', 'demon_hunt_backfire'));
    end if;
  end if;
  -- Dawn: the cursed last wolf finally dies (its vote-out, held over the night).
  if v_cursed is not null then
    v_hits := v_hits || jsonb_build_array(
      jsonb_build_object('player_id', v_cursed, 'cause', 'day_vote', 'curse', true));
  end if;

  -- One card per player per night: keep only the first hit on each player.
  for v_hit in select * from jsonb_array_elements(v_hits) loop
    if not v_deaths @> jsonb_build_array(jsonb_build_object('player_id', v_hit->'player_id')) then
      v_deaths := v_deaths || jsonb_build_array(v_hit);
    end if;
  end loop;

  v_seq := v_committed;

  v_seq := v_seq + 1;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_seq, 'night', v_inputs || jsonb_build_object('deaths', v_deaths));

  v_seq := v_seq + 1;
  insert into game_events (game_id, seq, type, payload)
    values (p_game_id, v_seq, 'phase', jsonb_build_object('kind', 'day', 'number', v_number));

  for v_death in select * from jsonb_array_elements(v_deaths) loop
    v_seq := v_seq + 1;
    insert into game_events (game_id, seq, type, payload)
      values (p_game_id, v_seq, 'death', v_death);
  end loop;

  perform materialize_game(p_game_id, v_seq);
  update games set phase_kind = 'day', phase_number = v_number, committed_seq = v_seq,
                   night_shown = (v_number <> 1)
    where id = p_game_id;
end;
$$;
