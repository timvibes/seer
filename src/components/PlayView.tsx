import { useEffect, useState } from 'react'
import {
  fetchVisibleCards,
  fetchPlayers,
  killActiveCard,
  undoLastKill,
  subscribeToCards,
} from '../lib/games'
import { roleInfo } from '../lib/roles'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  isHost: boolean
  onLeave: () => void
}

// A player's current card state, derived from their (up to two) card rows.
function statusOf(cards: Card[]) {
  const active = cards.find((c) => c.is_active && !c.killed)
  const allDead = cards.length > 0 && cards.every((c) => c.killed)
  const wasHit = cards.some((c) => c.killed)
  return { active, out: allDead, wasHit }
}

export function PlayView({ game, isHost, onLeave }: Props) {
  const [cards, setCards] = useState<Card[]>([])
  const [players, setPlayers] = useState<Player[]>([])

  useEffect(() => {
    let active = true
    const load = () => {
      fetchVisibleCards(game.id).then((c) => {
        if (active) setCards(c)
      })
    }
    load()
    fetchPlayers(game.id).then((p) => {
      if (active) setPlayers(p)
    })
    const unsub = subscribeToCards(game.id, load)
    return () => {
      active = false
      unsub()
    }
  }, [game.id])

  // --- Player view: both of their own cards, with clear state ---
  if (!isHost) {
    const { out } = statusOf(cards)
    // active (alive) first, then alive reserve, then killed.
    const rank = (c: Card) => (c.killed ? 2 : c.is_active ? 0 : 1)
    const sorted = [...cards].sort((a, b) => rank(a) - rank(b))

    return (
      <div className="w-full max-w-sm space-y-4">
        {out && (
          <p className="text-center text-lg font-semibold text-slate-300">
            You're out of the game.
          </p>
        )}
        {cards.length === 0 && <p className="text-slate-500">Waiting…</p>}

        <div className="space-y-3">
          {sorted.map((c) => {
            const info = roleInfo(c.role)

            if (c.killed) {
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 p-4 opacity-60"
                >
                  <span className="text-lg text-slate-400 line-through">
                    {info.emoji} {info.label}
                  </span>
                  <span className="text-xs font-semibold text-red-400">✗ killed</span>
                </div>
              )
            }

            if (c.is_active) {
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-indigo-500 bg-indigo-950 p-4"
                >
                  <span className="text-2xl font-bold">
                    {info.emoji} {info.label}
                  </span>
                  <span className="text-xs text-indigo-300">ACTIVE</span>
                </div>
              )
            }

            // Alive reserve card — always visible, but understated.
            return (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900 p-4 opacity-80"
              >
                <span className="text-base text-slate-300">
                  {info.emoji} {info.label}
                </span>
                <span className="text-xs text-slate-500">reserve</span>
              </div>
            )
          })}
        </div>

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

  // --- Host view: everyone, with hit / undo controls ---
  const rows = players.map((p) => ({
    player: p,
    ...statusOf(cards.filter((c) => c.player_id === p.id)),
  }))

  return (
    <div className="w-full max-w-md space-y-4">
      <p className="text-sm text-slate-400">In play — record hits as the game unfolds:</p>
      <ul className="space-y-2 text-left">
        {rows.map(({ player, active, out, wasHit }) => (
          <li
            key={player.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 p-3"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold">{player.display_name}</p>
              <p className="text-sm text-slate-400">
                {out ? (
                  <span className="text-red-400">OUT</span>
                ) : active ? (
                  <>
                    {roleInfo(active.role).emoji} {roleInfo(active.role).label}
                  </>
                ) : (
                  '—'
                )}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              {!out && (
                <button
                  type="button"
                  onClick={() => killActiveCard(player.id)}
                  className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold hover:bg-red-600"
                >
                  Hit
                </button>
              )}
              {wasHit && (
                <button
                  type="button"
                  onClick={() => undoLastKill(player.id)}
                  className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
                >
                  Undo
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">
        A hit removes the active card; the reserve flips up. A second hit ends the player.
        Card identities stay secret — announce who was hit yourself.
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
