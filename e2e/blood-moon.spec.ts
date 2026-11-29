import { test, expect, type Page } from '@playwright/test'
import { presetFor, scenariosFor } from '../src/lib/presets.ts'
import {
  NAMES,
  closePhones,
  createGame,
  isWolf,
  join,
  nightUntil,
  openPhone,
  playTable,
  readDeal,
  dayToVote,
  countVotes,
  castOut,
  nightFalls,
  quietDayOne,
  snap,
  type DealtPlayer,
  seatAndDeal,
} from './support/table.ts'

test.afterEach(closePhones)

// An active Demon Hunter, and a wolf (exactly one wolf card) for it to hunt.
const hunterCast = (deal: DealtPlayer[]) => {
  const hunter = deal.find((p) => p.cards.some((c) => c.role === 'demon_hunter'))
  const wolf = deal.find((p) => p !== hunter && p.cards.filter((c) => isWolf(c.role)).length === 1)
  return hunter && wolf ? { hunter, wolf } : null
}
const wolfRoleOf = (p: DealtPlayer) => p.cards.find((c) => isWolf(c.role))!.role

// The Blood Moon theme (DECISIONS D23) through the real app. Rules details live in
// rules.spec.ts; this checks what the GM and players see.

test('Blood Moon is offered at 7–10 players and swaps Priest → Demon Hunter, a Werewolf → Apostle', () => {
  for (const size of [6, 7, 8, 9, 10]) {
    expect(scenariosFor(size).some((s) => s.key === 'blood_moon'), `size ${size}`).toBe(size >= 7)
  }
  for (const size of [7, 8, 9, 10]) {
    const std = presetFor(size)
    const bm = presetFor(size, 'blood_moon')
    expect(bm.apostle).toBe(true)
    expect(bm.plainWolves).toBe(std.plainWolves - 1)
    expect(bm.specials).toContain('demon_hunter')
    expect(bm.specials).not.toContain('priest')
    expect(bm.specials).toHaveLength(std.specials.length)
  }
})

test('a GM sets up a Blood Moon game for 8 and the right cards are dealt', async ({ browser }) => {
  const gm = await openPhone(browser)
  const phones: Page[] = []
  for (let i = 0; i < 8; i++) phones.push(await openPhone(browser))

  const code = await createGame(gm, 8, 'blood_moon')
  for (let i = 0; i < 8; i++) await join(phones[i], code, NAMES[i], 'qr')
  await expect(gm.getByTestId('joined-count')).toHaveText('8 of 8 joined')
  await seatAndDeal(gm, 8)
  await expect(gm.getByTestId('deal-card')).toHaveCount(16)

  const roles = (await readDeal(gm)).flatMap((p) => p.cards.map((c) => c.role)).sort()
  expect(roles).toEqual(
    [
      'blood_moon_apostle',
      'demon_hunter',
      'guardian_angel',
      'hunter',
      'seer',
      'village_recluse',
      'werewolf',
      'werewolf',
      'witch',
      ...Array(7).fill('villager'),
    ].sort(),
  )
})

test('Demon Hunter: a theatre call on night 1, then hunts a wolf on night 2', async ({ browser }) => {
  test.setTimeout(240_000)
  const { gm, cast: c } = await playTable(browser, 8, 'blood_moon', hunterCast, (c) => [
    [c.hunter, 'demon_hunter'],
    [c.wolf, wolfRoleOf(c.wolf)],
  ])
  const action = gm.getByTestId('night-action')

  await test.step('night 1: the Demon Hunter is called, but can only hunt from night 2', async () => {
    await nightUntil(gm, 'Demon Hunter')
    await expect(gm.getByTestId('night-script')).toContainText('hunt')
    await expect(gm.getByTestId('step-status')).toHaveText('hunts from night 2')
    await expect(gm.locator('button[data-seat]:enabled')).toHaveCount(0)
    await expect(action).toHaveText('Continue · day breaks')
    await action.click()
  })

  await test.step('day 1 passes: no Mayor, no vote', async () => {
    await quietDayOne(gm)
    await dayToVote(gm)
    await gm.getByTestId('day-action').click() // No one is cast out
    await nightFalls(gm)
  })

  await test.step('night 2: the Demon Hunter hunts the wolf, and the wolf loses a card at dawn', async () => {
    await nightUntil(gm, 'Demon Hunter')
    await expect(action).toHaveText('Hunt no one · day breaks')
    await gm.locator(`button[data-seat="${c.wolf.seat}"]`).click()
    await expect(action).toHaveText(`Hunt seat ${c.wolf.seat} · day breaks`)
    await snap('Night 2 — Demon Hunter', { GM: gm })
    await action.click()
    await gm.getByTestId('day-breaks').click()
    await expect(gm.getByTestId('day-say')).toHaveText(`“In the night, the first card of player ${c.wolf.seat} was killed.”`)
  })
})

