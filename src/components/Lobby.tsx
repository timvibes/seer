import { useEffect, useState } from 'react'
import { dealGame, fetchPlayers, subscribeToPlayers } from '../lib/games'
import { DEFAULT_SETTINGS } from '../lib/settings'
import { QuitButton } from './QuitButton'
import type { RoleMap } from '../lib/roles'
import type { Game, GameSettings, Player } from '../types'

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
        </p>
        <ul className="space-y-1">
          {players.map((p) => (
            <li key={p.id} className="rounded bg-slate-800 px-3 py-2">
              {p.display_name}
            </li>
          ))}
          {players.length === 0 && (
            <li className="px-3 py-2 text-slate-500">Waiting for players…</li>
          )}
        </ul>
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
