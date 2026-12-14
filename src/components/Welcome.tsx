import type { Ref } from 'react'
import { Screen } from '../kit/Screen'
import { MainButton, AltButton } from '../kit/Buttons'
import { useSkin } from '../kit/skin'

type Props = {
  code: string // a room code from a scanned QR, or ''
  busy: boolean
  error: string | null
  onGuest: () => void
  onSignUp: () => void
  onLogIn: () => void
  captchaRef: Ref<HTMLDivElement>
}

// The first screen on a phone with no login yet (accounts plan; DECISIONS D41), in the
// neutral house look: sign up, log in, or play as a guest. A scanned QR keeps its room
// code, so the guest lands on that game's name step.
export function Welcome({ code, busy, error, onGuest, onSignUp, onLogIn, captchaRef }: Props) {
  useSkin('house')
  return (
    <Screen
      thumb={
        <>
          <AltButton testid="welcome-google" disabled onClick={() => {}}>
            Continue with Google
          </AltButton>
          <MainButton testid="welcome-signup" disabled={busy} onClick={onSignUp}>
            Sign up with email
          </MainButton>
          <AltButton testid="welcome-login" disabled={busy} onClick={onLogIn}>
            I have an account: log in
          </AltButton>
          <button
            type="button"
            data-testid="welcome-guest"
            disabled={busy}
            onClick={onGuest}
            className="h-11 text-base text-muted underline underline-offset-4 disabled:opacity-40"
          >
            {busy ? 'Starting…' : 'Play as guest'}
          </button>
        </>
      }
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <h1 className="m-0 font-title text-[52px] leading-none [font-weight:var(--sk-title-weight)]">Double Werewolf</h1>
        <p className="m-0 font-tale text-[21px] leading-snug text-soft">
          Two cards.
          <br />
          One night.
          <br />
          Nobody to trust.
        </p>
        <p className="m-0 max-w-[30ch] text-soft">
          {code
            ? `You’re joining room ${code}. Log in, or play as a guest.`
            : 'Log in to run a game or join one, and find your games again on any phone.'}
        </p>
        {/* Until the next pieces are built (D41): */}
        <p className="m-0 text-sm text-muted">Google is coming next.</p>
        {error && (
          <p data-testid="welcome-error" className="m-0 text-ink">
            {error}
          </p>
        )}
        {/* The first-visit human check renders here, and only if Cloudflare needs a click. */}
        <div ref={captchaRef} />
      </div>
    </Screen>
  )
}
