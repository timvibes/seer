import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createGame, joinGame, fetchMyName } from '../lib/games'
import { testerName } from '../lib/tester'
import type { RoleMap } from '../lib/roles'
import type { Game, MyGame } from '../types'
import { YourGames } from './YourGames'
import { Screen, PlayerBar } from '../kit/Screen'
import { MainButton, AltButton, BackButton } from '../kit/Buttons'
import { useSkin } from '../kit/skin'
import { Sheet, SheetItem } from '../kit/Sheet'

// A tester pane joins its room once per page load (D32, D40).
let testerAutoJoined = false

type Props = {
  username: string | null // an account's username (D41); null for a guest
  onSignUp: () => void
  onLogIn: () => void
  onLogOut: () => Promise<void>
  onChangeName: () => void
  onDeleteAccount: () => void
  nextNameChange: string | null // from when the username may change again
  myGames: MyGame[] | null // null while loading
  roles: RoleMap
  onOpen: (g: MyGame) => void
  onQuit: (g: MyGame) => Promise<void>
  onEnd: (g: MyGame) => Promise<void>
  onEnter: (game: Game, isHost: boolean) => void
}

// The start of the app (DESIGN.md §0; DECISIONS D27 stage 2b), in the neutral house
// look: run a game, or join one — the room code, then your name. A code in the URL
// means the player scanned the GM's QR, so they go straight to their name.
export function Home({ username, onSignUp, onLogIn, onLogOut, onChangeName, onDeleteAccount, nextNameChange, myGames, roles, onOpen, onQuit, onEnter, onEnd }: Props) {
  useSkin('house')
  const urlCode = useMemo(
    () => new URLSearchParams(window.location.search).get('code')?.trim().toUpperCase() ?? '',
    [],
  )
  const fromQr = !!urlCode
  // A tester pane that has already joined once (and then left) starts on Your games,
  // not on its room code's name step (D40).
  const [mode, setMode] = useState<'choose' | 'code' | 'name'>(fromQr && !testerAutoJoined ? 'name' : 'choose')
  const [code, setCode] = useState(urlCode)
  // A test player's pane (?as=A, D32) joins by itself under its tester name.
  // An account joins under its username; the server ignores any other name (D41).
  const [name, setName] = useState(username ?? testerName ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState(false)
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
  useEffect(() => {
    // Once per page load, not each time the start screen shows: leaving a game must
    // not join it again (Tim, 2026-12-06). A reload of the pane still rejoins.
    if (!testerName || !urlCode || testerAutoJoined) return
    testerAutoJoined = true
    void join() // once, on opening a tester pane
  }, [])

  async function join() {
    setBusy(true)
    setError(null)
    try {
      const game = await joinGame(code.trim(), name.trim())
      // Clear the scanned code from the URL so a later refresh/leave is clean.
      // A tester pane keeps ?code= and ?as= (its own login): a reload rejoins the same
      // game, since the app no longer jumps into a game on its own (D40).
      if (urlCode && !testerName) window.history.replaceState(null, '', window.location.pathname)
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
          {username ? (
            <>
              {title(`Join room ${code}`)}
              <p data-testid="join-as" className="m-0 text-soft">
                You join as <b className="text-ink">{username}</b>.
              </p>
            </>
          ) : (
            <>
              {title('What’s your name?')}
              <p className="m-0 text-soft">The Game Master and the other players will see this name.</p>
            </>
          )}
          {!username && field(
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

  // The start (D40): Your games, then join with a code or start a new game. With no
  // games yet, the title fills the space instead. The top line says who you are: your
  // username, or a guest (Tim, 14 Dec: "I don't know if I'm logged in").
  const any = (myGames?.length ?? 0) > 0
  return (
    <Screen
      top={
        <div data-testid="home-who">
          <PlayerBar
            name={username ?? 'Guest'}
            sub={username ? 'Double Werewolf · your account' : 'Double Werewolf · games stay on this phone'}
            onMenu={() => setMenu(true)}
          />
        </div>
      }
      thumb={
        <>
          <MainButton testid="home-join" onClick={() => setMode('code')}>
            Join with a code
          </MainButton>
          <AltButton testid="home-create" disabled={busy} onClick={handleCreate}>
            {busy ? 'Creating…' : 'New game'}
          </AltButton>
        </>
      }
    >
      {any ? (
        <YourGames games={myGames!} roles={roles} onOpen={onOpen} onQuit={onQuit} onEnd={onEnd} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <h1 className="m-0 font-title text-[52px] leading-none [font-weight:var(--sk-title-weight)]">Double Werewolf</h1>
          <span className="font-tale text-[21px] text-soft">a game of two cards</span>
        </div>
      )}
      {errorLine}
      {/* The account menu (D41): log out; a guest can sign up or log in. */}
      {menu && (
        <Sheet onClose={() => setMenu(false)}>
          {username ? (
            <>
              <SheetItem
                title="Change username"
                sub={nextNameChange ? `You’re ${username} · next change from ${nextNameChange}` : `You’re ${username}`}
                onClick={onChangeName}
              />
              <SheetItem
                title="Log out"
                sub="Log in again with your email and password"
                onClick={() => {
                  setMenu(false)
                  onLogOut().catch((e) => setError((e as Error).message))
                }}
              />
              <SheetItem title="Delete account" sub="For good: your account and your name in every game" onClick={onDeleteAccount} />
            </>
          ) : (
            <>
              <SheetItem title="Create an account" sub="Keep your games and your name on any phone" onClick={onSignUp} />
              <SheetItem title="Log in to an account" sub="You already have one" onClick={onLogIn} />
            </>
          )}
          <SheetItem
            title="Privacy and Impressum"
            sub="How your data is handled, and who runs Double Werewolf"
            onClick={() => window.location.assign('/privacy')}
          />
        </Sheet>
      )}
    </Screen>
  )
}
