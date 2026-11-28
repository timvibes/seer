import { test, expect, type Page } from '@playwright/test'
import {
  NAMES,
  closePhones,
  createGame,
  expectInThumbZone,
  isWolf,
  join,
  openPhone,
  peekHand,
  pickActive,
  readDeal,
  castOut,
  snap,
  type DealtPlayer,
} from './support/table.ts'

test.afterEach(closePhones)

// The smoke test (DECISIONS D21): a GM and 8 players on phone-sized screens play
// from "Create game" to Night 2 through the real app, checking at each beat that
// the right screen and buttons appear on the right phone. Runs every release.
//
// The deal is random, so the test reads it from the GM's review screen (the GM
// sees everything) and casts the night around it: who protects, who's attacked,
// whom the Seer inspects, who is voted out.

const SIZE = 8

// The cast for a scriptable game: the three night roles on three different
// players, a wolf (one wolf card) for the Seer to catch and the village to vote
// out, and a villager for the wolves to attack. null = this deal can't host it.
function castFor(deal: DealtPlayer[]) {
  const holder = (role: string) => deal.find((p) => p.cards.some((c) => c.role === role))
  const guardian = holder('guardian_angel')
  const seer = holder('seer')
  const witch = holder('witch')
  if (!guardian || !seer || !witch || new Set([guardian, seer, witch]).size < 3) return null
  const taken = new Set([guardian, seer, witch])
  const wolf = deal.find((p) => !taken.has(p) && p.cards.filter((c) => isWolf(c.role)).length === 1)
  if (!wolf) return null
  taken.add(wolf)
  const victim = deal.find(
    (p) => !taken.has(p) && p.cards.some((c) => c.role === 'villager') && !p.cards.some((c) => isWolf(c.role)),
  )
  if (!victim) return null
  taken.add(victim)
  const rest = deal.filter((p) => !taken.has(p))
  return { guardian, seer, witch, wolf, victim, mayor: rest[0], rest }
}

