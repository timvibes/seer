import fs from 'node:fs'
import path from 'node:path'
import { test, expect, type Page } from '@playwright/test'
import {
  NAMES,
  closePhones,
  createGame,
  isWolf,
  join,
  nightToDawn,
  nightUntil,
  openPhone,
  playTable,
  readDeal,
  type DealtPlayer,
  enter,
} from './support/table.ts'

// The screen tour (redesign, 2026-11-01): plays complete games and saves a screenshot
// of every screen — GM and players — with a caption, into design/current/. It's the
// "how it looks today" material for the design brief, and can be re-run after the
// redesign for a before/after. Not part of the normal suite: run with
//   TOUR=1 npx playwright test tour

test.skip(!process.env.TOUR, 'Screen tour — run with TOUR=1')
test.describe.configure({ mode: 'serial' })
test.afterEach(closePhones)

const OUT = path.resolve('design/current')
const manifest: { file: string; who: string; caption: string }[] = []

async function shot(page: Page, file: string, who: string, caption: string) {
  fs.mkdirSync(OUT, { recursive: true })
  await page.waitForTimeout(400) // let transitions settle
  await page.screenshot({ path: path.join(OUT, `${file}.png`), fullPage: true })
  manifest.push({ file: `${file}.png`, who, caption })
}

test.afterAll(() => {
  const file = path.join(OUT, 'manifest.json')
  const before = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as typeof manifest) : []
  const merged = [...before.filter((b) => !manifest.some((m) => m.file === b.file)), ...manifest]
  merged.sort((a, b) => a.file.localeCompare(b.file))
  fs.writeFileSync(file, JSON.stringify(merged, null, 2))
})

const section = (gm: Page, name: RegExp) => gm.getByRole('button', { name }).click()

