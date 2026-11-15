import { useSkin, skinFor } from '../kit/skin'
import type { Game } from '../types'

// "Night II", "the second night": how the chapters are named (DESIGN.md §0).
export function roman(n: number): string {
  const parts: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let out = ''
  for (const [v, s] of parts) while (n >= v) (out += s), (n -= v)
  return out
}
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth']
export const ordinal = (n: number) => ORDINAL[n - 1] ?? `${n}th`

// Night falls (DESIGN.md §0, the night): a full-screen moment — the chapter, an
// etched forest with the wolf's eyes, the line to say — tap anywhere to go on.
export function NightFalls({ game, sealed, onBegin }: { game: Game; sealed: boolean; onBegin: () => void }) {
  useSkin(skinFor(game.scenario))
  const n = game.phase_number ?? 1
  return (
    <div className="fixed inset-0 z-10 bg-ground">
      <button
        type="button"
        data-testid="night-falls"
        onClick={onBegin}
        className="mx-auto flex h-dvh w-full max-w-[440px] flex-col items-center gap-4 bg-[radial-gradient(120%_70%_at_50%_30%,var(--sk-glow)_0%,var(--sk-ground)_70%)] px-6 py-6 text-center text-ink"
      >
        <span className="flex-1" />
        <Forest night />
        <h1 className="m-0 font-title text-[58px] font-normal leading-none [font-weight:var(--sk-title-weight)]">Night falls</h1>
        <span className="font-tale text-[22px] text-soft">
          the {ordinal(n)} night · Night {roman(n)}
        </span>
        {sealed && (
          <p data-testid="blood-moon-rises" className="m-0 font-tale text-[22px] text-kill">
            The blood moon rises.
          </p>
        )}
        <p className="m-0 font-tale text-spoken font-medium">“The village sleeps. Close your eyes.”</p>
        <span className="flex-1" />
        <span className="text-sm uppercase tracking-[0.14em] text-muted">Tap when every eye is closed</span>
      </button>
    </div>
  )
}

// The etched forest under the moon; at night the wolf's eyes glow among the trees.
export function Forest({ night }: { night: boolean }) {
  const trees: string[] = []
  for (let x = -10, i = 0; x < 330; i++) {
    const tw = 34 + ((i * 17) % 22)
    const th = 70 * (0.55 + ((i * 37) % 40) / 100)
    trees.push(`M${x} 90 L${x + tw / 2} ${90 - th} L${x + tw} 90 Z`)
    x += tw * 0.62
  }
  return (
    <svg width="320" height="92" viewBox="0 0 320 92" aria-hidden="true" className="max-w-full">
      <defs>
        <pattern id="forest-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="var(--sk-line)" strokeWidth="1.6" />
        </pattern>
      </defs>
      {night ? (
        <circle cx="160" cy="26" r="20" fill="var(--sk-ink)" />
      ) : (
        <>
          <circle cx="160" cy="30" r="20" fill="none" stroke="var(--sk-soft)" strokeWidth="2" />
          <path d="M160 2 v10 M134 12 l6 7 M186 12 l-6 7" stroke="var(--sk-soft)" strokeWidth="2" />
        </>
      )}
      <g fill="url(#forest-hatch)" stroke="var(--sk-muted)" strokeWidth="1.2">
        {trees.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {night && (
        <g transform="translate(205 70)" fill="var(--sk-kill)">
          <path d="M0 4 Q6 -1 12 4 Q6 7 0 4 Z" />
          <path d="M20 4 Q26 -1 32 4 Q26 7 20 4 Z" />
        </g>
      )}
    </svg>
  )
}
