import { test, expect } from '@playwright/test'
import { NAMES, closePhones, createGame, join, openPhone, playTable } from './support/table.ts'

// Your games on the start screen (DECISIONS D40): the app lists the games you're in
// instead of jumping into one; a row's ⋯ lets a player quit and the GM end a game.

test.afterEach(closePhones)

test('Your games: a player leaves a lobby from the list, the GM ends a game from it', async ({ browser }) => {
  const gm = await openPhone(browser)
  const code = await createGame(gm, 6)
  const anna = await openPhone(browser)
  await join(anna, code, NAMES[0], 'code')
  await expect(gm.getByTestId('joined-count')).toHaveText('1 of 6 joined')

  await test.step('reopening the app lists the game instead of jumping into it', async () => {
    await anna.goto('/')
    const row = anna.locator(`[data-testid="my-game"][data-code="${code}"]`)
    await expect(row).toContainText('Lobby · 1 of 6 joined')
    await expect(row).toContainText(`Room ${code}`)
    await expect(anna.getByTestId('lobby-waiting')).toHaveCount(0)
  })

  await test.step('the player leaves from the row’s ⋯; the GM sees the seat free up', async () => {
    await anna.locator(`[data-testid="my-game"][data-code="${code}"]`).getByTestId('my-game-more').click()
    await anna.getByTestId('my-game-quit').click()
    await expect(anna.getByRole('heading', { name: 'Quit this game?' })).toBeVisible()
    await anna.getByTestId('quit-confirm').click()
    await expect(anna.locator(`[data-testid="my-game"][data-code="${code}"]`)).toHaveCount(0)
    await expect(gm.getByTestId('joined-count')).toHaveText('0 of 6 joined')
  })

  await test.step('the GM’s list marks the game theirs; ending it moves it to Finished', async () => {
    await gm.goto('/')
    const row = gm.locator(`[data-testid="my-game"][data-code="${code}"]`)
    await expect(row).toContainText('You run it')
    await row.getByTestId('my-game-more').click()
    const end = gm.getByTestId('my-game-end')
    await end.click()
    await expect(end).toHaveText('Tap again: end it for everyone')
    await end.click()
    await expect(row).toHaveCount(0)
    await expect(gm.getByTestId('my-game-done').first()).toBeVisible()
  })
})

test('a player quits a running game from the menu (D41)', async ({ browser }) => {
  const { phoneOf, cast: c } = await playTable(browser, 6, 'standard', (deal) => ({ quitter: deal[0] }), () => [])
  const me = phoneOf(c.quitter.name)
  const code = await me.evaluate(() => '')

  // The menu names both ways out the same way as everywhere else.
  await me.getByRole('button', { name: 'Menu' }).click()
  await expect(me.getByRole('button', { name: /^Back to Your games/ })).toBeVisible()
  await me.getByRole('button', { name: /^Quit this game/ }).click()
  await expect(me.getByRole('heading', { name: 'Quit this game?' })).toBeVisible()
  await expect(me.getByText('You’re out for good and can’t rejoin.')).toBeVisible()
  await me.getByTestId('quit-confirm').click()

  // Out of the game, back on the start screen, and the game isn't in the list.
  await expect(me.getByTestId('home-join')).toBeVisible()
  await expect(me.getByTestId('my-game')).toHaveCount(0)
})
