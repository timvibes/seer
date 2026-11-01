import type { SupabaseClient } from '@supabase/supabase-js'
import { phone } from './supabase.ts'

// Server-level game setup for rules/scenario tests: a GM and N players talking to
// the server directly (fast and precise — no app in between). The deal is random,
// so `arrange` redeals until the cards fall the way a scenario needs, then each
// player picks their active card as they would on the pick screen.

export type Seat = { client: SupabaseClient; name: string; id: string }
export type Table = { host: SupabaseClient; gameId: string; seats: Seat[]; byName: Record<string, Seat> }
export type DealtCard = { id: string; player_id: string; role: string; is_active: boolean; killed: boolean }

const NAMES = ['Anna', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gus', 'Hana', 'Ivo', 'Jule']

// Run an RPC and fail loudly on error.
export async function call(client: SupabaseClient, fn: string, args: Record<string, unknown> = {}) {
  const { data, error } = await client.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data
}

export async function table(n: number): Promise<Table> {
  const host = await phone()
  const game = await call(host, 'create_game')
  const seats: Seat[] = []
  for (let i = 0; i < n; i++) {
    const client = await phone()
    const name = NAMES[i] ?? `Player ${i + 1}`
    await call(client, 'join_game', { p_code: game.code, p_display_name: name })
    seats.push({ client, name, id: '' })
  }
  const { data: ps } = await host.from('players').select('id, display_name').eq('game_id', game.id)
  for (const s of seats) s.id = ps!.find((p) => p.display_name === s.name)!.id
  return { host, gameId: game.id, seats, byName: Object.fromEntries(seats.map((s) => [s.name, s])) }
}

export async function cards(t: Table): Promise<DealtCard[]> {
  const { data } = await t.host
    .from('cards')
    .select('id, player_id, role, is_active, killed')
    .eq('game_id', t.gameId)
  return data as DealtCard[]
}

export const holderOf = (cs: DealtCard[], role: string) => cs.find((c) => c.role === role)?.player_id

// Deal `roles` (villagers fill the rest) until every role in `wants` sits on a
// different player. Returns, per wanted role, the player holding it — with that card
// now made active. `extra` can veto a deal that fits but isn't usable.
export async function arrange(
  t: Table,
  roles: string[],
  wants: string[],
  settings: Record<string, unknown> = {},
  extra: (cs: DealtCard[], picks: Record<string, string>) => boolean = () => true,
): Promise<Record<string, string>> {
  for (let attempt = 0; attempt < 40; attempt++) {
    await call(t.host, 'deal_game', { p_game_id: t.gameId, p_roles: roles, p_settings: settings })
    const cs = await cards(t)
    // One distinct player per wanted role.
    const picks: Record<string, string> = {}
    const used = new Set<string>()
    for (const role of wants) {
      const holder = cs.find((c) => c.role === role && !used.has(c.player_id))
      if (!holder) break
      picks[role] = holder.player_id
      used.add(holder.player_id)
    }
    if (Object.keys(picks).length !== wants.length || !extra(cs, picks)) continue
    for (const [role, pid] of Object.entries(picks)) {
      const card = cs.find((c) => c.player_id === pid && c.role === role)!
      const seat = t.seats.find((s) => s.id === pid)!
      if (!card.is_active) await call(seat.client, 'set_active_card', { p_card_id: card.id })
    }
    return picks
  }
  throw new Error(`No deal of ${roles.join(', ')} fit ${wants.join(', ')} in 40 tries`)
}

export const start = (t: Table) => call(t.host, 'start_game', { p_game_id: t.gameId })
export const resolveNight = (t: Table, inputs: Record<string, unknown>) =>
  call(t.host, 'resolve_night', { p_game_id: t.gameId, p_inputs: inputs })
export const advance = (t: Table) => call(t.host, 'advance_phase', { p_game_id: t.gameId })

// The deaths recorded since `afterSeq`, oldest first.
export async function deathsSince(t: Table, afterSeq: number) {
  const { data } = await t.host
    .from('game_events')
    .select('seq, payload')
    .eq('game_id', t.gameId)
    .eq('type', 'death')
    .gt('seq', afterSeq)
    .order('seq')
  return (data ?? []).map((e) => e.payload as { player_id: string; cause: string })
}

export async function committedSeq(t: Table): Promise<number> {
  const { data } = await t.host.from('games').select('committed_seq').eq('id', t.gameId).single()
  return data!.committed_seq
}

// Cards lost by a player so far.
export async function lost(t: Table, playerId: string) {
  return (await cards(t)).filter((c) => c.player_id === playerId && c.killed).length
}
