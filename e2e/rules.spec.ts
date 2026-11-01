import { test, expect } from '@playwright/test'
import { arrange, call, cards, committedSeq, deathsSince, lost, resolveNight, start, table } from './support/game.ts'

// Rules scenarios (DECISIONS D21/D23): each sets up a game on the server, plays the
// exact situation, and checks the outcome the rules promise. Server-level, so a few
// seconds each. Every new rule or role adds its scenarios here.

test.describe('dealing', () => {
  // Small tables make a forbidden pairing likely if the rule were missing.
  const neverPaired = async (guarded: string, wolf: string) => {
    const t = await table(4)
    for (let i = 0; i < 15; i++) {
      await call(t.host, 'deal_game', { p_game_id: t.gameId, p_roles: [guarded, wolf, 'werewolf'], p_settings: {} })
      const cs = await cards(t)
      const holder = cs.find((c) => c.role === guarded)!.player_id
      const partner = cs.find((c) => c.player_id === holder && c.role !== guarded)!
      expect(['werewolf', 'blood_moon_apostle'], `${guarded} was dealt with a wolf`).not.toContain(partner.role)
    }
  }

  test('the Demon Hunter is never dealt onto a wolf player', () => neverPaired('demon_hunter', 'blood_moon_apostle'))
  test('the Blood Moon Apostle counts as a wolf for the Seer pairing rule', () =>
    neverPaired('seer', 'blood_moon_apostle'))
  test('the Gargoyle is never dealt onto a player with another wolf card', () =>
    neverPaired('gargoyle', 'blood_moon_apostle'))

  test('the Blood Moon roles exist with the right team and special status', async () => {
    const t = await table(2)
    const { data } = await t.host.from('roles').select('key, team, is_special').in('key', ['blood_moon_apostle', 'demon_hunter'])
    expect(data).toContainEqual({ key: 'blood_moon_apostle', team: 'werewolf', is_special: false })
    expect(data).toContainEqual({ key: 'demon_hunter', team: 'village', is_special: true })
  })
})

test.describe('Demon Hunter', () => {
  // A table with an active Demon Hunter, an active Werewolf, and a Double Villager
  // (the deal always has one) to hunt by mistake — moved on to night 2.
  async function hunterTable() {
    const t = await table(4)
    const picks = await arrange(t, ['demon_hunter', 'werewolf'], ['demon_hunter', 'werewolf'])
    const cs = await cards(t)
    const innocent = t.seats.find((s) => cs.filter((c) => c.player_id === s.id).every((c) => c.role === 'villager'))!
    await start(t)
    await resolveNight(t, {}) // night 1: no hunt allowed yet
    await call(t.host, 'advance_phase', { p_game_id: t.gameId })
    return { t, hunter: picks.demon_hunter, wolf: picks.werewolf, innocent: innocent.id }
  }

  test('hunting a wolf card kills it', async () => {
    const { t, wolf } = await hunterTable()
    const before = await committedSeq(t)
    await resolveNight(t, { hunt_target: wolf })
    expect(await deathsSince(t, before)).toEqual([{ player_id: wolf, cause: 'demon_hunt' }])
  })

  test('hunting a non-wolf backfires: the Demon Hunter loses its card', async () => {
    const { t, hunter, innocent } = await hunterTable()
    const before = await committedSeq(t)
    await resolveNight(t, { hunt_target: innocent })
    expect(await deathsSince(t, before)).toEqual([{ player_id: hunter, cause: 'demon_hunt_backfire' }])
    expect(await lost(t, innocent)).toBe(0)
  })

  test("the Witch's poison does nothing to an active Demon Hunter, and the potion is spent", async () => {
    const { t, hunter, innocent } = await hunterTable()
    const before = await committedSeq(t)
    await resolveNight(t, { witch_kill_target: hunter })
    expect(await deathsSince(t, before)).toEqual([])
    await call(t.host, 'advance_phase', { p_game_id: t.gameId })
    await expect(resolveNight(t, { witch_kill_target: innocent })).rejects.toThrow(/already used/)
  })

  test('the Demon Hunter cannot hunt on night 1', async () => {
    const t = await table(4)
    const picks = await arrange(t, ['demon_hunter', 'werewolf'], ['demon_hunter', 'werewolf'])
    await start(t)
    await expect(resolveNight(t, { hunt_target: picks.werewolf })).rejects.toThrow(/night 2/)
  })

  test('hunt and wolves on the same wolf: one card, the wolf attack came first', async () => {
    const { t, wolf } = await hunterTable()
    const before = await committedSeq(t)
    await resolveNight(t, { wolf_victim: wolf, hunt_target: wolf })
    expect(await deathsSince(t, before)).toEqual([{ player_id: wolf, cause: 'wolf_pack_night' }])
  })

  test("a hunted Big Bad Wolf's dying shot fires", async () => {
    const t = await table(2)
    const { data } = await t.host.from('roles').select('on_death_fires_on').eq('key', 'big_bad_wolf').single()
    expect(data!.on_death_fires_on).toContain('demon_hunt')
  })
})

