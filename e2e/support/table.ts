import {
  expect,
  devices,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test'

// Helpers for driving a whole table of phones through the real app: one GM plus
// N players, each in its own browser context (= its own anonymous login).

export const NAMES = ['Anna', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gus', 'Hana', 'Ivo', 'Jule']

export type DealtPlayer = { name: string; seat: number; cards: { role: string; active: boolean }[] }

const WOLVES = ['werewolf', 'big_bad_wolf', 'charming_wolf']
export const isWolf = (role: string) => WOLVES.includes(role)

// Every phone opened by the running test, closed again by `closePhones` — a table is
// 9 browser sessions, and leaving them open piles them up test after test until
// pages stop loading.
const openContexts: BrowserContext[] = []

export async function closePhones() {
  await Promise.all(openContexts.splice(0).map((c) => c.close()))
}

// A fresh phone-sized browser session with its own login.
export async function openPhone(browser: Browser): Promise<Page> {
  const { defaultBrowserType: _, ...phone } = devices['Pixel 7']
  const context = await browser.newContext({ ...phone, baseURL: test.info().project.use.baseURL })
  openContexts.push(context)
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

// Open the app at `path` as a phone does. A phone with no login yet sees the Welcome
// screen (D41) and plays as a guest, as every phone used to do by itself.
export async function enter(page: Page, path = '/') {
  await page.goto(path)
  const guest = page.getByTestId('welcome-guest')
  await expect(guest.or(page.getByTestId('home-join')).or(page.getByTestId('join-name')).first()).toBeVisible()
  if (await guest.isVisible()) await guest.click()
}

// Create a game and walk the GM's setup (DECISIONS D27) to "Gather the players":
// how many → the tale → (optional deck/rule changes) → the usual rules → no guide.
// `customise` starts on the wolves screen and may move on through the special
// roles and the house rules; the walk then continues from wherever it left off.
export async function createGame(
  gm: Page,
  size: number,
  scenario = 'standard',
  customise?: (gm: Page) => Promise<void>,
): Promise<string> {
  await enter(gm)
  await gm.getByTestId('home-create').click()
  const count = gm.getByTestId('count-value')
  await expect(count).toBeVisible()
  const start = Number(await count.textContent())
  for (let i = start; i < size; i++) await gm.getByTestId('count-plus').click()
  for (let i = start; i > size; i--) await gm.getByTestId('count-minus').click()
  await expect(count).toHaveText(String(size))
  await gm.getByTestId('setup-next').click()
  await gm.getByTestId(`tale-${scenario}`).click()
  await gm.getByTestId('setup-next').click()
  await customise?.(gm)
  const guide = gm.getByTestId('guide-no')
  for (let i = 0; i < 8 && !(await guide.isVisible()); i++) await gm.getByTestId('setup-next').click()
  await guide.click()
  await gm.getByTestId('setup-next').click()
  const code = (await gm.getByTestId('room-code').textContent())!.trim()
  return code
}

// From "Gather the players" (everyone joined) to the deal: on Gather, seat everyone in
// the order they joined, keep the table as it is, introduce the tale (which publishes the deck to
// every phone), and deal.
export async function seatAndDeal(gm: Page, size: number) {
  const chips = gm.getByTestId('seat-chip')
  await expect(chips).toHaveCount(size)
  for (let seat = 1; seat <= size; seat++) {
    await chips.first().click()
    await gm.locator(`[data-seat="${seat}"]`).click()
    await expect(chips).toHaveCount(size - seat)
  }
  await gm.getByTestId('setup-next').click() // seats are right → turn the table
  await gm.getByTestId('setup-next').click() // → introduce the tale
  await gm.getByTestId('deal').click()
}

// From "Deal and check" to Night 1 (with everyone ready that's "Night falls",
// otherwise "Start anyway" — both carry start-game), then through the Night falls moment.
export async function beginNight(gm: Page) {
  await gm.getByTestId('start-game').click()
  await gm.getByTestId('night-falls').click()
}

// A player looks at their locked cards in the game: "My cards", then press and hold.
// Returns each card's role and state as shown while held; letting go hides them again.
export async function peekHand(page: Page) {
  await page.getByTestId('my-cards').click()
  await page.getByTestId('hold-to-show').hover()
  await page.mouse.down()
  const hand = page.getByTestId('hand-card')
  await expect(hand.first()).toBeVisible()
  const cards = await hand.evaluateAll((els) =>
    els.map((e) => ({ role: e.getAttribute('data-role')!, state: e.getAttribute('data-state')! })),
  )
  await page.mouse.up()
  await expect(hand).toHaveCount(0)
  return cards
}

// On the house rules: go through them to the topic with `key` (D37).
export async function rulesTopicWith(gm: Page, key: string) {
  if (await gm.getByTestId('rules-open').isVisible()) await gm.getByTestId('rules-open').click()
  const rule = gm.getByTestId(`rule-${key}`)
  for (let i = 0; i < 6 && !(await rule.isVisible()); i++) {
    await expect(gm.getByTestId('setup-next')).toHaveText('Next')
    await gm.getByTestId('setup-next').click()
  }
  await expect(rule).toBeVisible()
  return rule
}

// Pick a choice rule's option by its name.
export async function chooseRule(gm: Page, key: string, text: string) {
  const option = (await rulesTopicWith(gm, key)).getByRole('button', { name: new RegExp(`^${text}`) })
  await option.click()
  await expect(option).toHaveAttribute('aria-pressed', 'true')
}

// Join the way a player types it in, or the way the GM's QR code opens it.
export async function join(page: Page, code: string, name: string, via: 'code' | 'qr') {
  if (via === 'qr') {
    await enter(page, `/?code=${code}`)
  } else {
    await enter(page)
    await page.getByTestId('home-join').click()
    await page.getByTestId('join-code').fill(code)
    await page.getByTestId('join-next').click()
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
export async function pickActive(page: Page, role: string, dealt?: DealtPlayer) {
  const hand = page.getByTestId('hand-card')
  // After a redeal a phone can still show the previous deal for a moment; wait
  // until it shows exactly the cards the GM dealt before deciding what to tap.
  if (dealt) {
    const want = dealt.cards.map((c) => c.role).sort()
    await expect
      .poll(() => hand.evaluateAll((els) => els.map((e) => e.getAttribute('data-role')).sort()))
      .toEqual(want)
  }
  if ((await hand.and(page.locator(`[data-role="${role}"][data-state="active"]`)).count()) > 0) return
  const reserve = hand.and(page.locator(`[data-role="${role}"][data-state="reserve"]`))
  const box = (await reserve.boundingBox())!
  await reserve.click({ position: { x: box.width * 0.6, y: 24 } })
  await expect(hand.and(page.locator(`[data-role="${role}"][data-state="active"]`))).toHaveCount(1)
}

// Tap through the night (choosing nothing) until the GM reaches `role`'s step.
export async function nightUntil(gm: Page, role: string) {
  for (let i = 0; i < 12; i++) {
    if (((await gm.getByTestId('night-role').textContent()) ?? '').startsWith(role)) return
    if (await gm.getByTestId('witch-no-save').isVisible()) await gm.getByTestId('witch-no-save').click()
    else await gm.getByTestId('night-action').click()
  }
  throw new Error(`The night never reached the ${role} step`)
}

// Tap through the rest of the night (choosing nothing) and resolve it into the day.
export async function nightToDawn(gm: Page) {
  const action = gm.getByTestId('night-action')
  const noSave = gm.getByTestId('witch-no-save')
  const dawn = gm.getByTestId('day-breaks')
  for (let i = 0; i < 14; i++) {
    // The last call ends the night straight into the Day breaks moment (D27, D36).
    await expect(action.or(noSave).or(dawn).first()).toBeVisible()
    if (await dawn.isVisible()) return
    if (await noSave.isVisible()) await noSave.click()
    else if (await action.isDisabled()) await expect(dawn).toBeVisible() // "Day breaks…"
    else await action.click()
  }
  throw new Error('The night never reached its resolve step')
}

// Day I with nothing happening, up to the old day screens: Day breaks → no one runs
// for Mayor → the result → the night's news → on.
export async function quietDayOne(gm: Page) {
  await gm.getByTestId('day-breaks').click()
  const act = gm.getByTestId('day-action')
  await expect(act).toHaveText('No one runs · no Mayor')
  await act.click()
  await expect(act).toHaveText('Done · next: the night’s news')
  await act.click()
  await expect(gm.getByTestId('day-step')).toHaveText('News')
  await act.click()
}

// Any later day: Day breaks → the night's news → on.
export async function newsDay(gm: Page) {
  await gm.getByTestId('day-breaks').click()
  await expect(gm.getByTestId('day-step')).toHaveText('News')
  await gm.getByTestId('day-action').click()
}

// Set up a dealt table and start it: create (size, scenario, setup changes) → everyone joins →
// deal, redealing until `cast` can be cast from the deal → each cast player makes
// their card active → start. Returns the pages and the cast.
export async function playTable<C extends Record<string, DealtPlayer>>(
  browser: Browser,
  size: number,
  scenario: string,
  cast: (deal: DealtPlayer[]) => C | null,
  picks: (c: C) => [DealtPlayer, string][],
  customise?: (gm: Page) => Promise<void>, // deck/rule changes during setup (see createGame)
) {
  const gm = await openPhone(browser)
  const phones: Page[] = []
  for (let i = 0; i < size; i++) phones.push(await openPhone(browser))
  const phoneOf = (name: string) => phones[NAMES.indexOf(name)]

  const code = await createGame(gm, size, scenario, customise)
  for (let i = 0; i < size; i++) await join(phones[i], code, NAMES[i], 'qr')
  await expect(gm.getByTestId('joined-count')).toHaveText(`${size} of ${size} joined`)
  await seatAndDeal(gm, size)
  await expect(gm.getByTestId('deal-card')).toHaveCount(2 * size)

  let deal = await readDeal(gm)
  let c = cast(deal)
  for (let tries = 0; !c && tries < 20; tries++) {
    const before = JSON.stringify(deal)
    await gm.getByTestId('redeal').click()
    await expect.poll(async () => JSON.stringify(await readDeal(gm))).not.toBe(before)
    deal = await readDeal(gm)
    c = cast(deal)
  }
  if (!c) throw new Error('No castable deal after 20 redeals')
  const want = picks(c)
  for (const [p, role] of want) await pickActive(phoneOf(p.name), role, p)
  await expect
    .poll(async () => {
      const now = await readDeal(gm)
      return want.every(([p, role]) =>
        now.find((x) => x.name === p.name)!.cards.some((card) => card.role === role && card.active),
      )
    })
    .toBe(true)
  await beginNight(gm)
  await expect(gm.getByTestId('night-role')).toBeVisible()
  return { gm, phones, phoneOf, cast: c, deal }
}

// Record a vote on the GM's vote/Mayor panel: tap the target, tap each voter, Done.
// The redesigned day after the news (D27 stage 4b): tap the first living seat to start
// the speaking round, walk every speaker, end the free discussion, and skip the
// Mayor's accusation if there is one. Lands on the vote.
export async function dayToVote(gm: Page) {
  const act = gm.getByTestId('day-action')
  await expect(act).toHaveText('Tap who starts')
  await gm.locator('button[data-seat]:enabled').first().click()
  await expect(act).toHaveText(/^Start the round/)
  await act.click()
  const speakers = Number((await gm.getByTestId('day-holder').textContent())?.match(/of (\d+)/)?.[1])
  for (let i = 1; i < speakers; i++) {
    await expect(gm.getByTestId('day-holder')).toContainText(`Speaker ${i} of`)
    await act.click()
  }
  await expect(act).toHaveText(/^Free discussion/)
  await act.click()
  await expect(act).toHaveText(/^Done · next: the (accusation|vote)$/)
  const accusation = (await act.textContent())?.includes('accusation')
  await act.click()
  if (accusation) {
    await expect(act).toHaveText('No accusation · next: the vote')
    await act.click()
  }
  await expect(gm.getByTestId('day-step')).toHaveText('Vote')
}

// Count `hands` hands for a seat in the day vote (− / + in the centre of the circle).
export async function countVotes(gm: Page, seat: number, hands: number) {
  await gm.locator(`button[data-seat="${seat}"]`).click()
  for (let i = 0; i < hands; i++) await gm.getByTestId('hand-plus').click()
  await expect(gm.getByTestId('hand-count')).toHaveText(String(hands))
}

// Cast out the leader (two taps: arm, confirm) and land on the result.
export async function castOut(gm: Page, seat: number) {
  const act = gm.getByTestId('day-action')
  await expect(act).toHaveText(`Cast out seat ${seat}`)
  await act.click()
  await expect(act).toHaveText(`Tap again: seat ${seat} loses a card`)
  await act.click()
  await expect(act, `cast out failed; error: ${await gm.getByTestId('day-error').textContent({ timeout: 3000 }).catch(() => 'none')}`).toHaveText('Night falls')
}

// End the day from the result screen into the Night falls moment.
export async function nightFalls(gm: Page) {
  const act = gm.getByTestId('day-action')
  await expect(act).toHaveText('Night falls')
  await act.click()
  await gm.getByTestId('night-falls').click()
}
