import { useEffect, useState, type ReactNode } from 'react'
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
import { QRCodeSVG } from 'qrcode.react'
import { dealGame, fetchPlayers, setSeatOrder, subscribeToPlayers } from '../lib/games'
import {
  presetFor,
  presetSettings,
  scenariosFor,
  PRESET_SIZES,
  DEFAULT_SIZE,
  type ScenarioKey,
} from '../lib/presets'
import { QuitButton } from './QuitButton'
import type { RoleMap } from '../lib/roles'
import type { Game, GameSettings, Player } from '../types'

// A collapsible setup category: a header with a one-line summary of its current
// state, opening to its controls. All start closed so the screen reads as a short
// list of sections, not a wall of settings (Tim, 2026-07-30).
function Section({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string
  summary: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <div className="rounded-lg border border-line bg-surface">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
      >
        <span className="text-muted">{open ? '▾' : '▸'}</span>
        <span className="flex-1 text-title text-ink">{title}</span>
        {!open && <span className="shrink-0 truncate text-label text-muted">{summary}</span>}
      </button>
      {open && <div className="space-y-2 border-t border-line px-3 py-3">{children}</div>}
    </div>
  )
}

// A thumb-friendly number control: −/+ instead of a keyboard field (Tim,
// 2026-07-30). Step is per-field (counts by 1, timers by 15/30s); the value never
// leaves [min, max].
function Stepper({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  suffix = '',
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  suffix?: string
}) {
  const btn =
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-headline text-ink hover:border-ink disabled:opacity-40'
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Decrease"
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        className={btn}
      >
        −
      </button>
      <span className="w-16 text-center text-title tabular-nums text-ink">
        {value}
        {suffix}
      </span>
      <button
        type="button"
        aria-label="Increase"
        onClick={() => onChange(max != null ? Math.min(max, value + step) : value + step)}
        disabled={max != null && value >= max}
        className={btn}
      >
        +
      </button>
    </div>
  )
}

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
      className={`flex touch-none items-center gap-2 rounded-lg border px-3 py-3 ${
        isDragging ? 'z-10 border-ink bg-surface opacity-80' : 'border-line bg-surface'
      }`}
    >
      <span className="w-5 shrink-0 text-numeric tabular-nums text-muted">{index + 1}</span>
      <span className="min-w-0 flex-1 truncate text-ink">{player.display_name}</span>
      <span className="shrink-0 select-none text-muted">⠿</span>
    </li>
  )
}

type Props = {
  game: Game
  isHost: boolean
  roles: RoleMap
  // The size the GM picked at creation — seeds the deck + win thresholds once.
  initialSize?: number
  // The scenario picked at creation (DECISIONS D23) — seeds the deck alongside size.
  initialScenario?: ScenarioKey
  onLeave: () => void
  onQuit: () => void
}

