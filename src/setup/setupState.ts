import { presetFor, presetSettings, scenariosFor, type ScenarioKey } from '../lib/presets'
import type { RoleMap } from '../lib/roles'
import type { GameSettings, Role } from '../types'

// The GM's setup walk-through (DESIGN.md §0, the setup; DECISIONS D27 stage 2).
// Everything chosen lives here, and is kept on this phone so a reload mid-setup
// continues where the GM was (Tim, 2026-11-15).

export const STEPS = ['count', 'tale', 'wolves', 'specials', 'rules', 'guide', 'gather', 'turn', 'intro', 'deal'] as const
export type Step = (typeof STEPS)[number]
export const STEP_LABEL: Record<Step, string> = {
  count: 'Players',
  tale: 'Tale',
  wolves: 'Wolves',
  specials: 'Roles',
  rules: 'Rules',
  guide: 'Guide',
  gather: 'Gather',
  turn: 'Turn',
  intro: 'Intro',
  deal: 'Deal',
}
export const BACK_TO: Record<Step, string> = {
  count: 'the start',
  tale: 'how many',
  wolves: 'the tale',
  specials: 'the wolves',
  rules: 'the special roles',
  guide: 'the rules',
  gather: 'the guide question',
  turn: 'gathering',
  intro: 'turning the table',
  deal: 'the introduction',
}

export type Deck = Record<string, number> // role key -> how many in the deck (villagers fill the rest)

export type SetupState = {
  step: Step
  n: number
  tale: ScenarioKey
  deck: Deck
  settings: GameSettings
  rulesOpen: boolean // going through the house rules, one topic per screen (D37)
  rulesPage: number
  firstTime: boolean | null
  turn: number // degrees the GM turned the table (only the view; seats stay with players)
}

export const MIN_PLAYERS = 6
export const MAX_PLAYERS = 10

// The recommended deck for a table size and tale, as counts.
export function presetDeck(n: number, tale: ScenarioKey): Deck {
  const p = presetFor(n, tale)
  const d: Deck = {
    werewolf: p.plainWolves,
    big_bad_wolf: p.bbw ? 1 : 0,
    charming_wolf: p.charming ? 1 : 0,
    blood_moon_apostle: p.apostle ? 1 : 0,
    gargoyle: p.gargoyle ? 1 : 0,
  }
  for (const k of p.specials) d[k] = 1
  return d
}

export function freshSetup(n = 8, tale: ScenarioKey = 'standard'): SetupState {
  return {
    step: 'count',
    n,
    tale,
    deck: presetDeck(n, tale),
    settings: presetSettings(presetFor(n, tale)),
    rulesOpen: false,
    rulesPage: 0,
    firstTime: null,
    turn: 0,
  }
}

// A new size or tale loads its recommended deck and win thresholds; the GM's other
// rule changes are kept (as the old lobby did). A tale that doesn't fit the size
// falls back to Standard.
export function withPreset(s: SetupState, n: number, tale: ScenarioKey): SetupState {
  const fits = scenariosFor(n).some((x) => x.key === tale)
  const t = fits ? tale : 'standard'
  const p = presetFor(n, t)
  return {
    ...s,
    n,
    tale: t,
    deck: presetDeck(n, t),
    settings: { ...s.settings, specials_remaining_to_win: p.specialsRemainingToWin, quiet_nights_to_win: 3 },
  }
}

// Roles in the order the setup shows them; any role added to the data later goes last.
const WOLF_ORDER = ['werewolf', 'gargoyle', 'big_bad_wolf', 'charming_wolf', 'blood_moon_apostle']
const SPECIAL_ORDER = ['seer', 'witch', 'guardian_angel', 'hunter', 'priest', 'village_recluse', 'gravekeeper', 'demon_hunter']
const byOrder = (order: string[]) => (a: Role, b: Role) => {
  const ia = order.indexOf(a.key)
  const ib = order.indexOf(b.key)
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.name.localeCompare(b.name)
}
export const wolfRoles = (roles: RoleMap) =>
  Object.values(roles).filter((r) => r.team === 'werewolf').sort(byOrder(WOLF_ORDER))
