import { useEffect, useState, type ReactNode } from 'react'
import { Screen, TopBar } from '../kit/Screen'
import { Holder, Say, Do, Why, useGuide, setGuide } from '../kit/Say'
import { MainButton, BackButton, AltButton } from '../kit/Buttons'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { SeatCircle, CentreSmall, CentreBig, CentreHint, type SeatLook } from '../kit/SeatCircle'
import { TimerBar, useCountdown } from '../kit/Timer'
import { useSkin, skinFor } from '../kit/skin'
import { HouseRules } from '../setup/HouseRules'
import { loadSetup } from '../setup/setupState'
import { electMayorCounts, fetchDayNews, publishNews } from '../lib/games'
import { gameSettings } from '../lib/settings'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card, NewsItem } from '../types'
import { roman } from '../night/NightFalls'
import { PlayersAndCards } from '../night/NightConsole'
import { DayPowers } from './DayPowers'
import { newsLines } from './news'
import type { DayState } from './dayState'

// The GM's day, first half (DESIGN.md §0, the day; prototype design/prototypes/day.html):
// the Mayor election on Day I, then the night's news. The rest of the day still uses
// the old screens until stage 4b. GM-screen only.

const SPEECH = 30 // seconds per candidate (GAME_RULES: Mayor election)
const DAY1 = ['Mayor', 'News', 'Speaking', 'Accusation', 'Vote']
const DAYN = ['News', 'Speaking', 'Accusation', 'Vote']
const join = (xs: (string | number)[]) =>
  xs.length <= 1 ? String(xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`

export function DayConsole({
  game,
  players,
  cards,
  roles,
  day,
  setDay,
  priestUsed,
  after,
  onBreaks,
  onRewind,
  onLeave,
}: {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
  day: DayState
  setDay: (d: DayState) => void
  priestUsed: boolean
  after: string // what follows the news: "the speaking round"
  onBreaks: () => void // back to Day breaks
  onRewind?: () => void
  onLeave: () => void
}) {
  useSkin(skinFor(game.scenario))
  const guide = useGuide()
  const [menu, setMenu] = useState<null | 'root' | 'players' | 'rules'>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)
  const [news, setNews] = useState<NewsItem[] | null>(null)

  const n = game.phase_number ?? 1
  const firstDay = n === 1
  const step = day.step
  const byId = (id: string | null | undefined) => players.find((p) => p.id === id)
  const seatOf = (id: string | null | undefined) => byId(id)?.seat
  const atSeat = (k: number) => players.find((p) => p.seat === k)
  const alive = (pid: string) => cards.filter((c) => c.player_id === pid && !c.killed).length
  const living = players.filter((p) => alive(p.id) > 0)
  const go = (patch: Partial<DayState>) => {
    setError(null)
    setPaused(false)
    setDay({ ...day, ...patch })
  }

  // The news: worked out on the server; opening it lets the phones show it too.
  useEffect(() => {
    if (step !== 'news') return
    let on = true
    publishNews(game.id).catch(() => {})
    fetchDayNews(game.id)
      .then((x) => on && setNews(x ?? []))
      .catch((e) => on && setError((e as Error).message))
    return () => {
      on = false
    }
  }, [step, game.id, game.committed_seq])

  // ── the Mayor election ──
  const cands = day.cands.filter((id) => alive(id) > 0)
  const list = day.round === 1 ? cands : day.tied.filter((id) => alive(id) > 0)
  const voters = living.filter((p) => !day.cands.includes(p.id)).length
  const counted = Object.values(day.counts).reduce((a, b) => a + b, 0)
  const left = voters - counted
  const top = Math.max(0, ...list.map((id) => day.counts[id] ?? 0))
  const leaders = top > 0 ? list.filter((id) => (day.counts[id] ?? 0) === top) : []
  const winner = leaders.length === 1 ? leaders[0] : null
  const speechKey = `${day.round}-${day.speech}`
  const timer = useCountdown(SPEECH, speechKey, step === 'speech' && !paused)

  async function elect(mayor: string | null, counts: Record<string, number>) {
    setBusy(true)
    setError(null)
    try {
      const sent = Object.fromEntries(Object.entries(counts).filter(([id, k]) => k > 0 && cands.includes(id)))
      await electMayorCounts(game.id, cands, sent, mayor)
      go({ step: 'result' })
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const count = (d: 1 | -1) => {
    const id = day.current
    if (!id) return
    const k = (day.counts[id] ?? 0) + d
    if (k < 0 || (d > 0 && left <= 0)) return
    go({ counts: { ...day.counts, [id]: k } })
  }

  // ── each screen: holder, lines to say, guide, body, buttons ──
  let holder: ReactNode = null
  let say: string[] = []
  let doText = ''
  let why: [string, string] | null = null
  let body: ReactNode = null
  let note: ReactNode = null
  let main: ReactNode = null
  let back: ReactNode = null
  let timed = false

  const seats = players
    .filter((p) => p.seat != null)
    .sort((a, b) => a.seat! - b.seat!)
    .map((p) => ({ n: p.seat!, cards: Math.min(2, alive(p.id)) as 0 | 1 | 2, mayor: p.id === game.mayor_player_id }))
  const turn = loadSetup(game.id)?.turn ?? 0

  if (step === 'cands') {
    const k = cands.length
    holder = (
      <>
        <b>The Mayor election</b> · only on Day I
      </>
    )
    say = ['Who wants to be Mayor? Raise your hand.']
    doText = 'Tap the seat of everyone who raises a hand. Tap again to take someone off.'
    why = ['Who votes?', 'Only the players who don’t run. The candidates give a short speech each, then the others point at their Mayor.']
    body = (
      <SeatCircle
        seats={seats}
        turn={turn}
        look={(s) => (day.cands.includes(atSeat(s)?.id ?? '') ? 'chosen' : undefined)}
        canTap={() => true}
        onTap={(s) => {
          const id = atSeat(s)?.id
          if (!id) return
          go({ cands: day.cands.includes(id) ? day.cands.filter((x) => x !== id) : [...day.cands, id] })
        }}
        centre={
          k ? (
            <>
              <CentreBig>{k}</CentreBig>
              <CentreHint>candidate{k === 1 ? '' : 's'}</CentreHint>
            </>
          ) : (
            <CentreHint>Tap each candidate</CentreHint>
          )
        }
      />
    )
    main =
      k >= 2 ? (
        <MainButton testid="day-action" onClick={() => go({ step: 'speech', round: 1, speech: 0, counts: {}, current: null, tied: [] })}>
          Start the speeches · {SPEECH} s each
        </MainButton>
      ) : k === 1 ? (
        <MainButton testid="day-action" disabled={busy} onClick={() => elect(cands[0], {})}>
          Make seat {seatOf(cands[0])} Mayor
        </MainButton>
      ) : (
        <MainButton testid="day-action" disabled={busy} onClick={() => elect(null, {})}>
          No one runs · no Mayor
        </MainButton>
      )
    back = <BackButton to="Day breaks" onClick={onBreaks} />
  } else if (step === 'speech') {
    const last = day.speech >= list.length - 1
    const s = seatOf(list[day.speech])
    timed = true
    holder = (
      <>
        <b>
          Candidate {day.speech + 1} of {list.length}
        </b>
        {day.round === 2 && ' · the tie-break'}
      </>
    )
    say = [`Player ${s}, you have ${SPEECH} seconds.`]
    doText = 'The timer only helps you: it never stops anyone. Move on when they’re done.'
    body = <TimerBar label={`Seat ${s} · speech`} left={timer.left} total={SPEECH} big />
    main = last ? (
      <MainButton testid="day-action" onClick={() => go({ step: 'vote', current: null })}>
        {day.round === 1 ? 'Start the vote' : 'Vote again'}
      </MainButton>
    ) : (
      <MainButton testid="day-action" onClick={() => go({ speech: day.speech + 1 })}>
        Next candidate: seat {seatOf(list[day.speech + 1])}
      </MainButton>
    )
    back =
      day.speech > 0 ? (
        <BackButton to="the last speech" onClick={() => go({ speech: day.speech - 1 })} />
      ) : day.round === 2 ? (
        <BackButton to="the Mayor vote" onClick={() => go({ step: 'vote', round: 1, tied: [], counts: day.firstCounts, current: null })} />
      ) : (
        <BackButton to="the candidates" onClick={() => go({ step: 'cands' })} />
      )
  } else if (step === 'vote') {
    holder = (
      <>
        <b>Only non-candidates vote</b> · <span data-testid="hands-left">{left} of {voters}</span> hands left
      </>
    )
    say = ['Everyone not running: point at your Mayor.']
    doText = 'Tap a candidate, then count the hands pointing at them with − and +. Then the next candidate.'
    why = ['What if it’s a tie?', 'The tied candidates speak again for 30 seconds and everyone votes once more. A second tie means no Mayor this game.']
    const cur = day.current
    body = (
      <SeatCircle
        seats={seats}
        turn={turn}
        look={(s) => (atSeat(s)?.id === cur ? 'chosen' : undefined)}
        canTap={(s) => list.includes(atSeat(s)?.id ?? '')}
        onTap={(s) => go({ current: atSeat(s)?.id ?? null })}
        badge={(s) => {
          const id = atSeat(s)?.id ?? ''
          return day.counts[id] ? { text: String(day.counts[id]), mine: id === cur } : null
        }}
        centre={cur ? <Counter seat={seatOf(cur)} value={day.counts[cur] ?? 0} canPlus={left > 0} onStep={count} /> : <CentreHint>tap a candidate</CentreHint>}
      />
    )
    note = winner ? (
      <>
        <b>Seat {seatOf(winner)}</b> has the most votes.
      </>
    ) : leaders.length > 1 ? (
      <>
        <b>Tied</b> between seats {join(leaders.map(seatOf).filter((x): x is number => x != null))}.
      </>
    ) : (
      'No votes counted yet.'
    )
    main = winner ? (
      <MainButton testid="day-action" disabled={busy} onClick={() => elect(winner, day.counts)}>
        Make seat {seatOf(winner)} Mayor
      </MainButton>
    ) : day.round === 1 ? (
      <MainButton
        testid="day-action"
        disabled={!leaders.length}
        onClick={() => go({ step: 'speech', round: 2, tied: leaders, speech: 0, firstCounts: day.counts, counts: {}, current: null })}
      >
        {leaders.length ? `Tie: ${SPEECH} s again for seats ${join(leaders.map(seatOf).filter((x): x is number => x != null))}` : 'No votes yet'}
      </MainButton>
    ) : (
      <MainButton testid="day-action" disabled={busy} onClick={() => elect(null, day.counts)}>
        Still tied: no Mayor this game
      </MainButton>
    )
    back = <BackButton to="the speeches" onClick={() => go({ step: 'speech', speech: Math.max(0, list.length - 1) })} />
  } else if (step === 'result') {
    const m = game.mayor_player_id
    holder = m ? (
      <>
        <b>Seat {seatOf(m)} is Mayor</b> for the whole game
      </>
    ) : (
      <>
        <b>No Mayor</b> this game
      </>
    )
    say = [m ? `Player ${seatOf(m)} is our Mayor.` : 'There is no Mayor this game.']
    body = <SeatCircle seats={seats} turn={turn} />
    main = (
      <MainButton testid="day-action" onClick={() => go({ step: 'news' })}>
        Done · next: the night’s news
      </MainButton>
    )
  } else if (step === 'news') {
    const hits = new Set((news ?? []).map((x) => x.seat))
    holder = (
      <>
        <b>The night’s news</b> · read it out
      </>
    )
    say = news ? newsLines(news) : []
    doText = 'Seat numbers only, never which card. Players who lost a card see their new card on their phone.'
    why = ['Why never say which card?', 'The table learns that a card died, not what it was. That is the heart of Double Werewolf.']
    body = <SeatCircle seats={seats} turn={turn} look={(s): SeatLook | undefined => (hits.has(s) ? 'hit' : undefined)} />
    main = (
      <MainButton testid="day-action" disabled={!news} onClick={() => go({ step: 'done' })}>
        Done · next: {after}
      </MainButton>
    )
    back = firstDay ? <BackButton to="the result" onClick={() => go({ step: 'result' })} /> : <BackButton to="Day breaks" onClick={onBreaks} />
  }

  const moons = firstDay ? DAY1 : DAYN
  const moon = firstDay && step !== 'news' ? 0 : firstDay ? 1 : 0

  return (
    <div className="fixed inset-0 z-10 bg-ground">
      <Screen
        top={
          <TopBar
            chapter={`Day ${roman(n)}`}
            step={moon}
            steps={moons.length}
            label={moons[moon]}
            labelTestid="day-step"
            onMenu={() => setMenu('root')}
          />
        }
        thumb={
          <>
            {note && (
              <p data-testid="day-note" className="m-0 text-center text-soft [&_b]:text-ink [@media(max-height:639px)]:hidden">
                {note}
              </p>
            )}
            {error && <p className="m-0 text-center text-ink">{error}</p>}
            {main}
            {timed && (
              <AltButton testid="day-pause" onClick={() => setPaused((p) => !p)}>
                {paused ? 'Resume' : 'Pause'}
              </AltButton>
            )}
            <div className="flex min-h-11 items-center justify-between gap-2">
              <span className="min-w-0 text-left leading-tight">{back}</span>
              <DayPowers game={game} players={players} cards={cards} roles={roles} priestUsed={priestUsed} />
            </div>
          </>
        }
      >
        <Holder testid="day-holder">{holder}</Holder>
        {say.length > 0 && (
          <div data-testid="day-say" className="flex flex-col gap-2">
            {say.map((l) => (
              <Say key={l}>“{l}”</Say>
            ))}
          </div>
        )}
        {doText && <Do>{doText}</Do>}
        {why && <Why q={why[0]}>{why[1]}</Why>}
        {body}
      </Screen>
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          {menu === 'root' && (
            <>
              <SheetItem title="Players and cards" sub="Every hand, for your eyes only" onClick={() => setMenu('players')} />
              <SheetItem
                title="Guide me"
                sub={guide ? 'On: what to do and why · tap to turn off' : 'Off: only the line to read · tap to turn on'}
                onClick={() => {
                  setGuide(!guide)
                  setMenu(null)
                }}
              />
              {onRewind && (
                <SheetItem
                  title="Rewind"
                  sub="Go back to an earlier step"
                  onClick={() => {
                    setMenu(null)
                    onRewind()
                  }}
                />
              )}
              <SheetItem title="House rules" sub="The rules this game uses" onClick={() => setMenu('rules')} />
              <SheetItem title="Leave for now" sub="The game waits for you on the start screen" onClick={onLeave} />
            </>
          )}
          {menu === 'players' && (
            <SheetPanel title="Players and cards" onClose={() => setMenu(null)}>
              <PlayersAndCards players={players} cards={cards} roles={roles} mayorId={game.mayor_player_id} />
            </SheetPanel>
          )}
          {menu === 'rules' && (
            <SheetPanel title="House rules" onClose={() => setMenu(null)}>
              <HouseRules deck={game.deck ?? {}} settings={gameSettings(game)} open={false} everything />
            </SheetPanel>
          )}
        </Sheet>
      )}
    </div>
  )
}

// Counting one seat's hands, in the centre of the circle: + above, the count, − below.
function Counter({ seat, value, canPlus, onStep }: { seat?: number | null; value: number; canPlus: boolean; onStep: (d: 1 | -1) => void }) {
  // the prototype's size: 48 × 40, a little smaller on a compact circle
  const btn =
    'flex h-10 w-12 flex-none items-center justify-center rounded-full border border-soft bg-raised text-[24px] font-bold leading-none text-ink disabled:opacity-30 group-data-[compact=true]:h-[34px] group-data-[compact=true]:w-11 group-data-[compact=true]:text-[20px]'
  return (
    <>
      <button type="button" data-testid="hand-plus" aria-label="One vote more" disabled={!canPlus} onClick={() => onStep(1)} className={btn}>
        +
      </button>
      <CentreSmall>seat {seat}</CentreSmall>
      <span data-testid="hand-count" className="contents">
        <CentreBig>{value}</CentreBig>
      </span>
      <button type="button" data-testid="hand-minus" aria-label="One vote fewer" disabled={value <= 0} onClick={() => onStep(-1)} className={btn}>
        −
      </button>
    </>
  )
}
