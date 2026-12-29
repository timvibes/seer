// The "are you human?" check before a first anonymous sign-in, a log-in with a password
// and a forgotten-password email (bot protection, DECISIONS D25, D41). Cloudflare Turnstile: usually invisible, occasionally one
// checkbox, and only on a device's very first visit — after that the login
// persists. Supabase verifies the token server-side once "Attack Protection" is on.
//
// The site key is public by design (it's bound to our domains in Cloudflare). The
// automated tests run in `test` mode against the test project, which doesn't
// require the check, so it's skipped there.
const SITE_KEY = '0x4AAAAAAFvoCAeyeDI9VTyr'

type Turnstile = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string
      appearance: 'interaction-only'
      callback: (token: string) => void
      'error-callback': () => void
    },
  ) => string
  remove: (id: string) => void
}

let scriptLoad: Promise<Turnstile> | null = null

function loadTurnstile(): Promise<Turnstile> {
  scriptLoad ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile)
    s.onerror = () => reject(new Error('Could not load the human check — check your connection'))
    document.head.appendChild(s)
  })
  return scriptLoad
}

// A one-time token proving a human is here, or undefined where no check is needed
// (test mode). Renders into `el`, which shows a checkbox only if Cloudflare asks.
//
// Vercel preview builds (D27) set VITE_HUMAN_CHECK=off: the widget only accepts our
// live domain, and previews use the test project, which doesn't require the check.
// Turning it off can't weaken the live site — its Supabase rejects sign-ins without
// a valid token whatever the app sends.
export async function humanCheckToken(el: HTMLElement): Promise<string | undefined> {
  if (import.meta.env.MODE === 'test' || import.meta.env.VITE_HUMAN_CHECK === 'off') return undefined
  const turnstile = await loadTurnstile()
  // Each token is good for one request, so each call renders a fresh check and removes
  // it when done: a second try (after a wrong password, say) doesn't stack widgets.
  return new Promise((resolve, reject) => {
    const id: string = turnstile.render(el, {
      sitekey: SITE_KEY,
      appearance: 'interaction-only',
      callback: (token) => {
        resolve(token)
        setTimeout(() => turnstile.remove(id))
      },
      'error-callback': () => {
        setTimeout(() => turnstile.remove(id))
        reject(new Error('The human check failed — reload and try again'))
      },
    })
  })
}
