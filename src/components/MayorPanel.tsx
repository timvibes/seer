import { useState } from 'react'
import { electMayor } from '../lib/games'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  onDone: () => void
}

type Standing = 'voter' | 'candidate' | 'recused'

// GM-only Mayor election (E5a). Mark each living player's standing, then enter
// the votes target-first (same flow as the day vote). A candidate wins by a
// MAJORITY OF VOTES CAST — not of all players. Recused players neither stand
// nor vote. Rounds are GM-driven: re-enter votes and re-check, or declare no
// Mayor.
export function MayorPanel({ game, players, cards, onDone }: Props) {
  const [standing, setStanding] = useState<Record<string, Standing>>({})
  const [votes, setVotes] = useState<Record<string, string[]>>({})
  const [target, setTarget] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? '—'
  const standingOf = (pid: string) => standing[pid] ?? 'voter'

  const candidates = living.filter((p) => standingOf(p.id) === 'candidate')
  const voters = living.filter((p) => standingOf(p.id) === 'voter')
  const votedIds = Object.values(votes).flat()
  const unassigned = voters.filter((p) => !votedIds.includes(p.id))

  const setP = (pid: string, s: Standing) => {
    setStanding((v) => ({ ...v, [pid]: s }))
    // Someone who stops being a candidate/voter shouldn't linger in the tally.
    setVotes((v) => {
      const next: Record<string, string[]> = {}
      for (const [t, vs] of Object.entries(v)) {
        if (t === pid && s !== 'candidate') continue
        next[t] = vs.filter((x) => x !== pid || s === 'voter')
      }
      return next
    })
  }

  const countFor = (pid: string) => votes[pid]?.length ?? 0
  const cast = votedIds.length
  // Most votes wins — a simple plurality, no threshold. A tie means no winner:
  // the tied candidates speak again and the table re-votes.
  const tallies = candidates.map((p) => ({ id: p.id, n: countFor(p.id) })).filter((t) => t.n > 0)
  const top = tallies.length ? Math.max(...tallies.map((t) => t.n)) : 0
  const leaders = tallies.filter((t) => t.n === top)
  const winner = leaders.length === 1 ? leaders[0].id : null

  const outcome =
    cast === 0
      ? 'No votes cast yet.'
      : winner
        ? `${name(winner)} has the most votes — ${top} of ${cast} cast.`
        : `Tie at ${top} between ${leaders.map((l) => name(l.id)).join(', ')} — those candidates speak again and the table re-votes (clear the votes and re-enter). Still tied → no Mayor.`

  async function submit(mayor: string | null) {
    setBusy(true)
    setError(null)
    try {
      const payload = Object.fromEntries(
        Object.entries(votes).filter(([, vs]) => vs.length > 0),
      )
      await electMayor(game.id, payload, mayor)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  // A chip is a choice, so selection is an Ink ring — never ember (DESIGN.md).
  const chip = 'rounded-lg border px-2 py-1 text-label'
  const sel = 'border-ink bg-surface text-ink font-semibold'
  const unsel = 'border-line bg-surface text-ink hover:border-ink'

  return (
    <div className="space-y-3 rounded-lg border border-line bg-surface p-3 text-left">
      <p className="text-title text-ink">🎖️ Mayor election</p>

      <div className="space-y-1">
        <p className="text-label text-muted">
          1. Set each player's standing (recused players neither stand nor vote)
        </p>
        {living.map((p) => (
          <div key={p.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 flex-1 truncate text-label text-ink">{p.display_name}</span>
            <div className="flex shrink-0 gap-1">
              {(['voter', 'candidate', 'recused'] as Standing[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setP(p.id, s)}
                  className={`${chip} ${standingOf(p.id) === s ? sel : unsel}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {candidates.length > 0 && (
        <div>
          <p className="mb-1 text-label text-muted">2. Tap a candidate, then tap their voters</p>
          <div className="flex flex-wrap gap-1">
            {candidates.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setTarget(p.id)}
                className={`${chip} tabular-nums ${target === p.id ? sel : unsel}`}
              >
                {p.display_name}
                {countFor(p.id) > 0 && ` · ${countFor(p.id)}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {target && (
        <div>
          <p className="mb-1 text-label text-muted">
            Voters for <b className="text-ink">{name(target)}</b>
          </p>
          <div className="flex flex-wrap gap-1">
            {unassigned.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  setVotes((v) => ({ ...v, [target]: [...(v[target] ?? []), p.id] }))
                }
                className={`${chip} ${unsel}`}
              >
                + {p.display_name}
              </button>
            ))}
            {unassigned.length === 0 && (
              <span className="text-label text-muted">All voters have voted.</span>
            )}
          </div>
        </div>
      )}

      {Object.entries(votes)
        .filter(([, vs]) => vs.length > 0)
        .map(([t, vs]) => (
          <p key={t} className="text-label">
            <span className="font-semibold text-ink">{name(t)}</span>
            <span className="tabular-nums text-muted"> ({vs.length}) ← </span>
            {vs.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() =>
                  setVotes((cur) => ({ ...cur, [t]: cur[t].filter((x) => x !== v) }))
                }
                className="mr-1 rounded border border-line px-2 py-0.5 text-label text-muted hover:border-ink hover:text-ink"
              >
                {name(v)} ✕
              </button>
            ))}
          </p>
        ))}

      <p className="text-label text-muted">
        Abstaining: {unassigned.length ? unassigned.map((p) => p.display_name).join(', ') : 'none'}
      </p>
      <p className="text-body text-ink">{outcome}</p>

      {error && <p className="text-label text-ink">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!winner || busy}
          onClick={() => submit(winner)}
          className="rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
        >
          {winner ? `Elect ${name(winner)}` : 'Elect'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => submit(null)}
          className="rounded-lg border border-line px-4 py-3 text-title text-ink hover:border-ink disabled:opacity-50"
        >
          No Mayor
        </button>
      </div>
      <button
        type="button"
        onClick={onDone}
        className="w-full text-label text-muted hover:text-ink"
      >
        Cancel
      </button>
    </div>
  )
}
