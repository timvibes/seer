import { useEffect, useState } from 'react'
import { priestAction, wolfSacrifice, fetchPriestUsed } from '../lib/games'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
  onDone: () => void
  // A sacrifice ends the day (no vote), so the hub advances instead of voting.
  onSacrificed?: () => void
}

// GM-only day actions (E4b): the Priest's one-time inquisition and a wolf's
// sacrifice. Only shows the parts that are actually available right now.
export function DayActions({ game, players, cards, roles, onDone, onSacrificed }: Props) {
  const [priestUsed, setPriestUsed] = useState(false)
  const [priestTarget, setPriestTarget] = useState('')
  const [sacrificer, setSacrificer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchPriestUsed(game.id).then(setPriestUsed).catch(() => {})
  }, [game.id, game.committed_seq])

  const activeRoleOf = (pid: string) =>
    cards.find((c) => c.player_id === pid && c.is_active && !c.killed)?.role
  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? '—'
  const isWolf = (role?: string) => !!role && roles[role]?.team === 'werewolf'

  const priestPlayer = living.find((p) => activeRoleOf(p.id) === 'priest')
  const wolves = living.filter((p) => isWolf(activeRoleOf(p.id)))

  // The GM sees all cards, so we can preview which way the inquisition goes.
  const priestPreview = !priestTarget
    ? null
    : isWolf(activeRoleOf(priestTarget))
      ? `${name(priestTarget)}'s active card is a Wolf — that wolf card dies.`
      : `${name(priestTarget)} is not a Wolf — the Priest (${priestPlayer?.display_name}) dies instead.`

  async function run(fn: () => Promise<void>, after?: () => void) {
    setBusy(true)
    setError(null)
    try {
      await fn()
      ;(after ?? onDone)()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const selectCls = 'mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink'

  return (
    <div className="space-y-3 rounded-lg border border-line bg-surface p-3 text-left">
      <p className="text-title text-ink">Day actions</p>

      {priestPlayer && !priestUsed ? (
        <div className="space-y-1">
          <label className="block text-label text-muted">
            ⛪ Priest points at
            <select
              value={priestTarget}
              onChange={(e) => setPriestTarget(e.target.value)}
              className={selectCls}
            >
              <option value="">— choose —</option>
              {living.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
            </select>
          </label>
          {priestPreview && <p className="text-label text-muted">{priestPreview}</p>}
          <button
            type="button"
            disabled={!priestTarget || busy}
            onClick={() => run(() => priestAction(game.id, priestTarget))}
            className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
          >
            Use Priest (one time)
          </button>
        </div>
      ) : (
        <p className="text-label text-muted">
          {priestUsed ? '⛪ Priest ability already used.' : '⛪ No active Priest.'}
        </p>
      )}

      <div className="space-y-1 border-t border-line pt-3">
        {wolves.length > 0 ? (
          <>
            <label className="block text-label text-muted">
              🐺 Wolf sacrifice (ends the day immediately, no vote)
              <select
                data-testid="sacrifice-select"
                value={sacrificer}
                onChange={(e) => setSacrificer(e.target.value)}
                className={selectCls}
              >
                <option value="">— choose —</option>
                {wolves.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              data-testid="sacrifice-confirm"
              disabled={!sacrificer || busy}
              onClick={() => {
                if (
                  window.confirm(
                    `${name(sacrificer)} sacrifices themselves? This ends the day now — no vote, nothing fires.`,
                  )
                )
                  run(() => wolfSacrifice(game.id, sacrificer), onSacrificed)
              }}
              className="w-full rounded-lg border border-line px-4 py-3 text-title text-ink hover:border-ink disabled:opacity-50"
            >
              Sacrifice → end day
            </button>
          </>
        ) : (
          <p className="text-label text-muted">🐺 No wolf with an active Werewolf card.</p>
        )}
      </div>

      {error && <p className="text-label text-ink">{error}</p>}
      <button
        type="button"
        onClick={onDone}
        className="w-full text-label text-muted hover:text-ink"
      >
        Close
      </button>
    </div>
  )
}