test('A — a Standard game: setup, night 1, day 1 with a Hunter shot, the menu', async ({ browser }) => {
  test.setTimeout(400_000)
  // Before the table exists: home, create, join.
  const gmHome = await openPhone(browser)
  await enter(gmHome)
  await expect(gmHome.getByTestId('home-create')).toBeVisible()
  await shot(gmHome, 'A01-home', 'GM / player', 'Home screen on first visit: create or join a game.')
  await gmHome.getByTestId('home-create').click()
  await shot(gmHome, 'A02-create', 'GM', 'Create: pick the table size, then a scenario (theme).')
  const joiner = await openPhone(browser)
  await enter(joiner)
  await joiner.getByTestId('home-join').click()
  await shot(joiner, 'A03-join-code', 'Player', 'Join by typing the room code and a name.')
  await joiner.goto('/?code=ABCDEF')
  await shot(joiner, 'A04-join-qr', 'Player', 'Join via the QR code: the code is filled in, only the name is asked.')
  await closePhones()

  const { gm, phones, phoneOf, cast: c } = await playTable(
    browser,
    8,
    'standard',
    (deal: DealtPlayer[]) => {
      const holder = (role: string) => deal.find((p) => p.cards.some((x) => x.role === role))
      const guardian = holder('guardian_angel')
      const seer = holder('seer')
      const witch = holder('witch')
      const hunter = holder('hunter')
      const set = [guardian, seer, witch, hunter]
      if (set.some((p) => !p) || new Set(set).size < 4) return null
      const wolf = deal.find((p) => !set.includes(p) && p.cards.filter((x) => isWolf(x.role)).length === 1)
      if (!wolf) return null
      const rest = deal.filter((p) => ![...set, wolf].includes(p))
      return { guardian: guardian!, seer: seer!, witch: witch!, hunter: hunter!, wolf, mayor: rest[0], v1: rest[1], v2: rest[2] }
    },
    (c) => [
      [c.guardian, 'guardian_angel'],
      [c.seer, 'seer'],
      [c.witch, 'witch'],
      [c.hunter, 'hunter'],
      [c.wolf, c.wolf.cards.find((x) => isWolf(x.role))!.role],
    ],
    async (gm) => {
      // The lobby, before dealing: the default view and every settings section.
      await shot(gm, 'A05-lobby-gm', 'GM', 'Lobby / setup: room code + QR, table size, scenario, collapsed settings sections, deal button.')
      await section(gm, /Players/)
      await shot(gm, 'A06-lobby-seating', 'GM', 'Setup: players & seating (drag to match the table).')
      await section(gm, /Special roles/)
      await shot(gm, 'A07-lobby-specials', 'GM', 'Setup: special roles (village powers) toggles.')
      await section(gm, /Wolves/)
      await shot(gm, 'A08-lobby-wolves', 'GM', 'Setup: wolves — count of plain werewolves + special wolves.')
      await section(gm, /Role rules/)
      await shot(gm, 'A09-lobby-role-rules', 'GM', 'Setup: rules that belong to roles in the deck.')
      await section(gm, /Winning conditions/)
      await shot(gm, 'A10-lobby-win', 'GM', 'Setup: win-condition thresholds.')
      await section(gm, /Discussion/)
      await shot(gm, 'A11-lobby-timers', 'GM', 'Setup: day discussion mode + speaking timers.')
      await section(gm, /Night/)
      await shot(gm, 'A12-lobby-night', 'GM', 'Setup: general night & deal rules.')
      await section(gm, /Night/)
    },
  )
  const action = gm.getByTestId('night-action')
  const p0 = phones[0]

  // (The deal review and pick screen are captured in tour D, before its start.)
  await shot(p0, 'A13-player-night', 'Player', 'A player phone during the night: their two cards, active in front.')
  await shot(gm, 'A14-night-guardian', 'GM', 'Night step: Guardian Angel — who holds it, the script to read aloud, the roster to tap.')
  await gm.locator(`[data-testid="tap-row"][data-seat="${c.seer.seat}"]`).click()
  await shot(gm, 'A15-night-guardian-picked', 'GM', 'Night step with a target tapped: the button names the action ("Protect Player N").')
  await action.click()
  await gm.locator(`[data-testid="tap-row"][data-seat="${c.hunter.seat}"]`).click()
  await shot(gm, 'A16-night-wolves', 'GM', 'Night step: the wolves (the pack listed) pick a victim.')
  await action.click()
  await shot(gm, 'A17-night-seer', 'GM', 'Night step: the Seer, before choosing.')
  await gm.locator(`[data-testid="tap-row"][data-seat="${c.wolf.seat}"]`).click()
  await shot(gm, 'A18-night-seer-verdict', 'GM', "The Seer's answer (GOOD/EVIL) for the GM to signal; tap to change.")
  await action.click()
  await shot(gm, 'A19-night-witch-save', 'GM', 'The Witch: told who was attacked; save or not (the one two-button step).')
  await gm.getByTestId('witch-no-save').click()
  await shot(gm, 'A20-night-witch-kill', 'GM', "The Witch's poison: tap a player or poison no one.")
  await action.click()
  await shot(gm, 'A21-night-resolve', 'GM', "End of the night: the deaths to come, and 'Resolve night'.")
  await action.click()

  await shot(gm, 'A22-day1-break', 'GM', 'Day 1 break: elect the Mayor first; results come after.')
  await shot(phoneOf(c.hunter.name), 'A23-player-dawn-gate', 'Player', "A player's phone on Day 1 before the Mayor election: 'Dawn is breaking…'.")
  await gm.getByTestId('phase-transition').click()
  await shot(gm, 'A24-mayor-overview', 'GM', 'Mayor election: tap a candidate to record who voted for them.')
  await gm.locator(`[data-testid="vote-target"][data-seat="${c.mayor.seat}"]`).click()
  await gm.locator(`[data-testid="voter"][data-seat="${c.v1.seat}"]`).click()
  await shot(gm, 'A25-mayor-voters', 'GM', 'Mayor election: assigning voters to a candidate.')
  await gm.getByTestId('voters-done').click()
  await shot(gm, 'A26-mayor-tally', 'GM', 'Mayor election: the tally and Elect / No Mayor.')
  await gm.getByTestId('mayor-elect').click()
  await shot(gm, 'A27-night-results', 'GM', "Night 1 results, after the Mayor: what the GM announces.")
  await gm.getByTestId('night-results').click()
  await shot(gm, 'A28-hunter-shot', 'GM', "An owed on-death shot interrupts the day: the Hunter (killed last night) shoots.")
  await gm.getByRole('button', { name: /No shot/ }).click()
  await shot(gm, 'A29-speaking', 'GM', 'The speaking round (Mayor-managed round-robin timer), or skip.')
  await gm.getByTestId('skip-speaking').click()
  await shot(gm, 'A30-day-hub', 'GM', 'The day hub: the roster, Day actions, Run the vote.')
  await shot(phoneOf(c.hunter.name), 'A31-player-lost-card', 'Player', 'A player who lost a card: the struck card, the reserve now active.')
  await shot(phoneOf(c.mayor.name), 'A32-player-mayor', 'Player', "The Mayor's phone: marked as Mayor.")
  await gm.getByTestId('day-actions').click()
  await shot(gm, 'A33-day-actions', 'GM', 'Day actions: the Priest, and a wolf sacrifice.')
  await gm.getByTestId('day-actions').click()
  await gm.getByTestId('run-vote').click()
  await shot(gm, 'A34-vote-accusation', 'GM', "The vote, step 1: the Mayor's accusation (stands / doesn't stand).")
  await gm.getByTestId('accuse-start').click()
  await shot(gm, 'A35-vote-overview', 'GM', 'The vote, step 2: the roster to record votes against each player.')
  await recordVotes(gm, c.wolf.seat, [c.guardian, c.seer, c.witch].map((p) => p.seat))
  await shot(gm, 'A36-vote-tallied', 'GM', 'The vote with votes recorded: the live outcome and Apply.')
  await gm.getByTestId('vote-apply').click()
  await shot(gm, 'A37-day-advance', 'GM', "After the vote: 'Advance to Night 2'.")

  await gm.getByRole('button', { name: 'More' }).click()
  await shot(gm, 'A38-menu', 'GM', 'The GM menu: Players, Settings, Rewind, Leave.')
  await gm.getByRole('menuitem', { name: 'Players' }).click()
  await shot(gm, 'A39-players-panel', 'GM', "Players panel: everyone's roles and state.")
  await gm.getByRole('button', { name: 'More' }).click()
  await gm.getByRole('menuitem', { name: 'Players' }).click()
  await gm.getByRole('button', { name: 'More' }).click()
  await gm.getByRole('menuitem', { name: 'Settings' }).click()
  await shot(gm, 'A40-settings-panel', 'GM', "Settings panel: this game's rules for reference.")
  await gm.getByRole('button', { name: 'More' }).click()
  await gm.getByRole('menuitem', { name: 'Rewind' }).click()
  await shot(gm, 'A41-rewind', 'GM', 'Rewind: the game timeline by phase; jump back and restore.')
  await gm.getByRole('button', { name: /Back to now/ }).click()
  await gm.getByTestId('advance-phase').click()
  await shot(gm, 'A42-night2-fall', 'GM', 'Night falls (Night 2): the full-screen phase transition.')
})

