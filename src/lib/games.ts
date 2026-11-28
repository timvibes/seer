import { supabase } from './supabase'
import type {
  Game,
  Player,
  Card,
  ActiveGame,
  Role,
  PreviewState,
  NightInputs,
  NightDeath,
  DeathEvent,
  GameEvent,
  GameSettings,
  SpeakingRound,
  NewsItem,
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

// The caller's own seat name in a game, or null if they aren't seated.
export async function fetchMyName(gameId: string): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session) return null
  const { data, error } = await supabase
    .from('players')
    .select('display_name')
    .eq('game_id', gameId)
    .eq('user_id', session.user.id)
    .maybeSingle()
  if (error) throw error
  return data?.display_name ?? null
}

// Current players in a game (respects RLS: only members can read).
export async function fetchPlayers(gameId: string): Promise<Player[]> {
  const { data, error } = await supabase
    .from('players')
    .select('*')
    .eq('game_id', gameId)
    .order('seat', { ascending: true, nullsFirst: false })
  if (error) throw error
  return data as Player[]
}

// Host: set the table's seating order — seats become 1..N in this order.
export async function setSeatOrder(gameId: string, playerIds: string[]): Promise<void> {
  const { error } = await supabase.rpc('set_seat_order', {
    p_game_id: gameId,
    p_player_ids: playerIds,
  })
  if (error) throw error
}

// Host: record a finished speaking round (per-player used seconds).
// Host: the tale for this game, so every phone wears its look (migration 0038).
export async function setGameScenario(gameId: string, scenario: string): Promise<void> {
  const { error } = await supabase.rpc('set_game_scenario', { p_game_id: gameId, p_scenario: scenario })
  if (error) throw error
}

// Host: show the deck to every phone for "Introduce the tale" — role counts including
// the villagers, adding up to two cards per player (migration 0038). Never who holds what.
export async function publishDeck(gameId: string, deck: Record<string, number>): Promise<void> {
  const { error } = await supabase.rpc('publish_deck', { p_game_id: gameId, p_deck: deck })
  if (error) throw error
}

// Host: the plan, published when the players gather — how many seats, and the house
// rules — so phones can offer seat numbers and show the rules (migration 0040).
export async function publishSetup(gameId: string, playerCount: number, settings: GameSettings): Promise<void> {
  const { error } = await supabase.rpc('publish_setup', { p_game_id: gameId, p_player_count: playerCount, p_settings: settings })
  if (error) throw error
}

// Claim a seat (null clears it). A player claims their own; the host may place any
// player by passing their id (migration 0040). First come, first served.
export async function claimSeat(gameId: string, seat: number | null, playerId?: string): Promise<void> {
  const { error } = await supabase.rpc('claim_seat', { p_game_id: gameId, p_seat: seat, p_player_id: playerId ?? null })
  if (error) throw error
}

// A player marks themselves ready (or not) after choosing their top card — only
// while the cards are being chosen (migration 0039).
export async function setReady(gameId: string, ready: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_ready', { p_game_id: gameId, p_ready: ready })
  if (error) throw error
}

export async function recordSpeakingRound(
  gameId: string,
  data: SpeakingRound,
): Promise<void> {
  const { error } = await supabase.rpc('record_speaking_round', {
    p_game_id: gameId,
    p_data: data,
  })
  if (error) throw error
}

// Every recorded speaking round, for cumulative per-player totals.
export async function fetchSpeakingRounds(gameId: string): Promise<SpeakingRound[]> {
  const { data, error } = await supabase
    .from('game_events')
    .select('payload')
    .eq('game_id', gameId)
    .eq('type', 'speaking_round')
    .order('seq', { ascending: true })
  if (error) throw error
  return (data ?? []).map((r) => (r as { payload: SpeakingRound }).payload)
}

// All games the current identity can rejoin — hosted or joined — that aren't
// ended and are less than 24h old (in-person games auto-expire off the list).
// Sorted most-active first, then joined over hosted, then most recent. The app
// auto-enters when there's exactly one and shows a chooser when there are more,
// so a page reload never silently restores the wrong game (D8).
export async function fetchActiveGames(userId: string): Promise<ActiveGame[]> {
  const { data: hosted, error: hostErr } = await supabase
    .from('games')
    .select('*')
    .eq('host_user_id', userId)
  if (hostErr) throw hostErr

  const { data: joined, error: joinErr } = await supabase
    .from('players')
    .select('id, games(*)')
    .eq('user_id', userId)
  if (joinErr) throw joinErr

  const cutoff = Date.now() - 24 * 60 * 60 * 1000
  const fresh = (g: Game) => g.status !== 'ended' && new Date(g.created_at).getTime() > cutoff

  type Cand = { game: Game; isHost: boolean; playerId?: string }
  const cands: Cand[] = []
  for (const g of (hosted ?? []) as Game[]) if (fresh(g)) cands.push({ game: g, isHost: true })
  for (const row of (joined ?? []) as unknown as { id: string; games: Game | null }[]) {
    if (row.games && fresh(row.games)) cands.push({ game: row.games, isHost: false, playerId: row.id })
  }

  // Each joined game's active-card role (the player's own info) for the chooser.
  const playerIds = cands.map((c) => c.playerId).filter(Boolean) as string[]
  const roleByPlayer: Record<string, string> = {}
  if (playerIds.length) {
    const { data: cardRows } = await supabase
      .from('cards')
      .select('player_id, role')
      .in('player_id', playerIds)
      .eq('is_active', true)
      .eq('killed', false)
    for (const r of (cardRows ?? []) as { player_id: string; role: string }[]) {
      roleByPlayer[r.player_id] = r.role
    }
  }

  const statusRank = (s: string) => ({ in_play: 3, dealing: 2, lobby: 1 })[s] ?? 0
  cands.sort((a, b) => {
    const byStatus = statusRank(b.game.status) - statusRank(a.game.status)
    if (byStatus !== 0) return byStatus
    if (a.isHost !== b.isHost) return a.isHost ? 1 : -1 // prefer joined
    return new Date(a.game.created_at).getTime() < new Date(b.game.created_at).getTime() ? 1 : -1
  })
  return cands.map((c) => ({
    game: c.game,
    isHost: c.isHost,
    role: c.playerId ? roleByPlayer[c.playerId] : undefined,
  }))
}

