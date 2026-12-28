// Set the test project's login settings (DECISIONS D41) through the Supabase
// Management API, so they live in the repo rather than in dashboard clicks.
// Prints the relevant settings before and after. The token comes from the
// SUPABASE_ACCESS_TOKEN environment variable and is never printed.
//
// Usage (from the "Login settings" GitHub run): node scripts/auth-config.mjs [--check]
//   --check only prints the current settings.

const PROJECT_REF = 'rdembkppnqaonqzuvsqi' // the test project; live gets its own settings at the switch

const settings = {
  // Where a confirmation or reset link may lead back to: preview links and the tests.
  // The app always names its own address; the site URL is only the fallback.
  site_url: 'https://double-werewolf-git-accounts-double-werewolf.vercel.app',
  uri_allow_list: [
    'https://double-werewolf-*-double-werewolf.vercel.app/**',
    'http://localhost:5173/**',
    'http://localhost:5174/**',
  ].join(','),
  // Links in emails work for 24 hours (Tim, accounts plan decision 3).
  mailer_otp_exp: 86400,
  // The app asks for at least 8 characters; the server agrees.
  password_min_length: 8,
  // Google sign-in (D41, step 3). The client ID isn't secret; the secret comes from the
  // GOOGLE_CLIENT_SECRET GitHub secret. A guest who picks Google *links* it to the guest
  // login (keeps their games), which needs manual linking on.
  external_google_enabled: true,
  external_google_client_id: '267584386914-bjvf6pg2hi0187d5srrs1vao0296p25a.apps.googleusercontent.com',
  external_google_secret: process.env.GOOGLE_CLIENT_SECRET,
  security_manual_linking_enabled: true,
}

// Our own email text. Supabase allows it only with our own email sender, which comes in
// step 4 (D41). Sign-up turns a guest login into an account by adding an email, so
// Supabase sends its "change email" message, whose standard text ("from … to …")
// reads oddly for a guest with no email yet.
export const emailTexts = {
  mailer_subjects_email_change: 'Confirm your email for Double Werewolf',
  mailer_templates_email_change_content: [
    '<h2>Confirm your email</h2>',
    '<p>Tap the link to finish signing up for Double Werewolf. It works for 24 hours.</p>',
    '<p><a href="{{ .ConfirmationURL }}">Confirm my email</a></p>',
    '<p>If you didn’t sign up, you can ignore this email.</p>',
  ].join('\n'),
}

const shown = [
  'site_url',
  'uri_allow_list',
  'mailer_otp_exp',
  'mailer_subjects_email_change',
  'mailer_autoconfirm',
  'external_email_enabled',
  'external_anonymous_users_enabled',
  'mailer_secure_email_change_enabled',
  'password_min_length',
  'password_required_characters',
  'password_hibp_enabled',
  'rate_limit_email_sent',
  'security_captcha_enabled',
  'external_google_enabled',
  'external_google_client_id',
  'security_manual_linking_enabled',
]

const token = process.env.SUPABASE_ACCESS_TOKEN
if (!token) {
  console.error('The SUPABASE_ACCESS_TOKEN secret is missing.')
  process.exit(1)
}
const url = `https://api.supabase.com/v1/projects/${PROJECT_REF}/config/auth`
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

async function call(method, body) {
  const res = await fetch(url, { method, headers, body: body && JSON.stringify(body) })
  if (!res.ok) {
    console.error(`${method} failed: HTTP ${res.status} ${await res.text()}`)
    process.exit(1)
  }
  return res.json()
}
const pick = (c) => Object.fromEntries(shown.map((k) => [k, c[k]]))

console.log('Before:', JSON.stringify(pick(await call('GET')), null, 2))
if (process.argv[2] !== '--check' && !settings.external_google_secret) {
  console.error('The GOOGLE_CLIENT_SECRET GitHub secret is missing (Settings → Secrets and variables → Actions).')
  process.exit(1)
}
if (process.argv[2] !== '--check') {
  console.log('After:', JSON.stringify(pick(await call('PATCH', settings)), null, 2))
}
