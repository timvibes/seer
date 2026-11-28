// Test players in one tab (DECISIONS D32). `?testers=ROOMCODE` shows several player
// phones side by side; each is the app itself, opened with `?as=A`, which keeps that
// pane's login under its own name so the phones are different players. Only on Vercel
// previews (VITE_HUMAN_CHECK=off), local dev and the automated tests: never the live
// site, so test players never land in the real database.

export const testersAllowed =
  import.meta.env.DEV || import.meta.env.MODE === 'test' || import.meta.env.VITE_HUMAN_CHECK === 'off'

const raw = new URLSearchParams(location.search).get('as')
// The tester's name in this pane (A, B, C…), or null in a normal browser tab.
export const testerName = testersAllowed && raw && /^[A-Za-z0-9]{1,12}$/.test(raw) ? raw : null
