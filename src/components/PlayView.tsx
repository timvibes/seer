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
import { DEATH_CAUSES } from '../lib/causes'
import { NightPanel } from './NightPanel'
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

// The phase the GM's Advance button moves to next.
function nextPhaseLabel(game: Game): string | null {
  if (!game.phase_kind || game.phase_number == null) return null
  return game.phase_kind === 'night'
    ? `Day ${game.phase_number}`
    : `Night ${game.phase_number + 1}`
}

function PhaseBanner({ label }: { label: string | null }) {
  if (!label) return null
  return (
    <p className="text-center text-sm font-semibold uppercase tracking-wide text-indigo-300">
      {label}
    </p>
  )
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
  const isNight = game.phase_kind === 'night'
  const sourceCards: PreviewCard[] = previewing ? preview?.cards ?? [] : cards
  const rows = players.map((p) => {
    const pcards = sourceCards.filter((c) => c.player_id === p.id)
    return { player: p, cards: pcards, ...statusOf(pcards) }
  })
  // Fixed positions by the player's original pick (base_active first) — cards
  // never swap sides when one is killed; we only restyle in place.
  const byPick = (a: PreviewCard, b: PreviewCard) => Number(b.base_active) - Number(a.base_active)

  // Jump the private draft to a chosen timeline point (or back to live).
  const jumpTo = (seq: number) => setDraftSeq(seq >= game.committed_seq ? null : seq)

  return (
    <div className="w-full max-w-md space-y-4">
      {previewing ? (
        <div className="space-y-3 rounded-lg border border-amber-500 bg-amber-950/40 p-3">
          <p className="text-center text-sm font-semibold text-amber-300">
            Previewing {previewPhaseLabel(preview) ?? '…'} — not applied yet. Players still
            see the latest state.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => draftSeq != null && commitTo(game.id, draftSeq)}
              className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold hover:bg-emerald-600"
            >
              Accept this point
            </button>
            <button
              type="button"
              onClick={() => setDraftSeq(null)}
              className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <PhaseBanner label={phaseLabel(game)} />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
            >
              Settings
            </button>
            {game.committed_seq > 1 && (
              <button
                type="button"
                onClick={() => setShowHistory((s) => !s)}
                className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
              >
                History
              </button>
            )}
            {!isNight && !game.mayor_player_id && (
              <button
                type="button"
                onClick={() => setElecting((v) => !v)}
                className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
              >
                Mayor
              </button>
            )}
            {!isNight && gameSettings(game).discussion_mode === 'round_robin' && (
              <button
                type="button"
                onClick={() => setSpeaking((v) => !v)}
                className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
              >
                Speaking
              </button>
            )}
            {!isNight && (
              <button
                type="button"
                onClick={() => setDayActions((v) => !v)}
                className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
              >
                Actions
              </button>
            )}
            {!isNight && (
              <button
                type="button"
                onClick={() => setVoting((v) => !v)}
                className="rounded-lg border border-slate-600 px-3 py-2 text-sm hover:bg-slate-800"
              >
                Run vote
              </button>
            )}
            {!isNight && nextPhaseLabel(game) && (
              <button
                type="button"
                onClick={() => advancePhase(game.id)}
                className="rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold hover:bg-indigo-600"
              >
                Advance to {nextPhaseLabel(game)}
              </button>
            )}
          </div>
        </div>
      )}

      {!previewing && showSettings && <SettingsView game={game} />}

      {(showHistory || previewing) && (
        <HistoryPanel game={game} players={players} draftSeq={draftSeq} onJump={jumpTo} />
      )}

      {!previewing && <WinCheck game={game} cards={cards} roles={roles} />}

      {!previewing && isNight && (
        <NightPanel game={game} players={players} cards={cards} roles={roles} />
      )}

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

      <ul className="space-y-2 text-left">
        {rows.map(({ player, cards, out }) => (
          <li
            key={player.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 p-3"
          >
            <div className="min-w-0 space-y-1">
              <p className="truncate font-semibold">
                <span className="mr-1 text-indigo-300">{player.seat}.</span>
                {player.display_name}
                {player.id === game.mayor_player_id && (
                  <span className="ml-2 text-xs text-amber-400">🎖️ Mayor</span>
                )}
                {out && <span className="ml-2 text-xs text-red-400">OUT</span>}
                {revealedRecluses.includes(player.id) && (
                  <span className="ml-2 text-xs text-amber-400">🕯️ Recluse used</span>
                )}
              </p>
              <div className="flex flex-wrap gap-1">
                {[...cards].sort(byPick).map((c) => {
                  const info = roleInfo(roles, c.role)
                  const cls = c.killed
                    ? 'bg-slate-800 text-slate-500 line-through'
                    : c.is_active
                      ? 'bg-indigo-800'
                      : 'bg-slate-800 text-slate-400'
                  const tag = c.killed ? 'killed' : c.is_active ? 'active' : 'reserve'
                  return (
                    <span key={c.id} className={`rounded px-2 py-1 text-xs ${cls}`}>
                      {info.emoji} {info.name} · {tag}
                    </span>
                  )
                })}
                {cards.length === 0 && <span className="text-sm text-slate-500">—</span>}
              </div>
            </div>
            {!previewing && !isNight && !out && (
              <button
                type="button"
                onClick={() => killActiveCard(player.id, cause)}
                className="shrink-0 rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold hover:bg-red-600"
              >
                Hit
              </button>
            )}
          </li>
        ))}
      </ul>

      <p className="text-xs text-slate-500">
        {previewing
          ? 'Step back through the timeline privately, then Accept to apply it — that’s the moment every phone updates.'
          : 'A hit removes the active card; the reserve flips up. A second hit ends the player. Use Step back to reverse a mistake. Announce who was hit yourself.'}
      </p>
      <button
        type="button"
        onClick={onLeave}
        className="w-full text-sm text-slate-400 hover:text-slate-200"
      >
        Leave
      </button>
    </div>
  )
}
