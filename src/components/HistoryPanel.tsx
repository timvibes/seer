import { useEffect, useState } from 'react'
import { fetchEvents } from '../lib/games'
import { causeLabel } from '../lib/causes'
import type { Game, Player, GameEvent } from '../types'

type Props = {
  game: Game
  players: Player[]
  draftSeq: number | null
  onJump: (seq: number) => void
}

// GM-only clickable timeline: every locked step, labelled. Click a row to jump
// the private draft there; Accept (in the reversal panel) restores it. Also
// doubles as a lightweight game log.
export function HistoryPanel({ game, players, draftSeq, onJump }: Props) {
  const [events, setEvents] = useState<GameEvent[]>([])

  useEffect(() => {
    fetchEvents(game.id).then(setEvents).catch(() => {})
  }, [game.id, game.committed_seq])

  const name = (pid: unknown) => players.find((p) => p.id === pid)?.display_name ?? '—'

  const describe = (e: GameEvent): { icon: string; text: string } => {
    const p = e.payload
    if (e.type === 'phase') {
      const night = p.kind === 'night'
      return { icon: night ? '🌙' : '☀️', text: `${night ? 'Night' : 'Day'} ${p.number as number}` }
    }
    if (e.type === 'death') {
      return { icon: '💀', text: `${name(p.player_id)} — ${causeLabel(p.cause as string)}` }
    }
    if (e.type === 'vote') {
      const elim = p.eliminated as string | null
      return {
        icon: '🗳️',
        text: elim
          ? `Vote — ${name(elim)} voted out (threshold ${p.threshold as number})`
          : `Vote — no elimination (threshold ${p.threshold as number})`,
      }
    }
    if (e.type === 'speaking_round') {
      const times = (p.times ?? {}) as Record<string, number>
      const total = Object.values(times).reduce((a, b) => a + b, 0)
      return {
        icon: '🗣️',
        text: `Speaking round from ${name(p.first)} (${p.direction === 'ccw' ? '↺' : '↻'}) — ${total}s total`,
      }
    }
    if (e.type === 'mayor') {
      const m = p.mayor as string | null
      return { icon: '🎖️', text: m ? `${name(m)} elected Mayor` : 'Mayor election — no Mayor' }
    }
    if (e.type === 'priest') {
      return {
        icon: '⛪',
        text: `Priest → ${name(p.target)} — ${p.hit_wolf ? 'wolf card dies' : 'wrong target, Priest dies'}`,
      }
    }
    if (e.type === 'recluse_reveal') {
      return { icon: '🕯️', text: `${name(p.player_id)} revealed as Village Recluse (survived vote)` }
    }
    if (e.type === 'night') {
      const parts: string[] = []
      if (p.wolf_victim) parts.push(`🐺 ${name(p.wolf_victim)}`)
      if (p.guardian_target) parts.push(`🛡 ${name(p.guardian_target)}`)
      if (p.seer_target) parts.push(`🔮 ${name(p.seer_target)}`)
      if (p.witch_save) parts.push('🧪 save')
      if (p.witch_kill_target) parts.push(`🧪 kill ${name(p.witch_kill_target)}`)
      if (p.charm_target) parts.push(`💘 ${name(p.charm_target)}`)
      return { icon: '🌙', text: `Night actions — ${parts.join(', ') || 'quiet'}` }
    }
    return { icon: '•', text: e.type }
  }

  return (
    <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-line bg-surface p-2 text-left">
      <p className="px-1 text-label uppercase tracking-wide text-muted">
        History — click a step to jump there, then Accept
      </p>
      {events.map((e) => {
        const d = describe(e)
        const isDraft = draftSeq !== null && e.seq === draftSeq
        const isCommitted = e.seq === game.committed_seq
        return (
          <button
            key={e.seq}
            type="button"
            onClick={() => onJump(e.seq)}
            className={`flex w-full items-center gap-2 rounded px-2 py-1 text-label text-ink ${
              isDraft ? 'bg-surface ring-1 ring-inset ring-ink' : 'hover:bg-line'
            }`}
          >
            <span>{d.icon}</span>
            <span className="min-w-0 flex-1 truncate">{d.text}</span>
            {isCommitted && <span className="shrink-0 text-label text-muted">current</span>}
          </button>
        )
      })}
      {events.length === 0 && <p className="px-1 text-label text-muted">No history yet.</p>}
    </div>
  )
}
