export type Game = {
  id: string
  code: string
  host_user_id: string
  status: string
  created_at: string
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
  created_at: string
}
