import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { createGame, joinGame, fetchMyName } from '../lib/games'
import { roleInfo, type RoleMap } from '../lib/roles'
import { PRESET_SIZES, DEFAULT_SIZE, scenariosFor, type ScenarioKey } from '../lib/presets'
import type { ActiveGame, Game } from '../types'

type Props = {
  activeGames: ActiveGame[]
  roles: RoleMap
  onClose: (gameId: string) => void
  onEnter: (game: Game, isHost: boolean, size?: number, scenario?: ScenarioKey) => void
}

// "Night 2" / "Day 1" from a game's current phase (nothing before play starts).
function phaseLabel(game: Game): string | null {
  if (!game.phase_kind || game.phase_number == null) return null
  return `${game.phase_kind === 'night' ? 'Night' : 'Day'} ${game.phase_number}`
}

export function Home({ activeGames, roles, onClose, onEnter }: Props) {
  // A code in the URL means the player scanned the GM's join QR — jump straight to
  // the join screen with the code captured, so they just type a name.
  const urlCode = useMemo(
    () => new URLSearchParams(window.location.search).get('code')?.trim().toUpperCase() ?? '',
    [],
  )
  const fromQr = !!urlCode
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>(fromQr ? 'join' : 'choose')
  const [code, setCode] = useState(urlCode)
  const [name, setName] = useState('')
  const [size, setSize] = useState<number>(DEFAULT_SIZE)
  const [scenario, setScenario] = useState<ScenarioKey>('standard')
  // A size that doesn't fit the chosen scenario falls back to Standard.
  const pickSize = (n: number) => {
    setSize(n)
    if (!scenariosFor(n).some((sc) => sc.key === scenario)) setScenario('standard')
  }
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
      // Size + scenario seed the lobby's deck + rules; not stored server-side.
      onEnter(game, true, size, scenario)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const game = await joinGame(code.trim(), name.trim())
      // Clear the scanned code from the URL so a later refresh/leave is clean.
      if (urlCode) window.history.replaceState(null, '', window.location.pathname)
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

  return (
    <div className="w-full max-w-sm space-y-6">
      {mode === 'choose' && (
        <div className="space-y-3">
          {activeGames.length > 0 && (
            <div className="space-y-2 rounded-lg border border-line bg-surface p-3 text-left">
              <p className="text-label text-muted">Your active games — tap to rejoin</p>
              {activeGames.map(({ game, isHost, role }) => {
                const bits = [
                  isHost ? 'GM' : 'player',
                  role ? roleInfo(roles, role).name : null,
                  phaseLabel(game) ?? game.status,
                ].filter(Boolean)
                return (
                  <div key={game.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEnter(game, isHost)}
                      className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-left text-label hover:border-ink"
                    >
                      <span className="font-semibold tracking-widest text-ink">{game.code}</span>
                      <span className="text-muted"> · {bits.join(' · ')}</span>
                    </button>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => onClose(game.id)}
                        className="shrink-0 rounded-lg border border-line px-2 py-2 text-label text-muted hover:border-ink hover:text-ink"
                      >
                        Close
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <button
            type="button"
            data-testid="home-create"
            onClick={() => setMode('create')}
            className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground"
          >
            Create game (I'm the GM)
          </button>
          <button
            type="button"
            data-testid="home-join"
            onClick={() => setMode('join')}
            className="w-full rounded-lg border border-line px-4 py-3 text-title text-ink hover:border-ink"
          >
            Join a game
          </button>
        </div>
      )}

      {mode === 'create' && (
        <div className="space-y-3">
          {/* The table size seeds the deck + win thresholds for the new game. */}
          <div className="rounded-lg border border-line bg-surface p-3 text-left">
            <p className="text-label text-muted">Table size — loads a suggested deck &amp; rules</p>
            <div className="mt-2 grid grid-cols-5 gap-2">
              {PRESET_SIZES.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={size === n}
                  data-testid={`size-${n}`}
                  onClick={() => pickSize(n)}
                  className={`rounded-lg border py-2 text-title ${
                    size === n ? 'border-ink bg-surface text-ink' : 'border-line text-muted hover:border-ink'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          {/* Then the scenarios that fit this size (DECISIONS D23). */}
          <div className="space-y-2 rounded-lg border border-line bg-surface p-3 text-left">
            <p className="text-label text-muted">Scenario</p>
            {scenariosFor(size).map((sc) => (
              <button
                key={sc.key}
                type="button"
                aria-pressed={scenario === sc.key}
                data-testid={`scenario-${sc.key}`}
                onClick={() => setScenario(sc.key)}
                className={`w-full rounded-lg border px-3 py-2.5 text-left ${
                  scenario === sc.key ? 'border-ink' : 'border-line hover:border-ink'
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-title text-ink">{sc.name}</span>
                  <span className="text-label text-muted">{sc.hint}</span>
                </span>
                <span className="block text-label text-muted">{sc.blurb}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="create-confirm"
            onClick={handleCreate}
            disabled={busy}
            className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
          >
            {busy ? 'Creating…' : 'Create game'}
          </button>
          <button
            type="button"
            onClick={() => setMode('choose')}
            disabled={busy}
            className="w-full text-label text-muted hover:text-ink"
          >
            ← Back
          </button>
        </div>
      )}

      {rejoin && (
        <div data-testid="rejoin-notice" className="space-y-3 text-left">
          <p className="text-title text-ink">You're already in this game as {rejoin.name}.</p>
          <p className="text-label text-muted">
            Names can't change once a game has started — you'll rejoin your seat.
          </p>
          <button
            type="button"
            data-testid="rejoin-continue"
            onClick={() => onEnter(rejoin.game, false)}
            className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground"
          >
            Rejoin as {rejoin.name}
          </button>
        </div>
      )}

      {mode === 'join' && !rejoin && (
        <form onSubmit={handleJoin} className="space-y-3 text-left">
          {fromQr ? (
            <p className="text-title text-ink">
              Joining game <span className="font-semibold tracking-widest">{code}</span>
            </p>
          ) : (
            <label className="block">
              <span className="text-label text-muted">Room code</span>
              <input
                data-testid="join-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoCapitalize="characters"
                className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 uppercase tracking-widest text-ink"
                required
              />
            </label>
          )}
          <label className="block">
            <span className="text-label text-muted">Your name</span>
            <input
              data-testid="join-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              autoFocus={fromQr}
              className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-ink"
              required
            />
          </label>
          <button
            type="submit"
            data-testid="join-submit"
            disabled={busy}
            className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
          >
            {busy ? 'Joining…' : 'Join'}
          </button>
          <button
            type="button"
            onClick={() => setMode('choose')}
            disabled={busy}
            className="w-full text-label text-muted hover:text-ink"
          >
            ← Back
          </button>
        </form>
      )}

      {error && <p className="text-label text-ink">{error}</p>}
    </div>
  )
}
