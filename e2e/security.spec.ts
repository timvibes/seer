import { test, expect } from '@playwright/test'
import type { SupabaseClient } from '@supabase/supabase-js'
import { phone, rpcError } from './support/supabase.ts'
import { advance, arrange, call, committedSeq, deathsSince, start, table, type Table } from './support/game.ts'

// Security & anti-cheat (DECISIONS D21/D22). These talk to the server directly,
// the way a player with developer tools could — no app in between. Every attack
// must be refused AND leave the game exactly as it was. Runs every release.
// (Tests run in file order on one worker; a failure restarts setup with a fresh game.)


let host: SupabaseClient
let anna: SupabaseClient // a joined player, playing the cheat
let outsider: SupabaseClient // logged in, but never joined this game
let nobody: SupabaseClient // only the public key, no login at all
let gameId: string
let code: string
let ids: Record<string, string> // display name -> player id

// What the GM's server state looks like — compared before/after every attack.
async function snapshot() {
  const { data: g } = await host
    .from('games')
    .select('status, phase_kind, phase_number, committed_seq, mayor_player_id, host_user_id, result, scenario, deck, setup_stage')
    .eq('id', gameId)
    .single()
  const { data: cards } = await host
    .from('cards')
    .select('id, player_id, role, killed, is_active, base_active')
    .eq('game_id', gameId)
    .order('id')
  const { data: players } = await host
    .from('players')
    .select('id, display_name, seat, ready')
    .eq('game_id', gameId)
    .order('seat')
  return JSON.stringify({ g, cards, players })
}

test.beforeAll(async () => {
  host = await phone()
  anna = await phone()
  const others = [await phone(), await phone(), await phone()]
  outsider = await phone()
  nobody = await phone({ signIn: false })

  const { data: game, error } = await host.rpc('create_game')
  if (error) throw error
  gameId = game.id
  code = game.code
  const names = ['Anna', 'Ben', 'Cleo', 'Dan']
  for (const [i, c] of [anna, ...others].entries()) {
    const { error: e } = await c.rpc('join_game', { p_code: code, p_display_name: names[i] })
    if (e) throw e
  }
  const { data: ps } = await host.from('players').select('id, display_name').eq('game_id', gameId)
  ids = Object.fromEntries(ps!.map((p) => [p.display_name, p.id]))

  for (const [fn, args] of [
    ['deal_game', { p_game_id: gameId, p_roles: ['werewolf', 'seer', 'witch'], p_settings: {} }],
    ['start_game', { p_game_id: gameId }],
  ] as const) {
    const e = await rpcError(host, fn, args)
    if (e) throw e
  }
})

test('a player sees only their own two cards', async () => {
  const { data: cards } = await anna.from('cards').select('player_id, role').eq('game_id', gameId)
  expect(cards).toHaveLength(2)
  expect(cards!.every((c) => c.player_id === ids.Anna)).toBe(true)
})

test("a player can't read the game log (night actions, Seer reads)", async () => {
  const { data } = await anna.from('game_events').select('*').eq('game_id', gameId)
  expect(data ?? []).toHaveLength(0)
})

test("someone who never joined can't see the game at all", async () => {
  for (const table of ['games', 'players', 'cards', 'game_events', 'reveals']) {
    for (const c of [outsider, nobody]) {
      const { data } = await c.from(table).select('*')
      expect(data ?? [], `${table} leaked`).toHaveLength(0)
    }
  }
})

