import { useMemo } from 'react'
import { PlayerCard, type CardState } from './PlayerCard'
import type { RoleMap } from '../lib/roles'
import type { Card } from '../types'

type Props = {
  cards: Card[]
  roles: RoleMap
  // 'pick' — the player chooses their active card before the game (tap the reserve
  // to bring it forward). 'play' — read-only; the active card only changes on death.
  mode: 'pick' | 'play'
  onSelect?: (cardId: string) => void
}

// The player's two cards as a fanned hand: the active card in front (down-left),
// the reserve tucked up-right behind it so its name stays readable. Elements keep a
// fixed order (by original pick) so React reuses the nodes and the front/back swap
// animates instead of snapping.
export function PlayerHand({ cards, roles, mode, onSelect }: Props) {
  const ordered = useMemo(
    () => [...cards].sort((a, b) => Number(b.base_active) - Number(a.base_active)),
    [cards],
  )
  // The card in front: the live active one, else the originally-active (e.g. once
  // fully out, both killed — the top card stays on top).
  const front =
    ordered.find((c) => c.is_active && !c.killed) ?? ordered.find((c) => c.base_active) ?? ordered[0]

  const stateOf = (c: Card): CardState =>
    c.killed ? 'killed' : c.is_active ? 'active' : 'reserve'

  return (
    <div className="relative mx-auto h-96 w-60">
      {ordered.map((c) => {
        const isFront = c.id === front?.id
        const canPick = mode === 'pick' && !isFront
        return (
          <div
            key={c.id}
            data-testid="hand-card"
            data-role={c.role}
            data-state={stateOf(c)}
            style={{
              transform: isFront
                ? 'translate(-14px, 0) scale(1)'
                : 'translate(18px, -56px) scale(0.955)',
              zIndex: isFront ? 2 : 1,
            }}
            className={`absolute inset-x-0 bottom-0 transition-all duration-300 ease-out motion-reduce:transition-none ${
              isFront ? 'drop-shadow-[0_14px_28px_rgba(0,0,0,0.55)]' : ''
            } ${canPick ? 'cursor-pointer' : ''}`}
            onClick={canPick ? () => onSelect?.(c.id) : undefined}
          >
            <PlayerCard card={c} roles={roles} state={stateOf(c)} />
          </div>
        )
      })}
    </div>
  )
}
