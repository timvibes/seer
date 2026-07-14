import { useEffect, useState } from 'react'
import { resolveNight, fetchNightEvents } from '../lib/games'
import { gameSettings } from '../lib/settings'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card, NightInputs } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
}

// The GM's night console: enter each active role's action; the app computes the
// Seer read / who's attacked / who dies (shown here for the GM to relay), then
// resolves + reveals at day-start. Nothing here reaches a player's phone.
export function NightPanel({ game, players, cards, roles }: Props) {
  const [nights, setNights] = useState<NightInputs[]>([])
  const [guardian, setGuardian] = useState('')
  const [wolf, setWolf] = useState('')
  const [seer, setSeer] = useState('')
  const [charm, setCharm] = useState('')
  const [save, setSave] = useState(false)
  const [witchKill, setWitchKill] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchNightEvents(game.id).then(setNights).catch(() => {})
  }, [game.id])

  const isWolf = (role?: string) => !!role && roles[role]?.team === 'werewolf'
  const cardsOf = (pid: string) => cards.filter((c) => c.player_id === pid)
  const activeRoleOf = (pid: string) =>
    cards.find((c) => c.player_id === pid && c.is_active && !c.killed)?.role
  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? '—'

  const guardianActive = living.some((p) => activeRoleOf(p.id) === 'guardian_angel')
  const wolvesActive = living.some((p) => isWolf(activeRoleOf(p.id)))
  const seerActive = living.some((p) => activeRoleOf(p.id) === 'seer')
  const witchActive = living.some((p) => activeRoleOf(p.id) === 'witch')
  const charmActive = living.some((p) => activeRoleOf(p.id) === 'charming_wolf')

  const saveUsed = nights.some((n) => n.witch_save)
  const killUsed = nights.some((n) => !!n.witch_kill_target)
  const lastGuard = nights.length ? nights[nights.length - 1].guardian_target : null

  // The Seer reads the active card as it stands going into the night; a player
  // holding two live Werewolf cards reads good (the double-wolf trap).
  const seerRead = (() => {
    if (!seer) return null
    const pc = cardsOf(seer)
    const active = pc.find((c) => c.is_active && !c.killed)
    if (!active) return null
    const alive = pc.filter((c) => !c.killed)
    if (alive.length === 2 && alive.every((c) => isWolf(c.role))) return 'good'
    return isWolf(active.role) ? 'evil' : 'good'
  })()

  const s = gameSettings(game)
  const firstNightQuiet = s.no_first_night_kill && game.phase_number === 1
  const victimProtected = !!wolf && guardian === wolf
  // The Witch isn't told about a victim the Guardian already saved (unless the
  // game opts in) — so it reads as a quiet night to her.
  const hideAttack = victimProtected && !s.witch_told_when_protected
  const canSave = witchActive && !saveUsed && !!wolf && !hideAttack
  // The Witch may use only one potion per night — a save or a kill, not both.
  const saving = canSave && save && !witchKill
  const packDies = !!wolf && !victimProtected && !saving && !firstNightQuiet
  const deaths = [packDies && name(wolf), witchKill && name(witchKill)].filter(Boolean)

  async function resolve() {
    setBusy(true)
    setError(null)
    try {
      await resolveNight(game.id, {
        guardian_target: guardian || null,
        wolf_victim: firstNightQuiet ? null : wolf || null,
        seer_target: seer || null,
        witch_save: saving,
        witch_kill_target: witchKill || null,
        charm_target: charm || null,
      })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const options = (excludeId?: string | null) =>
    living.map((p) => (
      <option key={p.id} value={p.id} disabled={!!excludeId && p.id === excludeId}>
        {p.display_name}
        {excludeId && p.id === excludeId ? ' (protected last night)' : ''}
      </option>
    ))

  const selectCls = 'mt-1 w-full rounded-lg bg-slate-800 px-3 py-2 text-slate-100'

  return (
    <div className="space-y-3 rounded-lg border border-indigo-800 bg-indigo-950/30 p-3 text-left">
      <p className="text-sm font-semibold text-indigo-200">
        Night {game.phase_number} — enter actions, then reveal
      </p>

      {guardianActive && (
        <label className="block text-sm text-slate-400">
          Guardian protects
          <select value={guardian} onChange={(e) => setGuardian(e.target.value)} className={selectCls}>
            <option value="">— no one —</option>
            {options(lastGuard)}
          </select>
        </label>
      )}

      {wolvesActive && (
        <label className="block text-sm text-slate-400">
          Wolves attack
          <select
            value={firstNightQuiet ? '' : wolf}
            disabled={firstNightQuiet}
            onChange={(e) => setWolf(e.target.value)}
            className={`${selectCls} disabled:opacity-50`}
          >
            <option value="">— no kill —</option>
            {options()}
          </select>
          {firstNightQuiet && (
            <span className="mt-1 block text-xs text-slate-500">
              Quiet first night — no pack kill this night.
            </span>
          )}
        </label>
      )}

      {charmActive && (
        <label className="block text-sm text-slate-400">
          Charming Wolf charms
          <select value={charm} onChange={(e) => setCharm(e.target.value)} className={selectCls}>
            <option value="">— no one —</option>
            {options()}
          </select>
        </label>
      )}

      {seerActive && (
        <label className="block text-sm text-slate-400">
          Seer inspects
          <select value={seer} onChange={(e) => setSeer(e.target.value)} className={selectCls}>
            <option value="">— no one —</option>
            {options()}
          </select>
          {seerRead && (
            <span className="mt-1 block text-slate-300">
              → reads{' '}
              <b className={seerRead === 'evil' ? 'text-red-400' : 'text-emerald-400'}>
                {seerRead === 'evil' ? 'EVIL' : 'GOOD'}
              </b>{' '}
              (signal this to the Seer)
            </span>
          )}
        </label>
      )}

      {witchActive && (
        <div className="space-y-2 rounded-lg border border-slate-700 p-2">
          <p className="text-sm text-slate-400">Witch</p>
          <p className="text-xs text-slate-400">
            {!wolf || hideAttack
              ? 'Tell the Witch: no one was attacked.'
              : `Attacked: ${name(wolf)} (tell the Witch).`}
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={saving}
              disabled={!canSave || !!witchKill}
              onChange={(e) => setSave(e.target.checked)}
            />
            <span className={!canSave || witchKill ? 'text-slate-500' : ''}>
              Save the attacked player{saveUsed ? ' (potion already used)' : ''}
            </span>
          </label>
          <label className="block text-sm text-slate-400">
            Kill potion{killUsed ? ' (already used)' : ''}
            <select
              value={witchKill}
              disabled={killUsed || saving}
              onChange={(e) => setWitchKill(e.target.value)}
              className={`${selectCls} disabled:opacity-50`}
            >
              <option value="">— don't use —</option>
              {options()}
            </select>
          </label>
        </div>
      )}

      <p className="text-xs text-slate-400">
        Resulting deaths: {deaths.length ? deaths.join(', ') : 'none'}
      </p>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <button
        type="button"
        onClick={resolve}
        disabled={busy}
        className="w-full rounded-lg bg-emerald-700 px-4 py-3 font-semibold hover:bg-emerald-600 disabled:opacity-50"
      >
        {busy ? 'Resolving…' : `Resolve night → reveal (Day ${game.phase_number})`}
      </button>
    </div>
  )
}
