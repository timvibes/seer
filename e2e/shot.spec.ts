import { test, expect } from '@playwright/test'
import { playTable, nightUntil, nightToDawn, quietDayOne } from './support/table.ts'

// The dying shot in the kit's look (stage 5b, D34): the wolves kill the Hunter's top
// card at night; after the news the shot interrupts the day, names only the seat
// (never "Hunter"), the GM taps the target and confirms with two red taps, and the
// day picks up where it was.
test('a dying shot interrupts the day, then the day picks up again', async ({ browser }) => {
  test.setTimeout(240_000)
  const { gm, phoneOf, cast: c } = await playTable(
    browser,
    8,
    'standard',
    (deal) => {
      const hunter = deal.find((p) => p.cards.some((x) => x.role === 'hunter'))
      const wolf = deal.find((p) => p !== hunter && p.cards.some((x) => x.role === 'werewolf'))
      const target = deal.find((p) => p !== hunter && p !== wolf)
      return hunter && wolf && target ? { hunter, wolf, target } : null
    },
    (c) => [
      [c.hunter, 'hunter'],
      [c.wolf, 'werewolf'],
    ],
  )

  await nightUntil(gm, 'Wolves')
  await gm.locator(`button[data-seat="${c.hunter.seat}"]`).click()
  await gm.getByTestId('night-action').click()
  await nightToDawn(gm)
  await quietDayOne(gm)

  await test.step('the shot names only the seat; the GM taps the target and confirms twice', async () => {
    await expect(gm.getByTestId('shot-holder')).toHaveText(`Seat ${c.hunter.seat} lost a card · they may shoot`)
    await expect(gm.getByTestId('shot-holder')).not.toContainText('Hunter')
    await expect(gm.getByTestId('shot-decline')).toHaveText('No shot')
    await gm.locator(`button[data-seat="${c.target.seat}"]`).click()
    const shoot = gm.getByTestId('shot-action')
    await expect(shoot).toHaveText(`Shoot seat ${c.target.seat}`)
    await shoot.click()
    await expect(shoot).toHaveText(`Tap again: seat ${c.target.seat} loses a card`)
    await shoot.click()
    await expect(phoneOf(c.target.name).getByTestId('my-status')).toHaveAttribute('data-state', 'lost')
  })

  await test.step('the day picks up where it was', async () => {
    await expect(gm.getByTestId('day-action')).toHaveText('Tap who starts')
  })

  await test.step('Rewind opens from the menu in the kit’s look, and Back to now returns', async () => {
    await gm.getByRole('button', { name: 'Menu' }).click()
    await gm.getByRole('button', { name: /^Rewind/ }).click()
    await expect(gm.getByTestId('rewind-holder')).toContainText('this is now')
    await gm.getByTestId('rewind-close').click()
    await expect(gm.getByTestId('day-action')).toHaveText('Tap who starts')
  })
})
