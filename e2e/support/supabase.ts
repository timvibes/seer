import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { loadEnv } from 'vite'

// Direct server access for tests that act like a (possibly malicious) phone
// talking to Supabase without the app in between.
const env = loadEnv('test', process.cwd(), '')

// A fresh client with its own anonymous login — one per simulated phone.
// `signIn: false` is a caller with only the public key and no login at all.
export async function phone({ signIn = true } = {}): Promise<SupabaseClient> {
  const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  if (signIn) {
    const { error } = await client.auth.signInAnonymously()
    if (error) throw error
  }
  return client
}

// A fresh client logged in to a new, already-confirmed account (D41). The account is
// made with the test project's admin key, which only the test run holds (never the
// app), so no email is sent. Each call is a different person.
export function admin(): SupabaseClient {
  const adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!adminKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set (the test run fetches it)')
  return createClient(env.VITE_SUPABASE_URL, adminKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function account(): Promise<{ client: SupabaseClient; email: string; password: string }> {
  const admin_ = admin()
  const email = `t-${crypto.randomUUID().slice(0, 12)}@seer.test`
  const password = `Pw-1${crypto.randomUUID()}` // meets the password rule (D41)
  const { error: e1 } = await admin_.auth.admin.createUser({ email, password, email_confirm: true })
  if (e1) throw e1
  const client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { error: e2 } = await client.auth.signInWithPassword({ email, password })
  if (e2) throw e2
  return { client, email, password }
}

// Run an RPC and return just its error (null = it succeeded).
export async function rpcError(client: SupabaseClient, fn: string, args: Record<string, unknown>) {
  const { error } = await client.rpc(fn, args)
  return error
}
