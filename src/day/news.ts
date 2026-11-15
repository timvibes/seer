import type { NewsItem } from '../types'

// The night's news in Tim's table wording (DESIGN.md §0, the day): seat numbers and
// first or second card only — "In the night, the first card of player 1 was killed."
// The same lines on the GM's screen and on every phone.
export function newsLines(items: NewsItem[]): string[] {
  if (!items.length) return ['No one was killed in the night.']
  return items.map(
    (x, i) =>
      `${i === 0 ? 'In the night, the' : 'The'} ${x.card === 1 ? 'first' : 'second'} card of player ${x.seat} was killed${
        x.out ? `, therefore player ${x.seat} is out` : ''
      }.`,
  )
}
