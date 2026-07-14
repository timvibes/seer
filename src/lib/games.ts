import { supabase } from './supabase'
import type {
  Game,
  Player,
  Card,
  Role,
  PreviewState,
  NightInputs,
  NightDeath,
  DeathEvent,
  GameEvent,
  GameSettings,
} from '../types'

// The full role roster (global reference data — DECISIONS D6).
export async function fetchRoles(): Promise<Role[]> {
  const { data, error } = await supabase.from('roles').select('*').order('key')
  if (error) throw error
  return data as Role[]
}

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

// Find the game the current user is currently in — as host or as a player — so
// a page reload can drop them back into it (D8: restore session → find my active
// game → rejoin). A single identity can BOTH host a stale game they once created
// AND have joined the real game, so we pick the best candidate by: most active
// status first (in-progress beats a stale lobby), then prefer a game they joined
// over one they host (a hosted lobby is usually abandoned test debris), then
// recency. Returns null if none.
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

  const candidates: { game: Game; isHost: boolean }[] = []
  if (hostedGame) candidates.push({ game: hostedGame, isHost: true })
  if (joinedGame) candidates.push({ game: joinedGame, isHost: false })
  if (candidates.length === 0) return null

  const statusRank = (s: string) =>
    ({ in_play: 3, dealing: 2, lobby: 1, ended: 0 })[s] ?? 0

  candidates.sort((a, b) => {
    const byStatus = statusRank(b.game.status) - statusRank(a.game.status)
    if (byStatus !== 0) return byStatus
    if (a.isHost !== b.isHost) return a.isHost ? 1 : -1 // prefer joined
    return a.game.created_at < b.game.created_at ? 1 : -1 // most recent
  })
  return candidates[0]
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

// Re-fetch a single game (used to pick up status changes like lobby -> dealing).
export async function fetchGame(gameId: string): Promise<Game> {
  const { data, error } = await supabase.from('games').select('*').eq('id', gameId).single()
  if (error) throw error
  return data as Game
}

// Subscribe to changes on a game row (e.g. its status).
export function subscribeToGame(gameId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`game:${gameId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${gameId}` },
      onChange,
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

// Host-only: deal two cards to every player from the GM's chosen composition
// (a list of the non-villager role keys to include; villagers fill the rest),
// storing the GM's pre-game settings.
export async function dealGame(
  gameId: string,
  roles: string[],
  settings: GameSettings,
): Promise<void> {
  const { error } = await supabase.rpc('deal_game', {
    p_game_id: gameId,
    p_roles: roles,
    p_settings: settings,
  })
  if (error) throw error
}

