import type { RoleMap } from '../lib/roles'
import { SheetPanel } from '../kit/Sheet'
import { RoleArt } from '../kit/RoleArt'
import { deckOrder } from '../setup/setupState'

// "Roles in this game" in a player's ⋯ menu (DESIGN.md §0, the player's phone): the
// deck exactly as introduced, with what each card does. It never shows who holds what,
// or which cards have died — the deck counts are all a phone is ever sent.
export function RolesInGame({ deck, roles, onClose }: { deck: Record<string, number>; roles: RoleMap; onClose: () => void }) {
  return (
    <SheetPanel title="Roles in this game" onClose={onClose}>
      <p className="m-0">
        All {Object.values(deck).reduce((a, b) => a + b, 0)} cards, exactly as dealt. This never shows who holds what, or which cards have died.
      </p>
      <ul className="m-0 flex list-none flex-col p-0">
        {deckOrder(roles, deck).map((r) => (
          <li key={r.key} className="flex items-start gap-3 border-t border-line py-2.5">
            <RoleArt role={r.key} emoji={r.emoji} size={36} />
            <span>
              <b className="block text-base text-ink">
                {r.name}
                {deck[r.key] > 1 ? ` ×${deck[r.key]}` : ''}
              </b>
              <span className="text-sm text-soft">{r.description}</span>
            </span>
          </li>
        ))}
      </ul>
    </SheetPanel>
  )
}
