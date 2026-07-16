import { useEffect, useState } from 'react'
import { recordSpeakingRound, fetchSpeakingRounds } from '../lib/games'
import { gameSettings } from '../lib/settings'
import type { Game, Player, Card, SpeakingRound } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  onDone: () => void
}

// mm:ss, counting into overtime (+m:ss) rather than stopping — the timers are
// indicators for the GM, never hard cutoffs.
const fmt = (n: number) => {
  const over = n < 0
  const a = Math.abs(n)
  return `${over ? '+' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`
}

// GM-only speaking round (E5b). The Mayor names who starts; the round then walks
// the seating circle in the chosen direction, skipping the dead, and completes
// when it comes back to the first speaker. Tracks allotted vs actually-used
// time per player, this round and cumulatively.
export function SpeakingTimer({ game, players, cards, onDone }: Props) {
  const s = gameSettings(game)
  const [order, setOrder] = useState<Player[]>([])
  const [idx, setIdx] = useState(0)
  const [left, setLeft] = useState(s.speaking_seconds)
  const [round, setRound] = useState(s.round_seconds)
  const [used, setUsed] = useState<Record<string, number>>({})
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const [first, setFirst] = useState('')
  const [dir, setDir] = useState<'cw' | 'ccw'>('cw')
  const [history, setHistory] = useState<SpeakingRound[]>([])

  useEffect(() => {
    fetchSpeakingRounds(game.id).then(setHistory).catch(() => {})
  }, [game.id, game.committed_seq])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setLeft((v) => v - 1)
      setRound((v) => v - 1)
      setUsed((u) => ({ ...u, [order[idx]?.id ?? '']: (u[order[idx]?.id ?? ''] ?? 0) + 1 }))
    }, 1000)
    return () => clearInterval(id)
  }, [running, idx, order])

  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? '—'
  const seatOf = (pid: string) => players.find((p) => p.id === pid)?.seat ?? '?'

  // Cumulative totals across the game (this round included live).
  const totals: Record<string, number> = {}
  for (const r of history) {
    for (const [pid, secs] of Object.entries(r.times)) totals[pid] = (totals[pid] ?? 0) + secs
  }

  function start() {
    const startIdx = living.findIndex((p) => p.id === first)
    if (startIdx < 0) return
    // Walk the circle from the first speaker in the chosen direction.
    const seq: Player[] = []
    for (let k = 0; k < living.length; k++) {
      const i = dir === 'cw' ? startIdx + k : startIdx - k
      seq.push(living[((i % living.length) + living.length) % living.length])
    }
    setOrder(seq)
    setIdx(0)
    setUsed({})
    setLeft(s.speaking_seconds)
    setRound(s.round_seconds)
    setDone(false)
    setRunning(true)
  }

  function next() {
    if (idx + 1 >= order.length) {
      // Back to the first speaker — the round is complete.
      setRunning(false)
      setDone(true)
      return
    }
    setIdx(idx + 1)
    setLeft(s.speaking_seconds)
  }

  async function finish() {
    try {
      await recordSpeakingRound(game.id, {
        first,
        direction: dir,
        allotted: s.speaking_seconds,
        times: used,
      })
    } catch {
      // non-fatal — the round still happened at the table
    }
    onDone()
  }

  const big = (n: number) =>
    `text-2xl font-bold tabular-nums ${n < 0 ? 'text-red-400' : 'text-slate-100'}`

  return (
    <div className="space-y-3 rounded-lg border border-slate-700 p-3 text-left">
      <p className="text-sm font-semibold text-slate-300">🗣️ Speaking round</p>

      {!running && !done && (
        <div className="space-y-2">
          <label className="block text-sm text-slate-400">
            Who speaks first (the Mayor calls it)
            <select
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-slate-100"
            >
              <option value="">— choose —</option>
              {living.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.seat}. {p.display_name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            {(['cw', 'ccw'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDir(d)}
                className={`flex-1 rounded-lg px-3 py-2 text-sm ${
                  dir === d ? 'bg-indigo-700 font-semibold' : 'bg-slate-800 hover:bg-slate-700'
                }`}
              >
                {d === 'cw' ? '↻ Clockwise' : '↺ Counter-clockwise'}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!first}
            onClick={start}
            className="w-full rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold hover:bg-indigo-600 disabled:opacity-50"
          >
            Start speaking round
          </button>
        </div>
      )}

      {running && order[idx] && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-slate-400">
                Speaking ({idx + 1} of {order.length})
              </p>
              <p className="truncate text-lg font-semibold">
                {seatOf(order[idx].id)}. {order[idx].display_name}
              </p>
              <p className={big(left)}>{fmt(left)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Round</p>
              <p className={big(round)}>{fmt(round)}</p>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Next: {idx + 1 < order.length ? `${seatOf(order[idx + 1].id)}. ${order[idx + 1].display_name}` : '— round ends —'}
          </p>
          <button
            type="button"
            onClick={next}
            className="w-full rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold hover:bg-indigo-600"
          >
            {idx + 1 < order.length ? 'Next player' : 'End round'}
          </button>
        </div>
      )}

      {done && (
        <div className="space-y-2">
          <p className="text-sm text-emerald-300">
            Round complete — back to {name(first)}. The Mayor may now accuse, then run the vote.
          </p>
          <button
            type="button"
            onClick={finish}
            className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold hover:bg-emerald-600"
          >
            Save round
          </button>
        </div>
      )}

      {(running || done) && (
        <div className="space-y-1 border-t border-slate-700 pt-2">
          <p className="text-xs text-slate-400">This round — used of {s.speaking_seconds}s</p>
          {order.map((p) => (
            <p key={p.id} className="flex justify-between text-xs">
              <span className="text-slate-400">
                {p.seat}. {p.display_name}
              </span>
              <span className={(used[p.id] ?? 0) > s.speaking_seconds ? 'text-red-400' : ''}>
                {used[p.id] ?? 0}s
              </span>
            </p>
          ))}
        </div>
      )}

      {Object.keys(totals).length > 0 && (
        <div className="space-y-1 border-t border-slate-700 pt-2">
          <p className="text-xs text-slate-400">Total spoken this game</p>
          {Object.entries(totals)
            .sort((a, b) => b[1] - a[1])
            .map(([pid, secs]) => (
              <p key={pid} className="flex justify-between text-xs">
                <span className="text-slate-400">
                  {seatOf(pid)}. {name(pid)}
                </span>
                <span>{fmt(secs)}</span>
              </p>
            ))}
        </div>
      )}

      <button
        type="button"
        onClick={onDone}
        className="w-full text-sm text-slate-400 hover:text-slate-200"
      >
        Close
      </button>
    </div>
  )
}
