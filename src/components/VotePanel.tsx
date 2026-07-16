import { useState } from 'react'
import { resolveVote } from '../lib/games'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  onDone: () => void
}

// GM-only day-vote console (E4a). Voting happens offline (players hand-signal);
// the GM taps a target then taps everyone whose hand is up. Leftovers abstain.
// The tally/threshold shown here is a live preview — the server re-resolves it.
export function VotePanel({ game, players, cards, onDone }: Props) {
  const [votes, setVotes] = useState<Record<string, string[]>>({})
  const [target, setTarget] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? '—'

  const votedIds = Object.values(votes).flat()
  const unassigned = living.filter((p) => !votedIds.includes(p.id))
  const countFor = (pid: string) => votes[pid]?.length ?? 0

  const assign = (voterId: string) => {
    if (!target) return
    setVotes((v) => ({ ...v, [target]: [...(v[target] ?? []), voterId] }))
  }
  const unassign = (targetId: string, voterId: string) =>
    setVotes((v) => ({ ...v, [targetId]: (v[targetId] ?? []).filter((x) => x !== voterId) }))

  // Live outcome preview: most votes AND >= ceil(living/3); ties → no one out.
  const threshold = Math.ceil(living.length / 3)
  const tallies = Object.entries(votes)
    .map(([t, vs]) => ({ target: t, n: vs.length }))
    .filter((x) => x.n > 0)
  const top = tallies.length ? Math.max(...tallies.map((t) => t.n)) : 0
  const winners = tallies.filter((t) => t.n === top)
  const eliminated = top >= threshold && winners.length === 1 ? winners[0].target : null

  const outcome = !tallies.length
    ? 'No votes cast — no elimination.'
    : winners.length > 1
      ? `Tie at ${top} votes — no elimination.`
      : top < threshold
        ? `Top is ${top}, below the threshold of ${threshold} — no elimination.`
        : `${name(eliminated!)} is voted out (${top} votes, threshold ${threshold}).`

  async function apply() {
    setBusy(true)
    setError(null)
    try {
      // Only send targets that actually got votes.
      const payload = Object.fromEntries(tallies.map((t) => [t.target, votes[t.target]]))
      await resolveVote(game.id, payload)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const chip = 'rounded-lg px-2 py-1 text-sm'

  return (
    <div className="space-y-3 rounded-lg border border-indigo-800 bg-indigo-950/30 p-3 text-left">
      <p className="text-sm font-semibold text-indigo-200">
        Day {game.phase_number} vote — threshold {threshold} of {living.length} living
      </p>

      <div>
        <p className="mb-1 text-xs text-slate-400">1. Tap who's being voted for</p>
        <div className="flex flex-wrap gap-1">
          {living.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setTarget(p.id)}
              className={`${chip} ${
                target === p.id ? 'bg-indigo-700 font-semibold' : 'bg-slate-800 hover:bg-slate-700'
              }`}
            >
              {p.display_name}
              {countFor(p.id) > 0 && ` · ${countFor(p.id)}`}
            </button>
          ))}
        </div>
      </div>

      {target && (
        <div>
          <p className="mb-1 text-xs text-slate-400">
            2. Tap everyone who voted for <b>{name(target)}</b>
          </p>
          <div className="flex flex-wrap gap-1">
            {unassigned.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => assign(p.id)}
                className={`${chip} bg-slate-800 hover:bg-slate-700`}
              >
                + {p.display_name}
              </button>
            ))}
            {unassigned.length === 0 && (
              <span className="text-xs text-slate-500">Everyone has voted.</span>
            )}
          </div>
        </div>
      )}

      {tallies.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs text-slate-400">Votes so far — tap a voter to remove</p>
          {tallies.map(({ target: t, n }) => (
            <p key={t} className="text-sm">
              <span className="font-semibold">{name(t)}</span>
              <span className="text-slate-500"> ({n}) ← </span>
              {votes[t].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => unassign(t, v)}
                  className="mr-1 rounded bg-slate-800 px-2 py-0.5 text-xs hover:bg-red-900"
                >
                  {name(v)} ✕
                </button>
              ))}
            </p>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-500">
        Abstaining: {unassigned.length ? unassigned.map((p) => p.display_name).join(', ') : 'none'}
      </p>
      <p className="text-sm text-slate-100">{outcome}</p>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={apply}
          disabled={busy}
          className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold hover:bg-emerald-600 disabled:opacity-50"
        >
          {busy ? 'Applying…' : 'Apply vote result'}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