test("a player can't run any GM action", async () => {
  const before = await snapshot()
  const gmActions: [string, Record<string, unknown>][] = [
    ['deal_game', { p_game_id: gameId, p_roles: ['werewolf'], p_settings: {} }],
    ['start_game', { p_game_id: gameId }],
    ['advance_phase', { p_game_id: gameId }],
    ['resolve_night', { p_game_id: gameId, p_inputs: { wolf_victim: ids.Ben } }],
    ['kill_active_card', { p_player_id: ids.Ben, p_cause: 'day_vote' }],
    ['undo_last_kill', { p_player_id: ids.Ben }],
    ['resolve_vote', { p_game_id: gameId, p_votes: { [ids.Ben]: [ids.Anna, ids.Cleo] }, p_accused: null }],
    ['elect_mayor', { p_game_id: gameId, p_votes: { [ids.Anna]: [ids.Cleo] }, p_mayor: ids.Anna }],
    ['use_priest', { p_game_id: gameId, p_target: ids.Ben }],
    ['wolf_sacrifice', { p_game_id: gameId, p_player_id: ids.Anna }],
    ['decline_shot', { p_game_id: gameId, p_cause: 'hunter_shot' }],
    ['commit_to', { p_game_id: gameId, p_seq: 1 }],
    ['preview_state', { p_game_id: gameId, p_seq: 1 }],
    ['end_game', { p_game_id: gameId, p_result: 'Anna wins' }],
    ['close_game', { p_game_id: gameId }],
    ['set_seat_order', { p_game_id: gameId, p_player_ids: Object.values(ids).reverse() }],
    ['record_speaking_round', { p_game_id: gameId, p_data: {} }],
    ['set_game_scenario', { p_game_id: gameId, p_scenario: 'gravewatch' }],
    ['publish_deck', { p_game_id: gameId, p_deck: { werewolf: 2, villager: 6 } }],
    ['publish_setup', { p_game_id: gameId, p_player_count: 4, p_settings: {} }],
    ['publish_news', { p_game_id: gameId }],
    ['elect_mayor_counts', { p_game_id: gameId, p_candidates: [ids.Anna], p_counts: {}, p_mayor: ids.Anna }],
    ['resolve_vote_counts', { p_game_id: gameId, p_counts: { [ids.Ben]: 2 }, p_accused: null, p_mayor_half: false }],
  ]
  for (const [fn, args] of gmActions) {
    const e = await rpcError(anna, fn, args)
    expect(e?.message, `${fn} was allowed for a player`).toMatch(/only the host/i)
  }
  expect(await snapshot()).toBe(before)
})

test("a player can't call the server's internal helpers", async () => {
  const before = await snapshot()
  const internal: [string, Record<string, unknown>][] = [
    ['record_death', { p_game: gameId, p_player: ids.Ben, p_cause: 'day_vote' }],
    ['materialize_game', { p_game_id: gameId, p_seq: 1 }],
    ['current_night_event', { p_game_id: gameId }],
  ]
  for (const [fn, args] of internal) {
    expect(await rpcError(anna, fn, args), `${fn} was callable`).not.toBeNull()
  }
  expect(await snapshot()).toBe(before)
})

test("a caller with no login can't call anything", async () => {
  const before = await snapshot()
  const all: [string, Record<string, unknown>][] = [
    ['create_game', {}],
    ['join_game', { p_code: code, p_display_name: 'Ghost' }],
    ['advance_phase', { p_game_id: gameId }],
    ['preview_state', { p_game_id: gameId, p_seq: 1 }],
    ['kill_active_card', { p_player_id: ids.Ben, p_cause: 'day_vote' }],
    ['resolve_night', { p_game_id: gameId, p_inputs: {} }],
    ['end_game', { p_game_id: gameId, p_result: 'Ghost wins' }],
    ['record_death', { p_game: gameId, p_player: ids.Ben, p_cause: 'day_vote' }],
    ['materialize_game', { p_game_id: gameId, p_seq: 1 }],
    ['is_game_member', { g: gameId }],
    ['set_game_scenario', { p_game_id: gameId, p_scenario: 'gravewatch' }],
    ['publish_deck', { p_game_id: gameId, p_deck: { villager: 8 } }],
    ['set_ready', { p_game_id: gameId, p_ready: true }],
    ['clear_ready_on_deal', {}],
    ['publish_setup', { p_game_id: gameId, p_player_count: 4, p_settings: {} }],
    ['claim_seat', { p_game_id: gameId, p_seat: 1 }],
    ['day_news', { p_game_id: gameId }],
    ['publish_news', { p_game_id: gameId }],
    ['elect_mayor_counts', { p_game_id: gameId, p_candidates: [], p_counts: {}, p_mayor: null }],
    ['resolve_vote_counts', { p_game_id: gameId, p_counts: {}, p_accused: null, p_mayor_half: false }],
  ]
  for (const [fn, args] of all) {
    expect(await rpcError(nobody, fn, args), `${fn} worked without a login`).not.toBeNull()
  }
  expect(await snapshot()).toBe(before)
})

