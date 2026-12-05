import { useEffect, useState } from 'react'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { ArmButton } from '../kit/Buttons'
import { priestAction, wolfSacrifice } from '../lib/games'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card } from '../types'

// The day's powers (Tim, 2026-11-15; DECISIONS D28): one quiet button beside Back on
// every day screen, naming the powers someone could use right now ("Priest · Wolf
// sacrifice"). It's gone when no one has one. Tapping it lists only the players who
// could act, by seat; tap the one who spoke up. GM-screen only.
//
// Each power is one entry below: a role with a new day power adds one here.

type Open = null | 'list' | { kind: 'priest' | 'sacrifice'; id: string }

// Who could use a day power right now, as the menu item's title ("Priest · Wolf
// sacrifice"), or null when no one could (then the menu has no item).
export function dayPowersLabel(players: Player[], cards: Card[], roles: RoleMap, priestUsed: boolean): string | null {
  const top = (pid: string) => cards.find((c) => c.player_id === pid && c.is_active && !c.killed)?.role
  const priest = !priestUsed && players.some((p) => top(p.id) === 'priest')
  const wolf = players.some((p) => roles[top(p.id) ?? '']?.team === 'werewolf')
  return [priest ? 'Priest' : '', wolf ? 'Wolf sacrifice' : ''].filter(Boolean).join(' · ') || null
}

// The day's powers, opened from the GM's ⋯ menu (Tim, 2026-12-05, D36: replaces the
// button beside Back from D28). `show` opens the list; closing calls `onClose`.
export function DayPowers({
  game,
  players,
  cards,
  roles,
  priestUsed,
  show,
  onClose,
}: {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
  priestUsed: boolean
  show: boolean
  onClose: () => void
}) {
  const [open, setOpen] = useState<Open>(null)
  useEffect(() => {
    if (show) setOpen('list')
  }, [show])
  const [target, setTarget] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const activeRole = (pid: string) => cards.find((c) => c.player_id === pid && c.is_active && !c.killed)?.role
  const living = players
    .filter((p) => cards.some((c) => c.player_id === p.id && !c.killed))
    .sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99))
  const isWolf = (role?: string) => !!role && roles[role]?.team === 'werewolf'
  const byId = (id: string | null) => players.find((p) => p.id === id)
  const who = (id: string | null) => `Seat ${byId(id)?.seat} · ${byId(id)?.display_name}`

  // Who could act right now: the Priest (once a game, card on top), any wolf card on top.
  const priest = priestUsed ? undefined : living.find((p) => activeRole(p.id) === 'priest')
  const wolves = living.filter((p) => isWolf(activeRole(p.id)))

  const close = () => {
    setOpen(null)
    setTarget(null)
    setError(null)
    onClose()
  }
  const run = (work: () => Promise<void>) => {
    setError(null)
    work()
      .then(close)
      .catch((e) => setError((e as Error).message))
  }

  let sheet = null
  if (open === 'list') {
    sheet = (
      <>
        <p className="m-0 px-5 pb-1 pt-2 text-sm text-muted">Who uses a power? For your eyes only.</p>
        {priest && (
          <SheetItem
            title={`${who(priest.id)} · Priest`}
            sub="Points at a player: a wolf card dies, or else the Priest’s own"
            onClick={() => setOpen({ kind: 'priest', id: priest.id })}
          />
        )}
        {wolves.map((w) => (
          <SheetItem
            key={w.id}
            title={`${who(w.id)} · ${roles[activeRole(w.id) ?? '']?.name ?? 'Wolf'}`}
            sub="Sacrifices: the day ends at once, no vote"
            onClick={() => setOpen({ kind: 'sacrifice', id: w.id })}
          />
        ))}
      </>
    )
  } else if (open?.kind === 'sacrifice') {
    const seat = byId(open.id)?.seat
    sheet = (
      <SheetPanel title={`${who(open.id)} sacrifices`} onClose={close}>
        <p className="m-0">The day ends at once: no vote, and no dying power fires. Night falls straight after.</p>
        {error && <p className="m-0 text-ink">{error}</p>}
        <ArmButton main kill testid="sacrifice-confirm" armed={`Tap again: seat ${seat} loses a card`} onConfirm={() => run(() => wolfSacrifice(game.id, open.id))}>
          Sacrifice seat {seat}
        </ArmButton>
      </SheetPanel>
    )
  } else if (open?.kind === 'priest') {
    const hit = target ? (isWolf(activeRole(target)) ? target : open.id) : null
    sheet = (
      <SheetPanel title="The Priest points" onClose={close}>
        <p className="m-0">Tap who {who(open.id)} points at.</p>
        <div className="grid grid-cols-2 gap-1.5">
          {living
            .filter((p) => p.id !== open.id)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                data-testid="priest-target"
                data-seat={p.seat}
                aria-pressed={target === p.id}
                onClick={() => setTarget(p.id)}
                className={`flex min-h-11 items-center gap-2 rounded px-3 text-left text-base ${
                  target === p.id ? 'border-[3px] border-ink bg-raised text-ink' : 'border border-line bg-surface text-soft'
                }`}
              >
                <b className="tabular-nums text-ink">{p.seat}</b> {p.display_name}
              </button>
            ))}
        </div>
        {target && hit && (
          <>
            <p className="m-0 text-ink">
              {hit === target
                ? `${who(target)} has a wolf card on top: it dies.`
                : `${who(target)} is not a wolf: the Priest loses a card instead.`}
            </p>
            {error && <p className="m-0 text-ink">{error}</p>}
            <ArmButton
              main
              kill
              testid="priest-confirm"
              armed={`Tap again: seat ${byId(hit)?.seat} loses a card`}
              onConfirm={() => run(() => priestAction(game.id, target))}
            >
              Seat {byId(hit)?.seat} loses a card
            </ArmButton>
          </>
        )}
      </SheetPanel>
    )
  }

  return sheet ? (
    <Sheet onClose={close} label="Day powers">
      {sheet}
    </Sheet>
  ) : null
}
