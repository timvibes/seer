import { useState } from 'react'
import type { FormEvent } from 'react'
import { createGame, joinGame } from '../lib/games'
import { roleInfo, type RoleMap } from '../lib/roles'
import type { ActiveGame, Game } from '../types'

type Props = {
  activeGames: ActiveGame[]
  roles: RoleMap
  onClose: (gameId: string) => void
  onEnter: (game: Game, isHost: boolean) => void
}

// "Night 2" / "Day 1" from a game's current phase (nothing before play starts).
function phaseLabel(game: Game): string | null {
  if (!game.phase_kind || game.phase_number == null) return null
  return `${game.phase_kind === 'night' ? 'Night' : 'Day'} ${game.phase_number}`
}

export function Home({ activeGames, roles, onClose, onEnter }: Props) {
  const [mode, setMode] = useState<'choose' | 'join'>('choose')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleCreate() {
    setBusy(true)
    setError(null)
    try {
      const game = await createGame()
      onEnter(game, true)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const game = await joinGame(code.trim(), name.trim())
      onEnter(game, false)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      {mode === 'choose' && (
        <div className="space-y-3">
          {activeGames.length > 0 && (
            <div className="space-y-2 rounded-lg border border-slate-700 p-3 text-left">
              <p className="text-sm text-slate-400">Your active games — tap to rejoin</p>
              {activeGames.map(({ game, isHost, role }) => {
                const bits = [
                  isHost ? 'GM' : 'player',
                  role ? roleInfo(roles, role).name : null,
                  phaseLabel(game) ?? game.status,
                ].filter(Boolean)
                return (
                <div key={game.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEnter(game, isHost)}
                    className="min-w-0 flex-1 rounded-lg bg-slate-800 px-3 py-2 text-left text-sm hover:bg-slate-700"
                  >
                    <span className="font-semibold tracking-widest">{game.code}</span>
                    <span className="text-slate-400"> · {bits.join(' · ')}</span>
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onClose(game.id)}
                      className="shrink-0 rounded-lg border border-slate-600 px-2 py-2 text-xs text-slate-400 hover:bg-slate-800"
                    >
                      Close
                    </button>
                  )}
                </div>
                )
              })}
            </div>
          )}
          <button
            type="button"
            onClick={handleCreate}
            disabled={busy}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:opacity-50"
          >
            Create game (I'm the GM)
          </button>
          <button
            type="button"
            onClick={() => setMode('join')}
            disabled={busy}
            className="w-full rounded-lg border border-slate-600 px-4 py-3 font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            Join a game
          </button>
        </div>
      )}

      {mode === 'join' && (
        <form onSubmit={handleJoin} className="space-y-3 text-left">
          <label className="block">
            <span className="text-sm text-slate-400">Room code</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoCapitalize="characters"
              className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 uppercase tracking-widest"
              required
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-400">Your name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2"
              required
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:opacity-50"
          >
            {busy ? 'Joining…' : 'Join'}
          </button>
          <button
            type="button"
            onClick={() => setMode('choose')}
            disabled={busy}
            className="w-full text-sm text-slate-400 hover:text-slate-200"
          >
            ← Back
          </button>
        </form>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  )
}