// The setup's public state (migrations 0038/0040, DECISIONS D27): the tale reaches phones
// as soon as the GM confirms it; the deck only when the GM publishes it (at Gather), as
// counts only, and only a deck that adds up to two cards a player.
test('the deck reaches phones only when the GM publishes it, as counts only', async () => {
  const gm = await phone()
  const p1 = await phone()
  const p2 = await phone()
  const { data: g, error } = await gm.rpc('create_game')
  if (error) throw error
  for (const [i, c] of [p1, p2].entries()) {
    const e = await rpcError(c, 'join_game', { p_code: g.code, p_display_name: `P${i + 1}` })
    if (e) throw e
  }
  const seen = async (c: SupabaseClient) =>
    (await c.from('games').select('scenario, deck, setup_stage').eq('id', g.id).single()).data!

  expect(await seen(p1)).toEqual({ scenario: null, deck: null, setup_stage: null })
  expect(await rpcError(gm, 'set_game_scenario', { p_game_id: g.id, p_scenario: 'gravewatch' })).toBeNull()
  expect((await seen(p1)).scenario).toBe('gravewatch')
  expect((await seen(p1)).deck).toBeNull()

  // Refused: an unknown tale, the wrong number of cards, a made-up role, half a card.
  expect((await rpcError(gm, 'set_game_scenario', { p_game_id: g.id, p_scenario: 'pirates' }))?.message).toMatch(/unknown tale/i)
  for (const bad of [{ werewolf: 1, villager: 1 }, { werewolf: 1, wizard: 1, villager: 2 }, { werewolf: 1.5, villager: 2.5 }]) {
    expect(await rpcError(gm, 'publish_deck', { p_game_id: g.id, p_deck: bad }), JSON.stringify(bad)).not.toBeNull()
  }
  expect((await seen(p2)).deck).toBeNull()

  // Two players → four cards. Every phone then sees the counts, and nothing else.
  const deck = { werewolf: 1, seer: 1, villager: 2 }
  expect(await rpcError(gm, 'publish_deck', { p_game_id: g.id, p_deck: deck })).toBeNull()
  expect(await seen(p2)).toEqual({ scenario: 'gravewatch', deck, setup_stage: null })
  const { data: cards } = await p1.from('cards').select('*').eq('game_id', g.id)
  expect(cards ?? []).toHaveLength(0)
})

test("a player can't mark themselves ready once the game has started, and outsiders can't at all", async () => {
  const before = await snapshot()
  expect((await rpcError(anna, 'set_ready', { p_game_id: gameId, p_ready: true }))?.message).toMatch(/while the cards are being chosen/i)
  expect(await rpcError(outsider, 'set_ready', { p_game_id: gameId, p_ready: true })).not.toBeNull()
  expect(await rpcError(anna, 'clear_ready_on_deal', {}), 'the internal trigger was callable').not.toBeNull()
  expect(await snapshot()).toBe(before)
})

