import { useEffect, useMemo, useState } from 'react'
import { fetchEvents } from '../lib/games'
import { causeLabel } from '../lib/causes'
import { gameSettings } from '../lib/settings'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card, GameEvent, NightInputs } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
  draftSeq: number | null
  onJump: (seq: number) => void
}

// A phase and everything the GM did inside it. Nights hold a single atomic 'night'
// event (all the taps resolve at once); days hold their steps as separate events.
type Group = {
  phaseSeq: number
  kind: 'night' | 'day'
  number: number
  label: string
  events: GameEvent[]
  deaths?: GameEvent[] // a night's resulting kills, pulled from the following day
}

// The pack/potion kills a night produces are written at dawn, so they land in the
// day's events — but they belong to the night. We lift them out to summarise under
// the night, and hide them (plus the deaths that merely echo a vote/Priest action)
// from the day's clickable steps (DECISIONS 16f, option 1).
const NIGHT_DEATH_CAUSES = new Set(['wolf_pack_night', 'witch_kill', 'demon_hunt', 'demon_hunt_backfire'])
const DAY_HIDDEN_DEATH_CAUSES = new Set([...NIGHT_DEATH_CAUSES, 'day_vote', 'priest'])

// The GM's clickable game log, grouped by phase (D16f). Pick a step to jump the
// private draft there; Restore (in RewindMode) commits it. Days list each step as
// its own rewind target; a night is one point in time, so its sub-actions are a
// read-only breakdown with a single "rewind to the start" action.
export function HistoryPanel({ game, players, cards, roles, draftSeq, onJump }: Props) {
  const [events, setEvents] = useState<GameEvent[]>([])

  useEffect(() => {
    fetchEvents(game.id).then(setEvents).catch(() => {})
  }, [game.id, game.committed_seq])

  const seat = (pid: unknown) => players.find((p) => p.id === pid)?.seat ?? '?'

  // Which night-acting roles this game was dealt — the fixed ritual calls exactly
  // these every night, so these are the lines a night can show (DECISIONS 16c).
  const has = (key: string) => cards.some((c) => c.role === key)
  const hasWolves = cards.some((c) => roles[c.role]?.team === 'werewolf')
  const quietFirstNight = gameSettings(game).no_first_night_kill

  // Bucket events into phase groups. The first event is the Night 1 phase marker,
  // so everything nests; a night's deaths land under the following day (that's
  // when they're announced), which is where resolve_night writes them.
  const groups = useMemo<Group[]>(() => {
    const out: Group[] = []
    for (const e of events) {
      if (e.type === 'phase') {
        const kind = (e.payload as { kind: 'night' | 'day' }).kind
        const number = (e.payload as { number: number }).number
        out.push({
          phaseSeq: e.seq,
          kind,
          number,
          label: `${kind === 'night' ? 'Night' : 'Day'} ${number}`,
          events: [],
        })
      } else if (out.length) {
        out[out.length - 1].events.push(e)
      }
    }
    // Lift each night's dawn kills out of the following day and onto the night.
    for (let i = 0; i < out.length; i++) {
      if (out[i].kind !== 'night') continue
      const next = out[i + 1]
      out[i].deaths = next
        ? next.events.filter(
            (e) =>
              e.type === 'death' &&
              (NIGHT_DEATH_CAUSES.has((e.payload as Record<string, unknown>).cause as string) ||
                (e.payload as Record<string, unknown>).curse === true),
          )
        : []
    }
    return out
  }, [events])

  // The phase group holding the live tip — auto-opened, and marked "now".
  const currentSeq = useMemo(() => {
    let s: number | null = null
    for (const g of groups) if (g.phaseSeq <= game.committed_seq) s = g.phaseSeq
    return s
  }, [groups, game.committed_seq])

  const [openSeq, setOpenSeq] = useState<number | null>(null)
  useEffect(() => setOpenSeq(currentSeq), [currentSeq])

  // One night's action lines: "Role — what happened", distinguishing a skipped
  // action (active, chose no one) from a role that wasn't active (theatre).
  const nightLines = (n: NightInputs, number: number): { role: string; detail: string }[] => {
    const lines: { role: string; detail: string }[] = []
    const target = (id: string | null | undefined, verb: string) =>
      id ? `${verb} Player ${seat(id)}` : 'skipped'

    if (n.sealed) lines.push({ role: 'Blood Moon', detail: 'sealed — Village powers blocked' })

    // Night 1 only: the one-time Double Villager meet, if it was performed.
    if (n.dv_revealed) {
      lines.push({ role: 'Double Villagers', detail: 'acknowledged each other' })
    }

    if (has('guardian_angel')) {
      lines.push({
        role: 'Guardian Angel',
        detail: n.guardian_active === false ? 'not active' : target(n.guardian_target, 'protected'),
      })
    }
    if (hasWolves) {
      const firstNightNoKill = number === 1 && quietFirstNight
      lines.push({
        role: 'Wolves',
        detail:
          n.wolves_active === false
            ? 'not active'
            : n.wolf_victim
              ? `attacked Player ${seat(n.wolf_victim)}`
              : firstNightNoKill
                ? 'no attack (first night)'
                : 'skipped',
      })
    }
    if (has('charming_wolf')) {
      lines.push({
        role: 'Charming Wolf',
        detail: n.charm_active === false ? 'not active' : target(n.charm_target, 'charmed'),
      })
    }
    if (has('gargoyle')) {
      const read = n.gargoyle_read ? ` (${roles[n.gargoyle_read]?.name ?? n.gargoyle_read})` : ''
      lines.push({
        role: 'Gargoyle',
        detail:
          n.gargoyle_active === false
            ? 'not active'
            : n.gargoyle_target
              ? `checked Player ${seat(n.gargoyle_target)}${read}`
              : 'skipped',
      })
    }
    if (has('gravekeeper')) {
      lines.push({
        role: 'Gravekeeper',
        detail:
          n.gravekeeper_active === false || !n.gravekeeper_read
            ? 'not active'
            : n.gravekeeper_read === 'none'
              ? 'learned: no card died in the vote'
              : `learned: the voted card was a ${n.gravekeeper_read === 'wolf' ? 'Werewolf' : 'Villager'}`,
      })
    }
    if (has('seer')) {
      const read = n.seer_read ? ` (${n.seer_read})` : ''
      lines.push({
        role: 'Seer',
        detail:
          n.seer_active === false
            ? 'not active'
            : n.seer_target
              ? `inspected Player ${seat(n.seer_target)}${read}`
              : 'skipped',
      })
    }
    if (has('witch')) {
      lines.push({
        role: 'Witch (healing)',
        detail:
          n.witch_save_active === false
            ? 'not active'
            : n.witch_save
              ? `saved Player ${seat(n.wolf_victim)}`
              : 'did not save',
      })
      lines.push({
        role: 'Witch (poison)',
        detail:
          n.witch_kill_active === false ? 'not active' : target(n.witch_kill_target, 'poisoned'),
      })
    }
    if (has('demon_hunter')) {
      // The server decided the hunt; its outcome is in the night's deaths (absent
      // when an earlier hit already took that card — one card per night).
      const deaths = (n as NightInputs & { deaths?: { cause: string }[] }).deaths ?? []
      const outcome = deaths.some((d) => d.cause === 'demon_hunt')
        ? ' — a wolf card died'
        : deaths.some((d) => d.cause === 'demon_hunt_backfire')
          ? ' — missed; the Demon Hunter died'
          : ''
      lines.push({
        role: 'Demon Hunter',
        detail:
          n.demon_hunter_active === false
            ? 'not active'
            : n.hunt_target
              ? `hunted Player ${seat(n.hunt_target)}${outcome}`
              : 'skipped',
      })
    }
    return lines
  }

  // One day step's label. Days record each step as its own event, so each is a
  // rewind target.
  const dayLabel = (e: GameEvent): string => {
    const p = e.payload as Record<string, unknown>
    switch (e.type) {
      // Only day-action kills reach here (night/vote/priest deaths are filtered
      // out of the day), so lead with the action like the other day rows.
      case 'death':
        return `${causeLabel(p.cause as string)} — Player ${seat(p.player_id)}${
          p.seal ? ' (the blood moon rises)' : ''
        }`
      case 'vote':
        return p.eliminated
          ? `Vote — Player ${seat(p.eliminated)} voted out`
          : 'Vote — no elimination'
      case 'speaking_round':
        return `Speaking round — from Player ${seat(p.first)}`
      case 'mayor':
        return p.mayor ? `Mayor — Player ${seat(p.mayor)} elected` : 'Mayor — none elected'
      case 'priest':
        return `Priest — checked Player ${seat(p.target)} (${
          p.hit_wolf ? 'a wolf card died' : 'wrong; Priest died'
        })`
      case 'recluse_reveal':
        return `Player ${seat(p.player_id)} — revealed as Recluse`
      case 'blood_moon_curse':
        return `Player ${seat(p.player_id)} — voted out; the Blood Moon curse holds them until dawn`
      default:
        return e.type
    }
  }

  // How a night kill reads in the night's dawn summary (specific, not the log's
  // raw cause). Non-night causes fall back to their label, but only night causes
  // ever reach here.
  const deathPhrase = (cause: string) =>
    cause === 'wolf_pack_night'
      ? 'killed by the wolves'
      : cause === 'witch_kill'
        ? 'poisoned'
        : cause === 'demon_hunt'
          ? 'hunted by the Demon Hunter'
          : cause === 'demon_hunt_backfire'
            ? "the Demon Hunter's hunt backfired"
            : causeLabel(cause)

  // A clickable rewind target: jumps the draft to this seq. Rings when previewed.
  const JumpRow = ({ seq, label }: { seq: number; label: string }) => {
    const isDraft = draftSeq === seq
    const isCommitted = seq === game.committed_seq
    return (
      <button
        type="button"
        onClick={() => onJump(seq)}
        className={`flex w-full items-center gap-2 rounded px-2 py-1 text-label text-ink ${
          isDraft ? 'ring-1 ring-inset ring-ink' : 'hover:bg-line'
        }`}
      >
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        {isCommitted && <span className="shrink-0 text-muted">now</span>}
      </button>
    )
  }

  return (
    <div className="space-y-1 rounded-lg border border-line bg-surface p-2 text-left">
      <p className="px-1 text-label uppercase tracking-wide text-muted">
        Timeline — pick a step to rewind to
      </p>
      {groups.map((g) => {
        const open = openSeq === g.phaseSeq
        const night = g.events.find((e) => e.type === 'night')
        // Day steps, minus the deaths that belong to the night or merely echo a
        // vote/Priest action already shown (option 1).
        const dayRows = g.events.filter(
          (e) =>
            !(
              e.type === 'death' &&
              DAY_HIDDEN_DEATH_CAUSES.has((e.payload as Record<string, unknown>).cause as string)
            ),
        )
        return (
          <div key={g.phaseSeq}>
            <button
              type="button"
              onClick={() => setOpenSeq(open ? null : g.phaseSeq)}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-title text-ink hover:bg-line"
            >
              <span className="text-muted">{open ? '▾' : '▸'}</span>
              <span className="flex-1 text-left">{g.label}</span>
              {g.phaseSeq === currentSeq && <span className="text-label text-muted">now</span>}
            </button>

            {open && (
              <div className="space-y-1 pb-1 pl-6 pr-1">
                {/* Start of the phase first (Tim) — for a night it's the only
                    rewind target; hidden for the live phase. */}
                {g.phaseSeq < game.committed_seq && (
                  <JumpRow seq={g.phaseSeq} label={`↩ Start of ${g.label}`} />
                )}

                {g.kind === 'night' ? (
                  night ? (
                    <>
                      {nightLines(night.payload as NightInputs, g.number).map((l) => (
                        <p key={l.role} className="px-2 py-0.5 text-label">
                          <span className="text-muted">{l.role} — </span>
                          <span className="text-ink">{l.detail}</span>
                        </p>
                      ))}
                      {/* The night's result in words, like the dawn announcement. */}
                      <p className="px-2 pt-1 text-label text-muted">
                        {g.deaths && g.deaths.length
                          ? g.deaths
                              .map((d) => {
                                const p = d.payload as Record<string, unknown>
                                return `Player ${seat(p.player_id)} — ${
                                  p.curse
                                    ? 'the Blood Moon curse ran out (voted out the day before)'
                                    : deathPhrase(p.cause as string)
                                }`
                              })
                              .join(' · ')
                          : 'No one died.'}
                      </p>
                    </>
                  ) : (
                    <p className="px-2 py-0.5 text-label text-muted">In progress…</p>
                  )
                ) : (
                  dayRows.map((e) => <JumpRow key={e.seq} seq={e.seq} label={dayLabel(e)} />)
                )}
              </div>
            )}
          </div>
        )
      })}
      {groups.length === 0 && <p className="px-1 text-label text-muted">No history yet.</p>}
    </div>
  )
}
