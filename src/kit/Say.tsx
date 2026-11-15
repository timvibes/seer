import { useSyncExternalStore, type ReactNode } from 'react'

// Guide me (DESIGN.md §0): off by default; when on, each step also shows what to
// do and why. A setting of this device, not of the game.
const GUIDE_KEY = 'seer.guide'
const listeners = new Set<() => void>()
function readGuide(): boolean {
  try {
    return localStorage.getItem(GUIDE_KEY) === '1'
  } catch {
    return false
  }
}
export function setGuide(on: boolean) {
  try {
    localStorage.setItem(GUIDE_KEY, on ? '1' : '0')
  } catch {
    // storage blocked: the setting just won't stick
  }
  listeners.forEach((l) => l())
}
export function useGuide(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    readGuide,
    () => false,
  )
}

// Say/Do/Why, style B: the spoken line large and upright with a bar, the rest small.

// Who is being called, leading with what changes what you do ("Guardian Angel is out · Seat 7 · Gus held it").
export function Holder({ children, testid }: { children: ReactNode; testid?: string }) {
  return (
    <p data-testid={testid} className="m-0 text-soft [&_b]:text-ink">
      {children}
    </p>
  )
}

// The line the GM reads aloud.
export function Say({ children, testid }: { children: ReactNode; testid?: string }) {
  return (
    <p data-testid={testid} className="m-0 border-l-[3px] border-ink pl-3.5 font-tale text-spoken font-medium text-ink">{children}</p>
  )
}

// What to do — shown only with Guide me on.
export function Do({ children }: { children: ReactNode }) {
  return useGuide() ? <p className="m-0 text-soft">{children}</p> : null
}

// A call nobody can answer: read it anyway, so the sleeping table hears no difference.
export function ActItOut({ children }: { children?: ReactNode }) {
  const guide = useGuide()
  return (
    <p className="m-0 flex items-start gap-2.5 text-soft">
      <ClosedEye />
      <span>
        <b className="text-ink">Act it out.</b>
        {guide && children ? <> {children}</> : null}
      </span>
    </p>
  )
}

// Why — a question that opens its answer; shown only with Guide me on.
export function Why({ q, children }: { q: string; children: ReactNode }) {
  if (!useGuide()) return null
  return (
    <details className="text-muted">
      <summary className="flex min-h-7 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className="flex-none">
          <circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <text x="10" y="14.4" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor">
            ?
          </text>
        </svg>
        <span>{q}</span>
      </summary>
      <p className="mb-0 ml-7 mt-1.5 text-soft">{children}</p>
    </details>
  )
}

export function ClosedEye() {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true" className="mt-px flex-none">
      <path d="M3 10 Q11 18 19 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M6 13.5 l-1.5 3 M11 15 v3.2 M16 13.5 l1.5 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