// Day 1 with nothing happening: no Mayor, straight through to the vote.
async function quietDayStart(gm: Page) {
  await quietDayOne(gm)
  await dayToVote(gm)
}

test('the seal: the Apostle sacrifices, the blood moon rises, and Village powers are blocked', async ({
  browser,
}) => {
  test.setTimeout(240_000)
  const { gm, cast: c } = await playTable(
    browser,
    8,
    'blood_moon',
    (deal) => {
      const apostle = deal.find((p) => p.cards.some((x) => x.role === 'blood_moon_apostle'))
      const guardian = deal.find((p) => p !== apostle && p.cards.some((x) => x.role === 'guardian_angel'))
      return apostle && guardian ? { apostle, guardian } : null
    },
    (c) => [
      [c.apostle, 'blood_moon_apostle'],
      [c.guardian, 'guardian_angel'],
    ],
  )
  const action = gm.getByTestId('night-action')

  await nightUntil(gm, 'Demon Hunter')
  await action.click() // the Demon Hunter's night-1 theatre call ends the night → Day 1

  await test.step('the GM records the Apostle sacrifice from the day powers button; the day ends', async () => {
    await gm.getByTestId('day-breaks').click()
    // Mid-election: a power can be used on any day screen (Tim, 2026-11-15).
    await expect(gm.getByTestId('day-powers')).toHaveText('Wolf sacrifice')
    await gm.getByTestId('day-powers').click()
    await gm.getByRole('button', { name: new RegExp(`^Seat ${c.apostle.seat} · ${c.apostle.name}`) }).click()
    const confirm = gm.getByTestId('sacrifice-confirm')
    await expect(confirm).toHaveText(`Sacrifice seat ${c.apostle.seat}`)
    await confirm.click() // the first tap arms it
    await expect(confirm).toHaveText(`Tap again: seat ${c.apostle.seat} loses a card`)
    await snap('Day powers — sacrifice', { GM: gm })
    await confirm.click()
  })

  await test.step('night falls: the GM is told to announce the blood moon', async () => {
    await expect(gm.getByTestId('night-falls')).toContainText('Night II')
    await expect(gm.getByTestId('blood-moon-rises')).toHaveText('The blood moon rises.')
    await snap('Blood moon rises', { GM: gm })
    await gm.getByTestId('night-falls').click()
  })

  await test.step('every Village step is sealed: called, but only the blocked signal', async () => {
    await expect(gm.getByTestId('night-role')).toHaveText('Guardian Angel')
    await expect(gm.getByTestId('step-status')).toContainText('sealed by the Blood Moon')
    await expect(gm.locator('button[data-seat]:enabled')).toHaveCount(0)
    await expect(action).toContainText('Continue')
    await snap('Sealed Guardian', { GM: gm })
    await nightUntil(gm, 'Witch')
    await expect(gm.getByTestId('witch-save')).toBeHidden()
    await expect(gm.getByTestId('step-status')).toContainText('sealed by the Blood Moon')
  })
})