test('B — Gravewatch: the Gargoyle reveal (GM screen + phone), the Gravekeeper', async ({ browser }) => {
  test.setTimeout(300_000)
  const { gm, phoneOf, cast: c } = await playTable(
    browser,
    8,
    'gravewatch',
    (deal) => {
      const gargoyle = deal.find((p) => p.cards.some((x) => x.role === 'gargoyle'))
      const keeper = deal.find((p) => p.cards.some((x) => x.role === 'gravekeeper'))
      const target = deal.find((p) => p !== gargoyle && p !== keeper)
      return gargoyle && keeper && target && gargoyle !== keeper ? { gargoyle, keeper, target } : null
    },
    (c) => [
      [c.gargoyle, 'gargoyle'],
      [c.keeper, 'gravekeeper'],
    ],
  )
  await nightUntil(gm, 'Gargoyle')
  await gm.locator(`[data-testid="tap-row"][data-seat="${c.target.seat}"]`).click()
  await shot(gm, 'B01-gargoyle-reveal', 'GM', "The Gargoyle's check: the exact role, with 'Show on my screen' / 'Send to their phone'.")
  await gm.getByTestId('reveal-show').click()
  await shot(gm, 'B02-reveal-gm-screen', 'GM', 'Shown on the GM phone, held up to the player: only the role.')
  await gm.getByTestId('reveal-screen').click()
  await gm.getByTestId('reveal-send').click()
  await expect(phoneOf(c.gargoyle.name).getByTestId('phone-reveal')).toBeVisible()
  await shot(phoneOf(c.gargoyle.name), 'B03-reveal-player-phone', 'Player', "Sent to the Gargoyle's own phone: visible for 5 seconds.")
  await nightUntil(gm, 'Gravekeeper')
  await shot(gm, 'B04-gravekeeper-night1', 'GM', 'The Gravekeeper on night 1: called, but learns only from night 2.')
})

