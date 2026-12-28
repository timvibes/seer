-- 0045 — A username can be changed once every 30 days (Tim, 28 Dec; DECISIONS D41).
--
-- Choosing it the first time (at sign-up) doesn't count, nor does saving the same
-- name again. The server refuses a second change within 30 days, whatever a phone sends.

alter table public.profiles add column if not exists username_changed_at timestamptz;

create or replace function public.set_username(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_old public.profiles;
begin
  if not public.is_account() then raise exception 'Only accounts have a username'; end if;
  if v_name !~ '^[A-Za-z0-9._]{3,20}$' then
    raise exception 'A username is 3 to 20 letters, numbers, dots or underscores';
  end if;

  select * into v_old from profiles where user_id = auth.uid() for update;
  if v_old.user_id is not null and v_old.username = v_name then
    return v_name; -- unchanged: nothing to count
  end if;
  if v_old.username_changed_at > now() - interval '30 days' then
    raise exception 'You can change your username again on %',
      to_char(v_old.username_changed_at + interval '30 days', 'FMDD Mon YYYY');
  end if;

  begin
    if v_old.user_id is null then
      insert into profiles (user_id, username) values (auth.uid(), v_name);
    else
      update profiles set username = v_name, username_changed_at = now() where user_id = auth.uid();
    end if;
  exception when unique_violation then
    raise exception 'That username is taken';
  end;
  return v_name;
end;
$$;