test('the last-wolf curse: voted out, nothing happens, one last kill, dies at dawn', async ({ browser }) => {
  test.setTimeout(240_000)
  const { gm, phoneOf, cast: c } = await playTable(
    browser,
    8,
    'blood_moon',
    (deal) => {
      const apostle = deal.find((p) => p.cards.some((x) => x.role === 'blood_moon_apostle'))
      const others = deal.filter((p) => p !== apostle)
      return apostle ? { apostle, victim: others[0], v1: others[1], v2: others[2], v3: others[3] } : null
    },
    (c) => [[c.apostle, 'blood_moon_apostle']],
    // Customise the deck: no plain Werewolves, so the Apostle is the only wolf.
    async (gm) => {
      await gm.getByTestId('wolf-minus').click()
      await gm.getByTestId('wolf-minus').click()
    },
  )
  const action = gm.getByTestId('night-action')

  await nightUntil(gm, 'Demon Hunter')
  await action.click() // ends the night → Day 1
  await quietDayStart(gm)

  await test.step('the village votes out the last wolf — and nothing happens', async () => {
    await countVotes(gm, c.apostle.seat, 3)
    await castOut(gm, c.apostle.seat)
    await expect(gm.getByTestId('day-holder')).toContainText(`The Blood Moon curse · seat ${c.apostle.seat} holds until dawn`)
    await expect(gm.getByTestId('day-say')).toHaveText('“The village has decided. Nothing happens.”')
    // The cursed player's card is still alive on their phone.
    await expect(phoneOf(c.apostle.name).getByTestId('my-status')).toHaveAttribute('data-state', 'in')
    await snap('Curse', { GM: gm })
  })

  await test.step('night 2: the cursed wolf makes its final kill, then dies at dawn', async () => {
    await nightFalls(gm)
    await nightUntil(gm, 'Wolves')
    await expect(gm.getByTestId('night-relay')).toContainText('cursed last wolf')
    await gm.locator(`button[data-seat="${c.victim.seat}"]`).click()
    await action.click()
    await nightUntil(gm, 'Demon Hunter')
    await action.click() // ends the night
    await gm.getByTestId('day-breaks').click()
    await expect(gm.getByTestId('day-say')).toContainText(`card of player ${c.victim.seat} was killed`)
    await expect(gm.getByTestId('day-say')).toContainText(`card of player ${c.apostle.seat} was killed`)
    await expect(gm.getByTestId('day-say')).not.toContainText(c.victim.name)
  })

  await test.step('dawn: every wolf card is gone — the village wins, right on the news', async () => {
    // The win comes first, not after clicking through the speaking round (playtest,
    // 2026-10-25); since stage 5a it leads the news and the main button ends the game.
    await expect(gm.getByTestId('win-banner')).toContainText('The village wins')
    await expect(gm.getByTestId('win-banner')).toContainText('Every wolf card is dead')
    const end = gm.getByTestId('end-game')
    await expect(end).toHaveText('End the game')
    await end.click()
    await expect(end).toHaveText('Tap again: end it for everyone')
    await snap('Win on the news', { GM: gm })
    await end.click()
  })

  await test.step('the end: the winner and every card, on the GM and every phone', async () => {
    for (const page of [gm, phoneOf(c.victim.name)]) {
      await expect(page.getByTestId('end-result')).toContainText('The village wins')
      await expect(page.getByTestId('end-result')).toContainText('Every wolf card is dead')
      await expect(page.getByTestId('end-player')).toHaveCount(8)
    }
    // The Apostle's card died at dawn: struck through for everyone to see.
    const apostleRow = gm.getByTestId('end-player').filter({ hasText: c.apostle.name })
    await expect(apostleRow.locator('[data-testid="end-card"][data-killed="true"]')).toHaveCount(1)
    await expect(gm.getByTestId('end-new')).toBeVisible()
    await expect(phoneOf(c.victim.name).getByTestId('end-new')).toHaveCount(0)
    await snap('The end', { GM: gm, Player: phoneOf(c.victim.name) })
  })
})
