import type { GameSettings } from '../types'
import { fmtTime } from '../kit/Timer'
import type { Deck } from './setupState'

// House rules (DESIGN.md §0, the setup): folded under "Use the usual rules". The
// collapsed view lists the few rules most groups talk about; "Change the rules"
// opens every setting the old lobby had, grouped. A card's own rules appear only
// while that card is in the deck (Tim, 2026-11-01).

type Rule = {
  key: keyof GameSettings
  label: string
  show?: (deck: Deck, s: GameSettings) => boolean
  usual?: boolean // listed in the collapsed view
} & (
  | { kind: 'toggle' }
  | { kind: 'choice'; options: { value: string; text: string }[] }
  | { kind: 'number'; min: number; step: number; time?: boolean }
)

const has = (k: string) => (d: Deck) => (d[k] ?? 0) > 0

const GROUPS: { title: string; rules: Rule[] }[] = [
  {
    title: 'The day',
    rules: [
      {
        key: 'discussion_mode',
        label: 'Day discussion',
        kind: 'choice',
        usual: true,
        options: [
          { value: 'round_robin', text: 'The Mayor’s round' },
          { value: 'free', text: 'Free speech' },
        ],
      },
      {
        key: 'speaking_seconds',
        label: 'Time for each speaker',
        kind: 'number',
        min: 15,
        step: 15,
        time: true,
        usual: true,
        show: (_d, s) => s.discussion_mode === 'round_robin',
      },
      { key: 'round_seconds', label: 'Time for the whole round', kind: 'number', min: 60, step: 30, time: true },
    ],
  },
  {
    title: 'The night',
    rules: [
      { key: 'double_villagers_know', label: 'Double Villagers meet on night 1', kind: 'toggle', usual: true },
      { key: 'no_first_night_kill', label: 'Quiet first night: no attack on night 1', kind: 'toggle' },
      {
        key: 'gargoyle_joins_pack',
        label: 'The Gargoyle joins the pack',
        kind: 'choice',
        usual: true,
        show: has('gargoyle'),
        options: [
          { value: 'no_active_wolves', text: 'Once no other wolf card is active' },
          { value: 'all_wolf_cards_dead', text: 'Once every other wolf card is dead' },
        ],
      },
      {
        key: 'witch_told_when_protected',
        label: 'Tell the Witch who was attacked even when the Guardian Angel saved them',
        kind: 'toggle',
        show: (d) => has('witch')(d) && has('guardian_angel')(d),
      },
    ],
  },
  {
    title: 'The deal',
    rules: [
      { key: 'forbid_seer_wolf', label: 'Never deal the Seer with a wolf card', kind: 'toggle', show: has('seer') },
      { key: 'forbid_ga_wolf', label: 'Never deal the Guardian Angel with a wolf card', kind: 'toggle', show: has('guardian_angel') },
      { key: 'forbid_dh_wolf', label: 'Never deal the Demon Hunter with a wolf card', kind: 'toggle', show: has('demon_hunter') },
    ],
  },
  {
    title: 'Winning',
    rules: [
      { key: 'double_villager_win', label: 'Wolves win when every Double Villager is out', kind: 'toggle', usual: true },
      { key: 'specials_remaining_to_win', label: 'Wolves win when this many special roles are left', kind: 'number', min: 0, step: 1 },
      { key: 'quiet_nights_to_win', label: 'The village wins after this many quiet nights', kind: 'number', min: 1, step: 1 },
    ],
  },
]

function valueText(r: Rule, s: GameSettings): string {
  const v = s[r.key]
  if (r.kind === 'toggle') return v ? 'Yes' : 'No'
  if (r.kind === 'choice') return r.options.find((o) => o.value === v)?.text ?? String(v)
  return r.time ? fmtTime(v as number) : String(v)
}

export function HouseRules({
  deck,
  settings,
  open,
  onChange,
  everything,
}: {
  deck: Deck
  settings: GameSettings
  open: boolean
  onChange?: (s: GameSettings) => void
  everything?: boolean // read-only, every rule that applies, grouped (a player's view)
}) {
  const visible = (r: Rule) => !r.show || r.show(deck, settings)
  const set = <K extends keyof GameSettings>(k: K, v: GameSettings[K]) => onChange?.({ ...settings, [k]: v })
  const row = (r: Rule) => (
    <li key={r.key} className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line py-2">
      <span className="text-base text-soft">{r.label}</span>
      {!open ? (
        <b className="text-right text-base">{valueText(r, settings)}</b>
      ) : r.kind === 'number' ? (
        <span className="flex flex-none items-center gap-1.5">
          <button
            type="button"
            aria-label={`${r.label}: less`}
            data-testid={`rule-${r.key}-minus`}
            disabled={(settings[r.key] as number) <= r.min}
            onClick={() => set(r.key, ((settings[r.key] as number) - r.step) as never)}
            className="size-11 rounded-full border border-soft bg-raised text-xl font-bold disabled:opacity-30"
          >
            −
          </button>
          <b className="min-w-12 text-center tabular-nums">{valueText(r, settings)}</b>
          <button
            type="button"
            aria-label={`${r.label}: more`}
            data-testid={`rule-${r.key}-plus`}
            onClick={() => set(r.key, ((settings[r.key] as number) + r.step) as never)}
            className="size-11 rounded-full border border-soft bg-raised text-xl font-bold"
          >
            +
          </button>
        </span>
      ) : (
        <button
          type="button"
          data-testid={`rule-${r.key}`}
          onClick={() => {
            if (r.kind === 'toggle') set(r.key, !settings[r.key] as never)
            else {
              const i = r.options.findIndex((o) => o.value === settings[r.key])
              set(r.key, r.options[(i + 1) % r.options.length].value as never)
            }
          }}
          className="max-w-[55%] flex-none rounded-full border border-soft bg-raised px-3 py-1.5 text-right text-[15px] font-bold min-h-11"
        >
          {valueText(r, settings)}
        </button>
      )}
    </li>
  )

  if (!open && !everything) {
    const usual = GROUPS.flatMap((g) => g.rules).filter((r) => r.usual && visible(r))
    return <ul className="m-0 flex list-none flex-col border-t border-line p-0">{usual.map(row)}</ul>
  }
  return (
    <>
      {GROUPS.map((g) => {
        const rules = g.rules.filter(visible)
        if (!rules.length) return null
        return (
          <section key={g.title} className="flex flex-col gap-1">
            <h2 className="m-0 text-sm font-bold uppercase tracking-wider text-muted">{g.title}</h2>
            <ul className="m-0 flex list-none flex-col border-t border-line p-0">{rules.map(row)}</ul>
          </section>
        )
      })}
    </>
  )
}