export const specialRoles = (roles: RoleMap) =>
  Object.values(roles).filter((r) => r.team === 'village' && r.is_special).sort(byOrder(SPECIAL_ORDER))

// The roles in a deck, in the order every screen shows them: wolves, special roles,
// then any other card (the Villager) last.
export function deckOrder(roles: RoleMap, deck: Record<string, number>): Role[] {
  const shown = [...wolfRoles(roles), ...specialRoles(roles)]
  const rest = Object.values(roles).filter((r) => !shown.includes(r))
  return [...shown, ...rest].filter((r) => (deck[r.key] ?? 0) > 0)
}

export const count = (d: Deck, k: string) => d[k] ?? 0
export function tally(s: SetupState, roles: RoleMap) {
  const wolves = wolfRoles(roles).reduce((a, r) => a + count(s.deck, r.key), 0)
  const specials = specialRoles(roles).reduce((a, r) => a + count(s.deck, r.key), 0)
  return { wolves, specials, villagers: 2 * s.n - wolves - specials, cards: 2 * s.n }
}

// At least two Villagers stay in the deck, so a Double Villager is always possible
// (the old lobby's rule: at most 2 × players − 2 role cards).
export const canAddCard = (s: SetupState, roles: RoleMap) => tally(s, roles).villagers > 2

// The deck as the list of role cards the server deals (villagers fill the rest).
export function chosenCards(s: SetupState): string[] {
  return Object.entries(s.deck).flatMap(([k, n]) => Array<string>(Math.max(0, n)).fill(k))
}

// The whole deck as phones see it: role counts plus the Villagers (two cards a player).
export function fullDeck(s: SetupState, roles: RoleMap): Record<string, number> {
  const d: Record<string, number> = {}
  for (const [k, n] of Object.entries(s.deck)) if (n > 0) d[k] = n
  d.villager = tally(s, roles).villagers
  return d
}

// The line the GM reads to introduce the tale (DESIGN.md §0, the setup), e.g.
// "In this village hide 3 wolves: 2 Werewolves and a Gargoyle. Watching over the
// village: the Seer, the Witch and the Hunter. Everyone else is a Villager."
export function introLine(s: SetupState, roles: RoleMap): string {
  const join = (a: string[]) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : (a[0] ?? ''))
  const wolves = wolfRoles(roles).filter((r) => count(s.deck, r.key) > 0)
  const specials = specialRoles(roles).filter((r) => count(s.deck, r.key) > 0)
  const nWolves = wolves.reduce((a, r) => a + count(s.deck, r.key), 0)
  const wolfWords = wolves.map((r) => {
    const k = count(s.deck, r.key)
    return k > 1 ? `${k} ${r.name === 'Werewolf' ? 'Werewolves' : `${r.name}s`}` : `a ${r.name}`
  })
  const parts = [
    nWolves === 0
      ? 'In this village hide no wolves.'
      : nWolves === 1
        ? `In this village hides one wolf: ${wolfWords[0]}.`
        : `In this village hide ${nWolves} wolves: ${join(wolfWords)}.`,
    specials.length ? `Watching over the village: ${join(specials.map((r) => `the ${r.name}`))}.` : '',
    'Everyone else is a Villager.',
  ]
  return `“${parts.filter(Boolean).join(' ')}”`
}

// ── kept on this phone, per game ──
const key = (gameId: string) => `seer.setup.${gameId}`
export function loadSetup(gameId: string): SetupState | null {
  try {
    const raw = localStorage.getItem(key(gameId))
    if (!raw) return null
    const s = { ...freshSetup(), ...(JSON.parse(raw) as Partial<SetupState>) }
    if ((s.step as string) === 'ready') s.step = 'deal' // merged into the deal screen (2026-11-15)
    if ((s.step as string) === 'seats') s.step = 'gather' // seats are checked on Gather (2026-11-15)
    return STEPS.includes(s.step) ? s : null
  } catch {
    return null
  }
}
export function saveSetup(gameId: string, s: SetupState) {
  try {
    localStorage.setItem(key(gameId), JSON.stringify(s))
  } catch {
    // storage blocked: a reload just starts the setup again
  }
}
export function clearSetup(gameId: string) {
  try {
    localStorage.removeItem(key(gameId))
  } catch {
    // nothing to clear
  }
}
