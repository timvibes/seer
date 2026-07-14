import { useEffect, useState } from 'react'
import { fetchPlayers, fetchVisibleCards } from '../lib/games'
import { roleInfo, type RoleMap } from '../lib/roles'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  roles: RoleMap
  onLeave: () => void
}

// End-game recap shown to everyone (E6 follow-up): the public result plus a
// full reveal of every player's two cards. The reveal is only readable now that
// the game is 'ended' (RLS, migration 0014) — secrecy held during play.
export function GameOver({ game, roles, onLeave }: Props) {
  const [players, setPlayers] = useState<Player[]>([])
  const [cards, setCards] = useState<Card[]>([])

  useEffect(() => {
    fetchPlayers(game.id).then(setPlayers).catch(() => {})
    fetchVisibleCards(game.id).then(setCards).catch(() => {})
  }, [game.id])

  // Keep each player's two cards in their fixed pick order.
  const byPick = (a: Card, b: Card) => Number(b.base_active) - Number(a.base_active)

  return (
    <div className="w-full max-w-sm space-y-4 text-center">
      <p className="text-3xl font-bold">🏁 Game over</p>
      {game.result ? (
        <p className="text-lg font-semibold text-slate-100">{game.result}</p>
      ) : (
        <p className="text-slate-400">The GM has ended the game.</p>
      )}

      <div className="space-y-2 text-left">
        <p className="text-sm text-slate-400">Final reveal — everyone's cards:</p>
        <ul className="space-y-2">
          {players.map((p) => {
            const pc = [...cards.filter((c) => c.player_id === p.id)].sort(byPick)
            const wolfTeam = pc.some((c) => roles[c.role]?.team === 'werewolf')
            return (
              <li key={p.id} className="rounded-lg border border-slate-700 p-3">
                <p className="font-semibold">
                  {p.display_name} {wolfTeam && <span title="wolf team">🐺</span>}
                </p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {pc.map((c) => {
                    const info = roleInfo(roles, c.role)
                    return (
                      <span
                        key={c.id}
                        className={`rounded px-2 py-1 text-sm ${
                          c.killed
                            ? 'bg-slate-800 text-slate-500 line-through'
                            : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        {info.emoji} {info.name}
                      </span>
                    )
                  })}
                  {pc.length === 0 && <span className="text-slate-500">—</span>}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      <button
        type="button"
        onClick={onLeave}
        className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500"
      >
        Back to home
      </button>
    </div>
  )
}