// Players pick their own seat (migration 0040): first come, first served, within the
// planned seats; only the host may place someone else; nothing after the deal.
test('seat claims: your own seat only, no doubles, within the plan; the host can fix any', async () => {
  const gm = await phone()
  const p1 = await phone()
  const p2 = await phone()
  const { data: g, error } = await gm.rpc('create_game')
  if (error) throw error
  for (const [i, c] of [p1, p2].entries()) {
    const e = await rpcError(c, 'join_game', { p_code: g.code, p_display_name: `P${i + 1}` })
    if (e) throw e
  }
  const { data: ps } = await gm.from('players').select('id, display_name').eq('game_id', g.id)
  const id = Object.fromEntries(ps!.map((p) => [p.display_name, p.id]))
  const seats = async () =>
    Object.fromEntries(((await gm.from('players').select('display_name, claimed_seat').eq('game_id', g.id)).data ?? []).map((p) => [p.display_name, p.claimed_seat]))

  expect(await rpcError(p1, 'publish_setup', { p_game_id: g.id, p_player_count: 4, p_settings: {} })).not.toBeNull()
  expect(await rpcError(gm, 'publish_setup', { p_game_id: g.id, p_player_count: 4, p_settings: { discussion_mode: 'free' } })).toBeNull()
  expect((await p2.from('games').select('player_count, settings').eq('id', g.id).single()).data).toEqual({
    player_count: 4,
    settings: { discussion_mode: 'free' },
  })

  expect(await rpcError(p1, 'claim_seat', { p_game_id: g.id, p_seat: 2 })).toBeNull()
  expect((await rpcError(p2, 'claim_seat', { p_game_id: g.id, p_seat: 2 }))?.message).toMatch(/taken/i)
  expect((await rpcError(p2, 'claim_seat', { p_game_id: g.id, p_seat: 5 }))?.message).toMatch(/no seat/i)
  expect((await rpcError(p2, 'claim_seat', { p_game_id: g.id, p_seat: 3, p_player_id: id.P1 }))?.message).toMatch(/only the host/i)
  expect(await seats()).toEqual({ P1: 2, P2: null })

  // The host moves P1 to seat 3, and P2 can then take seat 2.
  expect(await rpcError(gm, 'claim_seat', { p_game_id: g.id, p_seat: 3, p_player_id: id.P1 })).toBeNull()
  expect(await rpcError(p2, 'claim_seat', { p_game_id: g.id, p_seat: 2 })).toBeNull()
  expect(await seats()).toEqual({ P1: 3, P2: 2 })
  expect(await rpcError(outsider, 'claim_seat', { p_game_id: g.id, p_seat: 1 })).not.toBeNull()
})

test("a player can't switch their active card once the game has started", async () => {
  const before = await snapshot()
  const { data: mine } = await anna.from('cards').select('id, is_active').eq('game_id', gameId)
  const reserve = mine!.find((c) => !c.is_active)!
  expect(await rpcError(anna, 'set_active_card', { p_card_id: reserve.id })).not.toBeNull()
  expect(await snapshot()).toBe(before)
})

test("a player can't edit the game's tables directly", async () => {
  const before = await snapshot()
  const { data: me } = await anna.auth.getUser()
  const attempts = [
    anna.from('cards').update({ killed: true }).eq('player_id', ids.Ben),
    anna.from('cards').update({ role: 'seer' }).eq('player_id', ids.Anna),
    anna.from('games').update({ host_user_id: me.user!.id }).eq('id', gameId),
    anna.from('game_events').insert({ game_id: gameId, seq: 999, type: 'death', payload: { player_id: ids.Ben } }),
    anna.from('players').delete().eq('id', ids.Ben),
    anna.from('players').insert({ game_id: gameId, display_name: 'Sock puppet', seat: 99 }),
  ]
  for (const attempt of attempts) {
    const { error } = await attempt
    expect(error, 'a direct table write was accepted').not.toBeNull()
  }
  expect(await snapshot()).toBe(before)
})

test("strangers can't join a game in progress, and players can't rename mid-game", async () => {
  const before = await snapshot()
  expect(await rpcError(outsider, 'join_game', { p_code: code, p_display_name: 'Mallory' })).not.toBeNull()
  await anna.rpc('join_game', { p_code: code, p_display_name: 'Ben' })
  expect(await snapshot()).toBe(before)
})

test("a player can't quit (and delete their cards) mid-game", async () => {
  const before = await snapshot()
  expect(await rpcError(anna, 'quit_game', { p_game_id: gameId })).not.toBeNull()
  expect(await snapshot()).toBe(before)
})