// Fetch the cards RLS lets the caller see: a player gets ONLY their own two;
// the host gets every card in the game.
export async function fetchVisibleCards(gameId: string): Promise<Card[]> {
  const { data, error } = await supabase
    .from('cards')
    .select('*')
    .eq('game_id', gameId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data as Card[]
}

// Player picks which of their two cards is active (top).
export async function setActiveCard(cardId: string): Promise<void> {
  const { error } = await supabase.rpc('set_active_card', { p_card_id: cardId })
  if (error) throw error
}

// Host: lock the deal and begin play (dealing -> in_play).
export async function startGame(gameId: string): Promise<void> {
  const { error } = await supabase.rpc('start_game', { p_game_id: gameId })
  if (error) throw error
}

// Host: advance to the next phase (Night N -> Day N -> Night N+1 -> …).
export async function advancePhase(gameId: string): Promise<void> {
  const { error } = await supabase.rpc('advance_phase', { p_game_id: gameId })
  if (error) throw error
}

// Host: end the game (flips status to 'ended'), recording the public result
// text (who won + why) so every player sees it.
export async function endGame(gameId: string, result: string): Promise<void> {
  const { error } = await supabase.rpc('end_game', { p_game_id: gameId, p_result: result })
  if (error) throw error
}

// Host: resolve the night's entered actions into deaths and reveal them by
// advancing to Day (Night N -> Day N). Deaths become visible only now.
export async function resolveNight(gameId: string, inputs: NightInputs): Promise<void> {
  const { error } = await supabase.rpc('resolve_night', { p_game_id: gameId, p_inputs: inputs })
  if (error) throw error
}

// Player ids whose Village Recluse protection has been spent (revealed on a
// day vote) — so the GM console can show the power is used.
export async function fetchRevealedRecluses(gameId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('game_events')
    .select('payload')
    .eq('game_id', gameId)
    .eq('type', 'recluse_reveal')
  if (error) throw error
  return (data ?? []).map((r) => (r as { payload: { player_id: string } }).payload.player_id)
}

// The whole event timeline for a game, oldest first — for the GM history view.
export async function fetchEvents(gameId: string): Promise<GameEvent[]> {
  const { data, error } = await supabase
    .from('game_events')
    .select('seq, type, payload')
    .eq('game_id', gameId)
    .order('seq', { ascending: true })
  if (error) throw error
  return (data ?? []) as GameEvent[]
}

// Every recorded death in the game, oldest first — used to compute which
// on-death shots/links are still owed (E3, Model B).
export async function fetchDeathEvents(gameId: string): Promise<DeathEvent[]> {
  const { data, error } = await supabase
    .from('game_events')
    .select('payload')
    .eq('game_id', gameId)
    .eq('type', 'death')
    .order('seq', { ascending: true })
  if (error) throw error
  return (data ?? []).map((r) => (r as { payload: DeathEvent }).payload)
}

// Night-kill count per resolved night, oldest first — for the "three quiet
// nights" win check (a night is quiet when its count is 0).
export async function fetchNightDeathCounts(gameId: string): Promise<number[]> {
  const { data, error } = await supabase
    .from('game_events')
    .select('payload')
    .eq('game_id', gameId)
    .eq('type', 'night')
    .order('seq', { ascending: true })
  if (error) throw error
  return (data ?? []).map(
    (r) => ((r as { payload: { deaths?: unknown[] } }).payload.deaths ?? []).length,
  )
}

// The deaths the most recent night produced (for the GM's day-start reveal).
export async function fetchLastNightDeaths(gameId: string): Promise<NightDeath[]> {
  const { data, error } = await supabase
    .from('game_events')
    .select('payload')
    .eq('game_id', gameId)
    .eq('type', 'night')
    .order('seq', { ascending: false })
    .limit(1)
  if (error) throw error
  const payload = (data?.[0] as { payload: { deaths?: NightDeath[] } } | undefined)?.payload
  return payload?.deaths ?? []
}

// Past night actions for this game (GM-only info: one-time potion + Guardian
// repeat-target tracking). Ordered oldest to newest.
export async function fetchNightEvents(gameId: string): Promise<NightInputs[]> {
  const { data, error } = await supabase
    .from('game_events')
    .select('payload')
    .eq('game_id', gameId)
    .eq('type', 'night')
    .order('seq', { ascending: true })
  if (error) throw error
  return (data ?? []).map((r) => (r as { payload: NightInputs }).payload)
}

// Host: record a hit on a player (active card dies, reserve flips up), tagged
// with why it died — the cause drives on-death abilities and win conditions.
export async function killActiveCard(playerId: string, cause: string): Promise<void> {
  const { error } = await supabase.rpc('kill_active_card', {
    p_player_id: playerId,
    p_cause: cause,
  })
  if (error) throw error
}

// Host: the derived game state at a past timeline line, without committing it
// (phones stay on the committed state until commitTo).
export async function previewState(gameId: string, seq: number): Promise<PreviewState> {
  const { data, error } = await supabase.rpc('preview_state', {
    p_game_id: gameId,
    p_seq: seq,
  })
  if (error) throw error
  return data as PreviewState
}

// Host: accept a reversal — commit the timeline to the chosen line. This is the
// one moment phones update; the abandoned tail is discarded.
export async function commitTo(gameId: string, seq: number): Promise<void> {
  const { error } = await supabase.rpc('commit_to', { p_game_id: gameId, p_seq: seq })
  if (error) throw error
}

// Subscribe to card changes for a game (RLS still limits what each user receives).
export function subscribeToCards(gameId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`cards:${gameId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'cards', filter: `game_id=eq.${gameId}` },
      onChange,
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
