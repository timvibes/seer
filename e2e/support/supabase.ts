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

// Run an RPC and return just its error (null = it succeeded).
export async function rpcError(client: SupabaseClient, fn: string, args: Record<string, unknown>) {
  const { error } = await client.rpc(fn, args)
  return error
}
