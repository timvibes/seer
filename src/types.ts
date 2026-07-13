export type Game = {
  id: string
  code: string
  host_user_id: string
  status: string
  phase_kind: 'night' | 'day' | null
  phase_number: number | null
  committed_seq: number
  created_at: string
}

export type Role = {
  key: string
  name: string
  emoji: string
  team: 'village' | 'werewolf'
  is_special: boolean
}

export type Player = {
  id: string
  game_id: string
  user_id: string
  display_name: string
  created_at: string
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
}

// A death the night produced, stamped into the night record for the day reveal.
export type NightDeath = { player_id: string; cause: string }
