import { test, expect, type Page } from '@playwright/test'
import { presetFor, scenariosFor } from '../src/lib/presets.ts'
import {
  chooseRule,
  rulesTopicWith,
  closePhones,
  createGame,
  isWolf,
  nightToDawn,
  nightUntil,
  openPhone,
  playTable,
  dayToVote,
  countVotes,
  castOut,
  nightFalls,
  quietDayOne,
  snap,
  type DealtPlayer,
} from './support/table.ts'

// The Gravewatch theme (DECISIONS D24) through the real app: the Gargoyle's check
// with both private reveals, when it joins the pack, and the Gravekeeper.

test.afterEach(closePhones)

// "guardian_angel" -> "Guardian Angel": how a role key reads on screen.
const roleName = (key: string) =>
  key
    .split('_')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ')
const activeRole = (p: DealtPlayer) => p.cards.find((c) => c.active)!.role
const gargoyleOf = (deal: DealtPlayer[]) => deal.find((p) => p.cards.some((c) => c.role === 'gargoyle'))

test('Gravewatch is offered at every size: one Werewolf → Gargoyle, plus a Gravekeeper', () => {
  for (const size of [6, 7, 8, 9, 10]) {
    expect(scenariosFor(size).some((s) => s.key === 'gravewatch'), `size ${size}`).toBe(true)
    const std = presetFor(size)
    const gw = presetFor(size, 'gravewatch')
    expect(gw.gargoyle).toBe(true)
    expect(gw.plainWolves).toBe(std.plainWolves - 1)
    expect(gw.specials).toEqual([...std.specials, 'gravekeeper'])
  }
})

test('the Gargoyle checks a player: shown full-screen on the GM phone, and sent to its own phone only', async ({
  browser,
}) => {
  test.setTimeout(240_000)
  const { gm, phones, phoneOf, cast: c } = await playTable(
    browser,
    8,
    'gravewatch',
    (deal) => {
      const gargoyle = gargoyleOf(deal)
      const target = deal.find((p) => p !== gargoyle)
      return gargoyle && target ? { gargoyle, target } : null
    },
    (c) => [[c.gargoyle, 'gargoyle']],
  )
  const expected = roleName(activeRole(c.target))

  await test.step('the GM taps a player and sees their exact role', async () => {
    await nightUntil(gm, 'Gargoyle')
    await expect(gm.getByTestId('night-action')).toHaveText('Next')
    await gm.locator(`button[data-seat="${c.target.seat}"]`).click()
    await expect(gm.getByTestId('reveal-text')).toHaveText(expected)
    await expect(gm.getByTestId('night-action')).toHaveText('Next')
  })

  await test.step('"Show on my screen": only the role, nothing else of the console', async () => {
    await gm.getByTestId('reveal-show').click()
    await expect(gm.getByTestId('reveal-screen')).toContainText(expected)
    await expect(gm.getByTestId('night-role')).toHaveCount(0)
    await expect(gm.locator('button[data-seat]')).toHaveCount(0)
    await snap('Gargoyle — GM screen', { GM: gm })
    await gm.getByTestId('reveal-screen').click()
    await expect(gm.getByTestId('night-role')).toHaveText('Gargoyle')
  })

  await test.step('"Send to their phone": the Gargoyle sees it for a few seconds; no one else does', async () => {
    await gm.getByTestId('reveal-send').click()
    await expect(gm.getByTestId('reveal-send')).toHaveText(`Sent to ${c.gargoyle.name}’s phone`)
    const gargoylePhone = phoneOf(c.gargoyle.name)
    await expect(gargoylePhone.getByTestId('phone-reveal')).toContainText(
      `Player ${c.target.seat} — ${expected}`,
    )
    await snap('Gargoyle — own phone', { [c.gargoyle.name]: gargoylePhone })
    for (const p of phones.filter((x) => x !== gargoylePhone)) {
      await expect(p.getByTestId('phone-reveal')).toHaveCount(0)
    }
    await expect(gargoylePhone.getByTestId('phone-reveal')).toBeHidden({ timeout: 8_000 })
  })
})

for (const joins of ['no_active_wolves', 'all_wolf_cards_dead'] as const) {
  test(`the Gargoyle joins the kill — setting "${joins}", the only other wolf card in reserve`, async ({
    browser,
  }) => {
    test.setTimeout(240_000)
    const { gm } = await playTable(
      browser,
      8,
      'gravewatch',
      (deal) => {
        const gargoyle = gargoyleOf(deal)
        // The one plain Werewolf, on a player who can put it in reserve.
        const wolf = deal.find((p) => p.cards.some((x) => x.role === 'werewolf'))
        const cover = wolf?.cards.find((x) => !isWolf(x.role))
        return gargoyle && wolf && cover ? { gargoyle, wolf, cover: { ...wolf, coverRole: cover.role } } : null
      },
      (c) => [
        [c.gargoyle, 'gargoyle'],
        [c.wolf, c.cover.coverRole],
      ],
      async (gm: Page) => {
        // Down to one plain Werewolf, and pick the setting under test.
        await gm.getByTestId('wolf-minus').click()
        await gm.getByTestId('setup-next').click() // special roles
        await gm.getByTestId('setup-next').click() // house rules
        await chooseRule(
          gm,
          'gargoyle_joins_pack',
          joins === 'no_active_wolves' ? 'Once no other wolf card is on top' : 'Once every other wolf card is dead',
        )
      },
    )
    await nightUntil(gm, 'Wolves')
    if (joins === 'no_active_wolves') {
      // No other player has an active wolf card → the Gargoyle makes the kill.
      await expect(gm.getByTestId('night-action')).toHaveText('Attack no one')
      await expect(gm.getByTestId('night-relay')).toContainText('The Gargoyle wakes with the pack')
    } else {
      // A wolf card still lives in reserve → the Gargoyle stays out; no one can kill.
      await expect(gm.getByTestId('step-status')).toHaveText('not active')
      await expect(gm.getByTestId('night-action')).toHaveText('Next')
    }
  })
}