// A player quits a game for good (removes their seat + cards). "Leave" is
// client-only and keeps the seat; this is the permanent one.
export async function quitGame(gameId: string): Promise<void> {
  const { error } = await supabase.rpc('quit_game', { p_game_id: gameId })
  if (error) throw error
}

// Host: close/abandon a game (removes it from the active list).
export async function closeGame(gameId: string): Promise<void> {
  const { error } = await supabase.rpc('close_game', { p_game_id: gameId })
  if (error) throw error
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

// Host: resolve the day vote. `votes` maps a target player id to the ids of the
// players who voted for them; `accused` is the Mayor's accused player when the
// accusation stands (their vote for that target then counts 1.5). The server
// tallies, applies the threshold/tie rules, records the vote, and eliminates.
export async function resolveVote(
  gameId: string,
  votes: Record<string, string[]>,
  accused: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('resolve_vote', {
    p_game_id: gameId,
    p_votes: votes,
    p_accused: accused,
  })
  if (error) throw error
}

// Host: resolve the counted day vote (D27 stage 4b, migration 0042). `counts` = hands
// per player; `accused` = the Mayor's accused, if any; `mayorHalf` = the accusation
// stood and the Mayor's hand is among the accused's. The server checks the hands,
// applies the ⅓ bar and the tie rule, records the vote, and eliminates.
export async function resolveVoteCounts(
  gameId: string,
  counts: Record<string, number>,
  accused: string | null,
  mayorHalf: boolean,
): Promise<void> {
  const { error } = await supabase.rpc('resolve_vote_counts', {
    p_game_id: gameId,
    p_counts: counts,
    p_accused: accused,
    p_mayor_half: mayorHalf,
  })
  if (error) throw error
}

// Host: record the counted Mayor election (D27 stage 4a). `candidates` = everyone who
// ran (they don't vote); `counts` = hands per candidate in the final round; `mayor` =
// the winner or null. The server checks the hands and that the winner has the most.
export async function electMayorCounts(
  gameId: string,
  candidates: string[],
  counts: Record<string, number>,
  mayor: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('elect_mayor_counts', {
    p_game_id: gameId,
    p_candidates: candidates,
    p_counts: counts,
    p_mayor: mayor,
  })
  if (error) throw error
}

// The night's news for the day in progress (seat + first/second card). Null = not a
// day, or, on a player's phone, not opened by the GM yet.
export async function fetchDayNews(gameId: string): Promise<NewsItem[] | null> {
  const { data, error } = await supabase.rpc('day_news', { p_game_id: gameId })
  if (error) throw error
  return (data as NewsItem[] | null) ?? null
}

// Host: the GM opens the news, so the players' phones may show it too.
export async function publishNews(gameId: string): Promise<void> {
  const { error } = await supabase.rpc('publish_news', { p_game_id: gameId })
  if (error) throw error
}

// Whether the Priest's one-time ability has been used in this game.
export async function fetchPriestUsed(gameId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('game_events')
    .select('seq')
    .eq('game_id', gameId)
    .eq('type', 'priest')
    .limit(1)
  if (error) throw error
  return (data ?? []).length > 0
}

// Host: the Priest points at a player. Wolf → their wolf card dies; otherwise
// the Priest dies instead. One-time. (Not named use* — that's hook-reserved.)
export async function priestAction(gameId: string, targetId: string): Promise<void> {
  const { error } = await supabase.rpc('use_priest', { p_game_id: gameId, p_target: targetId })
  if (error) throw error
}

// Host: a wolf sacrifices itself — ends the day immediately, straight to night.
export async function wolfSacrifice(gameId: string, playerId: string): Promise<void> {
  const { error } = await supabase.rpc('wolf_sacrifice', {
    p_game_id: gameId,
    p_player_id: playerId,
  })
  if (error) throw error
}

// Host: an owed shot (Hunter / Big Bad Wolf) is declined — the shooter doesn't
// fire. Records a marker so the resolver stops prompting for it. A hit instead
// goes through killActiveCard with the shot cause.
export async function declineShot(gameId: string, cause: string): Promise<void> {
  const { error } = await supabase.rpc('decline_shot', { p_game_id: gameId, p_cause: cause })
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

// GM: privately reveal a night result to the player entitled to it (D24) — the
// Gargoyle's check of `targetId`, or the Gravekeeper's answer. The server works out
// the answer itself and writes it where only that player's phone can read it.
export async function sendReveal(
  gameId: string,
  kind: 'gargoyle' | 'gravekeeper',
  targetId: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('send_reveal', {
    p_game_id: gameId,
    p_kind: kind,
    p_target: targetId,
  })
  if (error) throw error
}

// A player's phone: hear reveals sent to it (RLS delivers only this player's own).
export function subscribeToReveals(playerId: string, onReveal: (text: string) => void): () => void {
  const channel = supabase
    .channel(`reveals:${playerId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'reveals', filter: `player_id=eq.${playerId}` },
      (msg) => onReveal((msg.new as { text: string }).text),
    )
    .subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}
