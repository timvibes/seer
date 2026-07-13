import { useEffect, useState } from 'react'
import { fetchDeathEvents, fetchNightEvents } from './games'
import type { RoleMap } from './roles'
import type { Game, Card, DeathEvent } from '../types'

export type OwedShots = {
  owedHunter: number
  owedBbw: number
  owedCharm: number
  charmTarget: string | null
  charmOut: boolean
  suggestedCause: string | null // the cause the GM most likely needs to record next
}

// Compute which on-death shots/links are still owed (E3), shared by the
// "shots owed" banner and the cause pre-select. `enabled` skips the fetches for
// non-host views. Owed = shooters that fired − shot-cause deaths recorded.
export function useOwedShots(
  game: Game,
  cards: Card[],
  roles: RoleMap,
  enabled: boolean,
): OwedShots {
  const [deaths, setDeaths] = useState<DeathEvent[]>([])
  const [charmTarget, setCharmTarget] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    fetchDeathEvents(game.id).then(setDeaths).catch(() => {})
    fetchNightEvents(game.id)
      .then((ns) => setCharmTarget(ns.length ? ns[ns.length - 1].charm_target : null))
      .catch(() => {})
  }, [game.id, game.committed_seq, enabled])

  const firesOn = (key: string, cause: string) =>
    roles[key]?.on_death_fires_on?.includes(cause) ?? false

  const seen: Record<string, number> = {}
  let firedHunter = 0
  let firedBbw = 0
  let firedCharm = 0
  for (const d of deaths) {
    seen[d.player_id] = (seen[d.player_id] ?? 0) + 1
    const pc = cards.filter((c) => c.player_id === d.player_id)
    const dyingRole =
      seen[d.player_id] === 1
        ? pc.find((c) => c.base_active)?.role
        : pc.find((c) => !c.base_active)?.role
    if (dyingRole === 'hunter' && firesOn('hunter', d.cause)) firedHunter++
    if (dyingRole === 'big_bad_wolf' && firesOn('big_bad_wolf', d.cause)) firedBbw++
    if (dyingRole === 'charming_wolf' && firesOn('charming_wolf', d.cause)) firedCharm++
  }
  const owedHunter = firedHunter - deaths.filter((d) => d.cause === 'hunter_shot').length
  const owedBbw = firedBbw - deaths.filter((d) => d.cause === 'bbw_shot').length
  const owedCharm = firedCharm - deaths.filter((d) => d.cause === 'charm_link').length

  const charmOut =
    !!charmTarget && cards.filter((c) => c.player_id === charmTarget).every((c) => c.killed)
  const showCharm = owedCharm > 0 && !!charmTarget && !charmOut

  const suggestedCause =
    owedHunter > 0 ? 'hunter_shot' : owedBbw > 0 ? 'bbw_shot' : showCharm ? 'charm_link' : null

  return { owedHunter, owedBbw, owedCharm, charmTarget, charmOut, suggestedCause }
}