test('room codes are 6 unambiguous letters (hard to guess)', async () => {
  expect(code).toMatch(/^[A-HJ-NP-Z]{6}$/)
})

test("live updates never carry another player's cards", async () => {
  // Anna listens to every card change in the game, the way the app does.
  const heard: string[] = []
  await new Promise<void>((resolve) => {
    anna
      .channel(`spy:${gameId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cards', filter: `game_id=eq.${gameId}` },
        (msg) => heard.push((msg.new as { player_id: string }).player_id),
      )
      .subscribe((status) => status === 'SUBSCRIBED' && resolve())
  })
  // The GM kills a card of Ben's, then one of Anna's own (the control: proves
  // she is actually listening).
  expect(await rpcError(host, 'kill_active_card', { p_player_id: ids.Ben, p_cause: 'day_vote' })).toBeNull()
  expect(await rpcError(host, 'kill_active_card', { p_player_id: ids.Anna, p_cause: 'day_vote' })).toBeNull()
  await expect.poll(() => heard.length).toBeGreaterThan(0)
  await new Promise((r) => setTimeout(r, 1500)) // let any stray update arrive
  expect(heard.every((pid) => pid === ids.Anna), 'heard about someone else').toBe(true)
  await anna.removeAllChannels()
})

test('once the game ends, every player may see all cards', async () => {
  expect(await rpcError(host, 'end_game', { p_game_id: gameId, p_result: 'Test over' })).toBeNull()
  const { data: cards } = await anna.from('cards').select('id').eq('game_id', gameId)
  expect(cards).toHaveLength(8)
})

// "Send to their phone" (D24): a private night result goes to ONE player's phone —
// never to anyone else's, and only the GM can send it.
test.describe('private reveals', () => {
  async function gargoyleGame() {
    const t = await table(5)
    const picks = await arrange(t, ['gargoyle', 'gravekeeper'], ['gargoyle', 'gravekeeper'])
    await start(t)
    const gargoyle = t.seats.find((s) => s.id === picks.gargoyle)!
    const others = t.seats.filter((s) => s.id !== picks.gargoyle)
    return { t, gargoyle, others, gravekeeper: picks.gravekeeper }
  }
  const reveals = async (s: Table['seats'][number], t: Table) =>
    (await s.client.from('reveals').select('text').eq('game_id', t.gameId)).data ?? []

  test("the Gargoyle's check reaches the Gargoyle's phone, and nobody else's", async () => {
    const { t, gargoyle, others } = await gargoyleGame()
    // Another player listens on the live channel, the way the app does.
    const spy = others[1]
    const heard: string[] = []
    await new Promise<void>((resolve) => {
      spy.client
        .channel(`spy-reveals:${t.gameId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reveals' }, (m) =>
          heard.push((m.new as { text: string }).text),
        )
        .subscribe((status) => status === 'SUBSCRIBED' && resolve())
    })

    await call(t.host, 'send_reveal', { p_game_id: t.gameId, p_kind: 'gargoyle', p_target: others[0].id })

    const mine = await reveals(gargoyle, t)
    expect(mine).toHaveLength(1)
    expect(mine[0].text).toMatch(/^Player \d+ — /)
    for (const s of others) expect(await reveals(s, t), `${s.name} could read it`).toHaveLength(0)
    await new Promise((r) => setTimeout(r, 1500))
    expect(heard, 'another phone was pushed the reveal').toHaveLength(0)
    await spy.client.removeAllChannels()
  })

  test("players can't send reveals or write them, and no login gets nothing", async () => {
    const { t, gargoyle, others } = await gargoyleGame()
    const e = await rpcError(gargoyle.client, 'send_reveal', {
      p_game_id: t.gameId,
      p_kind: 'gargoyle',
      p_target: others[0].id,
    })
    expect(e?.message).toMatch(/only the host/i)
    const { error } = await gargoyle.client
      .from('reveals')
      .insert({ game_id: t.gameId, player_id: gargoyle.id, kind: 'gargoyle', text: 'forged' })
    expect(error, 'a player wrote a reveal directly').not.toBeNull()
    const nobody = await phone({ signIn: false })
    expect(
      await rpcError(nobody, 'send_reveal', { p_game_id: t.gameId, p_kind: 'gargoyle', p_target: others[0].id }),
    ).not.toBeNull()
    const { data } = await nobody.from('reveals').select('*')
    expect(data ?? []).toHaveLength(0)
  })
})

