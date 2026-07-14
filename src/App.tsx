import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { findActiveGame, fetchGame, fetchRoles, subscribeToGame } from './lib/games'
import type { RoleMap } from './lib/roles'
import { Home } from './components/Home'
import { Lobby } from './components/Lobby'
import { CardScreen } from './components/CardScreen'
import { PlayView } from './components/PlayView'
import { GameOver } from './components/GameOver'
import type { Game } from './types'

function App() {
  const [ready, setReady] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [isHost, setIsHost] = useState(false)
  const [roles, setRoles] = useState<RoleMap>({})

  // Load the (static) role roster once for display + setup.
  useEffect(() => {
    fetchRoles()
      .then((list) => setRoles(Object.fromEntries(list.map((r) => [r.key, r]))))
      .catch(() => {})
  }, [])

  useEffect(() => {
    async function init() {
      // Reuse an existing session, else sign in anonymously (D5/D8).
      const {
        data: { session },
      } = await supabase.auth.getSession()
      let uid = session?.user.id ?? null
      if (!session) {
        const { data, error } = await supabase.auth.signInAnonymously()
        if (error) {
          setAuthError(error.message)
          return
        }
        uid = data.user?.id ?? null
      }
      setUserId(uid)

      // D8: on load, rejoin the game we were already in (if any).
      if (uid) {
        try {
          const active = await findActiveGame(uid)
          if (active) {
            setGame(active.game)
            setIsHost(active.isHost)
          }
        } catch {
          // Non-fatal — just start at the home screen.
        }
      }
      setReady(true)
    }
    init()
  }, [])

  function leave() {
    setGame(null)
    setIsHost(false)
  }

  // Keep the game's status fresh so lobby -> dealing swaps the screen live.
  useEffect(() => {
    if (!game) return
    const unsub = subscribeToGame(game.id, () => {
      fetchGame(game.id)
        .then(setGame)
        .catch(() => {})
    })
    return unsub
  }, [game?.id])

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-6 bg-slate-950 text-slate-100 px-6 text-center">
      <h1 className="text-3xl font-bold tracking-tight">Seer</h1>

      {authError && <p className="max-w-sm text-red-400">Connection failed: {authError}</p>}
      {!ready && !authError && <p className="text-slate-400">Connecting…</p>}

      {ready && !game && (
        <Home
          onEnter={(g, host) => {
            setGame(g)
            setIsHost(host)
          }}
        />
      )}

      {ready && game && game.status === 'lobby' && (
        <Lobby game={game} isHost={isHost} roles={roles} onLeave={leave} />
      )}

      {ready && game && game.status === 'dealing' && (
        <CardScreen game={game} isHost={isHost} roles={roles} userId={userId} onLeave={leave} />
      )}

      {ready && game && game.status === 'in_play' && (
        <PlayView game={game} isHost={isHost} roles={roles} userId={userId} onLeave={leave} />
      )}

      {ready && game && game.status === 'ended' && (
        <GameOver game={game} roles={roles} onLeave={leave} />
      )}

      {ready && game && !['lobby', 'dealing', 'in_play', 'ended'].includes(game.status) && (
        <p className="text-slate-400">Game in progress…</p>
      )}

      {userId && (
        <p className="fixed bottom-2 right-2 text-xs text-slate-600">
          you: {userId.slice(0, 8)}
        </p>
      )}
    </main>
  )
}

export default App
