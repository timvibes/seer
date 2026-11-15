import { useEffect, useState, type ReactNode } from 'react'

// Buttons (DESIGN.md §0, the kit): one main button at the bottom that names the
// action; red only for an action that kills a card; Back quiet, naming where it goes.

export function MainButton({
  children,
  onClick,
  kill,
  disabled,
  testid,
}: {
  children: ReactNode
  onClick: () => void
  kill?: boolean
  disabled?: boolean
  testid?: string // a handle for the automated tests
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testid}
      className={`h-[var(--kit-main-h)] rounded px-3 text-[19px] font-bold disabled:opacity-40 ${
        kill ? 'bg-kill text-on-kill' : 'bg-ink text-ground'
      }`}
    >
      {children}
    </button>
  )
}

export function AltButton({
  children,
  onClick,
  disabled,
  testid,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  testid?: string // a handle for the automated tests
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testid}
      className="min-h-[50px] rounded border border-soft px-3 text-[17px] font-bold text-ink disabled:opacity-40"
    >
      {children}
    </button>
  )
}

export function BackButton({ to, onClick }: { to: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-11 text-base text-muted">
      Back to {to}
    </button>
  )
}

// Anything that can't be undone takes two taps: the first arms it and says what
// will be lost, the second does it. It disarms by itself after a few seconds.
// No pop-up dialogs.
export function ArmButton({
  children,
  armed: armedText,
  onConfirm,
  kill,
  main,
  testid,
}: {
  children: ReactNode
  armed: ReactNode // e.g. "Tap again: seat 5 loses a card"
  onConfirm: () => void
  kill?: boolean
  main?: boolean // full main-button size (otherwise the outlined alt size)
  testid?: string // a handle for the automated tests
}) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  const size = main ? 'h-[var(--kit-main-h)] text-[19px]' : 'min-h-[50px] text-[17px]'
  const look = `${kill ? 'bg-kill text-on-kill' : main ? 'bg-ink text-ground' : 'border border-soft text-ink'}${
    armed ? ' ring-2 ring-ink ring-offset-2 ring-offset-ground' : ''
  }`
  return (
    <button
      type="button"
      aria-live="polite"
      data-testid={testid}
      onClick={() => {
        if (armed) {
          setArmed(false)
          onConfirm()
        } else setArmed(true)
      }}
      className={`rounded px-3 font-bold ${size} ${look}`}
    >
      {armed ? armedText : children}
    </button>
  )
}
