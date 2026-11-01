import { gameSettings } from '../lib/settings'
import type { Game } from '../types'

// Read-only reference of this game's pre-game settings, for the GM during play.
export function SettingsView({ game }: { game: Game }) {
  const s = gameSettings(game)
  const rows: [string, string][] = [
    ['Forbid Guardian + Wolf', s.forbid_ga_wolf ? 'yes' : 'no'],
    ['Forbid Seer + Wolf', s.forbid_seer_wolf ? 'yes' : 'no'],
    ['Forbid Demon Hunter + Wolf', s.forbid_dh_wolf ? 'yes' : 'no'],
    [
      'Gargoyle joins the kill',
      s.gargoyle_joins_pack === 'all_wolf_cards_dead'
        ? 'when every other wolf card is dead'
        : 'when no other wolf is active',
    ],
    ['Quiet first night', s.no_first_night_kill ? 'yes' : 'no'],
    ['Double Villagers meet (night 1)', s.double_villagers_know ? 'yes' : 'no'],
    ['Tell Witch even if Guardian protected victim', s.witch_told_when_protected ? 'yes' : 'no'],
    ['Wolves win: specials remaining ≤', String(s.specials_remaining_to_win)],
    ['Village win: quiet nights =', String(s.quiet_nights_to_win)],
    ['Wolves win: all Double Villagers out', s.double_villager_win ? 'yes' : 'no'],
    ['Day discussion', s.discussion_mode === 'free' ? 'free speech' : 'round-robin'],
    ...(s.discussion_mode === 'round_robin'
      ? ([
          ['Speaking time per player', `${s.speaking_seconds}s`],
          ['Overall round time', `${s.round_seconds}s`],
        ] as [string, string][])
      : []),
  ]
  return (
    <div className="rounded-lg border border-line bg-surface p-2 text-left">
      <p className="px-1 text-label uppercase tracking-wide text-muted">Game settings</p>
      <ul className="mt-1 space-y-1 text-label">
        {rows.map(([k, v]) => (
          <li key={k} className="flex justify-between gap-3 px-1">
            <span className="text-muted">{k}</span>
            <span className="text-ink">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
