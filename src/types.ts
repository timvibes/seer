// GM-configurable pre-game balancing rules (stored per game).
export type GameSettings = {
  forbid_ga_wolf: boolean
  forbid_seer_wolf: boolean
  forbid_dh_wolf: boolean // Demon Hunter never on a wolf player (D23)
  // When the Gargoyle (a lone wolf, D24) joins the pack's kill: once no other player
  // has an active wolf card, or once every other wolf card is dead (reserves too).
  gargoyle_joins_pack: 'no_active_wolves' | 'all_wolf_cards_dead'
  witch_told_when_protected: boolean
  specials_remaining_to_win: number
  quiet_nights_to_win: number
  double_villager_win: boolean // wolves win when every Double Villager is fully out
  no_first_night_kill: boolean
  double_villagers_know: boolean // night-1 Double Villager meet (balance option)
  discussion_mode: 'round_robin' | 'free'
  speaking_seconds: number // per-speaker countdown in the managed round-robin
  round_seconds: number // overall round countdown
}

export type Game = {
  id: string
  code: string
  host_user_id: string
  status: string
  phase_kind: 'night' | 'day' | null
  phase_number: number | null
  committed_seq: number
  result: string | null // who won + why, set when the game ends
  settings: Partial<GameSettings> | null
  mayor_player_id: string | null // elected Mayor (derived from the log)
  night_shown: boolean // false only during Day-1's pre-Mayor window (player dawn gate)
  created_at: string
  // Public setup state (migration 0038, DECISIONS D27): the tale (its look on every
  // phone), the deck's role counts once the GM introduces the tale (never who holds
  // what), and where the setup is, so players' phones move on with the GM.
  scenario: 'standard' | 'blood_moon' | 'gravewatch' | null
  deck: Record<string, number> | null
  setup_stage: 'seated' | 'introduced' | null
  player_count: number | null // the seats the GM planned, public from Gather on (migration 0040)
  news_seq: number | null // the night whose news the GM has opened: phones may show it (migration 0041)
}

// One line of the night's news (migration 0041): a seat and which card died, never names or roles.
export type NewsItem = { seat: number; card: 1 | 2; out: boolean }

export type Role = {
  key: string
  name: string
  emoji: string
  team: 'village' | 'werewolf'
  is_special: boolean
  description: string | null // what the card does, in a sentence or two (migration 0037)
  on_death_fires_on: string[] | null // causes this role's dying ability fires on
  on_death_kind: 'shot' | 'charm_link' | null
}

// A game the current identity can rejoin, with its role in it. `role` is the
// player's own active-card role key (for a joined game); undefined for a host.
// One row of the start screen's Your games (my_games, migration 0043).
export type MyGame = {
  id: string
  code: string
  status: Game['status']
  scenario: string | null
  phase_kind: 'night' | 'day' | null
  phase_number: number | null
  is_host: boolean
  seat: number | null
  joined: number
  player_count: number | null
  result: string | null
  night_shown: boolean | null
  last_activity_at: string
  my_cards: { role: string; is_active: boolean; killed: boolean; base_active: boolean }[] | null
}

export type Player = {
  id: string
  game_id: string
  user_id: string
  display_name: string
  seat: number | null // the number they're known by at the table
  ready: boolean // "I'm ready" after choosing their top card (migration 0039); a redeal clears it
  claimed_seat: number | null // the seat number they tapped, or the GM gave them, while gathering (0040)
  created_at: string
}

// A finished speaking round, recorded on the timeline.
export type SpeakingRound = {
  first: string
  direction: 'cw' | 'ccw'
  allotted: number
  times: Record<string, number> // player id -> seconds actually used
}

export type Card = {
  id: string
  game_id: string
  player_id: string
  role: string
  is_active: boolean
  killed: boolean
  base_active: boolean | null
  created_at: string
}

// A card derived at a past line by preview_state — the fields a play row needs.
export type PreviewCard = {
  id: string
  player_id: string
  role: string
  base_active: boolean | null
  is_active: boolean
  killed: boolean
}

// The GM's private preview of the game state at a chosen timeline line.
export type PreviewState = {
  phase: { kind: 'night' | 'day'; number: number } | null
  cards: PreviewCard[]
}

// The night's actions the GM enters, resolved server-side into deaths.
export type NightInputs = {
  guardian_target: string | null
  wolf_victim: string | null
  seer_target: string | null
  witch_save: boolean
  witch_kill_target: string | null
  charm_target: string | null // Charming Wolf's charm (used on its later death)
  // Recorded for the Rewind timeline (2026-07-29): which steps were really acting
  // vs theatre that night, plus the Seer's read — so the log can label "skipped"
  // (active, chose no one) apart from "not active" (theatre) without reconstructing
  // who was alive. Optional: nights resolved before this addition won't carry them.
  guardian_active?: boolean
  wolves_active?: boolean
  seer_active?: boolean
  seer_read?: 'good' | 'evil' | null
  witch_save_active?: boolean
  witch_kill_active?: boolean
  charm_active?: boolean
  dv_revealed?: boolean // night 1: the Double Villager meet was performed
  // Demon Hunter (Blood Moon, D23): the hunted player (the server decides the
  // outcome) and whether the hunt step was real.
  hunt_target?: string | null
  demon_hunter_active?: boolean
  sealed?: boolean // set by the server on a Blood Moon sealed night
  // Gravewatch (D24): the Gargoyle's check (target + the role it read) and the
  // Gravekeeper's answer, recorded for the Rewind timeline.
  gargoyle_target?: string | null
  gargoyle_read?: string | null
  gargoyle_active?: boolean
  gravekeeper_active?: boolean
  gravekeeper_read?: 'wolf' | 'villager' | 'none' | null
}

// A death the night produced, stamped into the night record for the day reveal.
export type NightDeath = { player_id: string; cause: string; curse?: boolean } // curse: Blood Moon dawn death

// A recorded death, read from the log to compute owed on-death shots/links.
export type DeathEvent = { player_id: string; cause: string }

// A raw event off the timeline, for the GM history view.
export type GameEvent = {
  seq: number
  type: string
  payload: Record<string, unknown>
}
