// A private reveal (D24), full-screen: ONLY the role/answer, nothing else of the
// screen beneath — so whoever looks at it (the GM holding up their phone, or a
// player glancing at their own) sees just this. Tap to hide.
export function RevealScreen({
  text,
  caption,
  testId,
  onHide,
}: {
  text: string
  caption: string
  testId: string
  onHide: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onHide}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-ground px-6 text-center"
    >
      <p className="text-display uppercase tracking-[0.12em] text-ink">{text}</p>
      <p className="text-label text-muted">{caption}</p>
    </button>
  )
}
