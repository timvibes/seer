import { supabase } from './supabase'

// Accounts (DECISIONS D41): sign-up turns this phone's guest (anonymous) login into an
// account, in the only order Supabase allows: email → confirmation link → password.
// The same login keeps every game the guest was in.

// Where a link in an email leads back to: this very app (a preview link or the live site).
const back = () => window.location.origin

// Supabase's messages, in the app's words.
function friendly(e: { message: string; code?: string; reasons?: string[] }): Error {
  const m = e.message
  if (e.code === 'email_exists' || /already been registered/i.test(m))
    return new Error('There’s already an account with this email. Log in instead.')
  if (/only request this after (\d+) seconds/i.test(m))
    return new Error(`You can send another in ${m.match(/after (\d+) seconds/i)![1]} seconds.`)
  if (e.code === 'over_email_send_rate_limit' || /rate limit/i.test(m))
    return new Error('Too many emails just now. Wait a little, then try again.')
  if (/not authorized/i.test(m)) return new Error('This test version can only send emails to the team’s own addresses.')
  // Each refusal in its own words (Tim, 28 Dec: "should be different from the old
  // password" was shown as "too short").
  if (e.code === 'same_password' || /different from the old/i.test(m))
    return new Error('That’s your current password. Choose a different one.')
  if (e.code === 'weak_password') {
    const why = (e as { reasons?: string[] }).reasons ?? []
    if (why.includes('pwned')) return new Error('That password appears in known leaks. Choose another one.')
    if (why.includes('characters'))
      return new Error('Use a lowercase and an uppercase letter, a number and a symbol in your password.')
    if (why.includes('length') || /at least \d+ characters/i.test(m)) return new Error('Choose a longer password: at least 8 characters.')
    return new Error(m)
  }
  return new Error(m)
}

// Continue with Google (D41, step 3). A guest *links* Google to the guest login, so it
// becomes an account and keeps its games; a phone with no login, or Log in, signs in
// with Google. Both leave for Google and come back here (a QR's room code included).
export async function continueWithGoogle(link: boolean): Promise<void> {
  const redirectTo = window.location.origin + window.location.pathname + window.location.search
  const { error } = link
    ? await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo } })
    : await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
  if (error) throw friendly(error)
}

// Ask for the confirmation email. The login must already exist (a guest).
export async function requestSignUp(email: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: back() })
  if (error) throw friendly(error)
}

// Send it again = ask again: Supabase's own "resend" looks the login up by its current
// email, which a guest doesn't have yet, and then quietly sends nothing (Tim's test,
// 14 Dec). Asking again sends a fresh link; the older one stops working.
export async function resendSignUp(email: string): Promise<void> {
  await requestSignUp(email)
}

// Has the link been tapped, maybe on another phone or browser? A fresh login says so.
export async function signUpConfirmed(): Promise<boolean> {
  const { data, error } = await supabase.auth.refreshSession()
  if (error || !data.user) return false
  return !data.user.is_anonymous
}

// Log in to an account. On a guest's phone this replaces the guest login (D41).
// The live project asks for the human check's token here (D25), like for a guest login.
export async function logIn(email: string, password: string, captchaToken?: string): Promise<import('@supabase/supabase-js').User> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken } })
  if (error) {
    if (error.code === 'invalid_credentials' || /invalid login/i.test(error.message)) throw new Error('Wrong email or password.')
    throw friendly(error)
  }
  return data.user
}

// Delete my account (D44): leaves or ends my open games, renames me "Deleted player" in
// every game, deletes the login. Then this phone forgets the login too.
export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw error
  await supabase.auth.signOut({ scope: 'local' })
}

export async function logOut(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

// Forgot password: email a link that logs in and opens "Choose a new password".
export async function requestPasswordReset(email: string, captchaToken?: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: back(), captchaToken })
  if (error) throw friendly(error)
}

// Opened from a forgot-password link? Read once at start-up, before Supabase tidies the
// address (the link's login arrives with type=recovery in the # part).
export const cameFromPasswordReset = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'

export async function setPassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw friendly(error)
}

// My username, and from when I may change it again (once every 30 days; the first
// choice doesn't count). `nextChange` is null while a change is allowed.
export async function fetchMyProfile(): Promise<{ username: string | null; nextChange: string | null }> {
  const { data, error } = await supabase.from('profiles').select('username, username_changed_at').maybeSingle()
  if (error) throw error
  const changed = data?.username_changed_at ? new Date(data.username_changed_at) : null
  return { username: data?.username ?? null, nextChange: changed ? nextChangeFrom(changed) : null }
}

export function nextChangeFrom(changed: Date): string | null {
  const next = new Date(changed.getTime() + 30 * 24 * 3600 * 1000)
  if (next <= new Date()) return null
  return next.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export type NameCheck = 'free' | 'taken' | 'invalid'

export async function checkUsername(name: string): Promise<NameCheck> {
  const { data, error } = await supabase.rpc('check_username', { p_name: name })
  if (error) throw error
  return data as NameCheck
}

export async function suggestUsernames(name: string): Promise<string[]> {
  const { data, error } = await supabase.rpc('suggest_usernames', { p_name: name })
  if (error) throw error
  return (data ?? []) as string[]
}

export async function setUsername(name: string): Promise<string> {
  const { data, error } = await supabase.rpc('set_username', { p_name: name })
  if (error) throw error
  return data as string
}

// A confirmation link that failed (expired or already used) comes back with an error
// in the address bar's # part. Read it once, then tidy the address.
export function takeLinkError(): string | null {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const code = params.get('error_code')
  if (!code && !params.get('error')) return null
  window.history.replaceState(null, '', window.location.pathname + window.location.search)
  if (code === 'otp_expired') return 'That link has expired or was already used. Send a new one.'
  if (code === 'identity_already_exists')
    return 'This Google account already has its own account. Log in with Google instead.'
  return params.get('error_description') ?? 'That didn’t work. Please try again.'
}
