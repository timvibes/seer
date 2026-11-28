import { createClient } from '@supabase/supabase-js'
import { testerName } from './tester'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase env vars. Copy .env.example to .env.local and fill in your values.',
  )
}

// A test player's pane (?as=A, D32) keeps its login under its own name, so several
// panes in one tab are different players.
export const supabase = createClient(
  supabaseUrl,
  supabaseKey,
  testerName ? { auth: { storageKey: `seer-tester-${testerName}` } } : undefined,
)