test('C — Blood Moon: the Demon Hunter, a sacrifice, the sealed night', async ({ browser }) => {
  test.setTimeout(300_000)
  const { gm, cast: c } = await playTable(
    browser,
    8,
    'blood_moon',
    (deal) => {
      const apostle = deal.find((p) => p.cards.some((x) => x.role === 'blood_moon_apostle'))
      const hunter = deal.find((p) => p !== apostle && p.cards.some((x) => x.role === 'demon_hunter'))
      return apostle && hunter ? { apostle, hunter } : null
    },
    (c) => [
      [c.apostle, 'blood_moon_apostle'],
      [c.hunter, 'demon_hunter'],
    ],
  )
  await nightUntil(gm, 'Demon Hunter')
  await shot(gm, 'C01-demon-hunter-night1', 'GM', 'The Demon Hunter on night 1: called, hunts from night 2.')
  await nightToDawn(gm)
  await gm.getByTestId('phase-transition').click()
  await gm.getByTestId('mayor-none').click()
  await gm.getByTestId('night-results').click()
  await gm.getByTestId('skip-speaking').click()
  await gm.getByTestId('day-actions').click()
  await gm.getByTestId('sacrifice-select').selectOption({ label: c.apostle.name })
  await shot(gm, 'C02-sacrifice', 'GM', 'Recording a wolf sacrifice in Day actions (ends the day).')
  gm.once('dialog', (d) => d.accept())
  await gm.getByTestId('sacrifice-confirm').click()
  await shot(gm, 'C03-blood-moon-rises', 'GM', "Night falls after the Apostle's sacrifice: 'The blood moon rises.'")
  await gm.getByTestId('phase-transition').click()
  await shot(gm, 'C04-sealed-step', 'GM', 'A sealed Village step: called, but only the blocked signal.')
})

test('D — deal review, the pick screen, a won game and the game-over screens', async ({ browser }) => {
  test.setTimeout(300_000)
  const gm = await openPhone(browser)
  const phones: Page[] = []
  for (let i = 0; i < 6; i++) phones.push(await openPhone(browser))
  const code = await createGame(gm, 6)
  for (let i = 0; i < 6; i++) await join(phones[i], code, NAMES[i], 'qr')
  await shot(phones[1], 'D01-player-lobby', 'Player', "A player's lobby: 'You're in', the seat list.")
  await section(gm, /Wolves/)
  await gm.getByLabel('Decrease').click() // one wolf, so the game can end quickly
  await gm.getByTestId('deal').click()
  await expect(gm.getByTestId('deal-card')).toHaveCount(12)
  await shot(gm, 'D02-deal-review', 'GM', 'Deal review: every player\'s two cards, Redeal / Start game.')
  const deal = await readDeal(gm)
  const wolf = deal.find((p) => p.cards.some((x) => x.role === 'werewolf'))!
  const phoneOf = (name: string) => phones[NAMES.indexOf(name)]
  await expect(phoneOf(wolf.name).getByTestId('hand-card')).toHaveCount(2)
  await shot(phoneOf(wolf.name), 'D03-player-pick', 'Player', 'The pick screen: tap the card behind to make it active.')
  const wolfCard = wolf.cards.find((x) => x.role === 'werewolf')!
  if (!wolfCard.active) {
    const reserve = phoneOf(wolf.name).locator('[data-testid="hand-card"][data-role="werewolf"][data-state="reserve"]')
    const box = (await reserve.boundingBox())!
    await reserve.click({ position: { x: box.width * 0.6, y: 24 } })
  }
  await gm.getByTestId('start-game').click()
  await nightToDawn(gm)
  await gm.getByTestId('phase-transition').click()
  await gm.getByTestId('mayor-none').click()
  await gm.getByTestId('night-results').click()
  await gm.getByTestId('skip-speaking').click()
  await gm.getByTestId('run-vote').click()
  const voters = deal.filter((p) => p !== wolf).slice(0, 2)
  await recordVotes(gm, wolf.seat, voters.map((p) => p.seat))
  await gm.getByTestId('vote-apply').click()
  await expect(gm.getByText(/Village wins/)).toBeVisible()
  await shot(gm, 'D04-win-banner', 'GM', "A win condition met: the banner and 'End game'.")
  await gm.getByRole('button', { name: 'End game' }).click()
  await shot(gm, 'D05-game-over-gm', 'GM', 'Game over (GM): the result and everyone\'s cards.')
  await expect(phones[0].getByText(/Game over/)).toBeVisible()
  await shot(phones[0], 'D06-game-over-player', 'Player', "Game over (player): the result and the final reveal.")
})

// The old vote panel's voter-by-voter entry. Only this tour still walks the pre-redesign
// day; it is rewritten after stage 5 (BACKLOG).
async function recordVotes(gm: Page, targetSeat: number, voterSeats: number[]) {
  await gm.locator(`[data-testid="vote-target"][data-seat="${targetSeat}"]`).click()
  for (const seat of voterSeats) {
    await gm.locator(`[data-testid="voter"][data-seat="${seat}"]`).click()
  }
  await gm.getByTestId('voters-done').click()
}
