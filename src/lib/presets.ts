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
  specials: string[] // role keys
  specialsRemainingToWin: number
}

// Specials enter in this priority as the table grows; smaller tables drop the tail
// (6 players = the first four, 7 = the first five, 8+ = all six).
const SPECIAL_PRIORITY = ['seer', 'witch', 'guardian_angel', 'hunter', 'priest', 'village_recluse']

export const PRESET_SIZES = [6, 7, 8, 9, 10] as const
export const DEFAULT_SIZE = 8

export const SIZE_PRESETS: Record<number, SizePreset> = {
  6: { plainWolves: 2, bbw: false, charming: false, specials: SPECIAL_PRIORITY.slice(0, 4), specialsRemainingToWin: 0 },
  7: { plainWolves: 1, bbw: true, charming: false, specials: SPECIAL_PRIORITY.slice(0, 5), specialsRemainingToWin: 1 },
  8: { plainWolves: 3, bbw: false, charming: false, specials: SPECIAL_PRIORITY.slice(0, 6), specialsRemainingToWin: 1 },
  9: { plainWolves: 2, bbw: true, charming: false, specials: SPECIAL_PRIORITY.slice(0, 6), specialsRemainingToWin: 1 },
  10: { plainWolves: 1, bbw: true, charming: true, specials: SPECIAL_PRIORITY.slice(0, 6), specialsRemainingToWin: 1 },
}

// The preset for a size, clamped into the table we support.
export function presetFor(size: number): SizePreset {
  const clamped = Math.max(6, Math.min(10, Math.round(size)))
  return SIZE_PRESETS[clamped] ?? SIZE_PRESETS[DEFAULT_SIZE]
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
