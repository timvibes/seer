import { useEffect, useState } from 'react'
import { dealGame, fetchPlayers, subscribeToPlayers } from '../lib/games'
import type { Game, Player } from '../types'

type Props = {
  game: Game
  isHost: boolean
  onLeave: () => void
}

export function Lobby({ game, isHost, onLeave }: Props) {
  const [players, setPlayers] = useState<Player[]>([])
  const [wolves, setWolves] = useState(1)
  const [dealing, setDealing] = useState(false)
  const [dealError, setDealError] = useState<string | null>(null)

  async function handleDeal() {
    setDealing(true)
    setDealError(null)
    try {
      await dealGame(game.id, wolves)
      // On success the game status flips to 'dealing'; App swaps the screen.
    } catch (e) {
      setDealError((e as Error).message)
      setDealing(false)
    }
  }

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

      {isHost ? (
        <div className="space-y-2 rounded-lg border border-slate-700 p-4 text-left">
          <label className="block text-sm text-slate-400">
            Number of werewolves
            <input
              type="number"
              min={0}
              value={wolves}
              onChange={(e) => setWolves(Number(e.target.value))}
              className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2"
            />
          </label>
          <button
            type="button"
            onClick={handleDeal}
            disabled={dealing || players.length < 2}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:opacity-50"
          >
            {dealing ? 'Dealing…' : 'Deal cards & start'}
          </button>
          {players.length < 2 && (
            <p className="text-xs text-slate-500">Need at least 2 players to deal.</p>
          )}
          {dealError && <p className="text-sm text-red-400">{dealError}</p>}
        </div>
      ) : (
        <p className="text-sm text-slate-500">You're in. Waiting for the GM to deal.</p>
      )}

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
