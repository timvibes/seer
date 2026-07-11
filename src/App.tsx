import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

function App() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [userId, setUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function init() {
      // Reuse an existing session if the device already has one (D8: same-device
      // reload keeps the same identity). Otherwise sign in anonymously (D5).
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (session) {
        setUserId(session.user.id)
        setStatus('ready')
        return
      }

      const { data, error } = await supabase.auth.signInAnonymously()
      if (error) {
        setError(error.message)
        setStatus('error')
        return
      }
      setUserId(data.user?.id ?? null)
      setStatus('ready')
    }

    init()
  }, [])

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-slate-950 text-slate-100 px-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Seer</h1>

      {status === 'loading' && <p className="text-slate-400">Connecting…</p>}

      {status === 'ready' && (
        <div className="space-y-2">
          <p className="text-slate-400">Anonymous sign-in works. Your player ID:</p>
          <code className="block rounded bg-slate-800 px-3 py-2 text-sm break-all">
            {userId}
          </code>
        </div>
      )}

      {status === 'error' && (
        <p className="max-w-sm text-red-400">Connection failed: {error}</p>
      )}
    </main>
  )
}

export default App
