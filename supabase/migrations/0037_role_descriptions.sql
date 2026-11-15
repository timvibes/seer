-- 0037_role_descriptions.sql
-- What each card does, in one or two plain sentences (DECISIONS D27, redesign stage 2).
-- Roles are data (D6), so the descriptions live with them: the setup's deck grid,
-- "Introduce the tale" and players' "Roles in this game" all read this column.
-- Additive: the current app selects roles with * and simply ignores the new column.
-- Public reference data, like the rest of the roles table — no secrets here.

alter table public.roles add column if not exists description text;

update public.roles set description = v.d
from (values
  ('villager',           'No power. Talks, deduces and votes.'),
  ('werewolf',           'Wakes with the pack each night; together the wolves attack one player.'),
  ('big_bad_wolf',       'A wolf with a Hunter''s shot: when this card dies, it shoots one player.'),
  ('charming_wolf',      'A wolf who also charms one player each night. If the village removes this card by day, the charmed player loses a card too.'),
  ('blood_moon_apostle', 'A pack wolf. If the pack sacrifices it by day, the next night is sealed: no village role can act.'),
  ('gargoyle',           'A lone wolf who wakes alone and learns the exact role of one player''s top card each night. It joins the pack''s attack later in the game.'),
  ('seer',               'Each night, learns whether one player''s top card is good or evil.'),
  ('guardian_angel',     'Each night, protects one player from the wolves'' attack.'),
  ('hunter',             'When this card dies, takes one other player down with it.'),
  ('witch',              'One save potion and one poison for the whole game, and at most one potion a night.'),
  ('priest',             'Once a game, by day, points at a player: if their top card is a wolf, it dies; if not, the Priest dies.'),
  ('village_recluse',    'Once a game, survives being voted out, but is then revealed to everyone.'),
  ('demon_hunter',       'From night 2, hunts one player each night: a wolf card dies, otherwise the Demon Hunter''s own card does. Immune to the Witch''s poison.'),
  ('gravekeeper',        'From night 2, learns the team of the card that died in the day''s vote.')
) as v(k, d)
where public.roles.key = v.k;
