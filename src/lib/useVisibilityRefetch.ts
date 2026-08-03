import { useEffect, useRef } from 'react'

// Re-run `refetch` whenever the phone "wakes": the tab becomes visible again, the
// window regains focus, or the network reconnects. Supabase Realtime pushes over a
// websocket and does NOT replay events missed while a phone was locked,
// backgrounded, or briefly offline — so a player could sit on a stale screen (e.g.
// still "waiting" after the deal) until a manual refresh. This self-heals that:
// the moment they look at their phone, we re-sync from the server.
//
// The latest `refetch` is kept in a ref so the listeners are attached once and
// never churn, yet always call the current closure.
export function useVisibilityRefetch(refetch: () => void) {
  const ref = useRef(refetch)
  ref.current = refetch
  useEffect(() => {
    const run = () => ref.current()
    const onVisible = () => {
      if (document.visibilityState === 'visible') run()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', run)
    window.addEventListener('online', run)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', run)
      window.removeEventListener('online', run)
    }
  }, [])
}
