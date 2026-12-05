import type { ReactNode } from 'react'
import type { GameSettings } from '../types'
import { fmtTime } from '../kit/Timer'
import { DEFAULT_SETTINGS } from '../lib/settings'
import type { Deck } from './setupState'

// House rules as a guided walk (Tim, 2026-12-05, D37): a short summary with "Use the
// usual rules", or "Go through them", one topic per screen, each opening with what it
// means at the table. The players' menu shows the same topics and wording. A card's own
// rules appear only while that card is in the deck (Tim, 2026-11-01).

type Rule = {
  key: keyof GameSettings
  label: string | ((s: GameSettings) => string)
  show?: (deck: Deck, s: GameSettings) => boolean
} & (
  | { kind: 'toggle' }
  | { kind: 'choice'; options: { value: string; name: string; blurb?: string }[] }
  | { kind: 'number'; min: number; step: number; time?: boolean }
)

export type Topic = {
  key: string
  title: string
  intro: string
  rules: Rule[]
  // Fixed rules: said, never chosen (only those that apply to this deck).
  facts?: (deck: Deck) => string[]
}

const has = (k: string) => (d: Deck) => (d[k] ?? 0) > 0
const round = (s: GameSettings) => s.discussion_mode === 'round_robin'

export const TOPICS: Topic[] = [
  {
    key: 'talk',
    title: 'How the day’s talk works',
    intro: 'Each day the players talk before they vote. Choose how.',
    rules: [
      {
        key: 'discussion_mode',
        label: 'Day talk',
        kind: 'choice',
        options: [
          { value: 'round_robin', name: 'Speaking round', blurb: 'The Mayor picks who starts. Everyone speaks in turn, then the table talks freely.' },
          { value: 'free', name: 'Free talk', blurb: 'Everyone talks freely, in no order.' },
        ],
      },
      { key: 'speaking_seconds', label: 'Time for each speaker', kind: 'number', min: 15, step: 15, time: true, show: (_d, s) => round(s) },
      {
        key: 'round_seconds',
        label: (s) => (round(s) ? 'Time for the whole round' : 'Time for the talk'),
        kind: 'number',
        min: 60,
        step: 30,
        time: true,
      },
    ],
  },
  {
    key: 'night',
    title: 'The night',
    intro: 'What happens on the first night, and how some roles wake.',
    rules: [
      { key: 'no_first_night_kill', label: 'Quiet first night: the wolves don’t attack on night 1', kind: 'toggle' },
      { key: 'double_villagers_know', label: 'The Double Villagers meet on night 1', kind: 'toggle' },
      {
        key: 'gargoyle_joins_pack',
        label: 'The Gargoyle joins the pack',
        kind: 'choice',
        show: has('gargoyle'),
        options: [
          { value: 'no_active_wolves', name: 'Once no other wolf card is on top' },
          { value: 'all_wolf_cards_dead', name: 'Once every other wolf card is dead' },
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
    key: 'deal',
    title: 'The deal',
    intro: 'Some cards are never dealt to the same player.',
    rules: [
      { key: 'forbid_seer_wolf', label: 'Never deal the Seer with a wolf card', kind: 'toggle', show: has('seer') },
      { key: 'forbid_ga_wolf', label: 'Never deal the Guardian Angel with a wolf card', kind: 'toggle', show: has('guardian_angel') },
      { key: 'forbid_dh_wolf', label: 'Never deal the Demon Hunter with a wolf card', kind: 'toggle', show: has('demon_hunter') },
    ],
  },
  {
    key: 'win',
    title: 'How each side wins',
    intro: 'The game ends as soon as one side has won. The village always wins when every wolf card is dead.',
    rules: [
      { key: 'quiet_nights_to_win', label: 'The village also wins after this many quiet nights in a row', kind: 'number', min: 1, step: 1 },
      { key: 'double_villager_win', label: 'The wolves win when every Double Villager is out', kind: 'toggle' },
      { key: 'specials_remaining_to_win', label: 'The wolves win when this many special roles are left', kind: 'number', min: 0, step: 1 },
    ],
  },
  {
    key: 'powers',
    title: 'How the powers work',
    intro: 'The fixed rules for this deck. Nothing to choose here.',
    rules: [],
    facts: (d) =>
      [
        'A hit always kills the top card; the other card flips up and plays on. Two hits and a player is out.',
        'A player loses at most one card a night. If two attacks land on them, the first in night order counts.',
        'Every night action uses the cards as they were when the night began, even for a player who dies that night.',
        has('witch')(d) && 'The Witch has one save and one poison per game, at most one a night. The poison kills the top card.',
        has('demon_hunter')(d) && 'The poison does nothing to a Demon Hunter on top.',
        has('demon_hunter')(d) && 'The Demon Hunter hunts from night 2: a wolf on top dies, otherwise the Demon Hunter loses their own top card.',
        has('guardian_angel')(d) && 'The Guardian Angel stops only the wolves’ attack, never the poison, and never the same player two nights running.',
        has('hunter')(d) && 'When the Hunter’s card dies, by any cause, they may shoot someone. Shots always happen by day.',
        has('big_bad_wolf')(d) && 'The Big Bad Wolf shoots too, but not when the pack kills it or it sacrifices itself.',
        has('charming_wolf')(d) && 'When the Charming Wolf dies by vote or shot, its charmed player loses a card too. Not by poison.',
        has('priest')(d) && 'Once a game, by day, the Priest points at someone: a wolf on top dies, otherwise the Priest loses a card.',
        'A wolf on top may sacrifice itself by day: the day ends at once, with no vote.',
      ].filter((x): x is string => !!x),
  },
]

const labelOf = (r: Rule, s: GameSettings) => (typeof r.label === 'function' ? r.label(s) : r.label)

function valueText(r: Rule, s: GameSettings): string {
  const v = s[r.key]
  if (r.kind === 'toggle') return v ? 'Yes' : 'No'
  if (r.kind === 'choice') return r.options.find((o) => o.value === v)?.name ?? String(v)
  return r.time ? fmtTime(v as number) : String(v)
}

// The topics with something to show for this deck.
export const topicsFor = (deck: Deck, s: GameSettings) =>
  TOPICS.filter((t) => t.rules.some((r) => !r.show || r.show(deck, s)) || (t.facts?.(deck).length ?? 0) > 0)

export const isUsual = (s: GameSettings) =>
  (Object.keys(DEFAULT_SETTINGS) as (keyof GameSettings)[]).every((k) => s[k] === DEFAULT_SETTINGS[k])

// The three-line summary under "Use the usual rules".
export function RulesSummary({ settings: s }: { settings: GameSettings }) {
  const lines: [string, string][] = [
    ['Day', round(s) ? `Speaking round, ${fmtTime(s.speaking_seconds)} each` : `Free talk, ${fmtTime(s.round_seconds)}`],
    ['Night', s.no_first_night_kill ? 'Quiet first night' : 'The wolves attack from night 1'],
    [
      'Winning',
      `Village: every wolf dead, or ${s.quiet_nights_to_win} quiet nights · Wolves: ${
        s.double_villager_win ? 'every Double Villager out, or ' : ''
      }${s.specials_remaining_to_win} special role${s.specials_remaining_to_win === 1 ? '' : 's'} left`,
    ],
  ]
  return (
    <ul data-testid="rules-summary" className="m-0 flex list-none flex-col border-t border-line p-0">
      {lines.map(([k, v]) => (
        <li key={k} className="flex gap-3 border-b border-line py-2.5">
          <b className="w-20 flex-none">{k}</b>
          <span className="text-soft">{v}</span>
        </li>
      ))}
    </ul>
  )
}

// One topic of the walk, to change.
export function RulesTopic({
  topic,
  deck,
  settings,
  onChange,
}: {
  topic: Topic
  deck: Deck
  settings: GameSettings
  onChange: (s: GameSettings) => void
}) {
  const set = <K extends keyof GameSettings>(k: K, v: GameSettings[K]) => onChange({ ...settings, [k]: v })
  const rules = topic.rules.filter((r) => !r.show || r.show(deck, settings))
  return (
    <div className="flex flex-col gap-3">
      {rules.map((r) =>
        r.kind === 'choice' ? (
          <fieldset key={r.key} data-testid={`rule-${r.key}`} className="m-0 flex flex-col gap-2 border-0 p-0">
            {topic.rules.length > 1 && r.key !== 'discussion_mode' && <legend className="mb-1 text-base text-soft">{labelOf(r, settings)}</legend>}
            {r.options.map((o) => {
              const on = settings[r.key] === o.value
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set(r.key, o.value as never)}
                  className={`flex min-h-14 flex-col justify-center gap-0.5 rounded px-4 py-2.5 text-left ${
                    on ? 'border-[3px] border-ink bg-raised' : 'border border-line bg-surface'
                  }`}
                >
                  <b className="text-[19px]">{o.name}</b>
                  {o.blurb && <span className="text-[15px] text-soft">{o.blurb}</span>}
                </button>
              )
            })}
          </fieldset>
        ) : (
          <div key={r.key} className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line py-2">
            <span className="text-base text-soft">{labelOf(r, settings)}</span>
            {r.kind === 'number' ? (
              <span className="flex flex-none items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`${labelOf(r, settings)}: less`}
                  data-testid={`rule-${r.key}-minus`}
                  disabled={(settings[r.key] as number) <= r.min}
                  onClick={() => set(r.key, ((settings[r.key] as number) - r.step) as never)}
                  className="size-11 rounded-full border border-soft bg-raised text-xl font-bold disabled:opacity-30"
                >
                  −
                </button>
                <b data-testid={`rule-${r.key}`} className="min-w-12 text-center tabular-nums">
                  {valueText(r, settings)}
                </b>
                <button
                  type="button"
                  aria-label={`${labelOf(r, settings)}: more`}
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
                aria-pressed={!!settings[r.key]}
                onClick={() => set(r.key, !settings[r.key] as never)}
                className="min-h-11 min-w-16 flex-none rounded-full border border-soft bg-raised px-3 text-[15px] font-bold"
              >
                {valueText(r, settings)}
              </button>
            )}
          </div>
        ),
      )}
      <Facts lines={topic.facts?.(deck) ?? []} />
    </div>
  )
}

const Facts = ({ lines }: { lines: string[] }) =>
  lines.length ? (
    <ul className="m-0 flex list-disc flex-col gap-2 pl-5 text-base">
      {lines.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  ) : null

// Every topic, read-only, in the walk's wording: the menus' House rules (GM and phones).
export function HouseRules({ deck, settings }: { deck: Deck; settings: GameSettings }) {
  return (
    <>
      {topicsFor(deck, settings).map((t) => (
        <Section key={t.key} title={t.title}>
          <p className="m-0 text-[15px] text-muted">{t.intro}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {t.rules
              .filter((r) => !r.show || r.show(deck, settings))
              .map((r) => (
                <li key={r.key} className="flex min-h-11 items-center justify-between gap-3 border-b border-line py-2">
                  <span className="text-base text-soft">{labelOf(r, settings)}</span>
                  <b className="text-right text-base">{valueText(r, settings)}</b>
                </li>
              ))}
          </ul>
          <Facts lines={t.facts?.(deck) ?? []} />
        </Section>
      ))}
    </>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-1.5">
    <h2 className="m-0 text-sm font-bold uppercase tracking-wider text-muted">{title}</h2>
    {children}
  </section>
)
