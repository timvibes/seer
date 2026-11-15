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
  recordVotes,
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
    await expect(gm.getByTestId('night-holders')).toContainText('hunts from night 2')
    await expect(gm.locator('button[data-seat]:enabled')).toHaveCount(0)
    await expect(action).toContainText('Continue')
    await action.click()
    await expect(action).toHaveText('Day breaks')
    await action.click()
  })

  await test.step('day 1 passes: no Mayor, no vote', async () => {
    await gm.getByTestId('phase-transition').click()
    await gm.getByTestId('mayor-none').click()
    await gm.getByTestId('night-results').click()
    await gm.getByTestId('skip-speaking').click()
    await gm.getByTestId('end-day').click()
    await gm.getByTestId('night-falls').click()
  })

  await test.step('night 2: the Demon Hunter hunts the wolf, and the wolf loses a card at dawn', async () => {
    await nightUntil(gm, 'Demon Hunter')
    await expect(action).toHaveText('Hunt no one')
    await gm.locator(`button[data-seat="${c.wolf.seat}"]`).click()
    await expect(action).toHaveText(`Hunt seat ${c.wolf.seat}`)
    await snap('Night 2 — Demon Hunter', { GM: gm })
    await action.click()
    await expect(gm.getByTestId('dawn-list').locator('li')).toHaveCount(1)
    await expect(gm.getByTestId('dawn-list')).toContainText(c.wolf.name)
    await action.click()
    await expect(gm.getByTestId('phase-transition')).toContainText(`${c.wolf.name} lost a card.`)
  })
})

// Day 1 with nothing happening: no Mayor, no speaking round.
async function quietDayStart(gm: Page) {
  await gm.getByTestId('phase-transition').click()
  await gm.getByTestId('mayor-none').click()
  await gm.getByTestId('night-results').click()
  await gm.getByTestId('skip-speaking').click()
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
  await action.click() // the Demon Hunter's night-1 theatre call
  await action.click() // resolve → Day 1
  await quietDayStart(gm)

  await test.step('the GM records the Apostle sacrifice; the day ends', async () => {
    await gm.getByTestId('day-actions').click()
    await gm.getByTestId('sacrifice-select').selectOption({ label: c.apostle.name })
    gm.once('dialog', (d) => d.accept())
    await gm.getByTestId('sacrifice-confirm').click()
  })

  await test.step('night falls: the GM is told to announce the blood moon', async () => {
    await expect(gm.getByTestId('night-falls')).toContainText('Night II')
    await expect(gm.getByTestId('blood-moon-rises')).toHaveText('The blood moon rises.')
    await snap('Blood moon rises', { GM: gm })
    await gm.getByTestId('night-falls').click()
  })

  await test.step('every Village step is sealed: called, but only the blocked signal', async () => {
    await expect(gm.getByTestId('night-role')).toHaveText('Guardian Angel')
    await expect(gm.getByTestId('night-holders')).toContainText('Sealed by the Blood Moon')
    await expect(gm.locator('button[data-seat]:enabled')).toHaveCount(0)
    await expect(action).toContainText('Continue')
    await snap('Sealed Guardian', { GM: gm })
    await nightUntil(gm, 'Witch')
    await expect(gm.getByTestId('witch-save')).toBeHidden()
    await expect(gm.getByTestId('night-holders')).toContainText('Sealed by the Blood Moon')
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
  await action.click()
  await action.click() // resolve → Day 1
  await quietDayStart(gm)

  await test.step('the village votes out the last wolf — and nothing happens', async () => {
    await gm.getByTestId('run-vote').click()
    await recordVotes(gm, c.apostle.seat, [c.v1, c.v2, c.v3].map((p) => p.seat))
    await gm.getByTestId('vote-apply').click()
    await expect(gm.getByTestId('curse-banner')).toContainText(`Player ${c.apostle.seat} survives until dawn`)
    // The cursed player's card is still alive on their phone.
    const hand = phoneOf(c.apostle.name).getByTestId('hand-card')
    await expect(hand.and(phoneOf(c.apostle.name).locator('[data-state="killed"]'))).toHaveCount(0)
    await snap('Curse', { GM: gm })
  })

  await test.step('night 2: the cursed wolf makes its final kill, then dies at dawn', async () => {
    await gm.getByTestId('advance-phase').click()
    await gm.getByTestId('night-falls').click()
    await nightUntil(gm, 'Wolves')
    await expect(gm.getByTestId('night-relay')).toContainText('cursed last wolf')
    await gm.locator(`button[data-seat="${c.victim.seat}"]`).click()
    await action.click()
    await nightUntil(gm, 'Demon Hunter')
    await action.click()
    await expect(gm.getByTestId('dawn-list').locator('li')).toHaveCount(2)
    await expect(gm.getByTestId('dawn-list')).toContainText(c.victim.name)
    await expect(gm.getByTestId('dawn-list')).toContainText(c.apostle.name)
    await action.click()
    await expect(gm.getByTestId('phase-transition')).toContainText(`${c.victim.name} lost a card.`)
    await expect(gm.getByTestId('phase-transition')).toContainText(c.apostle.name)
  })

  await test.step('dawn: every wolf card is gone — the Village wins, shown before anything else', async () => {
    await gm.getByTestId('phase-transition').click()
    // The win comes first — not after clicking through the speaking round
    // (playtest finding, 2026-10-25).
    await expect(gm.getByText(/Village wins/)).toBeVisible()
  })
})
