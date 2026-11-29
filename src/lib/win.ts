import { useEffect, useState } from 'react'
import { fetchNightDeathCounts, fetchLastNightDeaths } from './games'
import { gameSettings } from './settings'
import type { RoleMap } from './roles'
import type { Game, Card } from '../types'

// Has a team won? (E6; GAME_RULES "Winning"). Computed from the cards and the night
// log on the GM's phone, which already sees every card; the GM ends the game at the
// table. Stage 5a (D33) moved this out of the old WinCheck banner so the redesigned
// day and the "End the game" panel share it.
// `lines` are what the GM reads ("The village wins · Every wolf card is dead");
// `result` is the public text every phone shows on the end screen.
export type Win = { lines: string[]; result: string }

export function useWin(game: Game, cards: Card[], roles: RoleMap): Win | null {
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

  // Village: every werewolf-team card dead.
  const hasWolves = cards.some((c) => teamOf(c.role) === 'werewolf')
  const allWolvesGone = hasWolves && !cards.some((c) => teamOf(c.role) === 'werewolf' && !c.killed)

  // Village: enough quiet nights in a row (no night elimination).
  let streak = 0
  for (let i = nightDeaths.length - 1; i >= 0; i--) {
    if (nightDeaths[i] === 0) streak++
    else break
  }
  const enoughQuiet = streak >= s.quiet_nights_to_win

  // Wolves: every Double Villager (two villager cards) fully out.
  const byPlayer = new Map<string, Card[]>()
  cards.forEach((c) => byPlayer.set(c.player_id, [...(byPlayer.get(c.player_id) ?? []), c]))
  const doubleVillagers = [...byPlayer.values()].filter((pc) => pc.length === 2 && pc.every((c) => c.role === 'villager'))
  const allDvOut = s.double_villager_win && doubleVillagers.length > 0 && doubleVillagers.every((pc) => pc.every((c) => c.killed))

  // Wolves: special-role cards down to the house-rule number (guarded against a low-special deal).
  const totalSpecial = cards.filter((c) => isSpecial(c.role)).length
  const livingSpecial = cards.filter((c) => isSpecial(c.role) && !c.killed).length
  const left = s.specials_remaining_to_win
  const specialsDown = totalSpecial > left && livingSpecial <= left

  let village = [allWolvesGone && 'Every wolf card is dead', enoughQuiet && `${s.quiet_nights_to_win} quiet nights in a row`].filter(
    (x): x is string => !!x,
  )
  const wolves = [allDvOut && 'Every Double Villager is out', specialsDown && `Only ${left} special role${left === 1 ? '' : 's'} left`].filter(
    (x): x is string => !!x,
  )
  if (village.length === 0 && wolves.length === 0) return null
  // Both at once after a curse: the wolves' kill landed first.
  if (curseDawn && wolves.length > 0) village = []

  const lines = [
    village.length > 0 ? `The village wins · ${village.join(' and ')}` : null,
    wolves.length > 0 ? `The wolves win · ${wolves.join(' and ')}` : null,
  ].filter((x): x is string => !!x)
  return { lines, result: lines.join(' · ') }
}
