import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import type { User } from '@supabase/supabase-js'
import { Screen } from '../kit/Screen'
import { MainButton, AltButton, BackButton } from '../kit/Buttons'
import { useSkin } from '../kit/skin'
import {
  logIn,
  checkUsername,
  resendSignUp,
  setPassword,
  setUsername,
  signUpConfirmed,
  suggestUsernames,
  type NameCheck,
} from '../lib/account'

// Sign-up (accounts plan; DECISIONS D41), in the neutral house look:
// 1. your email → 2. check your inbox → (tap the link) → 3. password and username.

const title = (t: string) => (
  <h1 className="m-0 text-balance font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">{t}</h1>
)
const field = (label: string, input: ReactNode, note?: ReactNode) => (
  <label className="flex flex-col gap-1.5">
    <span className="text-sm text-muted">{label}</span>
    {input}
    {note}
  </label>
)
const inputCls = 'h-14 rounded-md border border-soft bg-surface px-3.5 text-xl text-ink'
const submitCls = 'h-[var(--kit-main-h)] rounded bg-ink px-3 text-[19px] font-bold text-ground disabled:opacity-40'
const warnCls = 'text-[15px] text-ember'
const badField = 'border-ember'

// What's wrong with a username, in words, before asking the server (Tim, 14 Dec: a
// greyed-out Done didn't say the space was the problem).
function nameProblem(n: string): string | null {
  if (/\s/.test(n)) return 'No spaces: use a dot or underscore instead, like anna.m'
  if (/[^A-Za-z0-9._]/.test(n)) return 'Only letters, numbers, dots and underscores'
  if (n.length < 3) return 'Too short: at least 3 characters'
  return null
}

const step = (n: number) => <p className="m-0 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Sign up · step {n} of 3</p>

// Step 1: the email. The parent creates the guest login if there's none yet, then asks
// Supabase for the confirmation email.
export function SignUpEmail({
  initial,
  onSubmit,
  onBack,
  backTo,
  captchaRef,
}: {
  initial: string
  onSubmit: (email: string) => Promise<void>
  onBack: () => void
  backTo: string
  captchaRef?: Ref<HTMLDivElement>
}) {
  useSkin('house')
  const [email, setEmail] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const valid = /^\S+@\S+\.\S+$/.test(email.trim())

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(email.trim())
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <Screen
        top={step(1)}
        thumb={
          <>
            <button type="submit" data-testid="signup-send" disabled={busy || !valid} className={submitCls}>
              {busy ? 'Sending…' : 'Send me the link'}
            </button>
            <BackButton to={backTo} onClick={onBack} />
          </>
        }
      >
        {title('Your email')}
        <p className="m-0 text-soft">
          We’ll send a link to confirm it. Then you choose a password and the name other players see.
        </p>
        {field(
          'Email',
          <input
            data-testid="signup-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="off"
            autoFocus
            className={inputCls}
          />,
        )}
        {error && (
          <p data-testid="signup-error" className="m-0 text-ink">
            {error}
          </p>
        )}
        {captchaRef && <div ref={captchaRef} />}
      </Screen>
    </form>
  )
}

