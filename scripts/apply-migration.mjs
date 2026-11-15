// Apply a SQL file (or run a quick check) against the Supabase database using
// the Management API. The access token is read from the git-ignored file
// supabase/.access_token and is never printed.
//
// Usage:
//   node scripts/apply-migration.mjs --check                 # connectivity test
//   node scripts/apply-migration.mjs supabase/migrations/0002_cards.sql
import { readFileSync } from 'node:fs'

// not secret — it's in the project URL. PROJECT_REF=<test ref> applies to the test project.
const PROJECT_REF = process.env.PROJECT_REF ?? 'rpxivfwtrifzmmsratvs'

const tokenPath = new URL('../supabase/.access_token', import.meta.url)
const token = readFileSync(tokenPath, 'utf8').trim()
if (!token || token.startsWith('PASTE_')) {
  console.error('No token yet — paste your Supabase access token into supabase/.access_token')
  process.exit(1)
}

const arg = process.argv[2]
if (!arg) {
  console.error('usage: node scripts/apply-migration.mjs <file.sql | --check>')
  process.exit(1)
}

const query =
  arg === '--check'
    ? 'select current_user, current_database(), now();'
    : readFileSync(arg, 'utf8')

const res = await fetch(
  `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
  {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query }),
  },
)

const text = await res.text()
console.log('HTTP', res.status)
console.log(text)
if (!res.ok) process.exit(1)
