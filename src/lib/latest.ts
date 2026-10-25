// A guard against out-of-order fetch answers. Two fetches of the same thing can
// overlap — a realtime push and a wake-up refetch (useVisibilityRefetch) — and the
// older answer may land last, overwriting fresh state with stale. On the GM console
// a stale game row looks like time going backwards, which reads as a Rewind and
// resets the day (found by the smoke test, 2026-10-25). Only the most recently
// started fetch may apply its answer.
export function makeLatest() {
  let current = 0
  return {
    // Start a fetch; `apply` runs only if no newer fetch started meanwhile.
    run<T>(fetch: Promise<T>, apply: (value: T) => void) {
      const mine = ++current
      fetch
        .then((value) => {
          if (mine === current) apply(value)
        })
        .catch(() => {})
    },
    // Drop any answer still in flight (e.g. after leaving the game).
    cancel() {
      current++
    },
  }
}
