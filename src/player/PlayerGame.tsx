import { useEffect, useState, type PointerEvent, type MouseEvent } from 'react'
import { Screen, PlayerBar } from '../kit/Screen'
import { AltButton, MainButton } from '../kit/Buttons'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { RoleArt } from '../kit/RoleArt'
import { useSkin, skinFor } from '../kit/skin'
import { HouseRules } from '../setup/HouseRules'
import { gameSettings } from '../lib/settings'
import type { RoleMap } from '../lib/roles'
import type { Card, Game, NewsItem, Player } from '../types'
import { fetchDayNews } from '../lib/games'
import { newsLines } from '../day/news'
import { roman } from '../night/NightFalls'
import { RolesInGame } from './RolesInGame'

// A player's phone during the game (DESIGN.md §0, the player's phone; D27 stage 3b):
// a dark screen at night, the day with your situation, and your two cards LOCKED, so
// nobody shows theirs by accident: tap "My cards", then press and hold; letting go
// hides them again. Text never names your roles. The phone only ever holds its own
// two cards (row-level security), so locking is a screen behaviour, not a secret.

type Lock = 'closed' | 'armed' | 'open'

export function PlayerGame({
  game,
  players,
  cards,
  roles,
  userId,
  reveal,
  onHideReveal,
  onLeave,
  onQuit,
}: {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
  userId: string | null
  reveal: string | null
  onHideReveal: () => void
  onLeave: () => void
  onQuit: () => Promise<void>
}) {
  useSkin(skinFor(game.scenario))
  const [menu, setMenu] = useState<null | 'root' | 'roles' | 'rules' | 'quit'>(null)
  const [quitError, setQuitError] = useState<string | null>(null)
  const [lock, setLock] = useState<Lock>('closed')
  const night = game.phase_kind === 'night'
  const n = game.phase_number ?? 1
  const phase = `${game.phase_kind}:${n}`

  // Step 1 ("My cards") closes again by itself after 5 s; step 2 shows the cards only
  // while a finger is down — letting go anywhere locks them again. A new phase locks.
  useEffect(() => {
    if (lock !== 'armed') return
    const t = setTimeout(() => setLock('closed'), 5000)
    return () => clearTimeout(t)
  }, [lock])
  useEffect(() => {
    if (lock !== 'open') return
    const close = () => setLock('closed')
    window.addEventListener('pointerup', close)
    window.addEventListener('pointercancel', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerup', close)
      window.removeEventListener('pointercancel', close)
      window.removeEventListener('blur', close)
    }
  }, [lock])
  useEffect(() => setLock('closed'), [phase])

  // The night's news (D27 stage 4a): the server sends it once the GM has opened it.
  const [news, setNews] = useState<NewsItem[] | null>(null)
  useEffect(() => {
    let on = true
    if (game.phase_kind !== 'day') {
      setNews(null)
      return
    }
    fetchDayNews(game.id)
      .then((x) => on && setNews(x))
      .catch(() => {})
    return () => {
      on = false
    }
  }, [game.id, game.phase_kind, game.phase_number, game.news_seq, game.committed_seq])

  const me = players.find((p) => p.user_id === userId)
  // Only this seat's cards (a GM sitting in on the same login can read every card).
  const mine = cards.filter((c) => c.player_id === me?.id)
  const top = mine.find((c) => c.is_active && !c.killed) ?? mine.find((c) => !c.killed)
  const under = mine.find((c) => c !== top && !c.killed)
  const lost = mine.filter((c) => c.killed).length
  const out = mine.length > 0 && lost === mine.length
  const mayor = !!me && me.id === game.mayor_player_id
  // Day 1's dawn waits for the Mayor election (D18): the night's outcome — and a
  // struck card — stay hidden until the GM has announced it.
  const dawnGate = game.phase_kind === 'day' && game.night_shown === false
  const name = (c?: Card) => (c ? (roles[c.role]?.name ?? c.role) : '')
  const chapter = `${night ? 'Night' : 'Day'} ${roman(n)}`
  const sub = (
    <>
      Seat {me?.seat ?? '–'} · {chapter}
      {mayor && <span data-testid="mayor-badge"> · Mayor</span>}
    </>
  )

  // A reveal from the GM: only this, on black, for 5 seconds (the hook hides it).
  if (reveal) return <Reveal key={reveal} text={reveal} onHide={onHideReveal} />

  const hold = {
    onPointerDown: (e: PointerEvent) => {
      e.preventDefault()
      setLock('open')
    },
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  }
  const menuSheet = menu && (
    <Sheet onClose={() => setMenu(null)}>
      {menu === 'root' && (
        <>
          {game.deck && <SheetItem title="Roles in this game" sub="Every card and what it does" onClick={() => setMenu('roles')} />}
          <SheetItem title="House rules" sub="Timers and special rules" onClick={() => setMenu('rules')} />
          <SheetItem title="Back to Your games" sub="Your seat stays: tap the game in the list to come back" onClick={onLeave} />
          <SheetItem title="Quit this game" sub="Your cards are removed, for good" onClick={() => setMenu('quit')} />
        </>
      )}
      {/* Quitting mid-game (D40): the same words as the start screen's ⋯ sheet (D41). */}
      {menu === 'quit' && (
        <SheetPanel title="Quit this game?" onClose={() => setMenu(null)}>
          <ul className="m-0 flex flex-col gap-1 pl-5 text-soft">
            <li>You’re out for good and can’t rejoin.</li>
            <li>Your cards still in play are removed. Nothing triggers: no shot, no link.</li>
            <li>The Game Master sees that your seat left.</li>
          </ul>
          {quitError && <p className="m-0 text-ink">{quitError}</p>}
          <MainButton
            kill
            testid="quit-confirm"
            onClick={() => {
              setQuitError(null)
              onQuit().catch((e) => setQuitError((e as Error).message))
            }}
          >
            Quit the game
          </MainButton>
          <AltButton onClick={() => setMenu(null)}>Stay in the game</AltButton>
        </SheetPanel>
      )}
      {menu === 'rules' && (
        <SheetPanel title="House rules" onClose={() => setMenu(null)}>
          <HouseRules deck={game.deck ?? {}} settings={gameSettings(game)} />
        </SheetPanel>
      )}
      {menu === 'roles' && game.deck && <RolesInGame deck={game.deck} roles={roles} onClose={() => setMenu(null)} />}
    </Sheet>
  )

  // ── night: black and dim; the cards show only as faint names, while held ──
  if (night) {
    const dimBtn = 'mt-3.5 size-[180px] select-none rounded-full border border-dashed border-[#3A362F] bg-transparent text-[15px] text-[#6F6A62] [-webkit-touch-callout:none] touch-none'
    return (
      <div className="fixed inset-0 z-10 bg-black">
        <div className="mx-auto flex h-dvh w-full max-w-[440px] flex-col px-4 pb-3 pt-2.5">
          <div className="opacity-50">
            <PlayerBar name={me?.display_name ?? ''} sub={sub} onMenu={() => setMenu('root')} />
          </div>
          <div data-testid="player-night" className="flex flex-1 select-none flex-col items-center justify-center gap-[18px] text-center text-[#6F6A62]">
            <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="22" fill="#3A362F" />
              <circle cx="22" cy="28" r="22" fill="#000" />
            </svg>
            <h1 className="m-0 font-title text-[44px] font-normal text-[#8C877E] [font-weight:var(--sk-title-weight)]">{chapter}</h1>
            <p className="m-0">
              {out ? (
                <>
                  You are out.
                  <br />
                  Keep your eyes closed and give nothing away.
                </>
              ) : (
                <>
                  Lay your phone face down.
                  <br />
                  Open your eyes only when you’re called.
                </>
              )}
            </p>
            {!out && top && (lock === 'closed' ? (
              <button type="button" data-testid="my-cards" onClick={() => setLock('armed')} className={dimBtn}>
                My cards
              </button>
            ) : (
              // The same button while armed and while held, so the finger stays on it.
              <>
                <button type="button" data-testid="hold-to-show" className={dimBtn} aria-label="Press and hold to show your cards" {...hold}>
                  {lock === 'open' ? (
                    <>
                      <span data-testid="night-peek" className="font-title text-[34px] text-[#8C877E] [font-weight:var(--sk-title-weight)]">
                        {name(top)}
                      </span>
                      <br />
                      {under ? `${name(under)} underneath` : 'your last card'}
                    </>
                  ) : (
                    <>
                      Press and hold
                      <br />
                      to show
                    </>
                  )}
                </button>
                <button type="button" onClick={() => setLock('closed')} className={`h-11 px-4 underline ${lock === 'open' ? 'invisible' : ''}`}>
                  Cancel
                </button>
              </>
            ))}
          </div>
        </div>
        {menuSheet}
      </div>
    )
  }

  // ── day: your situation, and the locked cards ──
  const status = out ? 'out' : lost ? 'lost' : 'in'
  const W = Math.min(Math.min(window.innerWidth, 440) - 32, 360)
  const shown = [top, under, ...mine.filter((c) => c.killed)].filter((c): c is Card => !!c).slice(0, 2)
  return (
    <div className="fixed inset-0 z-10 bg-ground">
      <Screen top={<PlayerBar name={me?.display_name ?? ''} sub={sub} onMenu={() => setMenu('root')} />}>
        {dawnGate ? (
          <div data-testid="dawn-gate" className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <h1 className="m-0 font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">Dawn is breaking…</h1>
            <p className="m-0 text-soft">The Game Master is opening the day. Wait to hear what the night brought.</p>
          </div>
        ) : (
          <>
            <h1 data-testid="my-status" data-state={status} className="m-0 font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">
              {out ? 'You are out' : lost ? 'Your first card was killed' : chapter}
            </h1>
            {/* The news (prototype: a spoken line on a quiet day; one paragraph with your own news). */}
            {news && !out && !lost ? (
              <p className="m-0 border-l-[3px] border-ink pl-3.5 text-left font-tale text-[20px] font-medium leading-snug text-ink">
                <span data-testid="phone-news">{newsLines(news).join(' ')}</span>
              </p>
            ) : (
              <p className="m-0 text-soft">
                {news && (
                  <>
                    <span data-testid="phone-news" className="text-ink">
                      {newsLines(news).join(' ')}
                    </span>{' '}
                  </>
                )}
                {out
                  ? 'Both your cards are gone. Stay at the table, keep your eyes closed at night, and give nothing away.'
                  : lost
                    ? 'Your second card is now on top. You’re still in the game.'
                    : 'Listen to the Game Master.'}
              </p>
            )}
            <div className="flex h-[330px] flex-none select-none flex-col items-center justify-center gap-3.5 [-webkit-touch-callout:none]">
              {lock !== 'closed' ? (
                // The same button while armed and while held, so the finger stays on it.
                <>
                  <button
                    type="button"
                    data-testid="hold-to-show"
                    aria-label="Press and hold to show your cards"
                    className={`touch-none ${lock === 'open' ? 'border-0 bg-transparent p-0' : 'size-[220px] rounded-full border-2 border-dashed border-soft bg-transparent text-lg font-bold text-ink'}`}
                    {...hold}
                  >
                    {lock === 'open' ? (
                      <span className="pointer-events-none relative block h-[330px] flex-none" style={{ width: W }}>
                        {shown.map((c, i) => (
                          <span
                            key={c.id}
                            data-testid="hand-card"
                            data-role={c.role}
                            data-state={c.killed ? 'killed' : c.is_active ? 'active' : 'reserve'}
                            className={`absolute flex h-[290px] w-[200px] flex-col rounded-[10px] bg-soft p-2 text-ground ${i === 0 ? '' : 'brightness-[0.6]'} ${c.killed ? 'opacity-50' : ''}`}
                            style={i === 0 ? { left: W / 2 - 150, top: 34, transform: 'rotate(-5deg)', zIndex: 2 } : { left: W / 2 - 50, top: 6, transform: 'rotate(6deg)', zIndex: 1 }}
                          >
                            <span className="relative flex flex-1 items-center justify-center overflow-hidden rounded-md bg-ground">
                              <RoleArt role={c.role} emoji={roles[c.role]?.emoji} size={110} />
                              {c.killed && (
                                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full">
                                  <path d="M12 88 L88 12" stroke="var(--sk-kill)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                                </svg>
                              )}
                            </span>
                            <span className="px-1 pb-0.5 pt-2 text-center font-title text-[26px] leading-none [font-weight:var(--sk-title-weight)]">
                              {c.killed ? <s className="decoration-kill">{name(c)}</s> : name(c)}
                            </span>
                          </span>
                        ))}
                      </span>
                    ) : (
                      <>
                        Press and hold
                        <br />
                        to show
                      </>
                    )}
                  </button>
                  <button type="button" onClick={() => setLock('closed')} className={`h-11 px-4 text-muted underline ${lock === 'open' ? 'hidden' : ''}`}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span aria-hidden="true" className="relative size-[150px]">
                    {[0, 1].map((i) => (
                      <i
                        key={i}
                        className="absolute h-[130px] w-[90px] rounded-lg border-[1.5px] border-line bg-raised bg-[repeating-linear-gradient(45deg,transparent_0_7px,color-mix(in_oklab,var(--sk-ink)_5%,transparent)_7px_8px)]"
                        style={i === 0 ? { left: 14, top: 14, transform: 'rotate(-6deg)' } : { left: 46, top: 4, transform: 'rotate(7deg)' }}
                      />
                    ))}
                  </span>
                  <span className="flex w-[220px] flex-col">
                    <AltButton testid="my-cards" onClick={() => setLock('armed')}>
                      My cards
                    </AltButton>
                  </span>
                </>
              )}
            </div>
            {lost > 0 && !out && <p className="m-0 text-center text-[15px] text-muted">Keep it to yourself: nobody else learns which card died.</p>}
          </>
        )}
      </Screen>
      {menuSheet}
    </div>
  )
}

// A private reveal from the GM (the Gargoyle's check, the Gravekeeper's answer):
// black, only the answer, hiding itself after 5 seconds (the hook's timer).
function Reveal({ text, onHide }: { text: string; onHide: () => void }) {
  const [left, setLeft] = useState(5)
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="fixed inset-0 z-30 bg-black">
      <button
        type="button"
        data-testid="phone-reveal"
        onClick={onHide}
        className="mx-auto flex h-dvh w-full max-w-[440px] flex-col items-center justify-center gap-3.5 px-6 text-center text-ink"
      >
        <span className="text-muted">From the Game Master, for your eyes only</span>
        <span className="font-title text-[44px] leading-[1.05] [font-weight:var(--sk-title-weight)]">{text}</span>
        <span className="text-[15px] tabular-nums text-muted">Hides in {left} s · tap to hide now</span>
      </button>
    </div>
  )
}
