// Join test players to a game in one go, for testing (Tim, 2026-11-15).
//
// Opens one phone-sized browser window per player, each with its own separate login
// (like a Firefox container), joins the room as A, B, C, … and leaves the windows
// open so you can play any player by clicking. Close them all with Ctrl+C here.
//
// Usage (in the VS Code terminal):
//   npm run players -- ROOMCODE            8 players on the redesign preview
//   npm run players -- ROOMCODE 6          6 players
//   npm run players -- ROOMCODE 8 --url http://localhost:5173
//   npm run players -- ROOMCODE 8 --headless   join without windows (seats filled, nothing to click)
//
// It only joins preview links and local dev servers — never the live site, so test
// players never land in the real database.
import { chromium } from 'playwright'

const DEFAULT_URL = 'https://double-werewolf-git-redesign-double-werewolf.vercel.app'
const args = process.argv.slice(2)
const code = (args.find((a) => /^[a-z]{6}$/i.test(a)) ?? '').toUpperCase()
const count = Number(args.find((a) => /^\d+$/.test(a)) ?? 8)
const urlAt = args.indexOf('--url')
const base = (urlAt >= 0 ? args[urlAt + 1] : DEFAULT_URL).replace(/\/$/, '')

if (!code) {
  console.error('Give the 6-letter room code, e.g.  npm run players -- KXRTQM 8')
  process.exit(1)
}
if (count < 1 || count > 20) {
  console.error('Between 1 and 20 players, please.')
  process.exit(1)
}
const host = new URL(base).hostname
if (!(host === 'localhost' || host === '127.0.0.1' || host.includes('-git-') || /-[a-z0-9]{9}-/.test(host))) {
  console.error(`${host} doesn't look like a preview link or a local server. This script never joins the live site.`)
  process.exit(1)
}

const W = 390
const H = 664
const headless = args.includes('--headless')
const browser = await chromium.launch({ headless })
console.log(`Joining ${count} players to ${code} on ${base} …`)

const names = Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i)) // A, B, C, …
for (const [i, name] of names.entries()) {
  // A fresh context = a fresh browser profile = its own anonymous login.
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true })
  const page = await ctx.newPage()
  // Tile the windows across the screen, four to a row (the second row overlaps).
  if (!headless) try {
    const cdp = await ctx.newCDPSession(page)
    const { windowId } = await cdp.send('Browser.getWindowForTarget')
    await cdp.send('Browser.setWindowBounds', {
      windowId,
      bounds: { left: (i % 4) * (W + 10), top: Math.floor(i / 4) * 320, width: W + 16, height: H + 90 },
    })
  } catch {
    // window placement is a nicety; carry on without it
  }
  try {
    await page.goto(`${base}/?code=${code}`)
    // A phone with no login sees the Welcome screen first (D41): play as a guest.
    await page.getByTestId('welcome-guest').or(page.getByTestId('join-name')).first().waitFor({ timeout: 30_000 })
    if (await page.getByTestId('welcome-guest').isVisible()) await page.getByTestId('welcome-guest').click()
    await page.getByTestId('join-name').fill(name, { timeout: 30_000 })
    await page.getByTestId('join-submit').click()
    await page.getByTestId('lobby-waiting').waitFor({ timeout: 30_000 })
    console.log(`  ${name} joined`)
  } catch (e) {
    console.log(`  ${name} could not join: ${e.message.split('\n')[0]}`)
  }
}

console.log('\nAll windows stay open. Press Ctrl+C here to close them all.')
await new Promise((resolve) => {
  process.on('SIGINT', resolve)
  browser.on('disconnected', resolve)
})
await browser.close().catch(() => {})
