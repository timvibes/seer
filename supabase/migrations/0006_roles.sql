-- 0006_roles.sql
-- Roles as data (DECISIONS D6, D12 → E1a): the full roster becomes a real
-- dataset — the single server-side source the dealer (E1b) and, later, the
-- night/on-death resolver (E2/E3) read. This step only creates + seeds the
-- table; the app is unchanged until E1b wires the deal and display to it.
--
-- Ability-timing fields (trigger/resolves/fires_on/night_order) are added per
-- module as they're consumed (E2/E3), not seeded here where nothing uses them.

create table public.roles (
  key        text primary key,          -- matches cards.role
  name       text not null,             -- display name
  emoji      text not null,             -- display icon
  team       text not null,             -- 'village' | 'werewolf'
  is_special boolean not null           -- powered Village card → drives win conditions
);

alter table public.roles enable row level security;

-- Global reference data: any signed-in user may read it (no secrets here).
create policy "anyone can read roles"
  on public.roles for select
  using (true);

insert into public.roles (key, name, emoji, team, is_special) values
  ('villager',        'Villager',        '🧑‍🌾', 'village',  false),
  ('seer',            'Seer',            '🔮',   'village',  true),
  ('guardian_angel',  'Guardian Angel',  '🛡️',   'village',  true),
  ('hunter',          'Hunter',          '🏹',   'village',  true),
  ('witch',           'Witch',           '🧪',   'village',  true),
  ('priest',          'Priest',          '⛪',   'village',  true),
  ('village_recluse', 'Village Recluse', '🕯️',   'village',  true),
  ('werewolf',        'Werewolf',        '🐺',   'werewolf', false),
  ('big_bad_wolf',    'Big Bad Wolf',    '👹',   'werewolf', false),
  ('charming_wolf',   'Charming Wolf',   '💘',   'werewolf', false);
