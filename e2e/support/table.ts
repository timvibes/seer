import { expect, devices, test, type Browser, type Locator, type Page } from '@playwright/test'

// Helpers for driving a whole table of phones through the real app: one GM plus
// N players, each in its own browser context (= its own anonymous login).

export const NAMES = ['Anna', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gus', 'Hana', 'Ivo', 'Jule']

export type DealtPlayer = { name: string; seat: number; cards: { role: string; active: boolean }[] }

const WOLVES = ['werewolf', 'big_bad_wolf', 'charming_wolf']
export const isWolf = (role: string) => WOLVES.includes(role)

// A fresh phone-sized browser session with its own login.
export async function openPhone(browser: Browser): Promise<Page> {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7']
  const context = await browser.newContext({ ...phone, baseURL: test.info().project.use.baseURL })
  // The config's actionTimeout only reaches Playwright's own context; set it here
  // so a stuck click fails fast with the button's name instead of hanging.
  context.setDefaultTimeout(15_000)
  return context.newPage()
}

// Attach a screenshot of each page to the report, under one step name.
export async function snap(step: string, pages: Record<string, Page>) {
  for (const [who, page] of Object.entries(pages)) {
    await test.info().attach(`${step} — ${who}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
  }
}

// The one-handed rule (PRODUCT.md): the main action sits in the bottom thumb zone.
export async function expectInThumbZone(page: Page, button: Locator) {
  await expect(button).toBeVisible()
  const box = (await button.boundingBox())!
  const height = page.viewportSize()!.height
  expect(box.y + box.height, 'button runs off the bottom of the screen').toBeLessThanOrEqual(height + 1)
  expect(box.y, 'button is not in the bottom thumb zone').toBeGreaterThan(height * 0.55)
}

export async function createGame(gm: Page, size: number): Promise<string> {
  await gm.goto('/')
  await gm.getByTestId('home-create').click()
  await gm.getByTestId(`size-${size}`).click()
  await gm.getByTestId('create-confirm').click()
  const code = (await gm.getByTestId('room-code').textContent())!.trim()
  return code
}

// Join the way a player types it in, or the way the GM's QR code opens it.
export async function join(page: Page, code: string, name: string, via: 'code' | 'qr') {
  if (via === 'qr') {
    await page.goto(`/?code=${code}`)
  } else {
    await page.goto('/')
    await page.getByTestId('home-join').click()
    await page.getByTestId('join-code').fill(code)
  }
  await page.getByTestId('join-name').fill(name)
  await page.getByTestId('join-submit').click()
  await expect(page.getByTestId('lobby-waiting')).toBeVisible()
}

// Every player's cards, as the GM's pre-start review shows them.
export async function readDeal(gm: Page): Promise<DealtPlayer[]> {
  return gm.getByTestId('deal-player').evaluateAll((rows) =>
    rows.map((row) => ({
      name: row.getAttribute('data-name')!,
      seat: Number(row.getAttribute('data-seat')),
      cards: [...row.querySelectorAll('[data-testid="deal-card"]')].map((c) => ({
        role: c.getAttribute('data-role')!,
        active: c.getAttribute('data-active') === 'true',
      })),
    })),
  )
}

// A player brings a card forward on the pick screen. The reserve card is tucked
// up-right behind the active one, so tap its exposed top edge.
export async function pickActive(page: Page, role: string) {
  const hand = page.getByTestId('hand-card')
  if ((await hand.and(page.locator(`[data-role="${role}"][data-state="active"]`)).count()) > 0) return
  const reserve = hand.and(page.locator(`[data-role="${role}"][data-state="reserve"]`))
  const box = (await reserve.boundingBox())!
  await reserve.click({ position: { x: box.width * 0.6, y: 24 } })
  await expect(hand.and(page.locator(`[data-role="${role}"][data-state="active"]`))).toHaveCount(1)
}

// Record a vote on the GM's vote/Mayor panel: tap the target, tap each voter, Done.
export async function recordVotes(gm: Page, targetSeat: number, voterSeats: number[]) {
  await gm.locator(`[data-testid="vote-target"][data-seat="${targetSeat}"]`).click()
  for (const seat of voterSeats) {
    await gm.locator(`[data-testid="voter"][data-seat="${seat}"]`).click()
  }
  await gm.getByTestId('voters-done').click()
}
