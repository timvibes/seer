import { useEffect, useState } from 'react'
import {
  DndContext,
  closestCenter,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { dealGame, fetchPlayers, setSeatOrder, subscribeToPlayers } from '../lib/games'
import { DEFAULT_SETTINGS } from '../lib/settings'
import { QuitButton } from './QuitButton'
import type { RoleMap } from '../lib/roles'
import type { Game, GameSettings, Player } from '../types'

// A draggable player row (host only) — drag to match the seating at the table.
function SeatRow({ player, index }: { player: Player; index: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: player.id,
  })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={`flex touch-none items-center gap-2 rounded bg-slate-800 px-3 py-3 ${
        isDragging ? 'z-10 opacity-80 ring-2 ring-indigo-500' : ''
      }`}
    >
      <span className="w-5 shrink-0 text-sm font-semibold text-indigo-300">{index + 1}</span>
      <span className="min-w-0 flex-1 truncate">{player.display_name}</span>
      <span className="shrink-0 select-none text-slate-500">⠿</span>
    </li>
  )
}

type Props = {
  game: Game
  isHost: boolean
  roles: RoleMap
  onLeave: () => void
  onQuit: () => void
}

export function Lobby({ game, isHost, roles, onLeave, onQuit }: Props) {
  const [players, setPlayers] = useState<Player[]>([])
  const [specials, setSpecials] = useState<Record<string, boolean>>({})
  const [plainWolves, setPlainWolves] = useState(1)
  const [bbw, setBbw] = useState(false)
  const [charming, setCharming] = useState(false)
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS)
  const [dealing, setDealing] = useState(false)
  const [dealError, setDealError] = useState<string | null>(null)

  const setSetting = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) =>
    setSettings((s) => ({ ...s, [key]: value }))

  // The six powered Village roles the GM can toggle in.
  const specialRoles = Object.values(roles)
    .filter((r) => r.team === 'village' && r.is_special)
    .sort((a, b) => a.name.localeCompare(b.name))

  // The chosen non-villager cards; villagers auto-fill the rest.
  const chosen: string[] = [
    ...specialRoles.filter((r) => specials[r.key]).map((r) => r.key),
    ...Array(Math.max(0, plainWolves)).fill('werewolf'),
    ...(bbw ? ['big_bad_wolf'] : []),
    ...(charming ? ['charming_wolf'] : []),
  ]
  const capacity = 2 * players.length - 2 // max non-villager cards (≥1 double villager)
  const villagers = 2 * players.length - chosen.length
  const overfilled = chosen.length > capacity

  // Drag on a phone shouldn't fight scrolling: touch needs a short press-hold,
  // while a mouse drags immediately.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
  )

  // Reorder the table and persist seats 1..N.
  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const from = players.findIndex((p) => p.id === active.id)
    const to = players.findIndex((p) => p.id === over.id)
    if (from < 0 || to < 0) return
    const next = arrayMove(players, from, to)
    setPlayers(next)
    setSeatOrder(
      game.id,
      next.map((p) => p.id),
    ).catch(() => {})
  }

  async function handleDeal() {
    setDealing(true)
    setDealError(null)
    try {
      await dealGame(game.id, chosen, settings)
      // On success the game status flips to 'dealing'; App swaps the screen.
    } catch (e) {
      setDealError((e as Error).message)
      setDealing(false)
    }
  }

  useEffect(() => {
    let active = true
    const load = () => {
      fetchPlayers(game.id).then((p) => {
        if (active) setPlayers(p)
      })
    }
    load()
    const unsubscribe = subscribeToPlayers(game.id, load)
    return () => {
      active = false
      unsubscribe()
    }
  }, [game.id])

  return (
    <div className="w-full max-w-sm space-y-6">
      {isHost && (
        <div className="rounded-lg border border-slate-700 p-4">
          <p className="text-sm text-slate-400">Room code — share this to let players join</p>
          <p className="mt-1 text-4xl font-bold tracking-[0.3em]">{game.code}</p>
        </div>
      )}

      <div className="text-left">
        <p className="mb-2 text-sm text-slate-400">
          Players ({players.length})
          {isHost && players.length > 1 && ' — order them to match the table'}
        </p>
        {isHost && players.length > 1 ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={players.map((p) => p.id)} strategy={verticalListSortingStrategy}>
              <ul className="space-y-1">
                {players.map((p, i) => (
                  <SeatRow key={p.id} player={p} index={i} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        ) : (
          <ul className="space-y-1">
            {players.map((p, i) => (
              <li key={p.id} className="flex items-center gap-2 rounded bg-slate-800 px-3 py-2">
                <span className="w-5 shrink-0 text-sm font-semibold text-indigo-300">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{p.display_name}</span>
              </li>
            ))}
            {players.length === 0 && (
              <li className="px-3 py-2 text-slate-500">Waiting for players…</li>
            )}
          </ul>
        )}
        {isHost && players.length > 1 && (
          <p className="mt-1 text-xs text-slate-500">
            Drag to match the seating at your table. These numbers are what players signal when
            voting, and the order the speaking round walks around the circle.
          </p>
        )}
      </div>

      {isHost ? (
        <div className="space-y-4 rounded-lg border border-slate-700 p-4 text-left">
          <div>
            <p className="mb-2 text-sm text-slate-400">Special roles (one card each)</p>
            <div className="grid grid-cols-2 gap-2">
              {specialRoles.map((r) => (
                <label
                  key={r.key}
                  className="flex items-center gap-2 rounded bg-slate-800 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={!!specials[r.key]}
                    onChange={(e) =>
                      setSpecials((s) => ({ ...s, [r.key]: e.target.checked }))
                    }
                  />
                  <span>
                    {r.emoji} {r.name}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm text-slate-400">Wolves</p>
            <label className="block text-sm">
              <span className="text-slate-400">Plain werewolves</span>
              <input
                type="number"
                min={0}
                value={plainWolves}
                onChange={(e) => setPlainWolves(Math.max(0, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg bg-slate-800 px-3 py-2"
              />
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 rounded bg-slate-800 px-3 py-2 text-sm">
                <input type="checkbox" checked={bbw} onChange={(e) => setBbw(e.target.checked)} />
                <span>{roles.big_bad_wolf?.emoji} Big Bad Wolf</span>
              </label>
              <label className="flex items-center gap-2 rounded bg-slate-800 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={charming}
                  onChange={(e) => setCharming(e.target.checked)}
                />
                <span>{roles.charming_wolf?.emoji} Charming Wolf</span>
              </label>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-700 pt-3">
            <p className="text-sm text-slate-400">Game settings</p>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.forbid_ga_wolf}
                onChange={(e) => setSetting('forbid_ga_wolf', e.target.checked)}
              />
              <span>Forbid Guardian Angel + Wolf on one player</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.forbid_seer_wolf}
                onChange={(e) => setSetting('forbid_seer_wolf', e.target.checked)}
              />
              <span>Forbid Seer + Wolf on one player</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.no_first_night_kill}
                onChange={(e) => setSetting('no_first_night_kill', e.target.checked)}
              />
              <span>Quiet first night (no pack kill on night 1)</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.witch_told_when_protected}
                onChange={(e) => setSetting('witch_told_when_protected', e.target.checked)}
              />
              <span>Tell the Witch even when the wolves' victim was protected by the Guardian Angel</span>
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>Wolves win when special roles remaining ≤</span>
              <input
                type="number"
                min={0}
                value={settings.specials_remaining_to_win}
                onChange={(e) =>
                  setSetting('specials_remaining_to_win', Math.max(0, Number(e.target.value)))
                }
                className="w-16 rounded-lg bg-slate-800 px-2 py-1"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>Day discussion</span>
              <select
                value={settings.discussion_mode}
                onChange={(e) =>
                  setSetting('discussion_mode', e.target.value as GameSettings['discussion_mode'])
                }
                className="rounded-lg bg-slate-800 px-2 py-1"
              >
                <option value="round_robin">Mayor-managed round-robin</option>
                <option value="free">Free speech</option>
              </select>
            </label>
            {settings.discussion_mode === 'round_robin' && (
              <>
                <label className="flex items-center justify-between gap-2 text-sm">
                  <span>Speaking time per player (s)</span>
                  <input
                    type="number"
                    min={5}
                    value={settings.speaking_seconds}
                    onChange={(e) =>
                      setSetting('speaking_seconds', Math.max(5, Number(e.target.value)))
                    }
                    className="w-20 rounded-lg bg-slate-800 px-2 py-1"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-sm">
                  <span>Overall round time (s)</span>
                  <input
                    type="number"
                    min={30}
                    value={settings.round_seconds}
                    onChange={(e) =>
                      setSetting('round_seconds', Math.max(30, Number(e.target.value)))
                    }
                    className="w-20 rounded-lg bg-slate-800 px-2 py-1"
                  />
                </label>
              </>
            )}
            <label className="flex items-center justify-between gap-2 text-sm">
              <span>Village wins after quiet nights =</span>
              <input
                type="number"
                min={1}
                value={settings.quiet_nights_to_win}
                onChange={(e) =>
                  setSetting('quiet_nights_to_win', Math.max(1, Number(e.target.value)))
                }
                className="w-16 rounded-lg bg-slate-800 px-2 py-1"
              />
            </label>
          </div>

          <p className={`text-xs ${overfilled ? 'text-red-400' : 'text-slate-500'}`}>
            {chosen.length} role card{chosen.length === 1 ? '' : 's'} + {Math.max(0, villagers)}{' '}
            villager{villagers === 1 ? '' : 's'} = {2 * players.length} cards for {players.length}{' '}
            player{players.length === 1 ? '' : 's'}
            {overfilled && ` — too many; remove ${chosen.length - capacity}`}
          </p>

          <button
            type="button"
            onClick={handleDeal}
            disabled={dealing || players.length < 2 || overfilled}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500 disabled:opacity-50"
          >
            {dealing ? 'Dealing…' : 'Deal cards & start'}
          </button>
          {players.length < 2 && (
            <p className="text-xs text-slate-500">Need at least 2 players to deal.</p>
          )}
          {dealError && <p className="text-sm text-red-400">{dealError}</p>}
        </div>
      ) : (
        <p className="text-sm text-slate-500">You're in. Waiting for the GM to deal.</p>
      )}

      <button
        type="button"
        onClick={onLeave}
        className="w-full text-sm text-slate-400 hover:text-slate-200"
      >
        Leave
      </button>
      {!isHost && <QuitButton onQuit={onQuit} />}
    </div>
  )
}
