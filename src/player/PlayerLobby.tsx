import { useEffect, useState, type ReactNode } from 'react'
import { claimSeat, fetchPlayers, subscribeToPlayers } from '../lib/games'
import { SCENARIOS } from '../lib/presets'
import { gameSettings } from '../lib/settings'
import type { RoleMap } from '../lib/roles'
import type { Game, Player } from '../types'
import { Screen, PlayerBar } from '../kit/Screen'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { ArmButton } from '../kit/Buttons'
import { useSkin, skinFor } from '../kit/skin'
import { IntroGrid } from '../setup/DeckGrid'
import { HouseRules } from '../setup/HouseRules'
import { RolesInGame } from './RolesInGame'

// A player's phone while the GM sets up (DESIGN.md §0, the player's phone; DECISIONS
// D27 stages 2b/2d). Once the GM gathers the players: "Pick your seat" (the number in
// front of you at the table; the GM can change it), and while everyone waits, the
// tale's cards and the house rules. When the GM confirms the seats: "You sit in seat 3,
// between…". It wears the tale's look from the moment the GM confirms the tale.
// Everything here is public: names, seats, the deck counts, the house rules.

export function PlayerLobby({
  game,
  roles,
  userId,
  onLeave,
  onQuit,
}: {
  game: Game
  roles: RoleMap
  userId: string | null
  onLeave: () => void
  onQuit: () => Promise<void>
}) {
  useSkin(skinFor(game.scenario))
  const [players, setPlayers] = useState<Player[]>([])
  const [menu, setMenu] = useState<null | 'root' | 'roles' | 'rules' | 'leave'>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let on = true
    const load = () => fetchPlayers(game.id).then((p) => on && setPlayers(p))
    load()
    const unsub = subscribeToPlayers(game.id, load)
    // While seats are being picked, a backstop for late live updates.
    const poll = game.setup_stage ? undefined : setInterval(load, 3000)
    return () => {
      on = false
      unsub()
      clearInterval(poll)
    }
  }, [game.id, game.setup_stage])

  const me = players.find((p) => p.user_id === userId)
  const tale = SCENARIOS.find((s) => s.key === game.scenario)?.name
  const seatedStage = game.setup_stage !== null && me?.seat != null
  const planned = game.player_count
  const published = planned != null // the GM has gathered the players: seats, rules and cards are out
  // The players either side of me, going round the table.
  const bySeat = [...players].filter((p) => p.seat != null).sort((a, b) => a.seat! - b.seat!)
  const at = bySeat.findIndex((p) => p.id === me?.id)
  const left = at >= 0 ? bySeat[(at - 1 + bySeat.length) % bySeat.length] : undefined
  const right = at >= 0 ? bySeat[(at + 1) % bySeat.length] : undefined

  const pick = (seat: number | null) => {
    setError(null)
    claimSeat(game.id, seat)
      .catch((e) => setError(/taken/i.test((e as Error).message) ? 'Someone just took that seat. Pick another.' : (e as Error).message))
      .finally(() => fetchPlayers(game.id).then(setPlayers).catch(() => {}))
  }

  const sub = seatedStage ? `Seat ${me!.seat}${tale ? ` · ${tale}` : ''}` : me?.claimed_seat ? `Seat ${me.claimed_seat}?` : `Room ${game.code}`
  let q: string
  let lead: ReactNode
  let seats: ReactNode = null
  if (seatedStage) {
    q = `You sit in seat ${me!.seat}`
    lead =
      left && right && left.id !== me!.id ? (
        <>
          Between <b className="text-ink">{left.display_name} in seat {left.seat}</b> and{' '}
          <b className="text-ink">{right.display_name} in seat {right.seat}</b>. If that’s wrong, tell the Game Master.
        </>
      ) : (
        'If that’s wrong, tell the Game Master.'
      )
  } else if (published && me) {
    const holder = (n: number) => players.find((p) => p.claimed_seat === n)
    q = me.claimed_seat ? `You picked seat ${me.claimed_seat}` : 'Pick your seat'
    lead = me.claimed_seat
      ? 'Tap another number to change it. The Game Master confirms the seats.'
      : 'Tap the number in front of you at the table. The Game Master can change it.'
    seats = (
      <div className="grid grid-cols-4 gap-2.5">
        {Array.from({ length: planned! }, (_, k) => {
          const n = k + 1
          const who = holder(n)
          const mine = who?.id === me.id
          const taken = !!who && !mine
          return (
            <button
              key={n}
              type="button"
              data-testid={`pick-seat-${n}`}
              disabled={taken}
              aria-pressed={mine}
              aria-label={`Seat ${n}${taken ? `, taken by ${who!.display_name}` : mine ? ', your seat' : ''}`}
              onClick={() => pick(mine ? null : n)}
              className={`flex h-16 flex-col items-center justify-center rounded-lg tabular-nums ${
                mine ? 'border-[3px] border-ember bg-ember text-ground' : taken ? 'border border-line text-dim' : 'border-[1.5px] border-soft bg-surface text-ink'
              }`}
            >
              <span className="text-2xl font-bold leading-none">{n}</span>
              {taken && <span className="mt-0.5 max-w-full truncate px-1 text-[11px] leading-none">{who!.display_name}</span>}
              {mine && <span className="mt-0.5 text-[11px] font-bold leading-none">you</span>}
            </button>
          )
        })}
      </div>
    )
  } else {
    q = 'You’re in'
    lead = `${players.length} player${players.length === 1 ? ' has' : 's have'} joined. The Game Master is still setting up the game.`
  }

  return (
    <>
      <Screen top={<PlayerBar name={me?.display_name ?? 'New player'} sub={sub} onMenu={() => setMenu('root')} />}>
        <h1 data-testid="lobby-waiting" className="m-0 text-balance font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">
          {q}
        </h1>
        <p className="m-0 text-soft">{lead}</p>
        {seats}
        {error && <p className="m-0 text-soft">{error}</p>}
        {game.deck && (
          <section className="flex flex-col gap-2.5 pt-2">
            <h2 className="m-0 font-title text-[24px] leading-none [font-weight:var(--sk-title-weight)]">
              While you wait: {tale ?? 'the tale'}
            </h2>
            <p className="m-0 text-[15px] text-muted">Every card in this game. Tap one to see what it does.</p>
            <IntroGrid deck={game.deck} roles={roles} />
            {published && (
              <button type="button" data-testid="player-rules" onClick={() => setMenu('rules')} className="min-h-11 self-start text-base text-soft underline underline-offset-4">
                The house rules
              </button>
            )}
          </section>
        )}
      </Screen>
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          {menu === 'root' && (
            <>
              {game.deck && <SheetItem title="Roles in this game" sub="Every card and what it does" onClick={() => setMenu('roles')} />}
              {published && <SheetItem title="House rules" sub="Timers and special rules" onClick={() => setMenu('rules')} />}
              <SheetItem title="Back to Your games" sub="Your seat stays: tap the game in the list to come back" onClick={onLeave} />
              <SheetItem title="Quit this game" sub="Your seat opens up for someone else" onClick={() => setMenu('leave')} />
            </>
          )}
          {menu === 'roles' && game.deck && <RolesInGame deck={game.deck} roles={roles} onClose={() => setMenu(null)} />}
          {menu === 'rules' && (
            <SheetPanel title="House rules" onClose={() => setMenu(null)}>
              <HouseRules deck={game.deck ?? {}} settings={gameSettings(game)} />
            </SheetPanel>
          )}
          {menu === 'leave' && (
            <SheetPanel title="Quit this game?" onClose={() => setMenu(null)}>
              <p className="m-0">Your seat opens up again for someone else. To play, you’d have to join again before the cards are dealt.</p>
              <ArmButton
                armed="Tap again: give up my seat"
                onConfirm={() =>
                  onQuit().catch((e) => {
                    setMenu(null)
                    setError((e as Error).message)
                  })
                }
              >
                Quit the game
              </ArmButton>
            </SheetPanel>
          )}
        </Sheet>
      )}
    </>
  )
}
