// The emblem on a mini card (DESIGN.md §0, the setup: name and emblem only). One
// line drawing per role key, in the skin's ink colour; a role without a drawing
// (a future custom role) falls back to its emoji from the roles table.
import type { ReactNode } from 'react'

const S = {
  fill: 'none',
  stroke: 'var(--sk-ink)',
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}
const dot = { fill: 'var(--sk-ink)' }

const wolf = (
  <>
    <path d="M10 34 L14 12 L20 20 L28 20 L34 12 L38 34 L24 42 Z" {...S} />
    <circle cx="19" cy="28" r="1.8" {...dot} />
    <circle cx="29" cy="28" r="1.8" {...dot} />
  </>
)

const GLYPH: Record<string, ReactNode> = {
  werewolf: wolf,
  gargoyle: (
    <>
      <path d="M24 14 C18 14 16 20 16 26 L16 36 L32 36 L32 26 C32 20 30 14 24 14 Z" {...S} />
      <path d="M16 24 L4 16 L8 30 Z M32 24 L44 16 L40 30 Z" {...S} />
      <circle cx="21" cy="24" r="1.6" {...dot} />
      <circle cx="27" cy="24" r="1.6" {...dot} />
    </>
  ),
  big_bad_wolf: (
    <>
      {wolf}
      <circle cx="24" cy="24" r="21" {...S} strokeDasharray="3 4" />
    </>
  ),
  charming_wolf: (
    <>
      {wolf}
      <path d="M24 8 C22 4 16 6 18 10 L24 15 L30 10 C32 6 26 4 24 8 Z" {...dot} />
    </>
  ),
  blood_moon_apostle: (
    <>
      {wolf}
      <circle cx="38" cy="9" r="6" {...dot} />
    </>
  ),
  seer: (
    <>
      <path d="M4 24 Q24 6 44 24 Q24 42 4 24 Z" {...S} />
      <circle cx="24" cy="24" r="7" {...S} />
      <circle cx="24" cy="24" r="2.5" {...dot} />
    </>
  ),
  witch: (
    <>
      <path d="M19 8 H29 M21 8 V18 L13 34 Q12 40 18 40 H30 Q36 40 35 34 L27 18 V8" {...S} />
      <path d="M16 30 H32" {...S} />
    </>
  ),
  guardian_angel: (
    <>
      <ellipse cx="24" cy="9" rx="8" ry="3" {...S} />
      <path d="M24 16 L24 40 M24 20 C14 14 6 20 6 30 C14 28 20 30 24 34 C28 30 34 28 42 30 C42 20 34 14 24 20" {...S} />
    </>
  ),
  hunter: (
    <>
      <circle cx="24" cy="24" r="14" {...S} />
      <circle cx="24" cy="24" r="5" {...S} />
      <path d="M24 4 V14 M24 34 V44 M4 24 H14 M34 24 H44" {...S} />
    </>
  ),
  priest: (
    <>
      <path d="M24 6 V42 M14 16 H34" {...S} />
      <path d="M16 42 H32" {...S} />
    </>
  ),
  village_recluse: (
    <>
      <path d="M12 42 L14 20 Q24 4 34 20 L36 42 Z" {...S} />
      <path d="M19 26 Q24 22 29 26" {...S} />
    </>
  ),
  gravekeeper: (
    <>
      <path d="M14 40 V20 A10 10 0 0 1 34 20 V40 Z" {...S} />
      <path d="M24 20 V32 M19 25 H29 M8 41 H40" {...S} />
    </>
  ),
  demon_hunter: (
    <>
      <path d="M10 38 L38 10 M30 10 H38 V18 M14 26 L22 34" {...S} />
      <path d="M12 12 L18 18 M36 30 L30 36" {...S} />
    </>
  ),
  villager: (
    <>
      <circle cx="24" cy="16" r="7" {...S} />
      <path d="M10 42 C10 30 38 30 38 42" {...S} />
    </>
  ),
}

export function RoleArt({ role, emoji, size = 46 }: { role: string; emoji?: string; size?: number }) {
  const g = GLYPH[role]
  if (!g)
    return (
      <span aria-hidden="true" style={{ fontSize: size * 0.7, lineHeight: 1 }}>
        {emoji ?? '❓'}
      </span>
    )
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      {g}
    </svg>
  )
}