test.describe('Blood Moon Apostle', () => {
  // A started game moved to day 1, with the Apostle active (plus a second, plain
  // wolf when `withWerewolf`). `others` = everyone else, Double Villager first.
  async function apostleTable(withWerewolf: boolean) {
    const t = await table(5)
    const roles = withWerewolf ? ['blood_moon_apostle', 'werewolf'] : ['blood_moon_apostle']
    const picks = await arrange(t, roles, roles)
    await start(t)
    await resolveNight(t, {})
    const wolves = Object.values(picks)
    const others = t.seats.filter((s) => !wolves.includes(s.id)).map((s) => s.id)
    return { t, apostle: picks.blood_moon_apostle, werewolf: picks.werewolf, others }
  }
  const sacrifice = (t: Awaited<ReturnType<typeof table>>, pid: string) =>
    call(t.host, 'wolf_sacrifice', { p_game_id: t.gameId, p_player_id: pid })
  const voteOut = (t: Awaited<ReturnType<typeof table>>, target: string, voters: string[]) =>
    call(t.host, 'resolve_vote', { p_game_id: t.gameId, p_votes: { [target]: voters }, p_accused: null })
  const lastNight = async (t: Awaited<ReturnType<typeof table>>) => {
    const { data } = await t.host
      .from('game_events').select('payload').eq('game_id', t.gameId).eq('type', 'night')
      .order('seq', { ascending: false }).limit(1).single()
    return data!.payload as Record<string, unknown>
  }

  test('its sacrifice seals the next night: no protection, no potion (and the potion is kept)', async () => {
    const { t, apostle, others } = await apostleTable(true)
    const [x, y] = others
    await sacrifice(t, apostle)
    const before = await committedSeq(t)

    await resolveNight(t, { guardian_target: x, wolf_victim: x, witch_kill_target: y })

    expect(await deathsSince(t, before)).toEqual([{ player_id: x, cause: 'wolf_pack_night' }])
    expect((await lastNight(t)).sealed).toBe(true)
    // The night after is normal again, and the Witch still has her potion.
    await call(t.host, 'advance_phase', { p_game_id: t.gameId })
    const before2 = await committedSeq(t)
    await resolveNight(t, { witch_kill_target: y })
    expect(await deathsSince(t, before2)).toEqual([{ player_id: y, cause: 'witch_kill' }])
  })

  test('a last-wolf sacrifice seals nothing: it just dies', async () => {
    const { t, apostle, others } = await apostleTable(false)
    await sacrifice(t, apostle)
    await resolveNight(t, { guardian_target: others[0] })
    expect((await lastNight(t)).sealed).toBeUndefined()
    expect((await cards(t)).filter((c) => c.role === 'blood_moon_apostle' && !c.killed)).toHaveLength(0)
  })

  test('the last-wolf curse: voted out, it survives the night, kills, and dies at dawn', async () => {
    const { t, apostle, others } = await apostleTable(false)
    const [victim, v1, v2] = others
    await voteOut(t, apostle, [v1, v2])
    // Nothing happens at the vote: the card is still alive.
    expect(await lost(t, apostle)).toBe(0)

    await call(t.host, 'advance_phase', { p_game_id: t.gameId })
    const before = await committedSeq(t)
    await resolveNight(t, { wolf_victim: victim })

    const deaths = await deathsSince(t, before)
    expect(deaths).toEqual([
      { player_id: victim, cause: 'wolf_pack_night' },
      { player_id: apostle, cause: 'day_vote', curse: true },
    ])
    expect((await cards(t)).filter((c) => c.role === 'blood_moon_apostle' && !c.killed)).toHaveLength(0)
  })

  test('no curse while another wolf card lives: a voted-out Apostle simply dies', async () => {
    const { t, apostle, others } = await apostleTable(true)
    const before = await committedSeq(t)
    await voteOut(t, apostle, [others[0], others[1]])
    expect(await deathsSince(t, before)).toEqual([{ player_id: apostle, cause: 'day_vote', role: 'blood_moon_apostle' }])
  })
})

