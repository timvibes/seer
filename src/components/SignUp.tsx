import { useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import type { User } from '@supabase/supabase-js'
import { humanCheckToken } from '../lib/captcha'
import { Screen } from '../kit/Screen'
import { MainButton, AltButton, BackButton, ArmButton } from '../kit/Buttons'
import { useSkin } from '../kit/skin'
import {
  logIn,
  checkUsername,
  resendSignUp,
  setPassword,
  setUsername,
  deleteMyAccount,
  requestPasswordReset,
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

// Google's own button (their branding rules: the "G" mark and "Continue with Google",
// dark theme), opening Google's sign-in.
export function GoogleButton({ onClick, testid }: { onClick: () => Promise<void>; testid: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      <button
        type="button"
        data-testid={testid}
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setError(null)
          onClick().catch((e) => {
            setError((e as Error).message)
            setBusy(false)
          })
        }}
        className="flex h-14 items-center justify-center gap-3 rounded border border-[#8E918F] bg-[#131314] px-3 text-[17px] font-medium text-[#E3E3E3] disabled:opacity-60"
      >
        <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {busy ? 'Opening Google…' : 'Continue with Google'}
      </button>
      {error && <p className="m-0 text-ember">{error}</p>}
    </>
  )
}

const label = <p className="m-0 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Double Werewolf</p>
const step = (n: number) => <p className="m-0 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Sign up · step {n} of 3</p>

