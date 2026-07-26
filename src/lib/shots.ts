import type { RoleMap } from './roles'
import type { Player, Card, GameEvent } from '../types'

export type ShotKind = 'hunter' | 'bbw' | 'charm'

export type OwedShot = {
  shooterId: string // the player whose dying card owes the shot/link
  kind: ShotKind
  cause: string // the cause to record: hunter_shot | bbw_shot | charm_link
  target: string | null // charm: the fixed linked target; hunter/bbw: GM picks
  triggerSeq: number // the log seq of the death that fired this shot
  triggerCause: string // that death's cause — a shot cause means this is a chain child
}

const KIND_OF_ROLE: Record<string, ShotKind> = {
  hunter: 'hunter',
  big_bad_wolf: 'bbw',
  charming_wolf: 'charm',
}
const CAUSE_OF_KIND: Record<ShotKind, string> = {
  hunter: 'hunter_shot',
  bbw: 'bbw_shot',
  charm: 'charm_link',
}

// The on-death shots/links still owed, as an ordered worklist — lowest seat
// first (Tim, 2026-07-26), so simultaneous shots resolve in player order.
// Derived purely from the committed log (E3 → D16 slice 2): a shooter that fired
// minus the shots already resolved (a shot-cause death, or a decline). Chaining
// and simultaneous shots fall out of the counting — a shot that kills another
// shooter simply adds to the list on the next pass.
//
// Deliberately role-blind in what it exposes to the UI beyond `kind`: the step
// names only the dying player's seat, never Hunter vs Big Bad Wolf — that's not
// the village's to know.
export function owedShots(
  events: GameEvent[],
  players: Player[],
  cards: Card[],
  roles: RoleMap,
): OwedShot[] {
  const deaths = events.filter((e) => e.type === 'death')
  const declines = events.filter((e) => e.type === 'shot_declined')
  const nights = events.filter((e) => e.type === 'night')
  const charmTarget =
    nights.length > 0 ? (nights[nights.length - 1].payload.charm_target as string | null) : null

  const firesOn = (key: string, cause: string) =>
    roles[key]?.on_death_fires_on?.includes(cause) ?? false

  // Which card died on each death: 1st hit = the player's picked card, 2nd = the
  // other. That role decides whether a shot fired.
  const seen: Record<string, number> = {}
  const fired: OwedShot[] = []
  for (const d of deaths) {
    const pid = d.payload.player_id as string
    const cause = d.payload.cause as string
    seen[pid] = (seen[pid] ?? 0) + 1
    const pc = cards.filter((c) => c.player_id === pid)
    const dyingRole =
      seen[pid] === 1 ? pc.find((c) => c.base_active)?.role : pc.find((c) => !c.base_active)?.role
    if (!dyingRole) continue
    const kind = KIND_OF_ROLE[dyingRole]
    if (kind && firesOn(dyingRole, cause)) {
      fired.push({
        shooterId: pid,
        kind,
        cause: CAUSE_OF_KIND[kind],
        target: kind === 'charm' ? charmTarget : null,
        triggerSeq: d.seq,
        triggerCause: cause,
      })
    }
  }

  // Consume fired shots (FIFO by seq) against those already resolved.
  const resolved: Record<string, number> = {}
  for (const c of Object.values(CAUSE_OF_KIND)) {
    resolved[c] =
      deaths.filter((d) => d.payload.cause === c).length +
      declines.filter((x) => x.payload.cause === c).length
  }
  const owed: OwedShot[] = []
  for (const f of fired) {
    if (resolved[f.cause] > 0) resolved[f.cause]--
    else owed.push(f)
  }

  // A charm link whose target is already dead produces nothing — drop it.
  const alive = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const live = owed.filter((o) => o.kind !== 'charm' || (o.target != null && alive(o.target)))

  // Order depth-first (Tim, 2026-07-26): a shot that killed another shooter is a
  // CHAIN CHILD (its trigger death carries a shot cause) and must be interjected
  // before the remaining sibling shots. So chain children come first, deepest
  // (latest-triggered) first; the roots — the simultaneous batch — follow in seat
  // order, lowest first.
  const shotCauses = new Set<string>(Object.values(CAUSE_OF_KIND))
  const seatOf = (pid: string) => players.find((p) => p.id === pid)?.seat ?? 999
  return live.sort((a, b) => {
    const aChild = shotCauses.has(a.triggerCause)
    const bChild = shotCauses.has(b.triggerCause)
    if (aChild !== bChild) return aChild ? -1 : 1
    if (aChild) return b.triggerSeq - a.triggerSeq
    return seatOf(a.shooterId) - seatOf(b.shooterId)
  })
}
