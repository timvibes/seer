import type { Game, GameSettings } from '../types'

// Defaults match the pre-settings hardcoded behaviour (and the SQL column
// default in migration 0016).
export const DEFAULT_SETTINGS: GameSettings = {
  forbid_ga_wolf: true,
  forbid_seer_wolf: true,
  forbid_dh_wolf: true,
  gargoyle_joins_pack: 'no_active_wolves',
  witch_told_when_protected: false,
  specials_remaining_to_win: 1,
  quiet_nights_to_win: 3,
  double_villager_win: true, // client-only win advisory (WinCheck); on by default
  no_first_night_kill: false,
  double_villagers_know: false, // night-1 Double Villager meet; opt-in balance option
  discussion_mode: 'round_robin',
  speaking_seconds: 60,
  round_seconds: 600,
}

// A game's settings, with any missing fields filled from the defaults.
export const gameSettings = (game: Game): GameSettings => ({
  ...DEFAULT_SETTINGS,
  ...(game.settings ?? {}),
})
