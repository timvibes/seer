import { useState } from 'react'

export type OverflowItem = { label: string; onSelect: () => void }

// The escape hatches (D14): everything the GM might want but shouldn't be
// looking at. Never ember — the thumb zone owns the one action worth marking.
export function Overflow({ items }: { items: OverflowItem[] }) {
  const [open, setOpen] = useState(false)
  if (items.length === 0) return null
  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More"
        onClick={() => setOpen((v) => !v)}
        className="rounded-lg border border-line px-3 py-2 text-label text-muted hover:text-ink"
      >
        More
      </button>
      {open && (
        <>
          {/* Catches the next tap anywhere else — one-handed, you dismiss by
              tapping away, not by hunting for a close button. */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <ul
            role="menu"
            className="absolute right-0 z-20 mt-1 min-w-44 rounded-lg border border-line bg-surface p-1"
          >
            {items.map((item) => (
              <li key={item.label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    item.onSelect()
                    setOpen(false)
                  }}
                  className="block w-full rounded px-3 py-2 text-left text-body text-ink hover:bg-line"
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
