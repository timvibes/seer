import { useState } from 'react'

// Where the GM is in the day's opening (D27 stage 4a), kept on this phone so a reload
// mid-election doesn't lose the candidates or the count. What's settled (the Mayor
// election) lives on the server; this is only the way there.
//
// Day I: cands → speech → vote (→ speech → vote, the tie-break) → result → news → …
// Every day, after the news (stage 4b): start → speaking → talk → accuse → defence →
// stands → dvote → out. Free speech skips start and speaking; no living Mayor skips
// the accusation. 'done' is the old hand-over to the pre-redesign screens.

export type DayStep =
  | 'cands' | 'speech' | 'vote' | 'result' | 'news'
  | 'start' | 'speaking' | 'talk' | 'accuse' | 'defence' | 'stands' | 'dvote' | 'out'
  | 'done'
export const AFTER_NEWS: DayStep[] = ['start', 'speaking', 'talk', 'accuse', 'defence', 'stands', 'dvote', 'out']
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
  // the speaking round
  first: number | null // the first speaker's seat
  dir: 1 | -1 // 1 = up the seat numbers (clockwise)
  speaker: number // whose turn, in the round's order
  times: Record<string, number> // seconds each speaker used, recorded at the end
  // the accusation and the vote
  accused: string | null
  stands: boolean // the Mayor's accusation stood: their hand on the accused counts 1½
  vcounts: Record<string, number> // hands per player in the day vote
  vcur: string | null // the player being counted
  half: boolean // "The Mayor is among them · +½"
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
  first: null,
  dir: 1,
  speaker: 0,
  times: {},
  accused: null,
  stands: false,
  vcounts: {},
  vcur: null,
  half: false,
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
// Likewise the vote: once today's vote is on the server the day
// is at its end, and a Rewind back before it returns to the count.
// `mayorDone`/`voteDone` are null while the event log is still catching up (then nothing is squared).
export function useDayState(gameId: string, key: string, firstDay: boolean, mayorDone: boolean | null, voteDone: boolean | null) {
  const [state, setState] = useState<DayState>(() => {
    const s = load(gameId)
    return s && s.key === key ? { ...freshDay(key, firstDay), ...s } : freshDay(key, firstDay)
  })
  let s = state.key === key ? state : freshDay(key, firstDay)
  if (firstDay && mayorDone === true && ['cands', 'speech', 'vote'].includes(s.step)) s = { ...s, step: 'result' }
  if (firstDay && mayorDone === false && ['result', 'news', 'done', ...AFTER_NEWS].includes(s.step)) s = freshDay(key, firstDay)
  if (voteDone === true && AFTER_NEWS.includes(s.step) && s.step !== 'out') s = { ...s, step: 'out' }
  if (voteDone === false && s.step === 'out') s = { ...s, step: 'dvote' }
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
