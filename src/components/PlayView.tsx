import { useEffect, useState } from 'react'
import {
  fetchVisibleCards,
  fetchPlayers,
  killActiveCard,
  advancePhase,
  previewState,
  commitTo,
  fetchRevealedRecluses,
  subscribeToCards,
} from '../lib/games'
import { roleInfo, type RoleMap } from '../lib/roles'
import { useOwedShots } from '../lib/useOwedShots'
import { useNight } from '../lib/useNight'
import { DEATH_CAUSES } from '../lib/causes'
import { DayReveal } from './DayReveal'
import { ShotsOwed } from './ShotsOwed'
import { WinCheck } from './WinCheck'
import { HistoryPanel } from './HistoryPanel'
import { SettingsView } from './SettingsView'
import { VotePanel } from './VotePanel'
import { DayActions } from './DayActions'
import { MayorPanel } from './MayorPanel'
import { SpeakingTimer } from './SpeakingTimer'
import { QuitButton } from './QuitButton'
import { Roster } from './Roster'
import { PhaseTransition } from './PhaseTransition'
import { Overflow, type OverflowItem } from './Overflow'
import { gameSettings } from '../lib/settings'
import type { Game, Player, Card, PreviewCard, PreviewState } from '../types'

type Props = {
  game: Game
  isHost: boolean
  roles: RoleMap
  userId: string | null
  onLeave: () => void
  onQuit: () => void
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

export function PlayView({ game, isHost, roles, userId, onLeave, onQuit }: Props) {
  const [cards, setCards] = useState<Card[]>([])
  const [players, setPlayers] = useState<Player[]>([])
  // Reversal (host): draftSeq null = live at the committed tip; a number = the
  // GM is privately previewing that past line (phones stay frozen meanwhile).
  const [draftSeq, setDraftSeq] = useState<number | null>(null)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  // The cause tagged onto the next hit the GM records.
  const [cause, setCause] = useState('day_vote')
  // Whether the history timeline / settings reference are expanded (host).
  const [showHistory, setShowHistory] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  // Whether the day-vote console / day-actions panel are open (host).
  const [voting, setVoting] = useState(false)
  const [dayActions, setDayActions] = useState(false)
  const [electing, setElecting] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  // Players whose Village Recluse protection has been spent (host indicator).
  const [revealedRecluses, setRevealedRecluses] = useState<string[]>([])
  // "The Fall" (D16b): the phase the GM has already entered. Initialised to the
  // current phase, so a reload lands straight in the phase — the transition
  // fires only for a phase change observed live (advance / resolve).
  const [ackedPhase, setAckedPhase] = useState<string | null>(phaseKeyOf(game))

  useEffect(() => {
    let active = true
    const load = () => {
      fetchVisibleCards(game.id).then((c) => {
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
  }, [game.id])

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

  // The night sequence (host only). Drives both the roster's selection and the
  // thumb zone, which is why it's a hook and not state inside a panel.
  const night = useNight(game, players, cards, roles, isHost)

  // Owed on-death shots (host only) — also pre-selects the cause dropdown so a
  // Hunter/BBW/Charming death auto-suggests the right shot cause to record.
  const owed = useOwedShots(game, cards, roles, isHost)
  useEffect(() => {
    if (owed.suggestedCause) setCause(owed.suggestedCause)
  }, [owed.suggestedCause])

  // --- Player view: both of their own cards, with clear state ---
  if (!isHost) {
    const { out } = statusOf(cards)
    // Fixed positions: the card picked active at the start stays on top (even
    // once killed); its reserve stays below. We never reorder — only restyle in
    // place — so unrelated updates can't make the two cards swap.
    const ordered = [...cards].sort((a, b) => Number(b.base_active) - Number(a.base_active))

    const me = players.find((p) => p.user_id === userId)
    const iAmMayor = !!me && me.id === game.mayor_player_id
    return (
      <div className="w-full max-w-sm space-y-4">
        {me && (
          <p className="text-lg font-semibold">
            <span className="mr-1 text-indigo-300">{me.seat}.</span>
            {me.display_name}
            {iAmMayor && <span className="ml-2 text-sm text-amber-400">🎖️ Mayor</span>}
          </p>
        )}
        <PhaseBanner label={phaseLabel(game)} />
        {out && (
          <p className="text-center text-lg font-semibold text-slate-300">
            You're out of the game.
          </p>
        )}
        {cards.length === 0 && <p className="text-slate-500">Waiting…</p>}

        <div className="space-y-3">
          {ordered.map((c) => {
            const info = roleInfo(roles, c.role)

            if (c.killed) {
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 p-4 opacity-60"
                >
                  <span className="text-lg text-slate-400 line-through">
                    {info.emoji} {info.name}
                  </span>
                  <span className="text-xs font-semibold text-red-400">✗ killed</span>
                </div>
              )
            }

            if (c.is_active) {
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-indigo-500 bg-indigo-950 p-4"
                >
                  <span className="text-2xl font-bold">
                    {info.emoji} {info.name}
                  </span>
                  <span className="text-xs text-indigo-300">ACTIVE</span>
                </div>
              )
            }

            // Alive reserve card — always visible, but understated.
            return (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-900 p-4 opacity-80"
              >
                <span className="text-base text-slate-300">
                  {info.emoji} {info.name}
                </span>
                <span className="text-xs text-slate-500">reserve</span>
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={onLeave}
          className="w-full text-sm text-slate-400 hover:text-slate-200"
        >
          Leave
        </button>
        <QuitButton onQuit={onQuit} />
      </div>
    )
  }

  // --- Host view: live play, or a private preview while reversing ---
  const previewing = draftSeq !== null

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

  // The escape hatches, in one menu (D14): only what's reachable right now.
  const overflowItems: OverflowItem[] = previewing
    ? []
    : [
        { label: 'Settings', onSelect: () => setShowSettings((v) => !v) },
        ...(game.committed_seq > 1
          ? [{ label: 'History', onSelect: () => setShowHistory((s) => !s) }]
          : []),
        ...(!isNight && !game.mayor_player_id
          ? [{ label: 'Elect Mayor', onSelect: () => setElecting((v) => !v) }]
          : []),
        ...(!isNight && gameSettings(game).discussion_mode === 'round_robin'
          ? [{ label: 'Speaking round', onSelect: () => setSpeaking((v) => !v) }]
          : []),
        ...(!isNight ? [{ label: 'Day actions', onSelect: () => setDayActions((v) => !v) }] : []),
        ...(!isNight ? [{ label: 'Run vote', onSelect: () => setVoting((v) => !v) }] : []),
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
      {previewing && (
        <div className="space-y-3 rounded-lg border border-line bg-surface p-3">
          <p className="text-body text-ink">
            Previewing — not applied yet. Players still see the latest state.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => draftSeq != null && commitTo(game.id, draftSeq)}
              className="rounded-lg border border-line px-3 py-2 text-label text-ink hover:bg-line"
            >
              Accept this point
            </button>
            <button
              type="button"
              onClick={() => setDraftSeq(null)}
              className="rounded-lg border border-line px-3 py-2 text-label text-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!previewing && showSettings && <SettingsView game={game} />}

      {(showHistory || previewing) && (
        <HistoryPanel game={game} players={players} draftSeq={draftSeq} onJump={jumpTo} />
      )}

      {!previewing && <WinCheck game={game} cards={cards} roles={roles} />}


      {!previewing && !isNight && speaking && (
        <SpeakingTimer
          game={game}
          players={players}
          cards={cards}
          onDone={() => setSpeaking(false)}
        />
      )}

      {!previewing && !isNight && electing && (
        <MayorPanel
          game={game}
          players={players}
          cards={cards}
          onDone={() => setElecting(false)}
        />
      )}

      {!previewing && !isNight && dayActions && (
        <DayActions
          game={game}
          players={players}
          cards={cards}
          roles={roles}
          onDone={() => setDayActions(false)}
        />
      )}

      {!previewing && !isNight && voting && (
        <VotePanel game={game} players={players} cards={cards} onDone={() => setVoting(false)} />
      )}

      {!previewing && !isNight && <DayReveal game={game} players={players} cards={cards} />}
      {!previewing && !isNight && <ShotsOwed owed={owed} players={players} />}

      {!previewing && !isNight && (
        <label className="flex items-center justify-between gap-2 text-sm text-slate-400">
          Cause of next hit
          <select
            value={cause}
            onChange={(e) => setCause(e.target.value)}
            className="rounded-lg bg-slate-800 px-2 py-1 text-slate-100"
          >
            {DEATH_CAUSES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      )}

        <Roster
          rows={rows}
          roles={roles}
          mayorPlayerId={game.mayor_player_id}
          revealedRecluses={revealedRecluses}
          onHit={
            !previewing && !isNight ? (playerId) => killActiveCard(playerId, cause) : undefined
          }
          onSelect={!previewing && isNight && night.takesTarget ? night.select : undefined}
          selectedId={isNight ? night.selectedId : null}
          disabledIds={isNight ? night.disabledIds : []}
        />
      </div>

      {/* BOTTOM — what now. The thumb zone, and the only ember on screen. */}
      {!previewing && (isNight || nextPhaseLabel(game)) && (
        <div className="-mx-6 shrink-0 space-y-2 border-t border-line bg-ground px-6 py-3">
          {isNight ? (
            <>
              {/* Everything the GM needs to act is in this zone — the prompt,
                  the pending choice, and the line to say out loud. Splitting it
                  across the screen made them read both ends in the dark. */}
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-label text-muted">
                  {night.prompt}
                  {night.choice && <span className="text-ink"> — {night.choice}</span>}
                </p>
                <p className="text-label tabular-nums text-muted">
                  {night.stepIndex + 1}/{night.stepCount}
                </p>
              </div>
              {night.info && <p className="text-body text-ink">{night.info}</p>}
              {night.spentPotions && <p className="text-label text-muted">{night.spentPotions}</p>}
              {night.error && <p className="text-body text-ink">{night.error}</p>}
              {night.witchSave ? (
                // The night's one true binary: both choices sit under the thumb,
                // so neither can hide up-screen. Ember acts, neutral declines.
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => night.witchSave?.choose(true)}
                    className="rounded-lg bg-ember px-4 py-4 text-title text-ground"
                  >
                    {night.witchSave.saveLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => night.witchSave?.choose(false)}
                    className="rounded-lg border border-line px-4 py-4 text-title text-ink hover:border-ink"
                  >
                    Don't save
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={night.act}
                  disabled={night.busy}
                  className="w-full rounded-lg bg-ember px-4 py-4 text-headline text-ground disabled:opacity-50"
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
            </>
          ) : (
            <button
              type="button"
              onClick={() => advancePhase(game.id)}
              className="w-full rounded-lg bg-ember px-4 py-4 text-headline text-ground"
            >
              Advance to {nextPhaseLabel(game)}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
