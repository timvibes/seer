import { test, expect } from '@playwright/test'
import { createGame } from './support/table.ts'

// The test players page (DECISIONS D32): ?testers=ROOMCODE shows player phones side by
// side in one tab. Each pane must be its own player: two panes → two joined, and a
// reloaded pane comes back as the same player, not a third.
test('test players in one tab: each pane joins as its own player', async ({ browser }) => {
  const gm = await (await browser.newContext()).newPage()
  const code = await createGame(gm, 6)

  const tab = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, isMobile: false })).newPage()
  await tab.goto(`/?testers=${code}&n=2`)
  await expect(tab.getByTestId('tester-phone')).toHaveCount(2)
  for (const name of ['A', 'B']) {
    await expect(tab.frameLocator(`iframe[title="Player ${name}"]`).getByTestId('lobby-waiting')).toBeVisible()
  }
  await expect(gm.getByTestId('joined-count')).toHaveText('2 of 6 joined')

  await tab.getByRole('button', { name: 'Reload' }).first().click()
  await expect(tab.frameLocator('iframe[title="Player A"]').getByTestId('lobby-waiting')).toBeVisible()
  await expect(gm.getByTestId('joined-count')).toHaveText('2 of 6 joined')
})
