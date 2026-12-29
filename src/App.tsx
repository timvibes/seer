import { useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import {
  fetchMyGames,
  closeGame,
  quitGame,
  fetchGame,
  fetchRoles,
  subscribeToGame,
  createGame,
} from './lib/games'
import { useVisibilityRefetch } from './lib/useVisibilityRefetch'
import { makeLatest } from './lib/latest'
import { humanCheckToken } from './lib/captcha'
import type { RoleMap } from './lib/roles'
import type { MyGame } from './types'
import { Home } from './components/Home'
import { Welcome } from './components/Welcome'
import { Legal, legalPageAt } from './components/Legal'
import { SignUpEmail, Inbox, FinishAccount, LogIn, ForgotPassword, NewPassword, ChangeUsername, DeleteAccount } from './components/SignUp'
import { continueWithGoogle, requestSignUp, fetchMyProfile, nextChangeFrom, takeLinkError, logOut, cameFromPasswordReset } from './lib/account'
import type { User } from '@supabase/supabase-js'
import { testerName } from './lib/tester'
import { PlayView } from './components/PlayView'
import { GameOver } from './components/GameOver'
import { SetupFlow } from './setup/SetupFlow'
import { PlayerLobby } from './player/PlayerLobby'
import { PlayerCards } from './player/PlayerCards'
import type { Game } from './types'

// Startup (sign-in, Your games) runs once per page load; see init below.
let startupBegun = false
// A confirmation link that failed (expired, already used) says so in the address (D41).
const linkError = takeLinkError()
// The email a sign-up is waiting on, kept across reloads until it's confirmed (D41).
const PENDING = 'seer-signup-email'
const readPending = () => {
  try {
    return localStorage.getItem(PENDING)
  } catch {
    return null
  }
}
const writePending = (email: string | null) => {
  try {
    if (email) localStorage.setItem(PENDING, email)
    else localStorage.removeItem(PENDING)
  } catch {
    // private mode: the wait just doesn't survive a reload
  }
}

function App() {
  const [ready, setReady] = useState(false)
  const [authError, setAuthError] = useState<string | null>(linkError)
  // Accounts (D41): a guest is an anonymous login; an account has a confirmed email
  // and, once chosen, a username. `null` username = not chosen yet.
  const [account, setAccount] = useState<{
    username: string | null
    needsPassword: boolean
    nextChange: string | null // from when the username may change again (30 days)
  } | null>(null)
  const [pendingEmail, setPendingEmail] = useState<string | null>(readPending)
  const [signUpForm, setSignUpForm] = useState(false)
  const [logInForm, setLogInForm] = useState(false)
  const [forgotForm, setForgotForm] = useState(false)
  const [changeName, setChangeName] = useState(false)
  const [deleting, setDeleting] = useState(false)
  // Opened from a forgot-password link: choose the new password first (D41).
  const [resetting, setResetting] = useState(cameFromPasswordReset)
  const [guestBusy, setGuestBusy] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [isHost, setIsHost] = useState(false)
  const [roles, setRoles] = useState<RoleMap>({})
  const [myGames, setMyGames] = useState<MyGame[] | null>(null)
  // Game refetches can overlap (realtime + wake); only the newest answer applies.
  const [gameFetch] = useState(makeLatest)
  // Where the first-visit human check renders (it shows only if Cloudflare asks).
  const captchaRef = useRef<HTMLDivElement>(null)

  // Load the (static) role roster once for display + setup.
  useEffect(() => {
    fetchRoles()
      .then((list) => setRoles(Object.fromEntries(list.map((r) => [r.key, r]))))
      .catch(() => {})
  }, [])

  useEffect(() => {
    // Once per page load: in development React runs effects twice, and two parallel
    // anonymous sign-ins left a phone holding a different login from the one it joined
    // with (flaky tests: a reloaded test pane came back as a new player).
    if (startupBegun) return
    startupBegun = true
    async function init() {
      // Reuse an existing session (D5/D8). With none, the Welcome screen asks how to
      // play (D41); only a test player's pane (D32) becomes a guest by itself.
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (session) await enter(session.user)
      else if (testerName) await playAsGuest()
      else setReady(true)
    }
    init()
  }, [])

  // Logged in: load my games, then show the start screen. The list of my games (D40)
  // loads before the screen shows, as the old lookup did (D8): starting it in parallel
  // with the rest of the start-up let phones' requests stall in tests.
  async function enter(user: User) {
    setUserId(user.id)
    await loadAccount(user)
    try {
      setMyGames(await fetchMyGames())
    } catch {
      setMyGames([])
    }
    setReady(true)
  }

  // A guest is an anonymous login, as every phone used to get by itself (D5). A
  // brand-new visitor passes the human check first (bot protection, D25).
  async function playAsGuest() {
    setGuestBusy(true)
    setAuthError(null)
    try {
      const captchaToken = await humanCheckToken(captchaRef.current!)
      const { data, error } = await supabase.auth.signInAnonymously({ options: { captchaToken } })
      if (error) throw error
      await enter(data.user!)
    } catch (e) {
      setAuthError((e as Error).message)
      setReady(true)
    } finally {
      setGuestBusy(false)
    }
  }

  // An account's username, or a guest (D41). A confirmed account that hasn't chosen a
  // username yet sees the last sign-up step first.
  async function loadAccount(user: User) {
    if (user.is_anonymous) {
      setAccount(null)
      return
    }
    if (pendingEmail) {
      writePending(null)
      setPendingEmail(null)
    }
    let profile: { username: string | null; nextChange: string | null } = { username: null, nextChange: null }
    try {
      profile = await fetchMyProfile()
    } catch {
      // shown as "choose a username"; saving it checks again
    }
    // Email accounts set a password at the last step; a Google login (step 3) has none.
    setAccount({ ...profile, needsPassword: !user.identities?.some((i) => i.provider === 'google') })
  }

  // Sign-up, step 1 (D41): a phone with no login becomes a guest first (after the
  // human check, D25); then the guest login asks for the confirmation email.
  async function startSignUp(email: string) {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    let user = session?.user ?? null
    if (!user) {
      const captchaToken = await humanCheckToken(captchaRef.current!)
      const { data, error } = await supabase.auth.signInAnonymously({ options: { captchaToken } })
      if (error) throw error
      user = data.user!
    }
    await requestSignUp(email)
    writePending(email)
    setPendingEmail(email)
    setSignUpForm(false)
    setAuthError(null)
    if (!userId) await enter(user)
  }

  // Log out (D41): back to Welcome.
  async function logOutNow() {
    await logOut()
    writePending(null)
    setPendingEmail(null)
    setAccount(null)
    setMyGames(null)
    setGame(null)
    setUserId(null)
  }

  // Follow the login if it changes after start-up. Tabs of one browser share a
  // login, and a second tab signing in replaces it under the first — whose screens
  // must then use the new user, not the one read at start-up (playtest, 2026-10-25).
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setUserId(session.user.id)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  function leave() {
    gameFetch.cancel()
    setGame(null)
    setIsHost(false)
    // Back on the start screen: fresh Your games (D40).
    fetchMyGames()
      .then(setMyGames)
      .catch(() => {})
  }

  async function openMyGame(g: MyGame) {
    const full = await fetchGame(g.id)
    setGame(full)
    setIsHost(g.is_host)
  }
  async function quitMyGame(g: MyGame) {
    await quitGame(g.id)
    setMyGames((list) => list?.filter((x) => x.id !== g.id) ?? null)
  }
  async function endMyGame(g: MyGame) {
    await closeGame(g.id)
    setMyGames(await fetchMyGames())
  }

  // Player quits the current game for good, then goes home: in a lobby the seat opens
  // up, in a running game their cards are removed (D40). A failure stays on the screen.
  async function quitCurrentGame() {
    if (!game) return
    await quitGame(game.id)
    leave()
  }

  // Keep the game's status fresh so lobby -> dealing swaps the screen live.
  useEffect(() => {
    if (!game) return
    const unsub = subscribeToGame(game.id, () => {
      gameFetch.run(fetchGame(game.id), setGame)
    })
    return unsub
  }, [game?.id, gameFetch])

  // Self-heal a phone that missed the realtime push while locked/backgrounded:
  // re-sync the game on wake so the screen (e.g. lobby -> dealing) catches up
  // without a manual refresh.
  useVisibilityRefetch(() => {
    if (game) gameFetch.run(fetchGame(game.id), setGame)
  })

  // The browser's back button must not drop anyone out of a game — the app has no
  // pages to go back to, so "back" used to leave the site (playtest, 2026-10-25).
  // Entering a game adds a history entry, and while in it, back just re-adds it;
  // Leave (in the menu) is the way out.
  useEffect(() => {
    if (!game?.id) return
    const stay = () => window.history.pushState({ inGame: true }, '')
    stay()
    window.addEventListener('popstate', stay)
    return () => window.removeEventListener('popstate', stay)
  }, [game?.id])

  // The GM's own screens own the viewport: a three-zone spine with a thumb zone
  // pinned to the bottom, so it can't sit in a centred stack under a title (D14).
  // Both the setup (host lobby) and the in-play console use it; every other screen
  // — players, dealing, ended — keeps the centred shell.
  // The redesign's screens (DECISIONS D27, stage 2) own the whole screen, in their
  // own skin: the start, the GM's setup walk-through, and a player's phone during it.
  // Forgot password (D41): the link logged you in; choose the new password first.
  // The imprint and the privacy policy, readable without a login (D44).
  const legal = legalPageAt(window.location.pathname)
  if (legal) return <Legal page={legal} />
  if (ready && userId && resetting) {
    return <NewPassword onDone={() => setResetting(false)} />
  }
  if (ready && forgotForm) {
    return <ForgotPassword onBack={() => setForgotForm(false)} />
  }
  if (ready && deleting && account?.username) {
    return (
      <DeleteAccount
        username={account.username}
        onDone={() => {
          setDeleting(false)
          writePending(null)
          setPendingEmail(null)
          setAccount(null)
          setMyGames(null)
          setGame(null)
          setUserId(null)
        }}
        onBack={() => setDeleting(false)}
      />
    )
  }
  if (ready && changeName && account?.username) {
    return (
      <ChangeUsername
        current={account.username}
        nextChange={account.nextChange}
        onDone={(username) => {
          setAccount({ ...account, username, nextChange: nextChangeFrom(new Date()) })
          setChangeName(false)
        }}
        onBack={() => setChangeName(false)}
      />
    )
  }
  // Log in (D41): replaces a guest login, if any.
  if (ready && logInForm) {
    return (
      <LogIn
        guestGames={userId && !account ? (myGames ?? []).filter((g) => g.status !== 'ended').length : 0}
        onForgot={() => setForgotForm(true)}
        onGoogle={() => continueWithGoogle(false)}
        onDone={async (user) => {
          writePending(null)
          setPendingEmail(null)
          setGame(null)
          await enter(user)
          setLogInForm(false)
        }}
        onBack={() => setLogInForm(false)}
        backTo={userId ? 'Your games' : 'the start'}
      />
    )
  }
  // Sign-up (D41): the email; the inbox until the link is tapped; then password and username.
  if (ready && signUpForm) {
    return (
      <SignUpEmail
        initial={pendingEmail ?? ''}
        onGoogle={() => continueWithGoogle(!!userId && !account)}
        onSubmit={startSignUp}
        onBack={() => setSignUpForm(false)}
        backTo={pendingEmail ? 'the inbox step' : userId ? 'Your games' : 'the start'}
        captchaRef={captchaRef}
      />
    )
  }
  if (ready && userId && !account && pendingEmail && !game) {
    return (
      <Inbox
        email={pendingEmail}
        initialNote={authError}
        onConfirmed={async () => {
          const { data } = await supabase.auth.getUser()
          if (data.user) await loadAccount(data.user)
        }}
        onOtherEmail={() => setSignUpForm(true)}
        onLater={() => {
          writePending(null)
          setPendingEmail(null)
        }}
      />
    )
  }
  if (ready && userId && account && account.username === null && !game) {
    return (
      <FinishAccount
        needsPassword={account.needsPassword}
        onDone={(username) => setAccount({ ...account, username })}
      />
    )
  }
  // No login yet: how do you want to play? (D41)
  if (ready && !userId) {
    return (
      <Welcome
        code={new URLSearchParams(window.location.search).get('code')?.trim().toUpperCase() ?? ''}
        busy={guestBusy}
        error={authError}
        onGuest={playAsGuest}
        onSignUp={() => setSignUpForm(true)}
        onLogIn={() => setLogInForm(true)}
        onGoogle={() => continueWithGoogle(false)}
        captchaRef={captchaRef}
      />
    )
  }
  if (ready && !game) {
    return (
      <Home
        username={account?.username ?? null}
        nextNameChange={account?.nextChange ?? null}
        onSignUp={() => setSignUpForm(true)}
        onLogIn={() => setLogInForm(true)}
        onLogOut={logOutNow}
        onChangeName={() => setChangeName(true)}
        onDeleteAccount={() => setDeleting(true)}
        myGames={myGames}
        roles={roles}
        onOpen={openMyGame}
        onQuit={quitMyGame}
        onEnd={endMyGame}
        onEnter={(g, host) => {
          setGame(g)
          setIsHost(host)
        }}
      />
    )
  }
  if (ready && game && game.status === 'lobby') {
    return isHost ? (
      <SetupFlow game={game} roles={roles} onLeave={leave} />
    ) : (
      <PlayerLobby game={game} roles={roles} userId={userId} onLeave={leave} onQuit={quitCurrentGame} />
    )
  }
  // After the deal: the GM checks the hands and waits for "I'm ready"; each player
  // chooses their top card.
  if (ready && game && game.status === 'dealing') {
    return isHost ? (
      <SetupFlow game={game} roles={roles} onLeave={leave} />
    ) : (
      <PlayerCards game={game} roles={roles} userId={userId} onLeave={leave} />
    )
  }

  // The end (stage 5a, D33): the whole screen, for the GM and every phone.
  if (ready && game && game.status === 'ended') {
    return (
      <GameOver
        game={game}
        roles={roles}
        isHost={isHost}
        onLeave={leave}
        onNewGame={async () => {
          const g = await createGame()
          setGame(g)
          setIsHost(true)
        }}
      />
    )
  }

  const fullHeight =
    ready && !!game && isHost && ['lobby', 'dealing', 'in_play'].includes(game.status)

  return (
    <main
      className={`flex flex-col bg-ground text-ink px-6 ${
        fullHeight
          ? 'h-dvh items-center overflow-hidden'
          : 'min-h-dvh items-center justify-center gap-6 text-center'
      }`}
    >
      {!fullHeight && <h1 className="text-3xl font-bold tracking-tight">Double Werewolf</h1>}

      {authError && <p className="max-w-sm text-ink">Connection failed: {authError}</p>}
      {!ready && !authError && <p className="text-muted">Connecting…</p>}
      {/* The first-visit human check renders here, and only if Cloudflare needs a click. */}
      {!ready && <div ref={captchaRef} />}

      {ready && game && game.status === 'in_play' && (
        <PlayView
          game={game}
          isHost={isHost}
          roles={roles}
          userId={userId}
          onLeave={leave}
          onQuit={quitCurrentGame}
        />
      )}

      {ready && game && !['lobby', 'dealing', 'in_play', 'ended'].includes(game.status) && (
        <p className="text-muted">Game in progress…</p>
      )}

      {userId && !fullHeight && (
        <p className="fixed bottom-2 right-2 text-label text-muted opacity-60">
          you: {userId.slice(0, 8)}
        </p>
      )}
    </main>
  )
}

export default App
