import { useEffect, useState } from 'react'
import {
  fetchVisibleCards,
  fetchPlayers,
  killActiveCard,
  advancePhase,
  previewState,
  commitTo,
  fetchRevealedRecluses,
  fetchEvents,
  declineShot,
  subscribeToCards,
} from '../lib/games'
import { useVisibilityRefetch } from '../lib/useVisibilityRefetch'
import { makeLatest } from '../lib/latest'
import { type RoleMap } from '../lib/roles'
import { owedShots } from '../lib/shots'
import { useNight } from '../lib/useNight'
import { DayReveal } from './DayReveal'
import { ShotResolver } from './ShotResolver'
import { WinCheck } from './WinCheck'
import { RewindMode } from './RewindMode'
import { SettingsView } from './SettingsView'
import { VotePanel } from './VotePanel'
import { DayActions } from './DayActions'
import { MayorPanel } from './MayorPanel'
import { SpeakingTimer } from './SpeakingTimer'
import { Roster } from './Roster'
import { PlayerHand } from './PlayerHand'
import { NightStage } from './NightStage'
import { RevealScreen } from './RevealScreen'
import { usePhoneReveal } from '../lib/usePhoneReveal'
import { PhaseTransition } from './PhaseTransition'
import { Overflow, type OverflowItem } from './Overflow'
import { gameSettings } from '../lib/settings'
import type { Game, Player, Card, PreviewCard, PreviewState, GameEvent } from '../types'

type Props = {
  game: Game
  isHost: boolean
  roles: RoleMap
  userId: string | null
  onLeave: () => void
}

// A player's current card state, derived from their (up to two) card rows.
// Accepts live cards or the GM's preview cards — both carry these fields.
function statusOf(cards: PreviewCard[]) {
  const active = cards.find((c) => c.is_active && !c.killed)
  const allDead = cards.length > 0 && cards.every((c) => c.killed)
  return { active, out: allDead }
}

// Label a phase payload from a preview, e.g. "Night 1".
function previewPhaseLabel(preview: PreviewState | null): string | null {
  if (!preview?.phase) return null
  return `${preview.phase.kind === 'night' ? 'Night' : 'Day'} ${preview.phase.number}`
}

// "Night 1" / "Day 2" from the game's current phase (null before it's set).
function phaseLabel(game: Game): string | null {
  if (!game.phase_kind || game.phase_number == null) return null
  return `${game.phase_kind === 'night' ? 'Night' : 'Day'} ${game.phase_number}`
}

// A stable key for the committed phase, used to fire "The Fall" once per change.
function phaseKeyOf(game: Game): string | null {
  if (!game.phase_kind || game.phase_number == null) return null
  return `${game.phase_kind}:${game.phase_number}`
}

// The phase the GM's Advance button moves to next.
function nextPhaseLabel(game: Game): string | null {
  if (!game.phase_kind || game.phase_number == null) return null
  return game.phase_kind === 'night'
    ? `Day ${game.phase_number}`
    : `Night ${game.phase_number + 1}`
}

function PhaseBanner({ label }: { label: string | null }) {
  if (!label) return null
  return <p className="text-label uppercase tracking-wide text-muted">{label}</p>
}

// The day's stepped spine (D16a): a guided opening (Mayor on Day 1, then the
// speaking round) that lands in the free `hub`, from which the GM runs the vote.
type DayStage = 'mayor' | 'speaking' | 'vote' | 'hub'

