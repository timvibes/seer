import { useState } from 'react'

// Where the GM is in the day's opening (D27 stage 4a), kept on this phone so a reload
// mid-election doesn't lose the candidates or the count. What's settled (the Mayor
// election) lives on the server; this is only the way there.
//
// Day I: cands → speech → vote (→ speech → vote, the tie-break) → result → news → done.
// Other days: news → done. 'done' hands over to the rest of the day.

export type DayStep = 'cands' | 'speech' | 'vote' | 'result' | 'news' | 'done'
export type DayState = {
  key: string // the day ("day:2"); a new day starts afresh
  step: DayStep
  cands: string[] // everyone who ran (player ids); they don't vote
  round: 1 | 2 // 2 = the tie-break
  tied: string[] // the tied candidates in the tie-break
  speech: number // whose speech, in the current round's list
  counts: Record<string, number> // hands per candidate this round
  firstCounts: Record<string, number> // round 1's count, kept for Back from the tie-break
  current: string | null // the candidate being counted
}

const storeKey = (gameId: string) => `seer.day.${gameId}`

export const freshDay = (key: string, firstDay: boolean): DayState => ({
  key,
  step: firstDay ? 'cands' : 'news',
  cands: [],
  round: 1,
  tied: [],
  speech: 0,
  counts: {},
  firstCounts: {},
  current: null,
})

function load(gameId: string): DayState | null {
  try {
    const raw = localStorage.getItem(storeKey(gameId))
    return raw ? (JSON.parse(raw) as DayState) : null
  } catch {
    return null
  }
}

// The day's state for this phone. `key` is the current day; a stored state for another
// day is ignored. The step is squared with the server: once the Mayor is elected the
// election steps are over, and a Rewind back before the election brings them back.
// `mayorDone` is null while the event log is still catching up (then nothing is squared).
export function useDayState(gameId: string, key: string, firstDay: boolean, mayorDone: boolean | null) {
  const [state, setState] = useState<DayState>(() => {
    const s = load(gameId)
    return s && s.key === key ? s : freshDay(key, firstDay)
  })
  let s = state.key === key ? state : freshDay(key, firstDay)
  if (firstDay && mayorDone === true && ['cands', 'speech', 'vote'].includes(s.step)) s = { ...s, step: 'result' }
  if (firstDay && mayorDone === false && ['result', 'news', 'done'].includes(s.step)) s = freshDay(key, firstDay)
  const set = (next: DayState) => {
    setState(next)
    try {
      localStorage.setItem(storeKey(gameId), JSON.stringify(next))
    } catch {
      // storage blocked: a reload starts the day's opening again
    }
  }
  return [s, set] as const
}