// Step 1: the email. The parent creates the guest login if there's none yet, then asks
// Supabase for the confirmation email.
export function SignUpEmail({
  initial,
  onGoogle,
  onSubmit,
  onBack,
  backTo,
  captchaRef,
}: {
  initial: string
  onGoogle: () => Promise<void>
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
        {title('Create an account')}
        {/* Google first, above the email field: on a phone the keyboard covered it (Tim, 28 Dec). */}
        <GoogleButton testid="signup-google" onClick={onGoogle} />
        <p className="m-0 text-center text-muted">or use your email</p>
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
// The username field with its live checks, shared by sign-up and Change username: a
// broken name says why at once (Tim, 14 Dec); a well-formed one is checked with the
// server a moment after typing stops, with free names offered when it's taken.
function useUsernameField(label: string, testid: string) {
  const [name, setName] = useState('')
  const [check, setCheck] = useState<NameCheck | null>(null)
  const [tips, setTips] = useState<string[]>([])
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

  const bad = !!problem || check === 'taken' || check === 'invalid'
  const note = problem ? (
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

  const element = (
    <>
      {field(
        label,
        <input
          data-testid={testid}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          autoComplete="username"
          autoCapitalize="off"
          aria-invalid={bad}
          className={`${inputCls} ${bad ? badField : ''}`}
        />,
        note,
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
    </>
  )
  return { name: name.trim(), ok: !problem && check === 'free', element }
}

// A new password: at least 8 characters, with a lowercase and an uppercase letter, a
// number and a symbol (Tim, 29 Dec). The same rule as the server's, shown as a list
// that ticks off while typing. The symbols are the ones Supabase counts.
const SYMBOLS = '!@#$%^&*()_+-=[]{};\'\\:"|<>?,./`~'
const PASSWORD_RULES: { label: string; met: (p: string) => boolean }[] = [
  { label: '8 characters', met: (p) => p.length >= 8 },
  { label: 'a lowercase letter', met: (p) => /[a-z]/.test(p) },
  { label: 'an uppercase letter', met: (p) => /[A-Z]/.test(p) },
  { label: 'a number', met: (p) => /[0-9]/.test(p) },
  { label: 'a symbol, like ! ? # or -', met: (p) => [...p].some((ch) => SYMBOLS.includes(ch)) },
]

function usePasswordField(label: string, testid: string) {
  const [password, setPw] = useState('')
  const missing = PASSWORD_RULES.filter((r) => !r.met(password))
  const bad = password.length > 0 && missing.length > 0
  const element = field(
    label,
    <input
      data-testid={testid}
      type="password"
      value={password}
      onChange={(e) => setPw(e.target.value)}
      autoComplete="new-password"
      className={`${inputCls} ${bad ? badField : ''}`}
    />,
    <ul data-testid={`${testid}-rules`} className="m-0 flex flex-col gap-0.5 p-0 text-[15px]">
      {PASSWORD_RULES.map((r) => {
        const met = r.met(password)
        return (
          <li
            key={r.label}
            data-met={met}
            className={`list-none ${met ? 'text-soft' : password ? 'text-ember' : 'text-muted'}`}
          >
            {met ? '✓' : '·'} At least {r.label}
          </li>
        )
      })}
    </ul>,
  )
  return { password, ok: missing.length === 0, element }
}

// A form screen that saves once, showing what went wrong if it fails.
function useSave(run: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await run()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }
  const errorLine = (testid: string) =>
    error && (
      <p data-testid={testid} className="m-0 text-ember">
        {error}
      </p>
    )
  return { busy, save, errorLine }
}

// Step 3: the email is confirmed; choose a password (email accounts) and a username.
export function FinishAccount({
  needsPassword,
  onDone,
}: {
  needsPassword: boolean
  onDone: (username: string) => void
}) {
  useSkin('house')
  const pw = usePasswordField('Choose a password', 'finish-password')
  const un = useUsernameField('Choose your username', 'finish-username')
  const { busy, save, errorLine } = useSave(async () => {
    if (needsPassword) await setPassword(pw.password)
    onDone(await setUsername(un.name))
  })
  const canSave = (!needsPassword || pw.ok) && un.ok && !busy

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
          {needsPassword && pw.element}
          {un.element}
          {errorLine('finish-error')}
        </div>
      </Screen>
    </form>
  )
}

// Change username, from the start screen's menu: once every 30 days (Tim, 28 Dec; the
// server enforces it). Games already joined keep the name they were joined under.
export function ChangeUsername({
  current,
  nextChange,
  onDone,
  onBack,
}: {
  current: string
  nextChange: string | null
  onDone: (username: string) => void
  onBack: () => void
}) {
  useSkin('house')
  const un = useUsernameField('New username', 'change-username')
  const { busy, save, errorLine } = useSave(async () => onDone(await setUsername(un.name)))

  if (nextChange)
    return (
      <Screen top={label} thumb={<BackButton to="Your games" onClick={onBack} />}>
        {title('Change username')}
        <p data-testid="change-locked" className="m-0 text-soft">
          You’re <b className="text-ink">{current}</b>. A username can change once every 30 days: you can change it again
          on <b className="text-ink">{nextChange}</b>.
        </p>
      </Screen>
    )

  return (
    <form onSubmit={save} className="contents">
      <Screen
        top={label}
        thumb={
          <>
            <button type="submit" data-testid="change-save" disabled={!un.ok || busy} className={submitCls}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <BackButton to="Your games" onClick={onBack} />
          </>
        }
      >
        {title('Change username')}
        <p className="m-0 text-soft">
          You’re <b className="text-ink">{current}</b>. You can change it once every 30 days. Games you’ve already joined
          keep the name they were joined under.
        </p>
        {un.element}
        {errorLine('change-error')}
      </Screen>
    </form>
  )
}

// Forgot password, step 1: the email. Supabase sends a link only if there's an account,
// and the screen never says which, so it can't be used to find out who has one.
export function ForgotPassword({ onBack }: { onBack: () => void }) {
  useSkin('house')
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const check = useRef<HTMLDivElement>(null)
  const { busy, save, errorLine } = useSave(async () => {
    await requestPasswordReset(email, await humanCheckToken(check.current!))
    setSent(true)
  })

  if (sent)
    return (
      <Screen top={label} thumb={<BackButton to="Log in" onClick={onBack} />}>
        <div data-testid="forgot-sent" className="flex flex-col gap-3">
          {title('Check your inbox')}
          <p className="m-0 text-soft">
            If there’s an account for <b className="text-ink">{email.trim()}</b>, we sent it a link. Tap it within 24
            hours to choose a new password.
          </p>
          <p className="m-0 text-muted">Nothing there? Look in your spam folder.</p>
        </div>
      </Screen>
    )

  return (
    <form onSubmit={save} className="contents">
      <Screen
        top={label}
        thumb={
          <>
            <button
              type="submit"
              data-testid="forgot-send"
              disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())}
              className={submitCls}
            >
              {busy ? 'Sending…' : 'Send me a link'}
            </button>
            <BackButton to="Log in" onClick={onBack} />
          </>
        }
      >
        {title('Forgot your password?')}
        <p className="m-0 text-soft">We’ll email you a link to choose a new one.</p>
        {field(
          'Email',
          <input
            data-testid="forgot-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="off"
            autoFocus
            className={inputCls}
          />,
        )}
        {errorLine('forgot-error')}
        {/* The human check (D25) renders here, and only if Cloudflare needs a click. */}
        <div ref={check} />
      </Screen>
    </form>
  )
}

// Forgot password, step 2: the link logged you in; choose the new password.
export function NewPassword({ onDone }: { onDone: () => void }) {
  useSkin('house')
  const pw = usePasswordField('New password', 'new-password')
  const { busy, save, errorLine } = useSave(async () => {
    await setPassword(pw.password)
    onDone()
  })
  return (
    <form onSubmit={save} className="contents">
      <Screen
        top={label}
        thumb={
          <button type="submit" data-testid="new-password-save" disabled={!pw.ok || busy} className={submitCls}>
            {busy ? 'Saving…' : 'Save and continue'}
          </button>
        }
      >
        <div data-testid="new-password-screen" className="flex flex-col gap-[var(--kit-gap)]">
          {title('Choose a new password')}
          {pw.element}
          {errorLine('new-password-error')}
        </div>
      </Screen>
    </form>
  )
}

// Log in with email and password (D41). On a guest's phone that's in games, it first
// says those games stay with the guest login (Tim, 13 Dec).
export function LogIn({
  guestGames,
  onGoogle,
  onForgot,
  onDone,
  onBack,
  backTo,
}: {
  guestGames: number
  onGoogle: () => Promise<void>
  onForgot: () => void
  onDone: (user: User) => Promise<void>
  onBack: () => void
  backTo: string
}) {
  useSkin('house')
  const [email, setEmail] = useState('')
  const [password, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const check = useRef<HTMLDivElement>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onDone(await logIn(email, password, await humanCheckToken(check.current!)))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="contents">
      <Screen
        top={label}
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
        <GoogleButton testid="login-google" onClick={onGoogle} />
        <p className="m-0 text-center text-muted">or with your email</p>
        {field(
          'Email',
          <input
            data-testid="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoCapitalize="off"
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
        <button
          type="button"
          data-testid="login-forgot"
          onClick={onForgot}
          className="self-start text-base text-muted underline underline-offset-4"
        >
          Forgot your password?
        </button>
        {/* The human check (D25) renders here, and only if Cloudflare needs a click. */}
        <div ref={check} />
      </Screen>
    </form>
  )
}

// Delete my account (D44), from the start screen's menu: what happens, then two taps.
export function DeleteAccount({ username, onDone, onBack }: { username: string; onDone: () => void; onBack: () => void }) {
  useSkin('house')
  const [error, setError] = useState<string | null>(null)
  return (
    <Screen
      top={label}
      thumb={
        <>
          <ArmButton
            testid="delete-account"
            armed="Tap again: delete for good"
            onConfirm={() =>
              deleteMyAccount()
                .then(onDone)
                .catch((e) => setError((e as Error).message))
            }
          >
            Delete my account
          </ArmButton>
          <BackButton to="Your games" onClick={onBack} />
        </>
      }
    >
      {title('Delete your account?')}
      <p className="m-0 text-soft">
        This deletes <b className="text-ink">{username}</b> for good. It can’t be undone.
      </p>
      <ul className="m-0 flex flex-col gap-1.5 pl-5 text-soft">
        <li>Your email address, password and username are deleted.</li>
        <li>Games you’re in end for you: a lobby seat opens up, and in a running game your cards are removed.</li>
        <li>Games you run are ended.</li>
        <li>In past games, your name becomes “Deleted player”.</li>
      </ul>
      {error && (
        <p data-testid="delete-error" className="m-0 text-ember">
          {error}
        </p>
      )}
    </Screen>
  )
}
