import { useState, type PointerEvent } from 'react'
import { Sheet } from '../kit/Sheet'
import { MainButton, AltButton, ArmButton } from '../kit/Buttons'
import { roman } from '../night/NightFalls'
import { SCENARIOS } from '../lib/presets'
import { roleInfo, type RoleMap } from '../lib/roles'
import type { MyGame } from '../types'

// Your games, on the start screen (DECISIONS D40; mockup "Seer: Your games and login"):
// every game you run or play in, with where it stands, so you choose which to open.
// The app no longer jumps into a game by itself. A row's ⋯ opens what you can do
// with it: see your cards (press and hold), open it, quit it, or end it if you run it.

const taleName = (key: string | null) => SCENARIOS.find((s) => s.key === key)?.name ?? 'Standard'

function statusLine(g: MyGame): string {
  if (g.status === 'lobby') return g.player_count ? `Lobby · ${g.joined} of ${g.player_count} joined` : `Lobby · ${g.joined} joined`
  if (g.status === 'dealing') return 'Dealing the cards'
  if (g.status === 'in_play')
    return g.phase_kind && g.phase_number ? `${g.phase_kind === 'night' ? 'Night' : 'Day'} ${roman(g.phase_number)}` : 'In play'
  if (!g.result) return 'Ended'
  return g.result.startsWith('Ended') ? g.result : g.result.split(' · ')[0]
}

const subLine = (g: MyGame) => [taleName(g.scenario), `Room ${g.code}`, !g.is_host && g.seat ? `seat ${g.seat}` : null].filter(Boolean).join(' · ')

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