// Step 2: check your inbox. Waits here for the link, which may be tapped on another
// phone or in another browser: a fresh login every few seconds tells.
export function Inbox({
  email,
  initialNote,
  onConfirmed,
  onOtherEmail,
  onLater,
}: {
  email: string
  initialNote: string | null
  onConfirmed: () => void
  onOtherEmail: () => void
  onLater: () => void
}) {
  useSkin('house')
  const [note, setNote] = useState<string | null>(initialNote)
  const [busy, setBusy] = useState(false)
  const done = useRef(onConfirmed)
  done.current = onConfirmed

  useEffect(() => {
    let stop = false
    const t = setInterval(async () => {
      if (!stop && (await signUpConfirmed())) {
        stop = true
        done.current()
      }
    }, 4000)
    return () => {
      stop = true
      clearInterval(t)
    }
  }, [])

  async function again() {
    setBusy(true)
    setNote(null)
    try {
      await resendSignUp(email)
      setNote('Sent again: use the newest email, the older link no longer works. It can take a minute.')
    } catch (e) {
      setNote((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      top={step(2)}
      thumb={
        <>
          <MainButton testid="inbox-resend" disabled={busy} onClick={again}>
            {busy ? 'Sending…' : 'Send it again'}
          </MainButton>
          <AltButton testid="inbox-other" onClick={onOtherEmail}>
            Use a different email
          </AltButton>
          <BackButton to="Your games" onClick={onLater} />
        </>
      }
    >
      <div data-testid="inbox" className="flex flex-col gap-3">
        {title('Check your inbox')}
        <p className="m-0 text-soft">
          We sent a link to <b className="text-ink">{email}</b>. Tap it within 24 hours to confirm your email. This
          screen moves on by itself once you have.
        </p>
        <p className="m-0 text-muted">Nothing there? Look in your spam folder.</p>
        {note && <p className="m-0 text-ink">{note}</p>}
      </div>
    </Screen>
  )
}

// Step 3: the email is confirmed; choose a password (email accounts) and a username.
// The app checks the name as you type and offers free ones if it's taken.
export function FinishAccount({
  needsPassword,
  onDone,
}: {
  needsPassword: boolean
  onDone: (username: string) => void
}) {
  useSkin('house')
  const [password, setPw] = useState('')
  const [name, setName] = useState('')
  const [check, setCheck] = useState<NameCheck | null>(null)
  const [tips, setTips] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // A broken name says why at once; a well-formed one is checked with the server a
  // moment after typing stops, with free names offered when it's taken.
  const problem = name ? nameProblem(name) : null
  useEffect(() => {
    const n = name
    setCheck(null)
    setTips([])
    if (!n || nameProblem(n)) return
    let live = true
    const t = setTimeout(async () => {
      try {
        const c = await checkUsername(n)
        if (!live) return
        setCheck(c)
        if (c === 'taken') {
          const s = await suggestUsernames(n)
          if (live) setTips(s)
        }
      } catch {
        // the final save checks again
      }
    }, 400)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [name])

  const pwOk = !needsPassword || password.length >= 8
  const pwShort = needsPassword && password.length > 0 && password.length < 8
  const canSave = pwOk && !problem && check === 'free' && !busy

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (needsPassword) await setPassword(password)
      onDone(await setUsername(name.trim()))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const nameBad = !!problem || check === 'taken' || check === 'invalid'
  const nameNote = problem ? (
    <span data-testid="username-problem" className={warnCls}>
      {problem}
    </span>
  ) : check === 'taken' ? (
    <span data-testid="username-taken" className={warnCls}>
      That name is taken.{tips.length > 0 && ' Try one of these:'}
    </span>
  ) : check === 'invalid' ? (
    <span className={warnCls}>3 to 20 letters, numbers, dots or underscores. No spaces.</span>
  ) : check === 'free' ? (
      <span data-testid="username-free" className="text-[15px] text-soft">
        ✓ Free
      </span>
    ) : (
      <span className="text-[15px] text-muted">Everyone at the table sees this name. You can change it later.</span>
    )

  return (
    <form onSubmit={save} className="contents">
      <Screen
        top={step(3)}
        thumb={
          <button type="submit" data-testid="finish-save" disabled={!canSave} className={submitCls}>
            {busy ? 'Saving…' : 'Done'}
          </button>
        }
      >
        <div data-testid="finish-account" className="flex flex-col gap-[var(--kit-gap)]">
          {title('Email confirmed')}
          {needsPassword &&
            field(
              'Choose a password',
              <input
                data-testid="finish-password"
                type="password"
                value={password}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="new-password"
                className={`${inputCls} ${pwShort ? badField : ''}`}
              />,
              pwShort ? (
                <span className={warnCls}>
                  At least 8 characters ({8 - password.length} more)
                </span>
              ) : (
                <span className="text-[15px] text-muted">At least 8 characters.</span>
              ),
            )}
          {field(
            'Choose your username',
            <input
              data-testid="finish-username"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={20}
              autoComplete="username"
              autoCapitalize="off"
              aria-invalid={nameBad}
              className={`${inputCls} ${nameBad ? badField : ''}`}
            />,
            nameNote,
          )}
          {tips.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {tips.map((t) => (
                <button
                  key={t}
                  type="button"
                  data-testid="username-tip"
                  onClick={() => setName(t)}
                  className="min-h-11 rounded border border-soft px-3 text-base text-ink"
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          {error && (
            <p data-testid="finish-error" className="m-0 text-ink">
              {error}
            </p>
          )}
        </div>
      </Screen>
    </form>
  )
}

// Log in with email and password (D41). On a guest's phone that's in games, it first
// says those games stay with the guest login (Tim, 13 Dec).
export function LogIn({
  guestGames,
  onDone,
  onBack,
  backTo,
}: {
  guestGames: number
  onDone: (user: User) => Promise<void>
  onBack: () => void
  backTo: string
}) {
  useSkin('house')
  const [email, setEmail] = useState('')
  const [password, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onDone(await logIn(email, password))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <Screen
        top={<p className="m-0 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Double Werewolf</p>}
        thumb={
          <>
            <button type="submit" data-testid="login-submit" disabled={busy || !email.trim() || !password} className={submitCls}>
              {busy ? 'Logging in…' : 'Log in'}
            </button>
            <BackButton to={backTo} onClick={onBack} />
          </>
        }
      >
        {title('Log in')}
        {guestGames > 0 && (
          <p data-testid="login-guest-warning" className="m-0 text-ember">
            You’re in {guestGames === 1 ? 'a game' : `${guestGames} games`} as a guest. Those stay with the guest login and
            will be gone from this phone.
          </p>
        )}
        {field(
          'Email',
          <input
            data-testid="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="off"
            autoFocus
            className={inputCls}
          />,
        )}
        {field(
          'Password',
          <input
            data-testid="login-password"
            type="password"
            value={password}
            onChange={(e) => setPw(e.target.value)}
            autoComplete="current-password"
            className={inputCls}
          />,
        )}
        {error && (
          <p data-testid="login-error" className="m-0 text-ember">
            {error}
          </p>
        )}
      </Screen>
    </form>
  )
}
