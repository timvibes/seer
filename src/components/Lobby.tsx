import { useEffect, useState } from 'react'
import { fetchPlayers, subscribeToPlayers } from '../lib/games'
import { QuitButton } from './QuitButton'
import type { RoleMap } from '../lib/roles'
import type { Game, Player } from '../types'

type Props = {
  game: Game
  isHost: boolean
  roles: RoleMap
  onLeave: () => void
  onQuit: () => void
}

// A player's waiting screen while the GM sets up. (The GM's setup is the redesign's
// walk-through in src/setup — DECISIONS D27; this screen is redesigned in stage 2b.)
export function Lobby({ game, onLeave, onQuit }: Props) {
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
    <div className="w-full max-w-sm space-y-4">
      <p data-testid="lobby-waiting" className="text-title text-ink">
        You're in. Waiting for the GM to deal.
      </p>
      <ul className="space-y-1.5 text-left">
        {players.map((p, i) => (
          <li
            key={p.id}
            className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5"
          >
            <span className="w-5 shrink-0 text-numeric tabular-nums text-muted">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-ink">{p.display_name}</span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onLeave} className="w-full text-label text-muted hover:text-ink">
        Leave
      </button>
      <QuitButton onQuit={onQuit} />
    </div>
  )
}