test('the Gravekeeper: called on night 1, then learns night 2 that the voted-out card was a Werewolf', async ({
  browser,
}) => {
  test.setTimeout(240_000)
  const { gm, phoneOf, cast: c } = await playTable(
    browser,
    8,
    'gravewatch',
    (deal) => {
      const keeper = deal.find((p) => p.cards.some((x) => x.role === 'gravekeeper'))
      const wolf = deal.find((p) => p.cards.some((x) => x.role === 'werewolf'))
      const [v1, v2, v3] = deal.filter((p) => p !== wolf)
      return keeper && wolf && keeper !== wolf ? { keeper, wolf, v1, v2, v3 } : null
    },
    (c) => [
      [c.keeper, 'gravekeeper'],
      [c.wolf, 'werewolf'],
    ],
  )

  await test.step('night 1: called, but learns only from night 2', async () => {
    await nightUntil(gm, 'Gravekeeper')
    await expect(gm.getByTestId('step-status')).toContainText('learns from night 2')
    await expect(gm.getByTestId('reveal-card')).toHaveCount(0)
    await nightToDawn(gm)
  })

  await test.step('day 1: the wolf is voted out', async () => {
    await quietDayOne(gm)
    await dayToVote(gm)
    await countVotes(gm, c.wolf.seat, 3)
    await castOut(gm, c.wolf.seat)
    await nightFalls(gm)
  })

  await test.step('night 2: the Gravekeeper learns "Werewolf", and can get it on its phone', async () => {
    await nightUntil(gm, 'Gravekeeper')
    await expect(gm.getByTestId('night-holders')).toContainText(`Seat ${c.keeper.seat} · ${c.keeper.name}`)
    await expect(gm.getByTestId('reveal-text')).toHaveText('a Werewolf')
    await expect(gm.getByTestId('reveal-show')).toHaveCount(0) // the hand signal does that job
    await snap('Gravekeeper', { GM: gm })
    await gm.getByTestId('reveal-send').click()
    await expect(phoneOf(c.keeper.name).getByTestId('phone-reveal')).toContainText("Yesterday's vote: a Werewolf card")
  })
})

test('role rules appear in setup only for roles in the deck', async ({ browser }) => {
  const gm = await openPhone(browser)
  // Standard: no Gargoyle, no Demon Hunter
  await createGame(gm, 8, 'standard', async (gm) => {
    await gm.getByTestId('setup-next').click() // special roles
    await gm.getByTestId('setup-next').click() // house rules
    // The summary first; going through: the night has no Gargoyle rule, the deal no Demon Hunter.
    await expect(gm.getByTestId('rules-summary')).toBeVisible()
    await rulesTopicWith(gm, 'no_first_night_kill')
    await expect(gm.getByTestId('rule-gargoyle_joins_pack')).toHaveCount(0)
    await rulesTopicWith(gm, 'forbid_seer_wolf')
    await expect(gm.getByTestId('rule-forbid_dh_wolf')).toHaveCount(0)
    // Then how each side wins, and last how the powers work, with nothing to choose.
    await gm.getByTestId('setup-next').click()
    await expect(gm.getByRole('heading', { name: 'How each side wins' })).toBeVisible()
    await gm.getByTestId('setup-next').click()
    await expect(gm.getByRole('heading', { name: 'How the powers work' })).toBeVisible()
    await expect(gm.getByTestId('setup-next')).toHaveText('Use these rules')
    // Back steps through the topics, then to the summary.
    for (let i = 0; i < 5; i++) await gm.getByRole('button', { name: /^Back to / }).click()
    await expect(gm.getByTestId('rules-summary')).toBeVisible()

    // Put the Gargoyle in the deck → its rule appears in the house rules.
    await gm.getByRole('button', { name: 'Back to the special roles' }).click()
    await gm.getByRole('button', { name: 'Back to the wolves' }).click()
    await gm.getByTestId('card-gargoyle').click()
    await gm.getByTestId('setup-next').click()
    await gm.getByTestId('setup-next').click()
    await rulesTopicWith(gm, 'gargoyle_joins_pack')
  })
})
