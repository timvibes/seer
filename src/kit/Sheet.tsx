import { useEffect, type ReactNode } from 'react'

// The ⋯ menu: a sheet from the bottom over a dark scrim. Tapping the scrim,
// pressing Escape or the Close button shuts it.
export function Sheet({ onClose, label = 'Menu', children }: { onClose: () => void; label?: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-20 flex" role="dialog" aria-modal="true" aria-label={label}>
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/75" />
      <div className="relative mx-auto mt-auto max-h-[86%] w-full max-w-[440px] overflow-y-auto rounded-t-[10px] border-t border-line bg-surface pb-[calc(10px+env(safe-area-inset-bottom,0px))] pt-2 text-ink">
        {children}
      </div>
    </div>
  )
}

// A menu row: a bold name and a quiet line about it.
export function SheetItem({ title, sub, onClick }: { title: string; sub?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full flex-col justify-center gap-0.5 border-t border-line px-5 py-2 text-left first:border-t-0"
    >
      <b className="text-[17px]">{title}</b>
      {sub && <span className="text-sm text-muted">{sub}</span>}
    </button>
  )
}

// A panel inside the sheet (e.g. "Players and cards"), with a Close button.
export function SheetPanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-5 pb-2 pt-3.5">
      <h2 className="m-0 font-title text-[30px] leading-none [font-weight:var(--sk-title-weight)]">{title}</h2>
      <div className="flex flex-col gap-2 text-[15px] text-soft">{children}</div>
      <button type="button" onClick={onClose} className="min-h-[50px] rounded border border-soft font-bold text-ink">
        Close
      </button>
    </div>
  )
}
