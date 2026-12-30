// Set a project's login settings (DECISIONS D41) through the Supabase Management API,
// so they live in the repo rather than in dashboard clicks. Prints the relevant
// settings before and after. The token comes from the SUPABASE_ACCESS_TOKEN
// environment variable and is never printed.
//
// Usage (from the "Login settings" GitHub run): node scripts/auth-config.mjs [--check] [--live]
//   --check only prints the current settings; --live sets the live project (the launch).
// The human check (Attack Protection, D25) is set in the dashboard and left alone here.

const live = process.argv.includes('--live')
const PROJECT_REF = live ? 'rpxivfwtrifzmmsratvs' : 'rdembkppnqaonqzuvsqi'

const settings = {
  // Where a confirmation or reset link may lead back to. The app always names its own
  // address; the site URL is only the fallback. Live: the real site only. Test: preview
  // links and the tests.
  ...(live
    ? {
        site_url: 'https://doublewerewolf.app',
        uri_allow_list: ['https://doublewerewolf.app/**', 'https://www.doublewerewolf.app/**'].join(','),
      }
    : {
        site_url: 'https://double-werewolf-git-accounts-double-werewolf.vercel.app',
        uri_allow_list: [
          'https://double-werewolf-*-double-werewolf.vercel.app/**',
          'http://localhost:5173/**',
          'http://localhost:5174/**',
        ].join(','),
      }),
  // Links in emails work for 24 hours (Tim, accounts plan decision 3).
  mailer_otp_exp: 86400,
  // The app asks for at least 8 characters; the server agrees.
  password_min_length: 8,
  // …with a lower- and an uppercase letter, a number and a symbol (Tim, 29 Dec).
  password_required_characters:
    // (Supabase's own spelling of the option, with the backslash written twice.)
    'abcdefghijklmnopqrstuvwxyz:ABCDEFGHIJKLMNOPQRSTUVWXYZ:0123456789:!@#$%^&*()_+-=[]{};\'\\\\:"|<>?,./`~',
  // Google sign-in (D41, step 3). The client ID isn't secret; the secret comes from the
  // GOOGLE_CLIENT_SECRET GitHub secret. A guest who picks Google *links* it to the guest
  // login (keeps their games), which needs manual linking on.
  external_google_enabled: true,
  external_google_client_id: '267584386914-bjvf6pg2hi0187d5srrs1vao0296p25a.apps.googleusercontent.com',
  external_google_secret: process.env.GOOGLE_CLIENT_SECRET,
  security_manual_linking_enabled: true,
}

// Our own email sender (D41, step 4): Resend, sending from doublewerewolf.app. The key
// comes from the RESEND_API_KEY GitHub secret; without it the sender isn't changed.
// Replies go to support@, which Porkbun forwards to Tim.
const sender = process.env.RESEND_API_KEY
  ? {
      smtp_host: 'smtp.resend.com',
      smtp_port: '465',
      smtp_user: 'resend',
      smtp_pass: process.env.RESEND_API_KEY,
      smtp_admin_email: 'support@doublewerewolf.app',
      smtp_sender_name: 'Double Werewolf',
    }
  : null

// Our own email text, allowed only with our own sender. Sign-up turns a guest login into
// an account by adding an email, so Supabase sends its "change email" message, whose
// standard text ("from … to …") reads oddly for a guest with no email yet.
const emailTexts = {
  mailer_subjects_email_change: 'Confirm your email for Double Werewolf',
  mailer_templates_email_change_content: [
    '<h2>Confirm your email</h2>',
    '<p>Tap the link to finish signing up for Double Werewolf. It works for 24 hours.</p>',
    '<p><a href="{{ .ConfirmationURL }}">Confirm my email</a></p>',
    '<p>If you didn’t sign up, you can ignore this email.</p>',
  ].join('\n'),
  mailer_subjects_recovery: 'Choose a new password for Double Werewolf',
  mailer_templates_recovery_content: [
    '<h2>Choose a new password</h2>',
    '<p>Tap the link to choose a new password for Double Werewolf. It works for 24 hours.</p>',
    '<p><a href="{{ .ConfirmationURL }}">Choose a new password</a></p>',
    '<p>If you didn’t ask for this, you can ignore this email: your password stays as it is.</p>',
  ].join('\n'),
}
if (sender) Object.assign(settings, sender, emailTexts)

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
  'smtp_host',
  'smtp_admin_email',
  'smtp_sender_name',
  'mailer_subjects_email_change',
  'mailer_subjects_recovery',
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

console.log(`Project: ${live ? 'LIVE' : 'test'} (${PROJECT_REF})`)
console.log('Before:', JSON.stringify(pick(await call('GET')), null, 2))
// Where the projects run (for the privacy page, D44).
for (const ref of [PROJECT_REF, 'rpxivfwtrifzmmsratvs']) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}`, { headers })
  if (r.ok) {
    const p = await r.json()
    console.log(`Project ${p.name}: region ${p.region}`)
  }
}
if (!sender) console.log('No RESEND_API_KEY secret: the email sender and email texts stay as they are.')
const checkOnly = process.argv.includes('--check')
if (!checkOnly && !settings.external_google_secret) {
  console.error('The GOOGLE_CLIENT_SECRET GitHub secret is missing (Settings → Secrets and variables → Actions).')
  process.exit(1)
}
if (!checkOnly) {
  console.log('After:', JSON.stringify(pick(await call('PATCH', settings)), null, 2))
}
