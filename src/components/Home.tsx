import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createGame, joinGame, fetchMyName } from '../lib/games'
import { testerName } from '../lib/tester'
import { roleInfo, type RoleMap } from '../lib/roles'
import type { ActiveGame, Game } from '../types'
import { Screen, PlayerBar } from '../kit/Screen'
import { MainButton, AltButton, BackButton } from '../kit/Buttons'
import { useSkin } from '../kit/skin'

type Props = {
  activeGames: ActiveGame[]
  roles: RoleMap
  onClose: (gameId: string) => void
  onEnter: (game: Game, isHost: boolean) => void
}

// "Night 2" / "Day 1" from a game's current phase (nothing before play starts).
function phaseLabel(game: Game): string | null {
  if (!game.phase_kind || game.phase_number == null) return null
  return `${game.phase_kind === 'night' ? 'Night' : 'Day'} ${game.phase_number}`
}

// The start of the app (DESIGN.md §0; DECISIONS D27 stage 2b), in the neutral house
// look: run a game, or join one — the room code, then your name. A code in the URL
// means the player scanned the GM's QR, so they go straight to their name.
export function Home({ activeGames, roles, onClose, onEnter }: Props) {
  useSkin('house')
  const urlCode = useMemo(
    () => new URLSearchParams(window.location.search).get('code')?.trim().toUpperCase() ?? '',
    [],
  )
  const fromQr = !!urlCode
  const [mode, setMode] = useState<'choose' | 'code' | 'name'>(fromQr ? 'name' : 'choose')
  const [code, setCode] = useState(urlCode)
  // A test player's pane (?as=A, D32) joins by itself under its tester name.
  const [name, setName] = useState(testerName ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Joining a running game you're already seated in just returns your seat — the
  // name can't change after the lobby — so say so rather than silently ignore the
  // typed name (playtest, 2026-10-25).
  const [rejoin, setRejoin] = useState<{ game: Game; name: string } | null>(null)

  async function handleCreate() {
    setBusy(true)
    setError(null)
    try {
      const game = await createGame()
      // Table size, tale and deck are chosen in the setup walk-through (src/setup).
      onEnter(game, true)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault()
    await join()
  }
  const autoJoined = useRef(false)
  useEffect(() => {
    if (!testerName || !urlCode || autoJoined.current) return
    autoJoined.current = true
    void join() // once, on opening a tester pane
  }, [])

  async function join() {
    setBusy(true)
    setError(null)
    try {
      const game = await joinGame(code.trim(), name.trim())
      // Clear the scanned code from the URL so a later refresh/leave is clean.
      // (A tester pane keeps its ?as=, which keeps its own login.)
      if (urlCode) window.history.replaceState(null, '', window.location.pathname + (testerName ? `?as=${testerName}` : ''))
      if (game.status !== 'lobby') {
        const seated = await fetchMyName(game.id)
        if (seated && seated !== name.trim()) {
          setRejoin({ game, name: seated })
          setBusy(false)
          return
        }
      }
      onEnter(game, false)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const errorLine = error && <p className="m-0 text-soft">{error}</p>
  const title = (t: string) => (
    <h1 className="m-0 text-balance font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">{t}</h1>
  )
  const field = (label: string, input: ReactNode) => (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm text-muted">{label}</span>
      {input}
    </label>
  )
  const inputCls = 'h-14 rounded-md border border-soft bg-surface px-3.5 text-2xl text-ink'
  const submitCls = 'h-[var(--kit-main-h)] rounded bg-ink px-3 text-[19px] font-bold text-ground disabled:opacity-40'

  if (rejoin) {
    return (
      <Screen
        top={<PlayerBar name={rejoin.name} sub={`Room ${rejoin.game.code}`} />}
        thumb={
          <MainButton testid="rejoin-continue" onClick={() => onEnter(rejoin.game, false)}>
            Rejoin as {rejoin.name}
          </MainButton>
        }
      >
        <div data-testid="rejoin-notice" className="flex flex-col gap-3">
          {title(`You’re already in this game as ${rejoin.name}`)}
          <p className="m-0 text-soft">Names can’t change once a game has started. You’ll rejoin your seat.</p>
        </div>
      </Screen>
    )
  }

  if (mode === 'code') {
    return (
      <form onSubmit={(e) => (e.preventDefault(), code.trim() && setMode('name'))} className="contents">
        <Screen
          top={<PlayerBar name="New player" sub="Double Werewolf" />}
          thumb={
            <>
              <button type="submit" data-testid="join-next" disabled={!code.trim()} className={submitCls}>
                Next
              </button>
              <BackButton to="the start" onClick={() => setMode('choose')} />
            </>
          }
        >
          {title('Join a game')}
          <p className="m-0 text-soft">Scan the code on the Game Master’s phone, or type the room code.</p>
          {field(
            'Room code',
            <input
              data-testid="join-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="KXRTQM"
              className={`${inputCls} font-bold uppercase tracking-[0.3em]`}
            />,
          )}
          {errorLine}
        </Screen>
      </form>
    )
  }

  if (mode === 'name') {
    return (
      <form onSubmit={handleJoin} className="contents">
        <Screen
          top={<PlayerBar name={name.trim() || 'New player'} sub={`Room ${code}`} />}
          thumb={
            <>
              <button type="submit" data-testid="join-submit" disabled={busy || !name.trim()} className={submitCls}>
                {busy ? 'Joining…' : 'Join the game'}
              </button>
              <BackButton to={fromQr ? 'the start' : 'the room code'} onClick={() => setMode(fromQr ? 'choose' : 'code')} />
            </>
          }
        >
          {title('What’s your name?')}
          <p className="m-0 text-soft">The Game Master and the other players will see this name.</p>
          {field(
            'Your name',
            <input
              data-testid="join-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              autoComplete="off"
              autoFocus
              className={inputCls}
            />,
          )}
          {errorLine}
        </Screen>
      </form>
    )
  }

  return (
    <Screen
      thumb={
        <>
          <MainButton testid="home-create" disabled={busy} onClick={handleCreate}>
            {busy ? 'Creating…' : 'Run a game'}
          </MainButton>
          <AltButton onClick={() => setMode('code')}>
            <span data-testid="home-join">Join a game</span>
          </AltButton>
        </>
      }
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <h1 className="m-0 font-title text-[52px] leading-none [font-weight:var(--sk-title-weight)]">Double Werewolf</h1>
        <span className="font-tale text-[21px] text-soft">a game of two cards</span>
      </div>
      {activeGames.length > 0 && (
        <section className="flex flex-col gap-2">
          <p className="m-0 text-sm text-muted">Your games: tap one to go back in</p>
          {activeGames.map(({ game, isHost, role }) => {
            const bits = [isHost ? 'Game Master' : 'player', role ? roleInfo(roles, role).name : null, phaseLabel(game) ?? game.status].filter(Boolean)
            return (
              <div key={game.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEnter(game, isHost)}
                  className="min-h-12 min-w-0 flex-1 rounded border border-line bg-surface px-3 py-2 text-left"
                >
                  <b className="tracking-widest">{game.code}</b>
                  <span className="text-muted"> · {bits.join(' · ')}</span>
                </button>
                {isHost && (
                  <button type="button" onClick={() => onClose(game.id)} className="min-h-12 flex-none rounded border border-line px-3 text-muted">
                    Close
                  </button>
                )}
              </div>
            )
          })}
        </section>
      )}
      {errorLine}
    </Screen>
  )
}
