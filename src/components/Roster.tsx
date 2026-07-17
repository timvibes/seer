import { roleInfo, type RoleMap } from '../lib/roles'
import type { Player, PreviewCard } from '../types'

export type RosterRow = { player: Player; cards: PreviewCard[]; out: boolean }

type Props = {
  rows: RosterRow[]
  roles: RoleMap
  mayorPlayerId: string | null
  revealedRecluses: string[]
  // Omitted when a hit can't be recorded right now (night, or previewing).
  onHit?: (playerId: string) => void
  // Selection mode (D14): the roster is the night's input surface — a step says
  // "Guardian protects" and the GM taps a person. Never set alongside onHit.
  onSelect?: (playerId: string) => void
  selectedId?: string | null
  disabledIds?: string[]
}

// Fixed positions by the player's original pick (base_active first) — cards
// never swap sides when one is killed; we only restyle in place.
const byPick = (a: PreviewCard, b: PreviewCard) => Number(b.base_active) - Number(a.base_active)

// A card's state is never actionable, so it rides the neutral ramp plus a strike
// and a word — never ember (DESIGN.md, The Spent Signal Rule).
function CardLine({ card, roles }: { card: PreviewCard; roles: RoleMap }) {
  const info = roleInfo(roles, card.role)
  const state = card.killed ? 'killed' : card.is_active ? 'active' : 'reserve'
  return (
    <div className="flex items-baseline justify-between gap-2 text-label">
      <span
        className={`truncate ${card.is_active && !card.killed ? 'text-ink' : 'text-muted'} ${
          card.killed ? 'line-through' : ''
        }`}
      >
        {info.emoji} {info.name}
      </span>
      <span className="shrink-0 text-muted">{state}</span>
    </div>
  )
}

export function Roster({
  rows,
  roles,
  mayorPlayerId,
  revealedRecluses,
  onHit,
  onSelect,
  selectedId,
  disabledIds = [],
}: Props) {
  return (
    <ul className="space-y-2 text-left">
      {rows.map(({ player, cards, out }) => {
        const disabled = disabledIds.includes(player.id)
        const selectable = !!onSelect && !out && !disabled
        const selected = selectedId === player.id

        const body = (
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex items-baseline gap-2">
              <span className="text-numeric tabular-nums text-muted">{player.seat}</span>
              <span className={`truncate text-title ${out || disabled ? 'text-muted' : 'text-ink'}`}>
                {player.display_name}
              </span>
              <span className="ml-auto flex shrink-0 items-baseline gap-2 text-label text-muted">
                {player.id === mayorPlayerId && <span>Mayor</span>}
                {revealedRecluses.includes(player.id) && <span>Recluse used</span>}
                {out && <span>Out</span>}
              </span>
            </p>
            <div>
              {[...cards].sort(byPick).map((c) => (
                <CardLine key={c.id} card={c} roles={roles} />
              ))}
              {cards.length === 0 && <p className="text-label text-muted">—</p>}
            </div>
          </div>
        )

        // An out player loses the surface chip and drops to the bare ground, so
        // "who's still in?" is answered by brightness before a word is read. The
        // border stays (transparent) so rows never resize as players die.
        // Selection is Ink, not ember: it's a choice, not the action — the thumb
        // zone owns the one ember (DESIGN.md, The Spent Signal Rule).
        const shell = `flex items-start justify-between gap-3 rounded-lg border p-3 ${
          out ? 'border-transparent' : selected ? 'border-ink bg-surface' : 'border-line bg-surface'
        } ${disabled ? 'opacity-50' : ''}`

        return (
          <li key={player.id}>
            {selectable ? (
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(player.id)}
                className={`w-full text-left ${shell} hover:border-ink`}
              >
                {body}
              </button>
            ) : (
              <div className={shell}>
                {body}
                {onHit && !out && (
                  // Neutral, not ember: there is one of these per row, and ember
                  // marks the single next action — which the thumb zone owns.
                  <button
                    type="button"
                    onClick={() => onHit(player.id)}
                    className="shrink-0 rounded-lg border border-line px-3 py-2 text-label text-ink hover:bg-line"
                  >
                    Hit
                  </button>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