test.describe('Gravewatch', () => {
  test('a death records which card died', async () => {
    const t = await table(4)
    const picks = await arrange(t, ['werewolf'], ['werewolf'])
    await start(t)
    await resolveNight(t, {})
    const voters = t.seats.filter((s) => s.id !== picks.werewolf).slice(0, 2).map((s) => s.id)
    const before = await committedSeq(t)
    await call(t.host, 'resolve_vote', {
      p_game_id: t.gameId,
      p_votes: { [picks.werewolf]: voters },
      p_accused: null,
    })
    expect(await deathsSince(t, before)).toEqual([
      { player_id: picks.werewolf, cause: 'day_vote', role: 'werewolf' },
    ])
  })

  // The Gravekeeper's answer, as sent to its phone, after a given day-1 vote.
  async function gravekeeperAnswer(voteOut: 'wolf' | 'villager' | 'nobody') {
    const t = await table(5)
    const picks = await arrange(t, ['gravekeeper', 'werewolf'], ['gravekeeper', 'werewolf'])
    const cs = await cards(t)
    const villager = t.seats.find((s) =>
      cs.filter((c) => c.player_id === s.id).every((c) => c.role === 'villager'),
    )!
    await start(t)
    await expect(
      call(t.host, 'send_reveal', { p_game_id: t.gameId, p_kind: 'gravekeeper', p_target: null }),
    ).rejects.toThrow(/night 2/)
    await resolveNight(t, {})
    const target = voteOut === 'wolf' ? picks.werewolf : villager.id
    const voters = t.seats.filter((s) => s.id !== target).slice(0, 2).map((s) => s.id)
    await call(t.host, 'resolve_vote', {
      p_game_id: t.gameId,
      p_votes: voteOut === 'nobody' ? {} : { [target]: voters },
      p_accused: null,
    })
    await call(t.host, 'advance_phase', { p_game_id: t.gameId })
    await call(t.host, 'send_reveal', { p_game_id: t.gameId, p_kind: 'gravekeeper', p_target: null })
    const keeper = t.seats.find((s) => s.id === picks.gravekeeper)!
    const { data } = await keeper.client.from('reveals').select('text').eq('game_id', t.gameId)
    return data!.map((r) => r.text)
  }

  test('the Gravekeeper learns a voted-out wolf card was a Wolf', async () => {
    expect(await gravekeeperAnswer('wolf')).toEqual(["Yesterday's vote: a Werewolf card"])
  })
  test('the Gravekeeper learns a voted-out villager card was a Villager', async () => {
    expect(await gravekeeperAnswer('villager')).toEqual(["Yesterday's vote: a Villager card"])
  })
  test('the Gravekeeper learns when no card died in the vote', async () => {
    expect(await gravekeeperAnswer('nobody')).toEqual(["Yesterday's vote: no card died"])
  })
})

test.describe('one card per player per night', () => {
  test('wolves and Witch on the same player: one card lost, the wolf attack counts, potion spent', async () => {
    const t = await table(4)
    const picks = await arrange(t, ['werewolf'], ['werewolf'])
    await start(t)
    const victim = t.seats.find((s) => s.id !== picks.werewolf)!
    const before = await committedSeq(t)

    await resolveNight(t, { wolf_victim: victim.id, witch_kill_target: victim.id })

    expect(await deathsSince(t, before)).toEqual([{ player_id: victim.id, cause: 'wolf_pack_night' }])
    expect(await lost(t, victim.id)).toBe(1)

    // The potion is used up even though it changed nothing.
    await call(t.host, 'advance_phase', { p_game_id: t.gameId })
    const other = t.seats.find((s) => s.id !== picks.werewolf && s.id !== victim.id)!
    await expect(resolveNight(t, { witch_kill_target: other.id })).rejects.toThrow(/already used/)
  })

  test('wolves and Witch on different players: both lose a card', async () => {
    const t = await table(4)
    const picks = await arrange(t, ['werewolf'], ['werewolf'])
    await start(t)
    const [a, b] = t.seats.filter((s) => s.id !== picks.werewolf)
    const before = await committedSeq(t)

    await resolveNight(t, { wolf_victim: a.id, witch_kill_target: b.id })

    expect(await deathsSince(t, before)).toEqual([
      { player_id: a.id, cause: 'wolf_pack_night' },
      { player_id: b.id, cause: 'witch_kill' },
    ])
    expect((await cards(t)).filter((c) => c.killed)).toHaveLength(2)
  })
})
