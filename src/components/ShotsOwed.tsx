import type { Player } from '../types'
import type { OwedShots } from '../lib/useOwedShots'

type Props = {
  owed: OwedShots
  players: Player[]
}

// GM-only advisory (E3, Model B): tells the GM which on-death shots/links still
// need recording. The owed math lives in useOwedShots (shared with the cause
// pre-select); this is just its presentation.
export function ShotsOwed({ owed, players }: Props) {
  const { owedHunter, owedBbw, owedCharm, charmTarget, charmOut } = owed
  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? 'A player'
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
