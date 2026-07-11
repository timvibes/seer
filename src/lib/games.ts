import { supabase } from './supabase'
import type { Game, Player } from '../types'

// Create a new game (GM). The server generates the room code.
export async function createGame(): Promise<Game> {
  const { data, error } = await supabase.rpc('create_game')
  if (error) throw error
  return data as Game
}

// Join an existing game by its room code.
export async function joinGame(code: string, displayName: string): Promise<Game> {
  const { data, error } = await supabase.rpc('join_game', {
    p_code: code,
    p_display_name: displayName,
  })
  if (error) throw error
  return data as Game
}

// Current players in a game (respects RLS: only members can read).
export async function fetchPlayers(gameId: string): Promise<Player[]> {
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .eq('game_id', gameId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data as Player[]
}

// Find the game the current user is currently in — as host or as a player —
// so a page reload can drop them back into it (D8: restore session → find my
// active game → rejoin). Returns the most recent one, or null if none.
export async function findActiveGame(
  userId: string,
): Promise<{ game: Game; isHost: boolean } | null> {
  const { data: hosted, error: hostErr } = await supabase
    .from('games')
    .select('*')
    .eq('host_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
  if (hostErr) throw hostErr

  const { data: joined, error: joinErr } = await supabase
    .from('players')
    .select('games(*)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
  if (joinErr) throw joinErr

  const hostedGame = (hosted?.[0] as Game | undefined) ?? null
  const joinedGame =
    ((joined?.[0] as unknown as { games: Game } | undefined)?.games) ?? null

  if (hostedGame && joinedGame) {
    return hostedGame.created_at >= joinedGame.created_at
      ? { game: hostedGame, isHost: true }
      : { game: joinedGame, isHost: false }
  }
  if (hostedGame) return { game: hostedGame, isHost: true }
  if (joinedGame) return { game: joinedGame, isHost: false }
  return null
}

// Subscribe to live player changes for a game. Returns an unsubscribe function.
export function subscribeToPlayers(gameId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`players:${gameId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'players', filter: `game_id=eq.${gameId}` },
      onChange,
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
