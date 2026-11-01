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
import { useVisibilityRefetch } from '../lib/useVisibilityRefetch'
import { makeLatest } from '../lib/latest'
import { roleInfo, type RoleMap } from '../lib/roles'
import { PlayerHand } from './PlayerHand'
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
  // Card refetches can overlap (realtime + wake); only the newest answer applies.
  const [cardFetch] = useState(makeLatest)
  const [players, setPlayers] = useState<Player[]>([])
  const [redealing, setRedealing] = useState(false)

  useEffect(() => {
    let active = true
    const load = () => {
      cardFetch.run(fetchVisibleCards(game.id), (c) => {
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
  }, [game.id, cardFetch])

  // Re-sync on wake, in case the realtime deal/redeal push was missed.
  useVisibilityRefetch(() => {
    cardFetch.run(fetchVisibleCards(game.id), setCards)
    fetchPlayers(game.id).then(setPlayers).catch(() => {})
  })

  // --- Player view: only their own two cards (RLS guarantees it for players;
  // the filter covers a GM who is also seated, whose login reads every card) ---
  if (!isHost) {
    const me = players.find((p) => p.user_id === userId)
    const myName = me?.display_name
    const mine = me ? cards.filter((c) => c.player_id === me.id) : []
    return (
      <div className="w-full max-w-sm space-y-4">
        {myName && <p className="text-title text-ink">Playing as {myName}</p>}
        <p className="text-label text-muted">
          Tap the card behind to make it your <b className="text-ink">active</b> (top) card.
        </p>
        {mine.length === 0 ? (
          <p className="text-muted">Waiting for the GM to deal…</p>
        ) : (
          <PlayerHand cards={mine} roles={roles} mode="pick" onSelect={setActiveCard} />
        )}
        <button type="button" onClick={onLeave} className="w-full text-label text-muted hover:text-ink">
          Leave
        </button>
        <QuitButton onQuit={onQuit} />
      </div>
    )
  }

  // --- Host view: the pre-deal review — every card, plus a redeal/start (E-ref) ---
  const byPlayer = players.map((p) => ({
    player: p,
    cards: cards.filter((c) => c.player_id === p.id),
  }))

  // What the settings dealt, at a glance (the GM sees all).
  const wolves = cards.filter((c) => roles[c.role]?.team === 'werewolf').length
  const specials = cards.filter((c) => roles[c.role]?.is_special).length
  const villagers = cards.filter((c) => c.role === 'villager').length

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
    <div className="flex min-h-0 w-full max-w-md flex-1 flex-col text-left">
      {/* TOP — what the deal produced, and the way out. */}
      <header className="flex items-start justify-between gap-3 py-3">
        <div>
          <p className="text-label uppercase tracking-wide text-muted">Deal — you see every card</p>
          <p className="text-body text-ink">
            {cards.length} cards — {wolves} wolves, {specials} specials, {villagers} villagers
          </p>
        </div>
        <button type="button" onClick={onLeave} className="text-label text-muted hover:text-ink">
          Leave
        </button>
      </header>

      {/* MIDDLE — every player's hand; "•" marks their active card. */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pb-4">
        <ul className="space-y-2">
          {byPlayer.map(({ player, cards }) => (
            <li
              key={player.id}
              data-testid="deal-player"
              data-name={player.display_name}
              data-seat={player.seat}
              className="rounded-lg border border-line bg-surface p-3"
            >
              <p className="text-title text-ink">{player.display_name}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {cards.map((c) => {
                  const info = roleInfo(roles, c.role)
                  return (
                    <span
                      key={c.id}
                      data-testid="deal-card"
                      data-role={c.role}
                      data-active={c.is_active}
                      className={`rounded-lg border px-2 py-1 text-label ${
                        c.is_active ? 'border-ink text-ink' : 'border-line text-muted'
                      }`}
                    >
                      {info.emoji} {info.name}
                      {c.is_active ? ' •' : ''}
                    </span>
                  )
                })}
                {cards.length === 0 && <span className="text-label text-muted">—</span>}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-label text-muted">
          “•” is each player's active card — they can still change theirs before you start.
        </p>
      </div>

      {/* THUMB — reshuffle, or begin the game. */}
      <div className="-mx-6 shrink-0 grid grid-cols-2 gap-2 border-t border-line bg-ground px-6 py-3">
        <button
          type="button"
          data-testid="redeal"
          onClick={handleRedeal}
          disabled={redealing || cards.length === 0}
          className="rounded-lg border border-line px-4 py-3 text-title text-ink hover:border-ink disabled:opacity-50"
        >
          {redealing ? 'Redealing…' : 'Redeal'}
        </button>
        <button
          type="button"
          data-testid="start-game"
          onClick={() => startGame(game.id)}
          className="rounded-lg bg-ember px-4 py-3 text-title text-ground"
        >
          Start game →
        </button>
      </div>
    </div>
  )
}
