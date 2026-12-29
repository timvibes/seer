-- 0046 — Delete my account (Tim, 29 Dec; DECISIONS D44).
--
-- From the start screen's menu, after a confirm. In order:
--   1. games I run that aren't over are ended (as "End the game" does);
--   2. games I'm in that aren't over are left (as "Quit this game" does: a lobby seat
--      opens up; in a running game my remaining cards die as 'left', nothing triggers);
--   3. my name in every game becomes "Deleted player";
--   4. my login is deleted: with it my email, password, Google link and username
--      (profiles cascade). The other players' games stay, without me.
--
-- Games and seats used to point at a login with no rule for its deletion, so Supabase
-- refused to delete anyone who had ever played. Now that link is emptied instead.

-- Drop the old links whatever they're called, then add them back with the rule.
do $$
declare
  c record;
begin
  for c in
    select con.conname, rel.relname from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any(con.conkey)
    where con.contype = 'f' and ns.nspname = 'public' and con.confrelid = 'auth.users'::regclass
      and ((rel.relname = 'games' and att.attname = 'host_user_id') or (rel.relname = 'players' and att.attname = 'user_id'))
  loop
    execute format('alter table public.%I drop constraint %I', c.relname, c.conname);
  end loop;
end;
$$;

alter table public.games alter column host_user_id drop not null;
alter table public.games
  add constraint games_host_user_id_fkey foreign key (host_user_id) references auth.users (id) on delete set null;

alter table public.players alter column user_id drop not null;
alter table public.players
  add constraint players_user_id_fkey foreign key (user_id) references auth.users (id) on delete set null;

create or replace function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_game uuid;
begin
  if v_me is null then raise exception 'Not signed in'; end if;

  for v_game in select id from games where host_user_id = v_me and status <> 'ended' loop
    perform public.close_game(v_game);
  end loop;

  for v_game in
    select p.game_id from players p join games g on g.id = p.game_id
    where p.user_id = v_me and p.left_at is null and g.status <> 'ended'
  loop
    perform public.quit_game(v_game);
  end loop;

  update players set display_name = 'Deleted player' where user_id = v_me;

  delete from auth.users where id = v_me;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
