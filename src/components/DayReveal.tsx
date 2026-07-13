import { useEffect, useState } from 'react'
import { fetchLastNightDeaths } from '../lib/games'
import type { Game, Player, Card, NightDeath } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
}

// GM-only day-start summary: what to announce about the night just resolved.
// Names who lost a card / who's out — never the card's identity.
export function DayReveal({ game, players, cards }: Props) {
  const [deaths, setDeaths] = useState<NightDeath[]>([])

  useEffect(() => {
    fetchLastNightDeaths(game.id).then(setDeaths).catch(() => {})
  }, [game.id, game.committed_seq])

  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? 'A player'
  const isOut = (pid: string) => {
    const pc = cards.filter((c) => c.player_id === pid)
    return pc.length > 0 && pc.every((c) => c.killed)
  }

  const items = deaths.map((d) => ({ name: name(d.player_id), out: isOut(d.player_id) }))
  const line =
    items.length === 0
      ? 'No one died last night.'
      : `Last night, ${items
          .map((i) => `${i.name} ${i.out ? 'is out of the game' : 'lost a card'}`)
          .join(', and ')}.`

  return (
    <div className="space-y-1 rounded-lg border border-amber-700 bg-amber-950/30 p-3 text-left">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">
        Day {game.phase_number} — announce
      </p>
      <p className="text-slate-100">{line}</p>
      {items.length > 0 && (
        <p className="text-xs text-slate-500">
          Don't reveal which role — only that a card was lost.
        </p>
      )}
    </div>
  )
}
