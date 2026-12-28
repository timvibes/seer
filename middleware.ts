import { next } from '@vercel/functions'

// The live site sits behind a password until accounts launch with a privacy page (Tim,
// 28 Dec; DECISIONS D42). The password is the Vercel setting SITE_PASSWORD, set for
// Production only: previews (test database) stay open, and with the setting absent
// nothing is locked. The repo is public, so the password is never in the code.
// The browser asks with its own login box; any username works.
export default function middleware(request: Request) {
  const password = process.env.SITE_PASSWORD
  if (!password) return next()
  const auth = request.headers.get('authorization') ?? ''
  if (auth.startsWith('Basic ')) {
    try {
      const given = atob(auth.slice(6)).split(':').slice(1).join(':')
      if (given === password) return next()
    } catch {
      // malformed: ask again
    }
  }
  return new Response('Double Werewolf isn’t open yet.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Double Werewolf", charset="UTF-8"' },
  })
}
