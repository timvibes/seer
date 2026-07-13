-- 0012_on_death.sql
-- On-death abilities as data (D12 → E3): each dying-ability role carries the
-- list of death causes it fires on, and what kind of effect it produces (a
-- GM-targeted shot, or the automatic Charming link). The app reads these to
-- advise the GM which shots/links are owed (Model B). Firing includes the
-- three shot causes so chains propagate.

alter table public.roles add column on_death_fires_on text[];   -- null = no on-death ability
alter table public.roles add column on_death_kind    text;      -- 'shot' | 'charm_link' | null

-- Hunter — fires on essentially any death that can reach it.
update public.roles
  set on_death_fires_on = array['day_vote','wolf_pack_night','witch_kill','hunter_shot','bbw_shot','charm_link'],
      on_death_kind = 'shot'
  where key = 'hunter';

-- Big Bad Wolf — day vote, Witch kill, Priest (+ chained shots); NOT sacrifice or pack night.
update public.roles
  set on_death_fires_on = array['day_vote','witch_kill','priest','hunter_shot','bbw_shot','charm_link'],
      on_death_kind = 'shot'
  where key = 'big_bad_wolf';

-- Charming Wolf — the Village's own daytime removal (+ chained shots); NOT witch_kill/pack/sacrifice.
update public.roles
  set on_death_fires_on = array['day_vote','priest','hunter_shot','bbw_shot','charm_link'],
      on_death_kind = 'charm_link'
  where key = 'charming_wolf';