export function Lobby({ game, isHost, roles, initialSize, initialScenario, onLeave, onQuit }: Props) {
  const [players, setPlayers] = useState<Player[]>([])
  // Seeded from the chosen size's preset; every field stays overridable, and the
  // size selector re-applies a preset on demand (never automatically).
  const seed = presetFor(initialSize ?? DEFAULT_SIZE, initialScenario)
  const [size, setSize] = useState(initialSize ?? DEFAULT_SIZE)
  const [scenario, setScenario] = useState<ScenarioKey>(initialScenario ?? 'standard')
  const [specials, setSpecials] = useState<Record<string, boolean>>(
    Object.fromEntries(seed.specials.map((k) => [k, true])),
  )
  const [plainWolves, setPlainWolves] = useState(seed.plainWolves)
  const [bbw, setBbw] = useState(seed.bbw)
  const [charming, setCharming] = useState(seed.charming)
  const [apostle, setApostle] = useState(seed.apostle)
  const [gargoyle, setGargoyle] = useState(seed.gargoyle)
  const [settings, setSettings] = useState<GameSettings>(presetSettings(seed))
  const [dealing, setDealing] = useState(false)
  const [dealError, setDealError] = useState<string | null>(null)
  const [openSection, setOpenSection] = useState<string | null>(null)

  const toggle = (id: string) => setOpenSection((cur) => (cur === id ? null : id))
  const setSetting = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) =>
    setSettings((s) => ({ ...s, [key]: value }))

  // Load a size + scenario's suggested deck + win thresholds, overwriting the deck
  // fields and the two size-varying settings (other rule overrides are kept). A
  // scenario that doesn't fit the size falls back to Standard.
  function applyPreset(n: number, sc: ScenarioKey = scenario) {
    const fits = scenariosFor(n).some((x) => x.key === sc)
    const p = presetFor(n, fits ? sc : 'standard')
    setSize(n)
    setScenario(fits ? sc : 'standard')
    setSpecials(Object.fromEntries(p.specials.map((k) => [k, true])))
    setPlainWolves(p.plainWolves)
    setBbw(p.bbw)
    setCharming(p.charming)
    setApostle(p.apostle)
    setGargoyle(p.gargoyle)
    setSettings((s) => ({
      ...s,
      specials_remaining_to_win: p.specialsRemainingToWin,
      quiet_nights_to_win: 3,
    }))
  }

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
    ...(apostle ? ['blood_moon_apostle'] : []),
    ...(gargoyle ? ['gargoyle'] : []),
  ]
  const specialsCount = specialRoles.filter((r) => specials[r.key]).length
  const wolvesTotal =
    plainWolves + (bbw ? 1 : 0) + (charming ? 1 : 0) + (apostle ? 1 : 0) + (gargoyle ? 1 : 0)
  // How many role-specific rules apply to the current deck ("Role rules").
  const roleRules = [
    specials.guardian_angel,
    specials.seer,
    specials.demon_hunter,
    specials.witch && specials.guardian_angel,
    gargoyle,
  ].filter(Boolean).length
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

  // --- Player view: a simple waiting screen (centred shell) ---
  if (!isHost) {
    return (
      <div className="w-full max-w-sm space-y-4">
        <p data-testid="lobby-waiting" className="text-title text-ink">
          You're in. Waiting for the GM to deal.
        </p>
        <ul className="space-y-1.5 text-left">
          {players.map((p, i) => (
            <li
              key={p.id}
              className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5"
            >
              <span className="w-5 shrink-0 text-numeric tabular-nums text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-ink">{p.display_name}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onLeave} className="w-full text-label text-muted hover:text-ink">
          Leave
        </button>
        <QuitButton onQuit={onQuit} />
      </div>
    )
  }

  // A join link players can scan — their phone camera opens it and drops them
  // straight onto the "type your name → Join" screen (the code rides in the URL).
  const joinUrl = `${window.location.origin}/?code=${game.code}`

  // Summaries shown on each collapsed category header.
  const timersSummary =
    settings.discussion_mode === 'free'
      ? 'free speech'
      : `round-robin · ${settings.speaking_seconds}s / ${settings.round_seconds}s`

  // --- Host view: the setup spine (top code / scrolling categories / thumb) ---
  return (
    <div className="flex min-h-0 w-full max-w-md flex-1 flex-col text-left">
      {/* TOP — the room code to share (type it or scan it), and who's arrived. */}
      <header className="flex items-start justify-between gap-3 py-3">
        <div>
          <p className="text-label uppercase tracking-wide text-muted">Room code</p>
          <p data-testid="room-code" className="text-headline font-semibold tracking-[0.25em] text-ink">
            {game.code}
          </p>
          <p data-testid="joined-count" className="mt-1 text-label text-muted">
            {players.length} joined
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <button type="button" onClick={onLeave} className="text-label text-muted hover:text-ink">
            Leave
          </button>
          <div className="rounded-lg bg-white p-1.5">
            <QRCodeSVG value={joinUrl} size={100} />
          </div>
          <p className="text-label text-muted">Scan to join</p>
        </div>
      </header>

      {/* MIDDLE — size up top, then the categories, all collapsed by default. */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pb-4">
        <div className="rounded-lg border border-line bg-surface p-3">
          <p className="mb-2 text-label text-muted">Table size — loads a suggested deck &amp; rules</p>
          <div className="grid grid-cols-5 gap-2">
            {PRESET_SIZES.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={size === n}
                onClick={() => applyPreset(n)}
                className={`rounded-lg border py-2 text-title ${
                  size === n ? 'border-ink text-ink' : 'border-line text-muted hover:border-ink'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="mb-2 mt-3 text-label text-muted">Scenario</p>
          <div className="flex flex-wrap gap-2">
            {scenariosFor(size).map((sc) => (
              <button
                key={sc.key}
                type="button"
                aria-pressed={scenario === sc.key}
                onClick={() => applyPreset(size, sc.key)}
                className={`rounded-lg border px-3 py-2 text-title ${
                  scenario === sc.key ? 'border-ink text-ink' : 'border-line text-muted hover:border-ink'
                }`}
              >
                {sc.name}
              </button>
            ))}
          </div>
        </div>

        <Section
          title="Players &amp; seating"
          summary={`${players.length} joined`}
          open={openSection === 'players'}
          onToggle={() => toggle('players')}
        >
          {players.length > 1 ? (
            <>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext
                  items={players.map((p) => p.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <ul className="space-y-1.5">
                    {players.map((p, i) => (
                      <SeatRow key={p.id} player={p} index={i} />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
              <p className="text-label text-muted">
                Drag to match your table — these seat numbers are what players signal when voting, and
                the order the speaking round walks the circle.
              </p>
            </>
          ) : (
            <p className="text-label text-muted">Waiting for players to join…</p>
          )}
        </Section>

        <Section
          title="Special roles"
          summary={`${specialsCount} of ${specialRoles.length}`}
          open={openSection === 'specials'}
          onToggle={() => toggle('specials')}
        >
          <div className="grid grid-cols-2 gap-2">
            {specialRoles.map((r) => (
              <label
                key={r.key}
                className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-label text-ink"
              >
                <input
                  type="checkbox"
                  checked={!!specials[r.key]}
                  onChange={(e) => setSpecials((s) => ({ ...s, [r.key]: e.target.checked }))}
                />
                <span>
                  {r.emoji} {r.name}
                </span>
              </label>
            ))}
          </div>
        </Section>

        <Section
          title="Wolves"
          summary={`${wolvesTotal} total`}
          open={openSection === 'wolves'}
          onToggle={() => toggle('wolves')}
        >
          <div className="flex items-center justify-between gap-2 text-label text-ink">
            <span>Plain werewolves</span>
            <Stepper value={plainWolves} onChange={setPlainWolves} min={0} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-label text-ink">
              <input type="checkbox" checked={bbw} onChange={(e) => setBbw(e.target.checked)} />
              <span>{roles.big_bad_wolf?.emoji} Big Bad Wolf</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-label text-ink">
              <input
                type="checkbox"
                checked={charming}
                onChange={(e) => setCharming(e.target.checked)}
              />
              <span>{roles.charming_wolf?.emoji} Charming Wolf</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-label text-ink">
              <input type="checkbox" checked={apostle} onChange={(e) => setApostle(e.target.checked)} />
              <span>{roles.blood_moon_apostle?.emoji} Blood Moon Apostle</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-label text-ink">
              <input type="checkbox" checked={gargoyle} onChange={(e) => setGargoyle(e.target.checked)} />
              <span>{roles.gargoyle?.emoji} Gargoyle</span>
            </label>
          </div>
        </Section>

        {/* Rules that belong to a role show only while that role is in the deck, so
            ticking a role brings its rules here (Tim, 2026-11-01). */}
        <Section
          title="Role rules"
          summary={roleRules ? `${roleRules} for this deck` : 'none for this deck'}
          open={openSection === 'roles'}
          onToggle={() => toggle('roles')}
        >
          {roleRules === 0 && (
            <p className="text-label text-muted">None of the roles in this deck has extra rules.</p>
          )}
          {specials.guardian_angel && (
            <label className="flex items-center gap-2 text-label text-ink">
              <input
                type="checkbox"
                checked={settings.forbid_ga_wolf}
                onChange={(e) => setSetting('forbid_ga_wolf', e.target.checked)}
              />
              <span>Forbid Guardian Angel + Wolf on one player</span>
            </label>
          )}
          {specials.seer && (
            <label className="flex items-center gap-2 text-label text-ink">
              <input
                type="checkbox"
                checked={settings.forbid_seer_wolf}
                onChange={(e) => setSetting('forbid_seer_wolf', e.target.checked)}
              />
              <span>Forbid Seer + Wolf on one player</span>
            </label>
          )}
          {specials.demon_hunter && (
            <label className="flex items-center gap-2 text-label text-ink">
              <input
                type="checkbox"
                checked={settings.forbid_dh_wolf}
                onChange={(e) => setSetting('forbid_dh_wolf', e.target.checked)}
              />
              <span>Forbid Demon Hunter + Wolf on one player</span>
            </label>
          )}
          {specials.witch && specials.guardian_angel && (
            <label className="flex items-center gap-2 text-label text-ink">
              <input
                type="checkbox"
                checked={settings.witch_told_when_protected}
                onChange={(e) => setSetting('witch_told_when_protected', e.target.checked)}
              />
              <span>Tell the Witch even when the wolves' victim was protected by the Guardian Angel</span>
            </label>
          )}
          {gargoyle && (
            <label className="flex items-center justify-between gap-2 text-label text-ink">
              <span>Gargoyle joins the kill</span>
              <select
                data-testid="gargoyle-joins"
                value={settings.gargoyle_joins_pack}
                onChange={(e) =>
                  setSetting('gargoyle_joins_pack', e.target.value as GameSettings['gargoyle_joins_pack'])
                }
                className="rounded-lg border border-line bg-surface px-2 py-1 text-ink"
              >
                <option value="no_active_wolves">when no other wolf is active</option>
                <option value="all_wolf_cards_dead">when every other wolf card is dead</option>
              </select>
            </label>
          )}
        </Section>

        <Section
          title="Winning conditions"
          summary={`wolves ≤ ${settings.specials_remaining_to_win} · ${settings.quiet_nights_to_win} quiet`}
          open={openSection === 'win'}
          onToggle={() => toggle('win')}
        >
          <div className="flex items-center justify-between gap-2 text-label text-ink">
            <span>Wolves win when special roles remaining ≤</span>
            <Stepper
              value={settings.specials_remaining_to_win}
              onChange={(v) => setSetting('specials_remaining_to_win', v)}
              min={0}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-label text-ink">
            <span>Village wins after quiet nights =</span>
            <Stepper
              value={settings.quiet_nights_to_win}
              onChange={(v) => setSetting('quiet_nights_to_win', v)}
              min={1}
            />
          </div>
          <label className="flex items-center gap-2 text-label text-ink">
            <input
              type="checkbox"
              checked={settings.double_villager_win}
              onChange={(e) => setSetting('double_villager_win', e.target.checked)}
            />
            <span>Wolves win when every Double Villager is eliminated</span>
          </label>
        </Section>

        <Section
          title="Discussion &amp; timers"
          summary={timersSummary}
          open={openSection === 'timers'}
          onToggle={() => toggle('timers')}
        >
          <label className="flex items-center justify-between gap-2 text-label text-ink">
            <span>Day discussion</span>
            <select
              value={settings.discussion_mode}
              onChange={(e) =>
                setSetting('discussion_mode', e.target.value as GameSettings['discussion_mode'])
              }
              className="rounded-lg border border-line bg-surface px-2 py-1 text-ink"
            >
              <option value="round_robin">Mayor-managed round-robin</option>
              <option value="free">Free speech</option>
            </select>
          </label>
          {settings.discussion_mode === 'round_robin' && (
            <>
              <div className="flex items-center justify-between gap-2 text-label text-ink">
                <span>Speaking time per player</span>
                <Stepper
                  value={settings.speaking_seconds}
                  onChange={(v) => setSetting('speaking_seconds', v)}
                  min={15}
                  step={15}
                  suffix="s"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-label text-ink">
                <span>Overall round time</span>
                <Stepper
                  value={settings.round_seconds}
                  onChange={(v) => setSetting('round_seconds', v)}
                  min={60}
                  step={30}
                  suffix="s"
                />
              </div>
            </>
          )}
        </Section>

        <Section
          title="Night &amp; deal rules"
          summary={
            [
              settings.no_first_night_kill && 'quiet first night',
              settings.double_villagers_know && 'DV meet',
            ]
              .filter(Boolean)
              .join(' · ') || 'standard'
          }
          open={openSection === 'night'}
          onToggle={() => toggle('night')}
        >
          <label className="flex items-center gap-2 text-label text-ink">
            <input
              type="checkbox"
              checked={settings.no_first_night_kill}
              onChange={(e) => setSetting('no_first_night_kill', e.target.checked)}
            />
            <span>Quiet first night (no pack kill on night 1)</span>
          </label>
          <label className="flex items-center gap-2 text-label text-ink">
            <input
              type="checkbox"
              checked={settings.double_villagers_know}
              onChange={(e) => setSetting('double_villagers_know', e.target.checked)}
            />
            <span>Double Villagers know each other (they meet on night 1)</span>
          </label>
        </Section>
      </div>

      {/* THUMB — the deck tally and the one ember action. */}
      <div className="-mx-6 shrink-0 space-y-2 border-t border-line bg-ground px-6 py-3">
        <p className={`text-label ${overfilled ? 'text-ink' : 'text-muted'}`}>
          {chosen.length} role card{chosen.length === 1 ? '' : 's'} + {Math.max(0, villagers)}{' '}
          villager{villagers === 1 ? '' : 's'} = {2 * players.length} for {players.length} player
          {players.length === 1 ? '' : 's'}
          {overfilled && ` — too many; remove ${chosen.length - capacity}`}
        </p>
        <button
          type="button"
          data-testid="deal"
          onClick={handleDeal}
          disabled={dealing || players.length < 2 || overfilled}
          className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
        >
          {dealing ? 'Dealing…' : players.length < 2 ? 'Need at least 2 players' : 'Deal cards →'}
        </button>
        {dealError && <p className="text-label text-ink">{dealError}</p>}
      </div>
    </div>
  )
}
