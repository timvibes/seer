import { useEffect, useState } from 'react'
import {
  fetchVisibleCards,
  fetchPlayers,
  setActiveCard,
  startGame,
  dealGame,
  subscribeToCards,
} from '../lib/games'
import { gameSettings } from '../lib/settings'
import { roleInfo, type RoleMap } from '../lib/roles'
import { QuitButton } from './QuitButton'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  isHost: boolean
  roles: RoleMap
  userId: string | null
  onLeave: () => void
  onQuit: () => void
}

export function CardScreen({ game, isHost, roles, userId, onLeave, onQuit }: Props) {
  const [cards, setCards] = useState<Card[]>([])
  const [players, setPlayers] = useState<Player[]>([])
  const [redealing, setRedealing] = useState(false)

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

  // --- Player view: only their own two cards (RLS guarantees it) ---
  if (!isHost) {
    const myName = players.find((p) => p.user_id === userId)?.display_name
    return (
      <div className="w-full max-w-sm space-y-4">
        {myName && <p className="text-lg font-semibold">Playing as {myName}</p>}
        <p className="text-sm text-slate-400">
          Your cards — tap one to make it your <b>active</b> (top) card.
        </p>
        <div className="space-y-3">
          {cards.map((card) => {
            const info = roleInfo(roles, card.role)
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => !card.is_active && setActiveCard(card.id)}
                className={`flex w-full items-center justify-between rounded-lg border p-4 text-left ${
                  card.is_active
                    ? 'border-indigo-500 bg-indigo-950'
                    : 'border-slate-700 bg-slate-900'
                }`}
              >
                <span className="text-lg">
                  <span className="mr-2">{info.emoji}</span>
                  {info.name}
                </span>
                <span
                  className={`text-xs ${card.is_active ? 'text-indigo-300' : 'text-slate-500'}`}
                >
                  {card.is_active ? 'ACTIVE' : 'reserve'}
                </span>
              </button>
            )
          })}
          {cards.length === 0 && (
            <p className="text-slate-500">Waiting for the GM to deal…</p>
          )}
        </div>
        <button
          type="button"
          onClick={onLeave}
          className="w-full text-sm text-slate-400 hover:text-slate-200"
        >
          Leave
        </button>
        <QuitButton onQuit={onQuit} />
      </div>
    )
  }

  // --- Host view: everyone's cards (the trusted referee sees all) ---
  const byPlayer = players.map((p) => ({
    player: p,
    cards: cards.filter((c) => c.player_id === p.id),
  }))

  // Re-deal the same composition + settings (roles = the current non-villager cards).
  async function handleRedeal() {
    const dealRoles = cards.filter((c) => c.role !== 'villager').map((c) => c.role)
    setRedealing(true)
    try {
      await dealGame(game.id, dealRoles, gameSettings(game))
    } catch {
      // non-fatal
    }
    setRedealing(false)
  }

  return (
    <div className="w-full max-w-md space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-400">Deal — GM view (you see everyone):</p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={handleRedeal}
            disabled={redealing || cards.length === 0}
            className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
          >
            {redealing ? 'Redealing…' : 'Redeal'}
          </button>
          <button
            type="button"
            onClick={() => startGame(game.id)}
            className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold hover:bg-indigo-500"
          >
            Start game →
          </button>
        </div>
      </div>
      <ul className="space-y-2 text-left">
        {byPlayer.map(({ player, cards }) => (
          <li key={player.id} className="rounded-lg border border-slate-700 p-3">
            <p className="font-semibold">{player.display_name}</p>
            <div className="mt-2 flex gap-2">
              {cards.map((c) => {
                const info = roleInfo(roles, c.role)
                return (
                  <span
                    key={c.id}
                    className={`rounded px-2 py-1 text-sm ${
                      c.is_active ? 'bg-indigo-800' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {info.emoji} {info.name}
                    {c.is_active ? ' •' : ''}
                  </span>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">
        Highlighted “•” = each player’s active card. Players can still change theirs.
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
