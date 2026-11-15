import { useSkin, skinFor } from '../kit/skin'
import { Forest, ordinal, roman } from '../night/NightFalls'
import type { Game } from '../types'

// Day breaks (DESIGN.md §0, the night and the day): the full-screen moment that ends
// the night — the forest by daylight, the chapter, the line to say. Tap anywhere to go on.
export function DayBreaks({ game, onBegin }: { game: Game; onBegin: () => void }) {
  useSkin(skinFor(game.scenario))
  const n = game.phase_number ?? 1
  return (
    <div className="fixed inset-0 z-10 bg-ground">
      <button
        type="button"
        data-testid="day-breaks"
        onClick={onBegin}
        className="mx-auto flex h-dvh w-full max-w-[440px] flex-col items-center gap-4 bg-[radial-gradient(120%_70%_at_50%_30%,var(--sk-glow)_0%,var(--sk-ground)_70%)] px-6 py-6 text-center text-ink"
      >
        <span className="flex-1" />
        <Forest night={false} />
        <h1 className="m-0 font-title text-[58px] font-normal leading-none [font-weight:var(--sk-title-weight)]">Day breaks</h1>
        <span className="font-tale text-[22px] text-soft">
          the {ordinal(n)} day · Day {roman(n)}
        </span>
        <p className="m-0 font-tale text-spoken font-medium">“The village wakes. Open your eyes.”</p>
        <span className="flex-1" />
        <span className="text-sm uppercase tracking-[0.14em] text-muted">Tap to begin</span>
      </button>
    </div>
  )
}