test('a full table plays from create to Night 2', async ({ browser }) => {
  test.setTimeout(300_000)
  const gm = await openPhone(browser)
  const phones: Page[] = []
  for (let i = 0; i < SIZE; i++) phones.push(await openPhone(browser))
  const phoneOf = (name: string) => phones[NAMES.indexOf(name)]
  const gmAction = gm.getByTestId('night-action')

  const code = await test.step('GM creates an 8-player game', async () => {
    const code = await createGame(gm, SIZE)
    expect(code).toMatch(/^[A-HJ-NP-Z]{6}$/)
    return code
  })

  await test.step('8 players join — half type the code, half use the QR link', async () => {
    for (let i = 0; i < SIZE; i++) await join(phones[i], code, NAMES[i], i % 2 ? 'qr' : 'code')
    await expect(gm.getByTestId('joined-count')).toHaveText(`${SIZE} of ${SIZE} joined`)
    await snap('Lobby', { GM: gm, [NAMES[0]]: phones[0] })
  })

  await test.step('half the players tap their own seat, the GM seats the rest; every phone shows its seat', async () => {
    // Players 1, 3, 5, 7 tap the number in front of them on their phones…
    for (let i = 0; i < SIZE; i += 2) {
      await phones[i].getByTestId(`pick-seat-${i + 1}`).click()
      await expect(phones[i].getByTestId('lobby-waiting')).toHaveText(`You picked seat ${i + 1}`)
    }
    // …a seat someone holds can't be taken (it's greyed out on the others' phones)…
    await expect(phones[1].getByTestId('pick-seat-1')).toBeDisabled()
    // …and the GM seats the others on Gather, in join order, into the gaps.
    const chips = gm.getByTestId('seat-chip')
    await expect(chips).toHaveCount(SIZE / 2)
    for (let i = 1; i < SIZE; i += 2) {
      await chips.first().click()
      await gm.locator(`[data-seat="${i + 1}"]`).click()
    }
    await expect(chips).toHaveCount(0)
    // Two players sat in each other's seats: the GM taps both seats and they swap (and
    // their phones follow), then swaps them back.
    const seatRow = (n: number) => gm.locator(`[data-testid="gather-seat"][data-seat="${n}"]`)
    await seatRow(1).click()
    await seatRow(3).click()
    await expect(seatRow(1)).toContainText(NAMES[2])
    await expect(seatRow(3)).toContainText(NAMES[0])
    await expect(phones[0].getByTestId('lobby-waiting')).toHaveText('You picked seat 3')
    await seatRow(3).click()
    await seatRow(1).click()
    await expect(seatRow(1)).toContainText(NAMES[0])
    await expect(seatRow(3)).toContainText(NAMES[2])
    await expectInThumbZone(gm, gm.getByTestId('setup-next'))
    await gm.getByTestId('setup-next').click() // confirms the seats → turn the table
    for (let i = 0; i < SIZE; i++) {
      await expect(phones[i].getByTestId('lobby-waiting')).toHaveText(`You sit in seat ${i + 1}`)
    }
    await snap('Seated', { GM: gm, [NAMES[2]]: phones[2] })
  })

  await test.step('GM introduces the tale; every phone shows the same cards', async () => {
    await gm.getByTestId('setup-next').click() // → introduce the tale (publishes the deck)
    const cardsOn = (p: typeof gm) =>
      p.locator('[data-testid^="intro-"]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-testid')} ${e.getAttribute('aria-label')}`))
    await expect(gm.getByTestId('deal')).toBeVisible()
    const gmCards = await cardsOn(gm)
    expect(gmCards.length).toBeGreaterThan(2)
    for (const p of phones) await expect.poll(() => cardsOn(p)).toEqual(gmCards)
    await expectInThumbZone(gm, gm.getByTestId('deal'))
    await snap('Introduced', { GM: gm, [NAMES[0]]: phones[0] })
  })

  let deal = await test.step('GM deals; every phone gets exactly its own two cards', async () => {
    await gm.getByTestId('deal').click()
    await expect(gm.getByTestId('deal-card')).toHaveCount(2 * SIZE)
    const deal = await readDeal(gm)
    for (const p of deal) {
      const hand = phoneOf(p.name).getByTestId('hand-card')
      await expect(hand).toHaveCount(2)
      const roles = await hand.evaluateAll((els) => els.map((e) => e.getAttribute('data-role')).sort())
      expect(roles, `${p.name}'s phone shows the wrong cards`).toEqual(p.cards.map((c) => c.role).sort())
    }
    await expectInThumbZone(gm, gm.getByTestId('start-game'))
    return deal
  })

  // Redeal until the cast fits (usually the first or second deal).
  let cast = castFor(deal)
  for (let tries = 0; !cast && tries < 15; tries++) {
    const before = JSON.stringify(deal)
    await gm.getByTestId('redeal').click()
    await expect.poll(async () => JSON.stringify(await readDeal(gm))).not.toBe(before)
    deal = await readDeal(gm)
    cast = castFor(deal)
  }
  if (!cast) throw new Error('No scriptable deal after 15 redeals')
  const c = cast
  const wolfRole = c.wolf.cards.find((card) => isWolf(card.role))!.role

  await test.step('players choose their active cards on the pick screen', async () => {
    const picks: [DealtPlayer, string][] = [
      [c.guardian, 'guardian_angel'],
      [c.seer, 'seer'],
      [c.witch, 'witch'],
      [c.wolf, wolfRole],
      [c.victim, 'villager'],
    ]
    for (const [p, role] of picks) await pickActive(phoneOf(p.name), role, p)
    // The GM's review reflects every choice live.
    await expect
      .poll(async () => {
        const now = await readDeal(gm)
        return picks.every(([p, role]) =>
          now.find((x) => x.name === p.name)!.cards.some((card) => card.role === role && card.active),
        )
      })
      .toBe(true)
    await snap('Pick screen', { GM: gm, [c.seer.name]: phoneOf(c.seer.name) })
  })

  await test.step(`everyone taps "I'm ready" (one changes their mind and back); the GM sees 8 of 8`, async () => {
    await expect(gm.getByTestId('ready-count')).toHaveText('0')
    for (const phone of phones) await phone.getByTestId('ready').click()
    await expect(gm.getByTestId('ready-count')).toHaveText(String(SIZE))
    // "Change my top card" un-readies until the night starts
    await phones[0].getByTestId('unready').click()
    await expect(gm.getByTestId('ready-count')).toHaveText(String(SIZE - 1))
    await expect(gm.getByTestId('start-game')).toHaveText('Start anyway')
    await phones[0].getByTestId('ready').click()
    await expect(gm.getByTestId('start-game')).toHaveText('Night falls')
    await expectInThumbZone(gm, gm.getByTestId('start-game'))
    await snap('Ready', { GM: gm, [NAMES[0]]: phones[0] })
  })

  await test.step('GM starts the game — Night 1', async () => {
    await gm.getByTestId('start-game').click()
    // Night falls: the GM reads the line, then taps into the first call.
    await expect(gm.getByTestId('night-falls')).toContainText('Night I')
    await gm.getByTestId('night-falls').click()
    await expect(gm.getByTestId('night-role')).toHaveText('Guardian Angel')
    for (const phone of phones) await expect(phone.getByTestId('player-night')).toContainText('Night I')
  })

  await test.step('Night 1: Guardian Angel protects', async () => {
    // Who answers the call, so the GM never needs the roster (2026-11-01).
    await expect(gm.getByTestId('night-holders')).toContainText(`Seat ${c.guardian.seat} · ${c.guardian.name}`)
    await expect(gm.getByTestId('night-script')).toContainText('protect')
    await expect(gmAction).toHaveText('Protect no one')
    await gm.locator(`button[data-seat="${c.seer.seat}"]`).click()
    await expect(gmAction).toHaveText(`Protect seat ${c.seer.seat}`)
    await expectInThumbZone(gm, gmAction)
    await snap('Night 1 — Guardian', { GM: gm, [c.guardian.name]: phoneOf(c.guardian.name) })
    await gmAction.click()
  })

  await test.step('Night 1: the wolves attack', async () => {
    await expect(gm.getByTestId('night-role')).toHaveText('Wolves')
    await expect(gm.getByTestId('night-holders')).toContainText(c.wolf.name)
    await gm.locator(`button[data-seat="${c.victim.seat}"]`).click()
    await expect(gmAction).toHaveText(`Attack seat ${c.victim.seat}`)
    await gmAction.click()
  })

  await test.step('Night 1: the Seer inspects a wolf and sees EVIL', async () => {
    await expect(gm.getByTestId('night-role')).toHaveText('Seer')
    await expect(gmAction).toContainText('No inspection')
    await gm.locator(`button[data-seat="${c.wolf.seat}"]`).click()
    await expect(gm.getByTestId('seer-verdict')).toContainText(c.wolf.name)
    await expect(gm.getByTestId('seer-verdict')).toContainText('Evil')
    await expect(gmAction).toContainText('Done')
    await snap('Night 1 — Seer verdict', { GM: gm })
    await gmAction.click()
  })

  await test.step("Night 1: the Witch is told the victim, doesn't save, doesn't poison", async () => {
    await expect(gm.getByTestId('night-role')).toHaveText('Witch: save')
    await expect(gm.getByText(`Seat ${c.victim.seat} · ${c.victim.name}`, { exact: true })).toBeVisible()
    await expect(gm.getByTestId('witch-save')).toHaveText(`Save seat ${c.victim.seat}`)
    await gm.getByTestId('witch-no-save').click()
    // The last call ends the night: no Dawn screen any more (D27 stage 4a).
    await expect(gmAction).toHaveText('Poison no one · day breaks')
    await gmAction.click()
  })

  const dayAction = gm.getByTestId('day-action')

  await test.step('Day breaks: Day I opens with the Mayor election', async () => {
    await expect(gm.getByTestId('day-breaks')).toContainText('Day I')
    await gm.getByTestId('day-breaks').click()
    await expect(gm.getByTestId('day-step')).toHaveText('Mayor')
    // Day 1 elects the Mayor first; the night's news comes after (2026-11-01).
    await expect(gm.getByTestId('day-holder')).toContainText('The Mayor election')
    await expect(gm.getByTestId('day-say')).not.toContainText('killed')
  })

  await test.step('Dawn holds every phone until the Mayor is elected', async () => {
    for (const phone of phones) await expect(phone.getByTestId('dawn-gate')).toBeVisible()
    // The victim's phone must not reveal the loss before the GM announces it.
    await expect(phoneOf(c.victim.name).getByTestId('hand-card')).toHaveCount(0)
    await expect(phoneOf(c.victim.name).getByTestId('phone-news')).toHaveCount(0)
    await snap('Dawn', { GM: gm, [c.victim.name]: phoneOf(c.victim.name) })
  })

  await test.step('Day 1: the Mayor election, counted with − and +', async () => {
    const second = c.rest[1] ?? c.guardian
    for (const p of [c.mayor, second]) await gm.locator(`button[data-seat="${p.seat}"]`).click()
    await expect(dayAction).toHaveText('Start the speeches · 30 s each')
    await dayAction.click()
    await expect(gm.getByTestId('day-say')).toContainText('you have 30 seconds')
    await expect(dayAction).toContainText('Next candidate: seat')
    await dayAction.click()
    await expect(dayAction).toHaveText('Start the vote')
    await dayAction.click()
    // Only the 6 who don't run may vote: 2 hands for the Mayor, 1 for the other.
    await expect(gm.getByTestId('hands-left')).toHaveText('6 of 6')
    await gm.locator(`button[data-seat="${c.mayor.seat}"]`).click()
    await gm.getByTestId('hand-plus').click()
    await gm.getByTestId('hand-plus').click()
    await expect(gm.getByTestId('hand-count')).toHaveText('2')
    await gm.locator(`button[data-seat="${second.seat}"]`).click()
    await gm.getByTestId('hand-plus').click()
    await expect(gm.getByTestId('hands-left')).toHaveText('3 of 6')
    await expect(gm.getByTestId('day-note')).toContainText(`Seat ${c.mayor.seat} has the most votes`)
    await expect(dayAction).toHaveText(`Make seat ${c.mayor.seat} Mayor`)
    await expectInThumbZone(gm, dayAction)
    await snap('Mayor election', { GM: gm })
    await dayAction.click()
    await expect(gm.getByTestId('day-holder')).toContainText(`Seat ${c.mayor.seat} is Mayor`)
    await dayAction.click()
  })

  await test.step("The night's news, in the table's wording, on the GM's screen and every phone", async () => {
    const line = `In the night, the first card of player ${c.victim.seat} was killed.`
    await expect(gm.getByTestId('day-step')).toHaveText('News')
    await expect(gm.getByTestId('day-say')).toHaveText(`“${line}”`)
    for (const phone of phones) await expect(phone.getByTestId('phone-news')).toHaveText(line)
    await snap('Night 1 news', { GM: gm, [c.victim.name]: phoneOf(c.victim.name) })
    await expect(dayAction).toHaveText('Done · next: the speaking round')
    await dayAction.click()
  })

  await test.step('After the election: dawn lifts, the victim sees their lost card, the Mayor is marked', async () => {
    for (const phone of phones) await expect(phone.getByTestId('dawn-gate')).toBeHidden()
    // The cards are locked: the screen says a card died without naming it; holding shows which.
    await expect(phoneOf(c.victim.name).getByTestId('my-status')).toHaveAttribute('data-state', 'lost')
    await expect(phoneOf(c.victim.name).getByTestId('hand-card')).toHaveCount(0)
    const held = await peekHand(phoneOf(c.victim.name))
    expect(held.filter((x) => x.state === 'killed')).toHaveLength(1)
    await expect(phoneOf(c.mayor.name).getByTestId('mayor-badge')).toBeVisible()
    await snap('Day 1', { [c.victim.name]: phoneOf(c.victim.name), [c.mayor.name]: phoneOf(c.mayor.name) })
  })

  await test.step('Day 1: the Mayor picks who starts; the speaking round runs in the circle', async () => {
    await expect(gm.getByTestId('day-step')).toHaveText('Speaking')
    await expect(dayAction).toHaveText('Tap who starts')
    await gm.locator(`button[data-seat="${c.mayor.seat}"]`).click()
    await expect(dayAction).toHaveText('Start the round · 1:00 each')
    await gm.getByTestId('change-order').click()
    await snap('Who starts', { GM: gm })
    await dayAction.click()
    await expect(gm.getByTestId('day-holder')).toHaveText('Speaker 1 of 8')
    await expect(gm.getByTestId('day-say')).toHaveText(`“Player ${c.mayor.seat}, you have the floor.”`)
    await expect(gm.getByTestId('speak-time')).toBeVisible()
    await expectInThumbZone(gm, dayAction)
    await snap('Speaking round', { GM: gm })
    for (let i = 1; i < 8; i++) {
      await expect(gm.getByTestId('day-holder')).toHaveText(`Speaker ${i} of 8`)
      await dayAction.click()
    }
    await expect(dayAction).toHaveText('Free discussion · 2:00')
    await dayAction.click()
    await expect(dayAction).toHaveText('Done · next: the accusation')
    await dayAction.click()
  })

  await test.step('Day 1: the Mayor accuses the wolf, it stands: the Mayor’s 1½ is on the wolf, then the count', async () => {
    await expect(gm.getByTestId('day-step')).toHaveText('Accusation')
    await gm.locator(`button[data-seat="${c.wolf.seat}"]`).click()
    await expect(dayAction).toHaveText(`Accuse seat ${c.wolf.seat} · 30 s defence`)
    await dayAction.click()
    await expect(dayAction).toHaveText('Defence over')
    await dayAction.click()
    await dayAction.click() // It stands
    await expect(gm.getByTestId('day-step')).toHaveText('Vote')
    // A standing accusation is the Mayor's vote: one hand on the accused already, worth 1½,
    // and it can't be taken off. Two more hands → 3½, bar 3.
    await expect(gm.getByTestId('hands-left')).toHaveText('7 of 8')
    await expect(gm.getByTestId('hand-count')).toHaveText('1')
    await expect(gm.getByTestId('hand-minus')).toBeDisabled()
    for (let i = 0; i < 2; i++) await gm.getByTestId('hand-plus').click()
    await expect(gm.getByTestId('day-note')).toContainText(`Seat ${c.wolf.seat} is cast out · 3½ votes, bar 3`)
    await expectInThumbZone(gm, dayAction)
    await snap('Day vote', { GM: gm })
    await castOut(gm, c.wolf.seat)
    await expect(gm.getByTestId('day-holder')).toHaveText(`Seat ${c.wolf.seat} loses a card`)
    await expect(gm.getByTestId('day-say')).toHaveText(`“The village has decided. The first card of player ${c.wolf.seat} was killed.”`)
    const wolfPhone = phoneOf(c.wolf.name)
    await expect(wolfPhone.getByTestId('my-status')).toHaveAttribute('data-state', 'lost')
  })

  await test.step('Night falls into Night 2', async () => {
    await expectInThumbZone(gm, dayAction)
    await dayAction.click()
    await expect(gm.getByTestId('night-falls')).toContainText('Night II')
    await gm.getByTestId('night-falls').click()
    await expect(gm.getByTestId('night-role')).toHaveText('Guardian Angel')
    for (const phone of phones) await expect(phone.getByTestId('player-night')).toContainText('Night II')
    await snap('Night 2', { GM: gm, [c.wolf.name]: phoneOf(c.wolf.name) })
  })
})
