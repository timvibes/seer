import { roleInfo, type RoleMap } from '../lib/roles'
import { cardArtUrl } from '../lib/cardArt'
import type { Card } from '../types'

export type CardState = 'active' | 'reserve' | 'killed'

// One player card: the role illustration full-bleed, the role name over the art's
// top negative space, and a state tab at the foot. The player screen is the
// "moment" (DESIGN.md) — the active card wears the single ember frame; reserve is
// quiet; a lost card is struck and desaturated.
export function PlayerCard({
  card,
  roles,
  state,
}: {
  card: Card
  roles: RoleMap
  state: CardState
}) {
  const info = roleInfo(roles, card.role)
  const killed = state === 'killed'
  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-2xl border bg-black ${
        state === 'active' ? 'border-ember' : 'border-line'
      } ${killed ? 'grayscale' : ''}`}
    >
      <img
        src={cardArtUrl(card)}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-cover"
      />
      {/* "Extinguished": the light goes out of a lost card — a heavy dark wash
          over the (already near-greyscale) art, no overlay label. It reads clearly
          even in the peek without pasting a banner over the illustration. */}
      {killed && <div className="pointer-events-none absolute inset-0 bg-black/60" />}

      {/* Scrims keep the name and tab legible over the art. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/85 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 to-transparent" />

      <p
        className={`absolute inset-x-0 top-0 px-3 pt-3 text-center text-headline font-semibold ${
          killed ? 'text-muted line-through decoration-ink/70 decoration-2' : 'text-ink'
        }`}
      >
        {info.name}
      </p>
      <span
        className={`absolute inset-x-0 bottom-0 px-3 pb-3 text-center text-label uppercase tracking-wide ${
          state === 'active' ? 'text-ember' : 'text-muted'
        }`}
      >
        {state === 'active' ? 'Active' : killed ? 'Lost' : 'Reserve'}
      </span>
    </div>
  )
}
