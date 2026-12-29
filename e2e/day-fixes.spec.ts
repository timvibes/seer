import { test, expect } from '@playwright/test'
import { closePhones, isWolf, nightToDawn, nightUntil, playTable } from './support/table.ts'

// Three findings from Tim's table on 28 Dec (DECISIONS D43):
// - In the Mayor tie-break, a candidate who dropped out after round 1 votes again.
// - "Players and cards" keeps the 1st and 2nd card in place; a dead one is struck through.
// - Timers count by the clock, so time away from the app counts, and they survive
//   closing and reopening the app.

test.afterEach(closePhones)

test('the Mayor tie-break, the hand table, and timers that keep time', async ({ browser }) => {
  const { gm, deal, cast: c } = await playTable(
    browser,
    6,
    'standard',
    (d) => {
      // A wolf card on top, so the wolves really wake; a villager to attack.
      const wolf = d.find((p) => p.cards.some((k) => isWolf(k.role)))
      const victim = d.find((p) => p.cards.every((k) => !isWolf(k.role)))
      return wolf && victim ? { wolf, victim } : null
    },
    (c) => [[c.wolf, c.wolf.cards.find((k) => isWolf(k.role))!.role]],
  )
  const act = gm.getByTestId('day-action')
  const seat = (s: number) => gm.locator(`button[data-seat="${s}"]`)

  await test.step('Night 1: the wolves kill the first card of a villager', async () => {
    await nightUntil(gm, 'Wolves')
    await seat(c.victim.seat).click()
    await gm.getByTestId('night-action').click()
    await nightToDawn(gm)
    await gm.getByTestId('day-breaks').click()
  })

  await test.step('Players and cards: the dead 1st card stays first, struck through', async () => {
    await gm.getByRole('button', { name: 'Menu' }).click()
    await gm.getByRole('button', { name: /^Players and cards/ }).click()
    const row = gm.locator('tr', { hasText: c.victim.name })
    await expect(row.getByTestId('hand-slot')).toHaveCount(2)
    await expect(row.getByTestId('hand-slot').nth(0)).toHaveAttribute('data-state', 'dead')
    await expect(row.getByTestId('hand-slot').nth(1)).toHaveAttribute('data-state', 'top')
    await gm.keyboard.press('Escape')
    await expect(gm.getByRole('dialog')).toHaveCount(0)
  })

  // Three run for Mayor: a, b and x. Round 1: a 1, b 1, x 0 → a and b tie.
  const others = deal.map((p) => p.seat).filter((s) => s !== c.victim.seat)
  const [a, b, x] = others

  await test.step('Timers keep time away from the app, and across reopening it', async () => {
    for (const s of [a, b, x]) await seat(s).click()
    await expect(act).toHaveText('Start the speeches · 30 s each')
    await act.click()
    const timer = gm.getByRole('timer')
    await expect(timer).toHaveText(/^0:(2\d|30)$/)
    // Reopen the app mid-speech: the timer carries on, it doesn't start again.
    await gm.waitForTimeout(3500)
    await gm.reload()
    await gm.getByTestId('my-game').first().click()
    await expect(timer).toHaveText(/^0:(1\d|2[0-7])$/)
    // 40 s away from the app (the clock jumps without the per-second ticks): past zero.
    await gm.clock.install()
    await gm.clock.fastForward(40_000)
    await expect(timer).toHaveText(/^\+0:\d\d$/)
  })

  await test.step('Round 1: only non-candidates vote; a and b tie', async () => {
    await act.click() // next candidate
    await act.click() // next candidate
    await expect(act).toHaveText('Start the vote')
    await act.click()
    await expect(gm.getByTestId('hands-left')).toHaveText('3 of 3')
    for (const s of [a, b]) {
      await seat(s).click()
      await gm.getByTestId('hand-plus').click()
    }
    await expect(gm.getByTestId('day-note')).toContainText('Tied between seats')
    await act.click() // the tie-break speeches
  })

  await test.step('The tie-break: x, out of the race, votes again; the server takes the extra hand', async () => {
    await act.click() // next candidate
    await expect(act).toHaveText('Vote again')
    await act.click()
    // 6 alive, only a and b sit out.
    await expect(gm.getByTestId('hands-left')).toHaveText('4 of 4')
    await seat(a).click()
    for (let i = 0; i < 3; i++) await gm.getByTestId('hand-plus').click()
    await seat(b).click()
    await gm.getByTestId('hand-plus').click()
    await expect(act).toHaveText(`Make seat ${a} Mayor`)
    await act.click()
    await expect(gm.getByTestId('day-holder')).toContainText(`Seat ${a} is Mayor`)
  })
})
