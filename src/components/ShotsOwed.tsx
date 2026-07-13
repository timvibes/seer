import { useEffect, useState } from 'react'
import { fetchDeathEvents, fetchNightEvents } from '../lib/games'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card, DeathEvent } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
}

// GM-only advisory (E3, Model B): from the death log, work out which on-death
// shots/links still need recording, and tell the GM what to do. Owed count =
// shooters that fired − shot-cause deaths already recorded; it self-clears as
// the GM records each shot, and chains propagate.
export function ShotsOwed({ game, players, cards, roles }: Props) {
  const [deaths, setDeaths] = useState<DeathEvent[]>([])
  const [charmTarget, setCharmTarget] = useState<string | null>(null)

  useEffect(() => {
    fetchDeathEvents(game.id).then(setDeaths).catch(() => {})
    fetchNightEvents(game.id)
      .then((ns) => setCharmTarget(ns.length ? ns[ns.length - 1].charm_target : null))
      .catch(() => {})
  }, [game.id, game.committed_seq])

  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? 'A player'
  const firesOn = (key: string, cause: string) =>
    roles[key]?.on_death_fires_on?.includes(cause) ?? false

  // The card that died on each death: the 1st hit on a player kills their picked
  // (base_active) card, the 2nd kills the other.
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

  if (owedHunter <= 0 && owedBbw <= 0 && !showCharm) return null

  return (
    <div className="space-y-1 rounded-lg border border-red-700 bg-red-950/40 p-3 text-left">
      <p className="text-xs font-semibold uppercase tracking-wide text-red-300">Shots owed</p>
      {owedHunter > 0 && (
        <p className="text-sm text-slate-100">
          🏹 Hunter's shot{owedHunter > 1 ? ` ×${owedHunter}` : ''} — pick a target and Hit with
          cause <b>Hunter shot</b>.
        </p>
      )}
      {owedBbw > 0 && (
        <p className="text-sm text-slate-100">
          👹 Big Bad Wolf's shot{owedBbw > 1 ? ` ×${owedBbw}` : ''} — pick a target and Hit with
          cause <b>Big Bad Wolf shot</b>.
        </p>
      )}
      {showCharm && (
        <p className="text-sm text-slate-100">
          💘 Charming Wolf's link — <b>{name(charmTarget!)}</b> dies. Hit them with cause{' '}
          <b>Charming link</b>.
        </p>
      )}
      <p className="text-xs text-slate-500">
        Deaths chain — a shot that kills another shooter sets off its shot too.
      </p>
    </div>
  )
}
