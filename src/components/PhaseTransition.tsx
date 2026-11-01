import { useEffect, useState } from 'react'
import { fetchLastNightDeaths } from '../lib/games'
import type { Game, Player, Card, NightDeath } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  // A night sealed by the Blood Moon Apostle (D23) — the GM announces it.
  sealed?: boolean
  // 'night_results': the Day-1 announcement AFTER the Mayor election (Tim,
  // 2026-11-01) — the same full-screen moment, headed by the night it reports on.
  variant?: 'phase' | 'night_results'
  onBegin: () => void
}

// "The Fall" — the phase transition (DECISIONS D16b). A full-screen moment shown
// once when the phase changes: the most dramatic beat in the game, which used to
// be a grey label in the corner. No action button — there's exactly one way
// forward, so the whole screen is the target (the same reasoning that removed the
// night's separate "skip"). Tap anywhere to enter the phase.
//
// Night says a fixed line; day leads with what the GM announces aloud — the
// night's deaths — so the payload, not the number, is what the eye lands on.
export function PhaseTransition({ game, players, cards, sealed, variant = 'phase', onBegin }: Props) {
  const isNight = game.phase_kind === 'night'
  const results = variant === 'night_results'
  // Day 1 elects the Mayor before the night's outcome is announced (D18), so its
  // day-break doesn't show the deaths — the results screen does, after the vote.
  const mayorFirst = !isNight && !results && game.phase_number === 1

  return (
    <button
      type="button"
      data-testid={results ? 'night-results' : 'phase-transition'}
      onClick={onBegin}
      className="fall-lamp relative flex min-h-0 w-full max-w-md flex-1 flex-col px-6 py-8 text-left"
    >
      <div className="flex-1" />
      <div className="space-y-3">
        <p className="fall-rise fall-d1 text-display tracking-tight">
          {isNight || results ? 'Night' : 'Day'}{' '}
          <span className="tabular-nums text-ember">{game.phase_number}</span>
        </p>
        <hr className="fall-rise fall-d1 w-10 border-0 border-t-2 border-ember" />
        {isNight ? (
          <>
            {sealed && (
              <p data-testid="blood-moon-rises" className="fall-rise fall-d2 text-title text-ink">
                The blood moon rises.
              </p>
            )}
            <p className="fall-rise fall-d2 text-body text-muted">Everyone close your eyes.</p>
          </>
        ) : mayorFirst ? (
          <p className="fall-rise fall-d2 text-title text-ink">
            First, elect the Mayor. The night's results come after.
          </p>
        ) : (
          <>
            {results && <p className="fall-rise fall-d2 text-label uppercase tracking-wide text-muted">What happened</p>}
            <DayAnnouncement game={game} players={players} cards={cards} />
          </>
        )}
      </div>
      <div className="flex-1" />
      <p className="fall-rise fall-d3 text-center text-label text-muted">
        {results ? 'Tap to continue' : 'Tap to begin'}
      </p>
    </button>
  )
}

// The day payload: what the GM says out loud. Same source and phrasing as
// DayReveal (which stays as the in-phase reference the GM can re-read) — this is
// the ceremonial first showing. Ink, not muted, because it's content to speak.
function DayAnnouncement({ game, players, cards }: Omit<Props, 'onBegin' | 'sealed' | 'variant'>) {
  const [deaths, setDeaths] = useState<NightDeath[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    fetchLastNightDeaths(game.id)
      .then((d) => {
        setDeaths(d)
        setLoaded(true)
      })
      .catch(() => setLoaded(true))
  }, [game.id, game.committed_seq])

  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? 'A player'
  const isOut = (pid: string) => {
    const pc = cards.filter((c) => c.player_id === pid)
    return pc.length > 0 && pc.every((c) => c.killed)
  }

  if (!loaded) return null

  if (deaths.length === 0) {
    return <p className="fall-rise fall-d2 text-title text-ink">No one died last night.</p>
  }

  return (
    <div className="space-y-1">
      {deaths.map((d) => (
        <p key={d.player_id} className="fall-rise fall-d2 text-title text-ink">
          {name(d.player_id)} {isOut(d.player_id) ? 'is out of the game.' : 'lost a card.'}
        </p>
      ))}
    </div>
  )
}