// The night's news (migration 0041, D27 stage 4a): seat + first/second card only, the
// same for the GM and every phone; a phone gets it only once the GM opens the news, so
// on Day I it stays hidden through the Mayor election.
test.describe("the night's news and the counted Mayor vote", () => {
  test('phones get the news only once the GM opens it, and it never names anyone', async () => {
    const t = await table(5)
    await call(t.host, 'set_seat_order', { p_game_id: t.gameId, p_player_ids: t.seats.map((x) => x.id) })
    const picks = await arrange(t, ['werewolf', 'seer'], ['werewolf', 'seer'])
    await start(t)
    const victim = t.seats.find((x) => x.id !== picks.werewolf && x.id !== picks.seer)!
    const seatOf = (id: string) => t.seats.findIndex((x) => x.id === id) + 1
    const other = t.seats.find((x) => x.id !== victim.id)!
    const news = async (c: SupabaseClient) => (await c.rpc('day_news', { p_game_id: t.gameId })).data

    expect(await news(t.host), 'there is news during the night').toBeNull()
    await call(t.host, 'resolve_night', { p_game_id: t.gameId, p_inputs: { wolf_victim: victim.id } })

    // Day I: the GM sees it, the phones don't (the Mayor election comes first).
    expect(await news(t.host)).toEqual([{ seat: seatOf(victim.id), card: 1, out: false }])
    expect(await news(other.client), 'a phone saw the news before the GM opened it').toBeNull()
    expect(await news(victim.client)).toBeNull()
    const outsider = await phone()
    expect(await rpcError(outsider, 'day_news', { p_game_id: t.gameId })).not.toBeNull()
    expect((await rpcError(other.client, 'publish_news', { p_game_id: t.gameId }))?.message).toMatch(/only the host/i)
    expect(await news(other.client)).toBeNull()

    await call(t.host, 'publish_news', { p_game_id: t.gameId })
    for (const x of t.seats) expect(await news(x.client)).toEqual([{ seat: seatOf(victim.id), card: 1, out: false }])

    // Day II: the second card, "therefore out" — hidden again until the GM opens it.
    await call(t.host, 'advance_phase', { p_game_id: t.gameId })
    expect(await news(other.client)).toBeNull()
    await call(t.host, 'resolve_night', { p_game_id: t.gameId, p_inputs: { wolf_victim: victim.id } })
    expect(await news(t.host)).toEqual([{ seat: seatOf(victim.id), card: 2, out: true }])
    expect(await news(other.client), "a phone saw Day II's news early").toBeNull()
    await call(t.host, 'publish_news', { p_game_id: t.gameId })
    expect(await news(other.client)).toEqual([{ seat: seatOf(victim.id), card: 2, out: true }])
  })

  test('the Mayor count: hands capped at the voters, only candidates, the winner must lead', async () => {
    const t = await table(6)
    const picks = await arrange(t, ['werewolf', 'seer'], ['werewolf', 'seer'])
    await start(t)
    await call(t.host, 'resolve_night', { p_game_id: t.gameId, p_inputs: {} })
    const [a, b, c] = t.seats.map((x) => x.id)
    const before = async () =>
      JSON.stringify((await t.host.from('games').select('mayor_player_id, committed_seq, night_shown').eq('id', t.gameId).single()).data)
    const was = await before()
    const elect = (cands: string[], counts: Record<string, number>, mayor: string | null) =>
      rpcError(t.host, 'elect_mayor_counts', { p_game_id: t.gameId, p_candidates: cands, p_counts: counts, p_mayor: mayor })

    // 3 candidates → 3 people may vote.
    expect((await elect([a, b, c], { [a]: 3, [b]: 1 }, a))?.message).toMatch(/more hands/i)
    expect((await elect([a, b], { [a]: 1, [c]: 1 }, a))?.message).toMatch(/only candidates/i)
    expect((await elect([a, b], { [a]: 1, [b]: 1 }, a))?.message).toMatch(/most votes/i)
    expect((await elect([a, b], { [a]: 0 }, a))?.message).toMatch(/most votes/i)
    expect((await elect([a, b], { [a]: 1.5 }, a))?.message).toMatch(/whole number/i)
    expect((await elect([a, b], {}, c))?.message).toMatch(/must be a candidate/i)
    expect((await elect([a, a], {}, null))?.message).toMatch(/twice/i)
    expect(await before(), 'a refused election changed the game').toBe(was)
    void picks

    expect(await elect([a, b, c], { [a]: 2, [b]: 1 }, a)).toBeNull()
    const { data: g } = await t.host.from('games').select('mayor_player_id, night_shown').eq('id', t.gameId).single()
    expect(g).toEqual({ mayor_player_id: a, night_shown: true })
    expect((await elect([b], {}, b))?.message).toMatch(/already been held/i)
  })

  test('the day vote count: hands capped, the Mayor’s ½ only on the accused, the bar, one vote a day', async () => {
    const t = await table(6)
    await arrange(t, ['werewolf', 'seer'], ['werewolf', 'seer'])
    await start(t)
    await call(t.host, 'resolve_night', { p_game_id: t.gameId, p_inputs: {} })
    const [a, b, c, d] = t.seats.map((x) => x.id)
    await call(t.host, 'elect_mayor_counts', { p_game_id: t.gameId, p_candidates: [a, b], p_counts: { [a]: 1 }, p_mayor: a })
    const seq = await committedSeq(t)
    const vote = (counts: Record<string, number>, accused: string | null = null, half = false) =>
      rpcError(t.host, 'resolve_vote_counts', { p_game_id: t.gameId, p_counts: counts, p_accused: accused, p_mayor_half: half })

    // 6 alive → at most 6 hands, bar 2.
    expect((await vote({ [b]: 4, [c]: 3 }))?.message).toMatch(/more hands/i)
    expect((await vote({ [b]: 1.5 }))?.message).toMatch(/whole number/i)
    expect((await vote({ [crypto.randomUUID()]: 2 }))?.message).toMatch(/only living players/i)
    expect((await vote({ [b]: 2 }, a))?.message).toMatch(/cannot accuse themselves/i)
    expect((await vote({ [b]: 2 }, null, true))?.message).toMatch(/needs an accusation/i)
    expect((await vote({ [c]: 2 }, b, true))?.message).toMatch(/one of the hands/i)
    expect(await committedSeq(t), 'a refused vote changed the game').toBe(seq)

    // A 2–2 tie, broken by the Mayor's ½ on the accused: b is cast out.
    expect(await vote({ [b]: 2, [c]: 2 }, b, true)).toBeNull()
    expect(await deathsSince(t, seq)).toEqual([expect.objectContaining({ player_id: b, cause: 'day_vote' })])
    expect((await vote({ [c]: 2 }))?.message).toMatch(/already been held/i)

    // Next day: a plain tie casts no one out.
    await advance(t)
    await call(t.host, 'resolve_night', { p_game_id: t.gameId, p_inputs: {} })
    const seq2 = await committedSeq(t)
    expect(await vote({ [c]: 2, [d]: 2 })).toBeNull()
    expect(await deathsSince(t, seq2)).toEqual([])
  })
})

