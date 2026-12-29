import type { ReactNode } from 'react'
import { Screen } from '../kit/Screen'
import { BackButton } from '../kit/Buttons'
import { useSkin } from '../kit/skin'

// The imprint and the privacy policy (DECISIONS D44), at /impressum and /privacy,
// readable without a login. Tim's choices (29 Dec): a project of Boardgame Buddy e.V.
// (in formation) with Tim named as responsible, contact by email, no postal address.
// Written from what the app actually stores and the services it uses; worth a check by
// someone who knows the rules.

export type LegalPage = 'privacy' | 'impressum'

export const legalPageAt = (path: string): LegalPage | null =>
  path === '/privacy' ? 'privacy' : path === '/impressum' ? 'impressum' : null

const RESPONSIBLE = 'Tim' // TODO(Tim): full name for the imprint and the privacy policy
const CONTACT = 'support@doublewerewolf.app'
const EFFECTIVE = '29 December 2026'

const h2 = (t: string) => <h2 className="m-0 mt-2 font-title text-[22px] leading-tight [font-weight:var(--sk-title-weight)]">{t}</h2>
const p = (c: ReactNode) => <p className="m-0 text-soft">{c}</p>
const ul = (items: ReactNode[]) => (
  <ul className="m-0 flex flex-col gap-1.5 pl-5 text-soft">
    {items.map((x, i) => (
      <li key={i}>{x}</li>
    ))}
  </ul>
)
const mail = <a className="text-ink underline underline-offset-4" href={`mailto:${CONTACT}`}>{CONTACT}</a>

function Impressum() {
  return (
    <>
      {h2('Double Werewolf')}
      {p('A project of Boardgame Buddy e.V. (in formation).')}
      {p(
        'Double Werewolf is a private, non-commercial project, run while Boardgame Buddy e.V. is being founded as an association under German law. The association is not registered yet.',
      )}
      {h2('Responsible for the content')}
      {p(RESPONSIBLE)}
      {h2('Contact')}
      {p(<>Email: {mail}</>)}
      {h2('Consumer dispute resolution')}
      {p('We are neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.')}
    </>
  )
}

function Privacy() {
  return (
    <>
      {p(`Effective date: ${EFFECTIVE}`)}
      {h2('1. Who is responsible')}
      {p(
        <>
          Double Werewolf is a private, non-commercial project of Boardgame Buddy e.V. (in formation), an association being
          founded under German law and not registered yet. Responsible for this website: {RESPONSIBLE}. Contact: {mail}.
        </>,
      )}

      {h2('2. What we store')}
      {ul([
        <>
          <b className="text-ink">Your account:</b> your email address, your username, your password (only as a secure hash,
          never readable), when you created the account and when you last changed your username. If you use Continue with
          Google, Google passes on your email address, your name and your Google account ID.
        </>,
        <>
          <b className="text-ink">As a guest:</b> a random login ID, kept in your browser. No email address.
        </>,
        <>
          <b className="text-ink">Your games:</b> the games you run or join, your seat, the name you play under, your cards
          and the course of the game (nights, votes, which cards died). The other players of a game see your name; they
          see your cards only where the game’s rules show them, and all cards once the game is over.
        </>,
        <>
          <b className="text-ink">On your device:</b> the app keeps your login and a few settings (such as a running timer)
          in your browser’s storage, so you stay logged in. There are no advertising or tracking cookies and no analytics.
        </>,
        <>
          <b className="text-ink">Technical data:</b> when you use the site, our service providers process your IP address
          and browser details to deliver it, keep it secure and stop abuse, for example in the bot check and in short-lived
          server logs.
        </>,
      ])}

      {h2('3. Why, and on what legal basis')}
      {ul([
        'To run your account and your games, as you ask us to: Art. 6(1)(b) GDPR.',
        'To keep the service secure, prevent abuse (the bot check) and fix faults: Art. 6(1)(f) GDPR, our legitimate interest in a secure, working service.',
        'Google sign-in only if you choose it, to log you in: Art. 6(1)(b) GDPR.',
      ])}

      {h2('4. Emails')}
      {p(`We email you only about your account: to confirm your email address and to let you choose a new password. No newsletters. Emails come from ${CONTACT}.`)}

      {h2('5. Services we use')}
      {ul([
        'Supabase: the database and the logins. Servers in the EU (Ireland).',
        'Vercel: hosts the app and delivers it to your browser.',
        'Resend: sends our emails, from its EU region (Ireland).',
        'Cloudflare Turnstile: the bot check when you sign up, log in, reset your password or play as a guest.',
        'Google: only if you use Continue with Google.',
      ])}
      {p(
        'Vercel, Cloudflare and Google may process data outside the EU, including in the USA. There we rely on the safeguards these providers offer, such as the EU-U.S. Data Privacy Framework or the EU’s Standard Contractual Clauses.',
      )}

      {h2('6. How long we keep it')}
      {ul([
        'Your account: until you delete it (menu → Delete account). Then your email address, password and username are deleted, you leave the games you’re still in, and in past games your name becomes “Deleted player”.',
        'Your games: kept as the record of the game for its players. A game with no activity for 24 hours ends on its own.',
        'Technical data: only as long as the providers need it for security and fixing faults.',
      ])}

      {h2('7. Your rights')}
      {p(
        <>
          You can delete your account yourself in the app (menu → Delete account). You can also ask us for a copy of your
          data, and have it corrected, deleted, restricted or handed over, and you can object to how we use it. Write to{' '}
          {mail}; we answer within a month. You can also complain to a data protection
          authority, for example the Bavarian one (BayLDA).
        </>,
      )}

      {h2('8. Changes')}
      {p('We update this page when the app or the data it uses changes. The date at the top shows the latest version.')}
    </>
  )
}

export function Legal({ page }: { page: LegalPage }) {
  useSkin('house')
  return (
    <Screen
      top={<p className="m-0 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Double Werewolf</p>}
      thumb={<BackButton to="the app" onClick={() => window.location.assign('/')} />}
    >
      <div data-testid={`legal-${page}`} className="flex flex-col gap-3">
        <h1 className="m-0 font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">
          {page === 'privacy' ? 'Privacy policy' : 'Impressum'}
        </h1>
        {page === 'privacy' ? <Privacy /> : <Impressum />}
        <div className="mt-4">
          <LegalLinks />
        </div>
      </div>
    </Screen>
  )
}

// Small links to both pages, for Welcome and the start screen's menu.
export function LegalLinks() {
  return (
    <p className="m-0 text-center text-sm text-muted">
      <a data-testid="link-privacy" href="/privacy" className="underline underline-offset-4">
        Privacy
      </a>
      {' · '}
      <a data-testid="link-impressum" href="/impressum" className="underline underline-offset-4">
        Impressum
      </a>
    </p>
  )
}
