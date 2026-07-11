import { useEffect, useState } from 'react'
import { fetchPlayers, subscribeToPlayers } from '../lib/games'
import type { Game, Player } from '../types'

type Props = {
  game: Game
  isHost: boolean
  onLeave: () => void
}

export function Lobby({ game, isHost, onLeave }: Props) {
  const [players, setPlayers] = useState<Player[]>([])

  useEffect(() => {
    let active = true
    const load = () => {
      fetchPlayers(game.id).then((p) => {
        if (active) setPlayers(p)
      })
    }
    load()
    const unsubscribe = subscribeToPlayers(game.id, load)
    return () => {
      active = false
      unsubscribe()
    }
  }, [game.id])

  return (
    <div className="w-full max-w-sm space-y-6">
      {isHost && (
        <div className="rounded-lg border border-slate-700 p-4">
          <p className="text-sm text-slate-400">Room code — share this to let players join</p>
          <p className="mt-1 text-4xl font-bold tracking-[0.3em]">{game.code}</p>
        </div>
      )}

      <div className="text-left">
        <p className="mb-2 text-sm text-slate-400">
          Players ({players.length})
        </p>
        <ul className="space-y-1">
          {players.map((p) => (
            <li key={p.id} className="rounded bg-slate-800 px-3 py-2">
              {p.display_name}
            </li>
          ))}
          {players.length === 0 && (
            <li className="px-3 py-2 text-slate-500">Waiting for players…</li>
          )}
        </ul>
      </div>

      <p className="text-sm text-slate-500">
        {isHost
          ? 'Waiting in the lobby. (Starting the game comes next.)'
          : "You're in. Waiting for the GM to start."}
      </p>

      <button
        type="button"
        onClick={onLeave}
        className="w-full text-sm text-slate-400 hover:text-slate-200"
      >
        Leave
      </button>
    </div>
  )
}
