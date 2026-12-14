import { test, expect } from '@playwright/test'
import { NAMES, closePhones, createGame, enter, join, openPhone, readDeal,
  seatAndDeal,
  beginNight,
} from './support/table.ts'

// Bugs found while playtesting, each pinned by a test that reproduced it before the
// fix (BACKLOG "Playtest findings, 2026-10-25"). The Blood Moon dawn-win ordering
// is covered in blood-moon.spec.ts.

test.afterEach(closePhones)

test("a player screen on the GM's own login shows only that seat's two cards", async ({ browser }) => {
  const gm = await openPhone(browser)
  // A second tab of the GM's browser — same login — opened before the game exists,
  // the way a tester seats themselves.
  const gmTab = await gm.context().newPage()
  await enter(gmTab)
  const code = await createGame(gm, 6)
  await gmTab.getByTestId('home-join').click()
  await gmTab.getByTestId('join-code').fill(code)
  await gmTab.getByTestId('join-next').click()
  await gmTab.getByTestId('join-name').fill(NAMES[0])
  await gmTab.getByTestId('join-submit').click()
  for (let i = 1; i < 6; i++) await join(await openPhone(browser), code, NAMES[i], 'qr')
  await expect(gm.getByTestId('joined-count')).toHaveText('6 of 6 joined')

  await seatAndDeal(gm, 6)
  await expect(gm.getByTestId('deal-card')).toHaveCount(12)
  const mine = (await readDeal(gm)).find((p) => p.name === NAMES[0])!
  const hand = gmTab.getByTestId('hand-card')
  await expect(hand).toHaveCount(2)
  const roles = await hand.evaluateAll((els) => els.map((e) => e.getAttribute('data-role')).sort())
  expect(roles).toEqual(mine.cards.map((c) => c.role).sort())
})

test('rejoining a running game under another name says who you already are', async ({ browser }) => {
  const gm = await openPhone(browser)
  const code = await createGame(gm, 6)
  const phones = []
  for (let i = 0; i < 6; i++) {
    const p = await openPhone(browser)
    await join(p, code, NAMES[i], 'code')
    phones.push(p)
  }
  await expect(gm.getByTestId('joined-count')).toHaveText('6 of 6 joined')
  await seatAndDeal(gm, 6)
  await beginNight(gm)
  const anna = phones[0]
  await expect(anna.getByTestId('player-night')).toBeVisible()

  await anna.getByRole('button', { name: 'Menu' }).click()
  await anna.getByText('Back to Your games').click()
  await anna.getByTestId('home-join').click()
  await anna.getByTestId('join-code').fill(code)
  await anna.getByTestId('join-next').click()
  await anna.getByTestId('join-name').fill('Zed')
  await anna.getByTestId('join-submit').click()
  await expect(anna.getByTestId('rejoin-notice')).toContainText(`already in this game as ${NAMES[0]}`)
  await anna.getByTestId('rejoin-continue').click()
  await expect(anna.getByTestId('player-night')).toBeVisible()
})

test("the browser's back button doesn't drop the GM out of the game", async ({ browser }) => {
  const gm = await openPhone(browser)
  await createGame(gm, 8)
  await expect(gm.getByTestId('room-code')).toBeVisible()
  await gm.goBack()
  await expect(gm.getByTestId('room-code')).toBeVisible()
  await gm.goBack()
  await expect(gm.getByTestId('room-code')).toBeVisible()
})
