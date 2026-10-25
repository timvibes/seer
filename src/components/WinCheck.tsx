import { useEffect, useState } from 'react'
import { fetchNightDeathCounts, fetchLastNightDeaths, endGame } from '../lib/games'
import { gameSettings } from '../lib/settings'
import type { RoleMap } from '../lib/roles'
import type { Game, Card } from '../types'

type Props = {
  game: Game
  cards: Card[]
  roles: RoleMap
}

// GM-only win-condition advisory (E6): the moment a team meets a win condition,
// name the winner + reason. Computed from current card state + the night log;
// day voting is GM-run, so the GM ends the game at the table.
export function WinCheck({ game, cards, roles }: Props) {
  const [nightDeaths, setNightDeaths] = useState<number[]>([])
  // The last night ended a Blood Moon curse (D23): its dawn death came after the
  // pack's final kill, so if both teams' conditions now hold, the wolves won.
  const [curseDawn, setCurseDawn] = useState(false)

  useEffect(() => {
    fetchNightDeathCounts(game.id).then(setNightDeaths).catch(() => {})
    fetchLastNightDeaths(game.id)
      .then((d) => setCurseDawn(d.some((x) => x.curse)))
      .catch(() => {})
  }, [game.id, game.committed_seq])

  const s = gameSettings(game)
  const teamOf = (r: string) => roles[r]?.team
  const isSpecial = (r: string) => roles[r]?.is_special ?? false

  // Village — every werewolf-team card eliminated.
  const hasWolves = cards.some((c) => teamOf(c.role) === 'werewolf')
  const livingWolves = cards.filter((c) => teamOf(c.role) === 'werewolf' && !c.killed).length
  const allWolvesGone = hasWolves && livingWolves === 0

  // Village — three consecutive quiet nights (no night elimination).
  let streak = 0
  for (let i = nightDeaths.length - 1; i >= 0; i--) {
    if (nightDeaths[i] === 0) streak++
    else break
  }
  const enoughQuiet = streak >= s.quiet_nights_to_win

  // Wolves — every Double Villager (two villager cards) fully out.
  const byPlayer = new Map<string, Card[]>()
  cards.forEach((c) => byPlayer.set(c.player_id, [...(byPlayer.get(c.player_id) ?? []), c]))
  const doubleVillagers = [...byPlayer.values()].filter(
    (pc) => pc.length === 2 && pc.every((c) => c.role === 'villager'),
  )
  const allDvOut =
    s.double_villager_win &&
    doubleVillagers.length > 0 &&
    doubleVillagers.every((pc) => pc.every((c) => c.killed))

  // Wolves — special-role cards down to one (guarded against a low-special deal).
  const totalSpecial = cards.filter((c) => isSpecial(c.role)).length
  const livingSpecial = cards.filter((c) => isSpecial(c.role) && !c.killed).length
  const specialsDown =
    totalSpecial > s.specials_remaining_to_win && livingSpecial <= s.specials_remaining_to_win

  const village = [
    allWolvesGone && 'all Werewolf cards eliminated',
    enoughQuiet && `${s.quiet_nights_to_win} quiet nights`,
  ].filter(Boolean) as string[]
  const wolves = [
    allDvOut && 'all Double Villagers eliminated',
    specialsDown && `special roles down to ${s.specials_remaining_to_win}`,
  ].filter(Boolean) as string[]

  if (village.length === 0 && wolves.length === 0) return null
  // Both at once after a curse: the wolves' kill landed first.
  if (curseDawn && village.length > 0 && wolves.length > 0) village.length = 0

  const resultText = [
    village.length > 0 ? `🎉 Village wins — ${village.join(' & ')}` : null,
    wolves.length > 0 ? `🐺 Werewolves win — ${wolves.join(' & ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="space-y-1 rounded-lg border border-line bg-surface p-3 text-center">
      <p className="text-label font-semibold uppercase tracking-wide text-muted">
        Win condition met
      </p>
      {village.length > 0 && (
        <p className="text-title font-semibold text-ink">🎉 Village wins — {village.join(' & ')}</p>
      )}
      {wolves.length > 0 && (
        <p className="text-title font-semibold text-ink">🐺 Werewolves win — {wolves.join(' & ')}</p>
      )}
      <button
        type="button"
        onClick={() => endGame(game.id, resultText)}
        className="mt-1 w-full rounded-lg bg-ember px-4 py-3 text-title text-ground"
      >
        End game
      </button>
    </div>
  )
}