export function PlayView({ game, isHost, roles, userId, onLeave }: Props) {
  const [cards, setCards] = useState<Card[]>([])
  // Card refetches can overlap (realtime + wake); only the newest answer applies.
  const [cardFetch] = useState(makeLatest)
  const [players, setPlayers] = useState<Player[]>([])
  // Reversal (host): draftSeq null = live at the committed tip; a number = the
  // GM is privately previewing that past line (phones stay frozen meanwhile).
  const [draftSeq, setDraftSeq] = useState<number | null>(null)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  // The target the GM has tapped for the current owed shot (guided resolver),
  // and any error from resolving it (so a failed RPC isn't silent).
  const [shotTarget, setShotTarget] = useState('')
  const [shotError, setShotError] = useState<string | null>(null)
  // The full-screen Rewind mode being open, and the settings reference expanded.
  const [rewinding, setRewinding] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  // The players overview (who's who, roles, state) opened from the menu (host).
  const [showRoster, setShowRoster] = useState(false)
  // Day 1's night-results screen, shown once after the Mayor election (the game
  // whose results the GM has tapped through).
  const [resultsSeen, setResultsSeen] = useState<string | null>(null)
  // The day spine (D16a). Its stage is DERIVED from the committed event log
  // (Mayor election / speaking round / vote events) so history and reversal show
  // the true step at any point — see the derivation below. Only the transient UI
  // is local: the vote panel being open, the speaking round skipped this day, and
  // the Priest/sacrifice panel being open. All three reset each new day.
  const [voting, setVoting] = useState(false)
  const [speakingSkipped, setSpeakingSkipped] = useState(false)
  const [showActions, setShowActions] = useState(false)
  const [dayInited, setDayInited] = useState<string | null>(null)
  // The committed tip we last reconciled against, to detect a reversal (it moving
  // backward) and drop transient day UI that must not survive going back in time.
  const [prevCommitted, setPrevCommitted] = useState(game.committed_seq)
  // The committed event log, for deriving day progress (host only).
  const [events, setEvents] = useState<GameEvent[]>([])
  // Players whose Village Recluse protection has been spent (host indicator).
  const [revealedRecluses, setRevealedRecluses] = useState<string[]>([])
  // "The Fall" (D16b): the phase the GM has already entered. Initialised to the
  // current phase, so a reload lands straight in the phase — the transition
  // fires only for a phase change observed live (advance / resolve).
  const [ackedPhase, setAckedPhase] = useState<string | null>(phaseKeyOf(game))

  useEffect(() => {
    let active = true
    const load = () => {
      cardFetch.run(fetchVisibleCards(game.id), (c) => {
        if (active) setCards(c)
      })
    }
    load()
    fetchPlayers(game.id).then((p) => {
      if (active) setPlayers(p)
    })
    const unsub = subscribeToCards(game.id, load)
    return () => {
      active = false
      unsub()
    }
  }, [game.id, cardFetch])

  // Re-sync cards on wake, in case a realtime update was missed on mobile.
  useVisibilityRefetch(() => {
    cardFetch.run(fetchVisibleCards(game.id), setCards)
  })

  // Any change to the committed tip (advance, hit, or our own Accept) snaps the
  // GM back to live view.
  useEffect(() => {
    setDraftSeq(null)
  }, [game.committed_seq])

  // While previewing a past line, fetch the derived state for it.
  useEffect(() => {
    if (draftSeq == null) {
      setPreview(null)
      return
    }
    let active = true
    previewState(game.id, draftSeq).then((p) => {
      if (active) setPreview(p)
    })
    return () => {
      active = false
    }
  }, [draftSeq, game.id])

  // Track which players' Recluse protection has been spent (host indicator).
  useEffect(() => {
    if (!isHost) return
    fetchRevealedRecluses(game.id).then(setRevealedRecluses).catch(() => {})
  }, [game.id, game.committed_seq, isHost])

  // The committed event log drives the day's derived stage; refetch when the tip
  // moves (a milestone recorded, or a reversal committed).
  useEffect(() => {
    if (!isHost) return
    fetchEvents(game.id).then(setEvents).catch(() => {})
  }, [game.id, game.committed_seq, isHost])

  // Reset the day's transient UI (render-time, so it lands before paint). The
  // stage itself is derived from the log, never reset. Two triggers: a new day,
  // and a reversal — a skipped speaking round or an open panel is a choice at a
  // point in time and must not survive stepping back past it.
  const dayKey = game.phase_kind === 'day' ? String(game.phase_number) : null
  if (isHost) {
    if (dayKey && dayKey !== dayInited) {
      setDayInited(dayKey)
      setVoting(false)
      setSpeakingSkipped(false)
      setShowActions(false)
    }
    if (game.committed_seq !== prevCommitted) {
      // A reversal (backward) drops choices made further along the timeline.
      if (game.committed_seq < prevCommitted) {
        setVoting(false)
        setSpeakingSkipped(false)
        setShowActions(false)
      }
      // Any commit resolves the current shot, so clear the pending pick + error.
      setShotTarget('')
      setShotError(null)
      setPrevCommitted(game.committed_seq)
    }
  }

  // The night sequence (host only). Drives both the roster's selection and the
  // thumb zone, which is why it's a hook and not state inside a panel.
  // The Blood Moon marks for this night (D23), read from the day just played: a
  // sealing Apostle sacrifice, or the last wolf's curse. Host only (the log is).
  const phaseSeqs = events
    .filter((e) => e.type === 'phase' && e.seq <= game.committed_seq)
    .map((e) => e.seq)
  const markerNow = phaseSeqs[phaseSeqs.length - 1] ?? 0
  const markerBefore = phaseSeqs[phaseSeqs.length - 2] ?? 0
  const dayBefore = events.filter((e) => e.seq > markerBefore && e.seq < markerNow)
  const isNightNow = game.phase_kind === 'night'
  const sealed =
    isNightNow &&
    dayBefore.some((e) => e.type === 'death' && (e.payload as { seal?: boolean }).seal === true)
  const cursedId = isNightNow
    ? ((dayBefore.find((e) => e.type === 'blood_moon_curse')?.payload as { player_id?: string })
        ?.player_id ?? null)
    : null
  // Gravewatch (D24): the role of the card that died in the day's vote, for the
  // Gravekeeper (null = no card died; the death event records the card's role).
  const votedCard =
    (dayBefore.find((e) => e.type === 'death' && (e.payload as { cause?: string }).cause === 'day_vote')
      ?.payload as { role?: string } | undefined)?.role ?? null
  const night = useNight(game, players, cards, roles, isHost, sealed, cursedId, votedCard)
  // A private reveal (D24): the GM full-screening one on their own phone, and a
  // player's phone showing one the GM sent it.
  const [shown, setShown] = useState<string | null>(null)
  const myPlayerId = isHost ? null : (players.find((p) => p.user_id === userId)?.id ?? null)
  const phoneReveal = usePhoneReveal(myPlayerId)

  // --- Player view: their own two cards as a fanned hand, read-only in play ---
  if (!isHost) {
    const me = players.find((p) => p.user_id === userId)
    // Only this seat's cards. RLS already sends a player nothing else, but a GM's
    // own login can read every card — so if the GM is also seated (testing in
    // tabs), the hand must still show just their two (playtest, 2026-10-25).
    const mine = me ? cards.filter((c) => c.player_id === me.id) : []
    const { out } = statusOf(mine)
    const iAmMayor = !!me && me.id === game.mayor_player_id
    // Day-1 dawn gate (D18): the night's outcome — and a killed player's struck
    // card — stays hidden until the GM finishes the Mayor election, matching the
    // GM's "elect first, announce after" order. `night_shown` is false only in that
    // window; `=== false` so a pre-migration undefined never gates.
    const dawnGate = game.phase_kind === 'day' && game.night_shown === false
    return (
      <div className="w-full max-w-sm space-y-5">
        {phoneReveal.text && (
          <RevealScreen
            text={phoneReveal.text}
            caption="Only you can see this — it hides in a few seconds."
            testId="phone-reveal"
            onHide={phoneReveal.hide}
          />
        )}
        {me && (
          <p className="flex items-baseline gap-2 text-title">
            <span
              data-testid="seat-badge"
              className="rounded-md bg-ember px-2 text-numeric tabular-nums text-ground"
            >
              {me.seat}
            </span>
            <span className="font-semibold text-ink">{me.display_name}</span>
            {iAmMayor && (
              <span data-testid="mayor-badge" className="text-label text-muted">
                · Mayor
              </span>
            )}
          </p>
        )}
        {dawnGate ? (
          <div data-testid="dawn-gate" className="space-y-2 py-12 text-center">
            <p className="text-headline text-ink">Dawn is breaking…</p>
            <p className="text-body text-muted">
              The GM is opening the day. Wait to see what the night brought.
            </p>
          </div>
        ) : (
          <>
            <PhaseBanner label={phaseLabel(game)} />
            {mine.length === 0 ? (
              <p className="text-muted">Waiting…</p>
            ) : (
              <PlayerHand cards={mine} roles={roles} mode="play" />
            )}
            {out && <p className="text-center text-body text-muted">You're out of the game.</p>}
          </>
        )}
        {/* No Quit in play (D22): quitting deletes the seat and its cards, so it's
            pre-game only. Leave keeps the seat; the player can come back. */}
        <button type="button" onClick={onLeave} className="w-full text-label text-muted hover:text-ink">
          Leave
        </button>
      </div>
    )
  }

  // --- Host view: live play, or a private preview while reversing ---
  const previewing = draftSeq !== null

  // The GM holding up their phone to one player: ONLY the role, nothing else.
  if (shown) {
    return (
      <RevealScreen text={shown} caption="Tap to hide" testId="reveal-screen" onHide={() => setShown(null)} />
    )
  }

  // "The Fall": when the committed phase changes under us, take over the whole
  // viewport with the transition until the GM taps in. Suppressed during a
  // reversal preview — that's a different context, not a forward beat.
  const phaseKey = phaseKeyOf(game)
  if (!previewing && phaseKey && ackedPhase !== phaseKey) {
    return (
      <PhaseTransition
        game={game}
        players={players}
        cards={cards}
        sealed={sealed}
        onBegin={() => setAckedPhase(phaseKey)}
      />
    )
  }

  const isNight = game.phase_kind === 'night'
  const sourceCards: PreviewCard[] = previewing ? preview?.cards ?? [] : cards
  const rows = players.map((p) => {
    const pcards = sourceCards.filter((c) => c.player_id === p.id)
    return { player: p, cards: pcards, ...statusOf(pcards) }
  })
  // Jump the private draft to a chosen timeline point (or back to live).
  const jumpTo = (seq: number) => setDraftSeq(seq >= game.committed_seq ? null : seq)

  // Restore the game to the previewed point. Destructive (commit_to deletes the
  // later steps); RewindMode arms the button first. The committed_seq change then
  // resets draftSeq via the effect above.
  const restore = () => {
    if (draftSeq == null) return
    commitTo(game.id, draftSeq)
    setRewinding(false)
  }
  const closeRewind = () => {
    setRewinding(false)
    setDraftSeq(null)
  }

  // Reversal is its own full-screen place (D16 step 4), not a banner on the live
  // console — so the GM can't mistake the past for now. Opened from the overflow
  // ('Rewind'), or entered by jumping the draft. Host-only; phones stay live.
  if (rewinding || previewing) {
    return (
      <RewindMode
        game={game}
        players={players}
        rows={rows}
        cards={cards}
        roles={roles}
        revealedRecluses={revealedRecluses}
        draftSeq={draftSeq}
        viewLabel={previewing ? previewPhaseLabel(preview) : phaseLabel(game)}
        onJump={jumpTo}
        onRestore={restore}
        onClose={closeRewind}
      />
    )
  }

  // The day's stage, DERIVED from the committed log so history/reversal always
  // shows the true step. This day's events start after its phase marker (the last
  // 'phase' event at/under the committed tip). Its milestones: a Mayor election, a
  // speaking round, and a vote or sacrifice (which flips the hub ember to Advance).
  const lastPhaseSeq = events.reduce(
    (s, e) => (e.type === 'phase' && e.seq <= game.committed_seq ? e.seq : s),
    -1,
  )
  const dayEvents = events.filter((e) => e.seq > lastPhaseSeq && e.seq <= game.committed_seq)
  const mayorDone = dayEvents.some((e) => e.type === 'mayor')
  const dayCurse =
    (dayEvents.find((e) => e.type === 'blood_moon_curse')?.payload as { player_id?: string })
      ?.player_id ?? null
  const speakingDone = dayEvents.some((e) => e.type === 'speaking_round')
  const voteDone = dayEvents.some(
    (e) =>
      e.type === 'vote' ||
      (e.type === 'death' && (e.payload as { cause?: string }).cause === 'day_sacrifice'),
  )
  // Day 1: once the Mayor is elected, the night's results take the screen for the
  // GM to announce — before the speaking round or any owed shots (Tim, 2026-11-01).
  if (
    !isNight &&
    game.phase_number === 1 &&
    mayorDone &&
    !speakingDone &&
    !voteDone &&
    resultsSeen !== game.id
  ) {
    return (
      <PhaseTransition
        game={game}
        players={players}
        cards={cards}
        variant="night_results"
        onBegin={() => setResultsSeen(game.id)}
      />
    )
  }

  const roundRobin = gameSettings(game).discussion_mode === 'round_robin'
  const dayStage: DayStage = voting
    ? 'vote'
    : game.phase_number === 1 && !mayorDone
      ? 'mayor'
      : roundRobin && !speakingDone && !speakingSkipped
        ? 'speaking'
        : 'hub'

  // Owed on-death shots, in seat order. When any is pending it INTERRUPTS the day
  // (at day-start from the night, or mid-day from a vote/Priest kill) until the
  // chain clears, then hands control back.
  const shots = owedShots(events, players, cards, roles)
  // Day 1 only: the Mayor is elected before any night-death consequences resolve
  // (Tim's rule, 2026-07-27). Until the election lands, owed shots wait — otherwise
  // a Hunter who died on night 1 would preempt the election with their shot. Every
  // other day, shots interrupt at the top as before.
  const shotsWaitForMayor = game.phase_number === 1 && !mayorDone
  const currentShot = shotsWaitForMayor ? null : (shots[0] ?? null)
  const seatOf = (pid: string | null) =>
    pid ? (players.find((p) => p.id === pid)?.seat ?? '?') : '?'
  // Resolve a shot, surfacing any failure instead of swallowing it.
  const runShot = (fn: () => Promise<void>) => {
    setShotError(null)
    fn().catch((e) => setShotError((e as Error).message))
  }

  // The escape hatches, in one menu (D14): only what's reachable right now.
  // (Reversal early-returns above, so this only renders in live play.)
  const overflowItems: OverflowItem[] = [
    { label: 'Players', onSelect: () => setShowRoster((v) => !v) },
    { label: 'Settings', onSelect: () => setShowSettings((v) => !v) },
    ...(game.committed_seq > 1
      ? [{ label: 'Rewind', onSelect: () => setRewinding(true) }]
      : []),
    // Mayor / speaking / day-actions / vote are no longer toggles — they live
    // in the day spine now (the opening steps + the hub thumb).
    { label: 'Leave', onSelect: onLeave },
  ]

  return (
    // min-h-0 at every level: a flex child defaults to min-height:auto, which
    // would let the roster grow the column instead of scrolling inside it —
    // pushing the thumb zone off-screen, which is the one thing it can't do.
    <div className="flex min-h-0 w-full max-w-md flex-1 flex-col">
      {/* TOP — where am I. Quiet; it never competes with the thumb zone. */}
      <header className="flex items-center justify-between gap-3 py-3">
        <PhaseBanner label={previewing ? previewPhaseLabel(preview) : phaseLabel(game)} />
        <Overflow items={overflowItems} />
      </header>

      {/* MIDDLE — the roster, plus whatever panel is open. Scrolls under the
          fixed top and bottom zones. */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-4">
      {showRoster && (
        <div className="space-y-2">
          <p className="px-1 text-label uppercase tracking-wide text-muted">
            Players — roles &amp; state
          </p>
          <Roster
            rows={rows}
            roles={roles}
            mayorPlayerId={game.mayor_player_id}
            revealedRecluses={revealedRecluses}
          />
        </div>
      )}
      {showSettings && <SettingsView game={game} />}

      {/* The night is the step machine; the day is the stepped spine. Reversal is
          its own full-screen mode (RewindMode), early-returned above. */}
      {/* A decided game leads the day — before the Mayor, the speaking round or
          owed shots — so a win at dawn isn't hidden behind the day's opening
          steps (playtest, 2026-10-25). Renders nothing until a condition holds. */}
      {!isNight && <WinCheck game={game} cards={cards} roles={roles} />}
      {isNight ? (
        <NightStage night={night} gameId={game.id} onShow={setShown} rows={rows} />
      ) : currentShot ? (
        // Owed shots interrupt the day until the chain clears.
        <ShotResolver
          shot={currentShot}
          players={players}
          rows={rows}
          selectedTarget={shotTarget}
          onSelectTarget={(id) => setShotTarget((cur) => (cur === id ? '' : id))}
        />
      ) : dayStage === 'mayor' ? (
        // Completion is an event (Elect / No Mayor), so the stage advances via the
        // derivation once it lands — onDone need not push the stage forward.
        <MayorPanel game={game} players={players} cards={cards} onDone={() => {}} />
      ) : dayStage === 'speaking' ? (
        <>
          <SpeakingTimer game={game} players={players} cards={cards} onDone={() => {}} />
          <button
            type="button"
            data-testid="skip-speaking"
            onClick={() => setSpeakingSkipped(true)}
            className="w-full text-label text-muted hover:text-ink"
          >
            Skip the speaking round →
          </button>
        </>
      ) : dayStage === 'vote' ? (
        <VotePanel
          game={game}
          players={players}
          cards={cards}
          onDone={() => setVoting(false)}
        />
      ) : (
        // The free hub: the roster owns the screen (read-only now — every day
        // death goes through a panel or the shot resolver, so the manual Hit and
        // its cause dropdown are gone). The night's deaths stay re-readable.
        <>
          {dayCurse && (
            // The last-wolf curse (D23): the vote visibly does nothing — the card
            // holds until dawn, after the pack's final kill.
            <div
              data-testid="curse-banner"
              className="space-y-1 rounded-lg border border-line bg-surface p-3 text-left"
            >
              <p className="text-label uppercase tracking-wide text-muted">Blood Moon curse</p>
              <p className="text-body text-ink">
                Player {seatOf(dayCurse)} survives until dawn. Announce that nothing happens.
              </p>
              <p className="text-label text-muted">
                Tonight the last wolf makes one final kill, then dies at dawn.
              </p>
            </div>
          )}
          <DayReveal game={game} players={players} cards={cards} />
          {showActions && (
            <DayActions
              game={game}
              players={players}
              cards={cards}
              roles={roles}
              onDone={() => setShowActions(false)}
              onSacrificed={() => setShowActions(false)}
            />
          )}
          <Roster
            rows={rows}
            roles={roles}
            mayorPlayerId={game.mayor_player_id}
            revealedRecluses={revealedRecluses}
          />
        </>
      )}
      </div>

      {/* BOTTOM — what now. The thumb zone, and the only ember on screen. */}
      {!previewing && isNight && (
        <div className="-mx-6 shrink-0 space-y-2 border-t border-line bg-ground px-6 py-3">
          {/* Treatment A: the payload lives up in NightStage; the thumb keeps
              only the one action, whose label now carries the pending choice
              ("Protect Player 5"). The advance bar is Title, not Headline — it
              cedes the glance to the read above and keeps the ember without
              shouting (BACKLOG: night hierarchy). */}
          {night.witchSave ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="witch-save"
                onClick={() => night.witchSave?.choose(true)}
                className="rounded-lg bg-ember px-4 py-4 text-title text-ground"
              >
                {night.witchSave.saveLabel}
              </button>
              <button
                type="button"
                data-testid="witch-no-save"
                onClick={() => night.witchSave?.choose(false)}
                className="rounded-lg border border-line px-4 py-4 text-title text-ink hover:border-ink"
              >
                Don't save
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="night-action"
              onClick={night.act}
              disabled={night.busy}
              className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
            >
              {night.actionLabel}
            </button>
          )}
          {night.canBack && (
            <button
              type="button"
              onClick={night.back}
              className="w-full text-label text-muted hover:text-ink"
            >
              Back
            </button>
          )}
        </div>
      )}

      {/* The guided shot resolver's thumb: a hit records the death with the known
          cause; a decline records the marker. Charm has no choice — the linked
          player just dies. The ember carries the pending target. */}
      {!previewing && !isNight && currentShot && (
        <div className="-mx-6 shrink-0 space-y-2 border-t border-line bg-ground px-6 py-3">
          {shotError && <p className="text-label text-ink">{shotError}</p>}
          {currentShot.kind === 'charm' ? (
            <button
              type="button"
              onClick={() =>
                currentShot.target &&
                runShot(() => killActiveCard(currentShot.target!, currentShot.cause))
              }
              className="w-full rounded-lg bg-ember px-4 py-4 text-headline text-ground"
            >
              Confirm — Player {seatOf(currentShot.target)} dies
            </button>
          ) : (
            <>
              {shotTarget && (
                <button
                  type="button"
                  onClick={() => runShot(() => killActiveCard(shotTarget, currentShot.cause))}
                  className="w-full rounded-lg bg-ember px-4 py-4 text-headline text-ground"
                >
                  Shoot Player {seatOf(shotTarget)}
                </button>
              )}
              <button
                type="button"
                onClick={() => runShot(() => declineShot(game.id, currentShot.cause))}
                className={
                  shotTarget
                    ? 'w-full text-label text-muted hover:text-ink'
                    : 'w-full rounded-lg border border-line px-4 py-3 text-title text-ink hover:border-ink'
                }
              >
                No shot{shotTarget ? ' instead' : ' — decline →'}
              </button>
            </>
          )}
        </div>
      )}

      {/* The day's free hub: Day actions (Priest / sacrifice) sit quiet; the one
          ember is Run the vote, until the day's decision is made — then it becomes
          Advance. The opening steps (Mayor / speaking / vote) own their own
          actions, so the thumb is theirs, not this bar. */}
      {!previewing && !isNight && !currentShot && dayStage === 'hub' && (
        <div className="-mx-6 shrink-0 space-y-2 border-t border-line bg-ground px-6 py-3">
          <button
            type="button"
            data-testid="day-actions"
            onClick={() => setShowActions((v) => !v)}
            className="w-full rounded-lg border border-line px-4 py-3 text-title text-ink hover:border-ink"
          >
            Day actions
          </button>
          {voteDone ? (
            <button
              type="button"
              data-testid="advance-phase"
              onClick={() => advancePhase(game.id)}
              className="w-full rounded-lg bg-ember px-4 py-4 text-headline text-ground"
            >
              Advance to {nextPhaseLabel(game)}
            </button>
          ) : (
            <>
              <button
                type="button"
                data-testid="run-vote"
                onClick={() => setVoting(true)}
                className="w-full rounded-lg bg-ember px-4 py-4 text-headline text-ground"
              >
                Run the vote
              </button>
              <button
                type="button"
                data-testid="end-day"
                onClick={() => advancePhase(game.id)}
                className="w-full text-label text-muted hover:text-ink"
              >
                End the day without a vote → {nextPhaseLabel(game)}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