export function YourGames({
  games,
  roles,
  onOpen,
  onQuit,
  onEnd,
}: {
  games: MyGame[]
  roles: RoleMap
  onOpen: (g: MyGame) => void
  onQuit: (g: MyGame) => Promise<void>
  onEnd: (g: MyGame) => Promise<void>
}) {
  const [menu, setMenu] = useState<MyGame | null>(null)
  const open = games.filter((g) => g.status !== 'ended')
  const done = games.filter((g) => g.status === 'ended')

  return (
    <>
      <h1 className="m-0 font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">Your games</h1>
      {open.length > 0 ? (
        <ul className="m-0 flex list-none flex-col border-t border-line p-0">
          {open.map((g) => (
            <li key={g.id} data-testid="my-game" data-code={g.code} className="flex items-center gap-1 border-b border-line">
              <button type="button" onClick={() => onOpen(g)} className="flex min-h-16 min-w-0 flex-1 flex-col gap-0.5 py-3 text-left">
                <span className="flex items-baseline gap-2">
                  <b className="text-[20px] font-semibold">{statusLine(g)}</b>
                  {g.is_host && <span className="rounded-full bg-ink px-2 text-[13px] font-semibold text-ground">You run it</span>}
                </span>
                <span className="truncate text-[15px] text-muted">{subLine(g)}</span>
              </button>
              <button
                type="button"
                data-testid="my-game-more"
                aria-label={`More for room ${g.code}`}
                onClick={() => setMenu(g)}
                className="flex size-11 flex-none items-center justify-center rounded-full border border-line text-ink"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="5" cy="12" r="1" />
                  <circle cx="12" cy="12" r="1" />
                  <circle cx="19" cy="12" r="1" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-soft">No games yet. Join one with its room code, or start a new one.</p>
      )}
      {done.length > 0 && (
        <>
          <h2 className="m-0 mt-1 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Finished</h2>
          <ul className="m-0 flex list-none flex-col border-t border-line p-0">
            {done.map((g) => (
              <li key={g.id} className="border-b border-line">
                <button type="button" data-testid="my-game-done" onClick={() => onOpen(g)} className="flex min-h-11 w-full items-baseline justify-between gap-3 py-2.5 text-left">
                  <span className="text-base">{statusLine(g)}</span>
                  <span className="flex-none text-sm text-muted">
                    {taleName(g.scenario)} · {day(g.last_activity_at)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {menu && <GameSheet g={menu} roles={roles} onClose={() => setMenu(null)} onOpen={onOpen} onQuit={onQuit} onEnd={onEnd} />}
    </>
  )
}

function GameSheet({
  g,
  roles,
  onClose,
  onOpen,
  onQuit,
  onEnd,
}: {
  g: MyGame
  roles: RoleMap
  onClose: () => void
  onOpen: (g: MyGame) => void
  onQuit: (g: MyGame) => Promise<void>
  onEnd: (g: MyGame) => Promise<void>
}) {
  const [peek, setPeek] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const running = g.status === 'in_play'
  // A night's outcome stays hidden until the GM reads the news (as on the player's phone).
  const dawnGate = g.phase_kind === 'day' && g.night_shown === false
  const cards = g.my_cards ?? []
  const act = (fn: () => Promise<void>) => fn().then(onClose, (e: Error) => setError(e.message))
  const hold = {
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault()
      setPeek(true)
    },
    onPointerUp: () => setPeek(false),
    onPointerLeave: () => setPeek(false),
    onPointerCancel: () => setPeek(false),
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  }

  return (
    <Sheet onClose={onClose} label={`Room ${g.code}`}>
      <div className="flex flex-col gap-3 px-4 pb-2 pt-3">
        {confirm ? (
          <>
            <h2 className="m-0 font-title text-[28px] leading-tight [font-weight:var(--sk-title-weight)]">Quit this game?</h2>
            <p className="m-0 text-soft">
              {statusLine(g)} · {subLine(g)}
            </p>
            {running ? (
              <ul className="m-0 flex flex-col gap-1 pl-5 text-soft">
                <li>You’re out for good and can’t rejoin.</li>
                <li>Your cards still in play are removed. Nothing triggers: no shot, no link.</li>
                <li>The Game Master sees that your seat left.</li>
              </ul>
            ) : (
              <p className="m-0 text-soft">Your seat opens up again for someone else.</p>
            )}
            {error && <p className="m-0 text-ink">{error}</p>}
            {running ? (
              <button
                type="button"
                data-testid="quit-confirm"
                onClick={() => act(() => onQuit(g))}
                className="h-[var(--kit-main-h)] rounded bg-kill px-3 text-[19px] font-bold text-on-kill"
              >
                Quit the game
              </button>
            ) : (
              <MainButton testid="quit-confirm" onClick={() => act(() => onQuit(g))}>
                Leave the game
              </MainButton>
            )}
            <AltButton onClick={() => setConfirm(false)}>Stay in the game</AltButton>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-0.5">
              <b className="text-[20px] font-semibold">{statusLine(g)}</b>
              <span className="text-[15px] text-muted">{subLine(g)}</span>
            </div>
            {!g.is_host && cards.length > 0 && (
              <button
                type="button"
                data-testid="my-game-peek"
                {...hold}
                className="flex min-h-[88px] touch-none select-none gap-2 rounded border border-line p-2 text-left"
              >
                {dawnGate ? (
                  <span className="m-auto text-soft">Your cards show after the Game Master’s news</span>
                ) : peek ? (
                  cards.map((c, i) => {
                    const lost = c.killed
                    return (
                      <span key={i} className={`flex flex-1 flex-col gap-0.5 rounded px-3 py-2 ${c.is_active && !c.killed ? 'border-2 border-ink' : 'border border-line'}`}>
                        <span className="text-[13px] text-muted">{lost ? 'Lost' : c.is_active ? 'On top' : 'Underneath'}</span>
                        <b className={`text-[19px] font-semibold ${lost ? 'text-dim line-through' : ''}`}>{roleInfo(roles, c.role).name}</b>
                      </span>
                    )
                  })
                ) : (
                  <span className="m-auto text-soft">Press and hold to see your cards</span>
                )}
              </button>
            )}
            {error && <p className="m-0 text-ink">{error}</p>}
            <MainButton testid="my-game-open" onClick={() => (onClose(), onOpen(g))}>
              Open the game
            </MainButton>
            {g.is_host ? (
              <ArmButton testid="my-game-end" armed="Tap again: end it for everyone" onConfirm={() => act(() => onEnd(g))}>
                End the game
              </ArmButton>
            ) : (
              <AltButton testid="my-game-quit" onClick={() => setConfirm(true)}>
                Quit this game
              </AltButton>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
