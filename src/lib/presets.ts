import { DEFAULT_SETTINGS } from './settings'
import type { GameSettings } from '../types'

// Suggested deck + win thresholds per table size (Tim, 2026-07-30). Loaded once
// when the GM picks a size — a seed, not a live rule: later joins never re-apply
// it, and the GM can override any of it afterwards. Villagers fill the rest of the
// 2×players cards. (DECISIONS 16g.)
export type SizePreset = {
  plainWolves: number
  bbw: boolean
  charming: boolean
  apostle: boolean // Blood Moon Apostle (Blood Moon scenario)
  gargoyle: boolean // Gargoyle (Gravewatch scenario)
  specials: string[] // role keys
  specialsRemainingToWin: number
}

// Specials enter in this priority as the table grows; smaller tables drop the tail
// (6 players = the first four, 7 = the first five, 8+ = all six).
const SPECIAL_PRIORITY = ['seer', 'witch', 'guardian_angel', 'hunter', 'priest', 'village_recluse']

export const PRESET_SIZES = [6, 7, 8, 9, 10] as const
export const DEFAULT_SIZE = 8

export const SIZE_PRESETS: Record<number, SizePreset> = {
  6: { plainWolves: 2, bbw: false, charming: false, apostle: false, gargoyle: false, specials: SPECIAL_PRIORITY.slice(0, 4), specialsRemainingToWin: 0 },
  7: { plainWolves: 1, bbw: true, charming: false, apostle: false, gargoyle: false, specials: SPECIAL_PRIORITY.slice(0, 5), specialsRemainingToWin: 1 },
  8: { plainWolves: 3, bbw: false, charming: false, apostle: false, gargoyle: false, specials: SPECIAL_PRIORITY.slice(0, 6), specialsRemainingToWin: 1 },
  9: { plainWolves: 2, bbw: true, charming: false, apostle: false, gargoyle: false, specials: SPECIAL_PRIORITY.slice(0, 6), specialsRemainingToWin: 1 },
  10: { plainWolves: 1, bbw: true, charming: true, apostle: false, gargoyle: false, specials: SPECIAL_PRIORITY.slice(0, 6), specialsRemainingToWin: 1 },
}

// Scenarios (themes, DECISIONS D23): a scenario reshapes a size's Standard deck.
// Setup offers the ones that fit the table size; the GM can still adjust anything.
export type ScenarioKey = 'standard' | 'blood_moon' | 'gravewatch'
export type Scenario = {
  key: ScenarioKey
  name: string
  blurb: string
  sizes: readonly number[]
  hint: string
}

export const SCENARIOS: Scenario[] = [
  {
    key: 'standard',
    name: 'Standard',
    blurb: 'The classic Double Werewolf deck.',
    sizes: PRESET_SIZES,
    hint: 'Recommended',
  },
  {
    key: 'blood_moon',
    name: 'Blood Moon',
    blurb: 'A wolf whose sacrifice seals the night, and a Demon Hunter instead of the Priest.',
    sizes: [7, 8, 9, 10], // needs a Priest in the Standard deck to swap out
    hint: 'Plays best at 8',
  },
  {
    key: 'gravewatch',
    name: 'Gravewatch',
    blurb: 'A lone Gargoyle who reads exact roles, and a Gravekeeper who reads the vote.',
    sizes: PRESET_SIZES,
    hint: 'Any size',
  },
]

export const scenariosFor = (size: number) => SCENARIOS.filter((s) => s.sizes.includes(size))

// The preset for a size (clamped into the table we support) and scenario. Blood
// Moon = the Standard deck with Priest -> Demon Hunter and one plain Werewolf ->
// Blood Moon Apostle; Gravewatch = one plain Werewolf -> Gargoyle and one Villager ->
// Gravekeeper (adding a special card takes a villager's place). A scenario that
// doesn't fit the size falls back to Standard.
export function presetFor(size: number, scenario: ScenarioKey = 'standard'): SizePreset {
  const clamped = Math.max(6, Math.min(10, Math.round(size)))
  const base = SIZE_PRESETS[clamped] ?? SIZE_PRESETS[DEFAULT_SIZE]
  if (!scenariosFor(clamped).some((s) => s.key === scenario)) return base
  if (scenario === 'gravewatch') {
    return {
      ...base,
      plainWolves: base.plainWolves - 1,
      gargoyle: true,
      specials: [...base.specials, 'gravekeeper'],
    }
  }
  if (scenario !== 'blood_moon') return base
  return {
    ...base,
    plainWolves: base.plainWolves - 1,
    apostle: true,
    specials: base.specials.map((k) => (k === 'priest' ? 'demon_hunter' : k)),
  }
}

// The settings a preset implies, layered on the defaults (only the win thresholds
// vary by size; the rest stay at the GM's usual defaults).
export function presetSettings(p: SizePreset): GameSettings {
  return {
    ...DEFAULT_SETTINGS,
    specials_remaining_to_win: p.specialsRemainingToWin,
    quiet_nights_to_win: 3,
  }
}