// Volume limits against bots and griefers (D25).
test.describe('abuse limits', () => {
  test('a GM can have at most 3 open games; closing one frees a slot', async () => {
    const gm = await phone()
    const ids: string[] = []
    for (let i = 0; i < 3; i++) ids.push((await call(gm, 'create_game')).id)
    expect((await rpcError(gm, 'create_game', {}))?.message).toMatch(/3 open games/)
    await call(gm, 'close_game', { p_game_id: ids[0] })
    expect(await rpcError(gm, 'create_game', {})).toBeNull()
  })

  test('a game takes at most 20 players', async () => {
    const t = await table(20)
    const extra = await phone()
    const { data: g } = await t.host.from('games').select('code').eq('id', t.gameId).single()
    const e = await rpcError(extra, 'join_game', { p_code: g!.code, p_display_name: 'Twenty-one' })
    expect(e?.message).toMatch(/full/)
    // Someone already seated still rejoins fine.
    expect(await rpcError(t.seats[0].client, 'join_game', { p_code: g!.code, p_display_name: t.seats[0].name })).toBeNull()
  })
})

test.describe('Your games and quitting (D40)', () => {
  test('my_games lists my games with only my own cards, never anyone else’s', async () => {
    const t = await table(6)
    await arrange(t, ['werewolf', 'seer'], ['werewolf'])
    await start(t)
    const [a, b] = t.seats
    type Row = { id: string; is_host: boolean; seat: number; my_cards: { role: string }[] | null }
    const rows = (await call(a.client, 'my_games')) as Row[]
    const row = rows.find((r) => r.id === t.gameId)!
    expect(row.is_host).toBe(false)
    const { data: mine } = await a.client.from('cards').select('role').eq('player_id', a.id)
    expect(row.my_cards!.map((c) => c.role).sort()).toEqual(mine!.map((c) => c.role).sort())
    expect(row.my_cards).toHaveLength(2)
    // B's list has B's cards, and the GM's row has none.
    const rowB = ((await call(b.client, 'my_games')) as Row[]).find((r) => r.id === t.gameId)!
    const { data: bs } = await b.client.from('cards').select('role').eq('player_id', b.id)
    expect(rowB.my_cards!.map((c) => c.role).sort()).toEqual(bs!.map((c) => c.role).sort())
    const rowGm = ((await call(t.host, 'my_games')) as Row[]).find((r) => r.id === t.gameId)!
    expect(rowGm.is_host).toBe(true)
    expect(rowGm.my_cards).toBeNull()
    // Someone not in the game doesn't see it.
    const stranger = await phone()
    expect(((await call(stranger, 'my_games')) as Row[]).some((r) => r.id === t.gameId)).toBe(false)
  })

  test('quitting a running game kills my cards as "left", sets nothing off, and I can’t rejoin', async () => {
    const t = await table(6)
    const picks = await arrange(t, ['hunter', 'seer'], ['hunter'])
    await start(t)
    const hunter = t.seats.find((s) => s.id === picks.hunter)!
    const seq = await committedSeq(t)
    expect(await rpcError(hunter.client, 'quit_game', { p_game_id: t.gameId })).toBeNull()
    const deaths = await deathsSince(t, seq)
    expect(deaths).toHaveLength(2)
    expect(deaths.every((d) => d.player_id === hunter.id && d.cause === 'left')).toBe(true)
    // Only those two deaths: no shot or anything else was recorded.
    const { data: evs } = await t.host.from('game_events').select('type').eq('game_id', t.gameId).gt('seq', seq)
    expect(evs!.map((e) => e.type)).toEqual(['death', 'death'])
    // Gone from my list; joining again is refused.
    expect(((await call(hunter.client, 'my_games')) as { id: string }[]).some((r) => r.id === t.gameId)).toBe(false)
    const { data: g } = await t.host.from('games').select('code').eq('id', t.gameId).single()
    expect((await rpcError(hunter.client, 'join_game', { p_code: g!.code, p_display_name: 'Again' }))?.message).toMatch(/left this game/i)
    // Quitting twice is refused; the GM can't "quit" (they end the game instead).
    expect((await rpcError(hunter.client, 'quit_game', { p_game_id: t.gameId }))?.message).toMatch(/not in this game/i)
    expect((await rpcError(t.host, 'quit_game', { p_game_id: t.gameId }))?.message).toMatch(/not in this game/i)
  })
})
