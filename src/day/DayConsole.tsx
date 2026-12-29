import { useEffect, useState, type ReactNode } from 'react'
import { Screen, TopBar } from '../kit/Screen'
import { Holder, Say, Do, Why, useGuide, setGuide } from '../kit/Say'
import { MainButton, BackButton, AltButton, ArmButton } from '../kit/Buttons'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { SeatCircle, CentreSmall, CentreBig, CentreHint, type SeatLook } from '../kit/SeatCircle'
import { TimerBar, useCountdown, fmtTime } from '../kit/Timer'
import { useSkin, skinFor } from '../kit/skin'
import { HouseRules } from '../setup/HouseRules'
import { loadSetup } from '../setup/setupState'
import { advancePhase, electMayorCounts, fetchDayNews, publishNews, recordSpeakingRound, resolveVoteCounts } from '../lib/games'
import { gameSettings } from '../lib/settings'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card, NewsItem } from '../types'
import { roman } from '../night/NightFalls'
import { PlayersAndCards } from '../night/NightConsole'
import { DayPowers, dayPowersLabel } from './DayPowers'
import { newsLines } from './news'
import { useWin } from '../lib/win'
import { WinBanner, EndGameButton, EndGamePanel } from './EndGame'
import { AFTER_NEWS, type DayState, type DayStep } from './dayState'

// The GM's day (DESIGN.md §0, the day; prototype design/prototypes/day.html): the Mayor
// election on Day I, the night's news, then (stage 4b) who starts, the speaking round,
// free discussion, the Mayor's accusation, the counted vote and the cast out. Owed
// dying shots and the win banner still use the old screens until stage 5 (PlayView
// steps in while a shot is owed). GM-screen only.

const SPEECH = 30 // seconds per candidate (GAME_RULES: Mayor election)
const DEFENCE = 30 // the accused's defence (GAME_RULES: Mayor)
const DISCUSS = 120 // the free discussion after a speaking round (prototype: 2:00)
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
  today,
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
  today: Today // how today's vote went, from the server's log
  onBreaks: () => void // back to Day breaks
  onRewind?: () => void
  onLeave: () => void
}) {
  useSkin(skinFor(game.scenario))
  const guide = useGuide()
  const [menu, setMenu] = useState<null | 'root' | 'players' | 'rules' | 'end'>(null)
  const win = useWin(game, cards, roles)
  const [powers, setPowers] = useState(false)
  const powersLabel = dayPowersLabel(players, cards, roles, priestUsed)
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
  // Who sits out: the candidates in round 1; in the tie-break only the tied ones, so a
  // candidate who dropped out after round 1 votes again (Tim, 29 Dec).
  const sitOut = day.round === 1 ? day.cands : day.tied
  const voters = living.filter((p) => !sitOut.includes(p.id)).length
  const counted = Object.values(day.counts).reduce((a, b) => a + b, 0)
  const left = voters - counted
  const top = Math.max(0, ...list.map((id) => day.counts[id] ?? 0))
  const leaders = top > 0 ? list.filter((id) => (day.counts[id] ?? 0) === top) : []
  const winner = leaders.length === 1 ? leaders[0] : null
  const speechKey = `${day.round}-${day.speech}`
  // Timers survive closing the app, per game and day (Tim, 29 Dec).
  const timerScope = `${game.id}:${day.key}`
  const timer = useCountdown(SPEECH, speechKey, step === 'speech' && !paused, timerScope)

  // ── the rest of the day (stage 4b) ──
  const rules = gameSettings(game)
  const roundRobin = rules.discussion_mode === 'round_robin'
  const mayorId = game.mayor_player_id
  const mayorAlive = !!mayorId && alive(mayorId) > 0
  const maxSeat = Math.max(0, ...players.map((p) => p.seat ?? 0))
  const livingSeats = living.map((p) => p.seat).filter((x): x is number => x != null)
  const order: number[] = []
  if (day.first != null)
    for (let k = 0; k < maxSeat; k++) {
      const s = ((((day.first - 1 + day.dir * k) % maxSeat) + maxSeat) % maxSeat) + 1
      if (livingSeats.includes(s)) order.push(s)
    }
  const speakT = useCountdown(rules.speaking_seconds, `sp-${day.speaker}`, step === 'speaking' && !paused, timerScope)
  const roundT = useCountdown(rules.round_seconds, `round-${day.key}`, step === 'speaking' && !paused, timerScope)
  const shortTotal = step === 'defence' ? DEFENCE : roundRobin ? DISCUSS : rules.round_seconds
  const shortT = useCountdown(shortTotal, `short-${step}`, (step === 'talk' || step === 'defence') && !paused, timerScope)
  const afterNews: DayStep = roundRobin ? 'start' : 'talk'
  const afterTalk: DayStep = mayorAlive ? 'accuse' : 'dvote'

  // the counted vote: everyone alive may vote; the bar is a third of the living, rounded up
  const vVoters = living.length
  const vCounted = Object.values(day.vcounts).reduce((a, b) => a + b, 0)
  const vLeft = vVoters - vCounted
  const bar = Math.ceil(vVoters / 3)
  // A standing accusation is the Mayor's vote on the accused (Tim, 2026-11-28): one hand
  // there from the start, worth 1½, and it can't be taken off.
  const halfOn = day.stands && !!day.accused
  const floor = (id: string) => (halfOn && id === day.accused ? 1 : 0)
  const tally = (id: string) => (day.vcounts[id] ?? 0) + (halfOn && id === day.accused ? 0.5 : 0)
  const voted = Object.keys(day.vcounts).filter((id) => (day.vcounts[id] ?? 0) > 0 && alive(id) > 0)
  const vTop = Math.max(0, ...voted.map(tally))
  const vLeaders = vTop > 0 ? voted.filter((id) => tally(id) === vTop) : []
  const castOut = vLeaders.length === 1 && vTop >= bar ? vLeaders[0] : null
  const vcount = (d: 1 | -1) => {
    const id = day.vcur
    if (!id) return
    const k = (day.vcounts[id] ?? 0) + d
    if (k < floor(id) || (d > 0 && vLeft <= 0)) return
    go({ vcounts: { ...day.vcounts, [id]: k } })
  }
  async function submitVote() {
    setBusy(true)
    setError(null)
    try {
      const sent = Object.fromEntries(Object.entries(day.vcounts).filter(([id, k]) => k > 0 && alive(id) > 0))
      await resolveVoteCounts(game.id, sent, day.accused, halfOn)
      go({ step: 'out' })
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  async function nightFalls() {
    setBusy(true)
    setError(null)
    try {
      await advancePhase(game.id)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  // The next speaker, keeping the time each one used for the timeline.
  function nextSpeaker() {
    const id = atSeat(order[day.speaker])?.id
    const times = id ? { ...day.times, [id]: rules.speaking_seconds - speakT.left } : day.times
    if (day.speaker < order.length - 1) return go({ speaker: day.speaker + 1, times })
    const first = atSeat(order[0])?.id
    if (first)
      recordSpeakingRound(game.id, { first, direction: day.dir === 1 ? 'cw' : 'ccw', allotted: rules.speaking_seconds, times }).catch(() => {
        // non-fatal: the round still happened at the table
      })
    go({ step: 'talk', times })
  }
  // "The first card of player 5 was killed" (the news's wording) for whoever was cast out.
  const cardLine = (pid: string) => {
    const k = seatOf(pid)
    const lost = cards.filter((c) => c.player_id === pid && c.killed).length
    return lost >= 2
      ? `The second card of player ${k} was killed, therefore player ${k} is out.`
      : `The first card of player ${k} was killed.`
  }

  async function elect(mayor: string | null, counts: Record<string, number>) {
    setBusy(true)
    setError(null)
    try {
      // The server checks the hands against the living non-candidates of this round.
      const sent = Object.fromEntries(Object.entries(counts).filter(([id, k]) => k > 0 && list.includes(id)))
      await electMayorCounts(game.id, list, sent, mayor)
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
        <b>{day.round === 1 ? 'Only non-candidates vote' : 'All but the tied candidates vote'}</b> ·{' '}
        <span data-testid="hands-left">{left} of {voters}</span> hands left
      </>
    )
    say = [day.round === 1 ? 'Everyone not running: point at your Mayor.' : 'Everyone but the tied candidates: point at your Mayor.']
    doText = 'Tap a candidate, then count the hands pointing at them with − and +. Then the next candidate.'
    why = ['What if it’s a tie?', 'The tied candidates speak again for 30 seconds and everyone votes once more. A second tie means no Mayor this game.']
    const cur = day.current
    body = (
      <SeatCircle
        seats={seats}
        turn={turn}
        look={(s) => {
          const id = atSeat(s)?.id ?? ''
          return id === cur ? 'chosen' : list.includes(id) ? 'cand' : 'faded'
        }}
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
      <MainButton testid="day-action" disabled={!news} onClick={() => go({ step: afterNews })}>
        Done · next: {after}
      </MainButton>
    )
    back = firstDay ? <BackButton to="the result" onClick={() => go({ step: 'result' })} /> : <BackButton to="Day breaks" onClick={onBreaks} />
  } else if (step === 'start') {
    holder = mayorAlive ? (
      <>
        <b>Seat {seatOf(mayorId)} is Mayor</b> · they choose who starts
      </>
    ) : (
      <>
        <b>Who starts?</b> · the table agrees
      </>
    )
    say = [mayorAlive ? 'Mayor, who starts, and which way round?' : 'Who starts, and which way round?']
    doText = 'Tap the first speaker. The arrow shows the way round; Change order flips it.'
    why = ['Why does the Mayor choose?', 'Controlling who speaks when is the Mayor’s first power. Without a Mayor, the table agrees.']
    body = (
      <SeatCircle
        seats={seats}
        turn={turn}
        arrow={{ dir: day.dir, from: day.first ?? undefined }}
        look={(s) => (s === day.first ? 'chosen' : undefined)}
        canTap={(s) => livingSeats.includes(s)}
        onTap={(s) => go({ first: day.first === s ? null : s })}
        centre={(compact) => (
          <button
            type="button"
            data-testid="change-order"
            aria-label={`Change order. Now ${day.dir === 1 ? 'clockwise' : 'counter-clockwise'}${order[1] ? `, next is seat ${order[1]}` : ''}.`}
            onClick={() => go({ dir: day.dir === 1 ? -1 : 1 })}
            className={`min-h-11 rounded-full border border-soft bg-raised font-bold text-ink ${
              compact ? 'px-2 text-[13px] leading-tight' : 'whitespace-nowrap px-3 text-sm'
            }`}
          >
            Change order
          </button>
        )}
      />
    )
    main = (
      <MainButton testid="day-action" disabled={day.first == null} onClick={() => go({ step: 'speaking', speaker: 0, times: {} })}>
        {day.first == null ? 'Tap who starts' : `Start the round · ${fmtTime(rules.speaking_seconds)} each`}
      </MainButton>
    )
    back = <BackButton to="the news" onClick={() => go({ step: 'news' })} />
  } else if (step === 'speaking') {
    const s = order[day.speaker]
    const last = day.speaker >= order.length - 1
    timed = true
    holder = (
      <b>
        Speaker {day.speaker + 1} of {order.length}
      </b>
    )
    say = [`Player ${s}, you have the floor.`]
    doText = 'The timer only helps you: it never stops anyone. Move on when they’re done.'
    body = (
      <>
        <SeatCircle
          seats={seats}
          turn={turn}
          ring={speakT.fraction}
          look={(k) => (k === s ? 'chosen' : order.indexOf(k) >= 0 && order.indexOf(k) < day.speaker ? 'spoken' : undefined)}
          centre={(compact) => (
            <>
              {!compact && <CentreSmall>seat {s}</CentreSmall>}
              <span data-testid="speak-time" className={`font-bold leading-none tabular-nums ${compact ? 'text-[30px]' : 'text-[40px]'}`} role="timer">
                {fmtTime(speakT.left)}
              </span>
            </>
          )}
        />
        <p className="m-0 text-center text-sm text-soft">
          Whole round: <span className="tabular-nums">{fmtTime(roundT.left)}</span> left
        </p>
      </>
    )
    main = (
      <MainButton testid="day-action" onClick={nextSpeaker}>
        {last ? `Free discussion · ${fmtTime(DISCUSS)}` : `Next speaker: seat ${order[day.speaker + 1]}`}
      </MainButton>
    )
    back =
      day.speaker > 0 ? (
        <BackButton to="the last speaker" onClick={() => go({ speaker: day.speaker - 1 })} />
      ) : (
        <BackButton to="who starts" onClick={() => go({ step: 'start' })} />
      )
  } else if (step === 'talk') {
    timed = true
    holder = (
      <>
        <b>Free discussion</b> · anyone may speak
      </>
    )
    say = ['The floor is open.']
    body = <TimerBar label="Discussion" left={shortT.left} total={shortTotal} big />
    main = (
      <MainButton testid="day-action" onClick={() => go({ step: afterTalk, vcounts: {}, vcur: null, stands: false })}>
        Done · next: {mayorAlive ? 'the accusation' : 'the vote'}
      </MainButton>
    )
    back = roundRobin ? (
      <BackButton to="the speaking round" onClick={() => go({ step: 'speaking', speaker: Math.max(0, order.length - 1) })} />
    ) : (
      <BackButton to="the news" onClick={() => go({ step: 'news' })} />
    )
  } else if (step === 'accuse') {
    const a = day.accused
    holder = (
      <>
        <b>The Mayor may accuse one player</b> · optional
      </>
    )
    say = ['Mayor, do you want to accuse someone?']
    doText = 'Tap the seat the Mayor names, or skip if they don’t.'
    why = ['What does an accusation do?', 'The accused gets 30 seconds to defend. If the Mayor lets it stand, the Mayor’s vote against them counts 1½, which can break a tie.']
    body = (
      <SeatCircle
        seats={seats}
        turn={turn}
        look={(s) => (atSeat(s)?.id === a ? 'chosen' : undefined)}
        canTap={(s) => livingSeats.includes(s) && atSeat(s)?.id !== mayorId}
        onTap={(s) => {
          const id = atSeat(s)?.id ?? null
          go({ accused: id === a ? null : id })
        }}
        centre={
          a ? (
            <>
              <CentreSmall>Accused</CentreSmall>
              <CentreBig>{seatOf(a)}</CentreBig>
            </>
          ) : (
            <CentreHint>Tap the accused</CentreHint>
          )
        }
      />
    )
    main = a ? (
      <MainButton testid="day-action" onClick={() => go({ step: 'defence' })}>
        Accuse seat {seatOf(a)} · {DEFENCE} s defence
      </MainButton>
    ) : (
      <MainButton testid="day-action" onClick={() => go({ step: 'dvote', stands: false, vcounts: {}, vcur: null })}>
        No accusation · next: the vote
      </MainButton>
    )
    back = <BackButton to="the discussion" onClick={() => go({ step: 'talk' })} />
  } else if (step === 'defence') {
    timed = true
    holder = (
      <b>Seat {seatOf(day.accused)} is accused</b>
    )
    say = [`Player ${seatOf(day.accused)}, you have ${DEFENCE} seconds to defend yourself.`]
    body = <TimerBar label="Defence" left={shortT.left} total={DEFENCE} big />
    main = (
      <MainButton testid="day-action" onClick={() => go({ step: 'stands' })}>
        Defence over
      </MainButton>
    )
    back = <BackButton to="the accusation" onClick={() => go({ step: 'accuse' })} />
  } else if (step === 'stands') {
    holder = <b>The Mayor decides</b>
    say = ['Mayor, does your accusation stand?']
    body = (
      <Do>
        If it stands, the Mayor’s vote goes on player {seatOf(day.accused)} and counts 1½. The Mayor can’t vote for anyone else.
      </Do>
    )
    main = (
      <>
        <MainButton testid="day-action" onClick={() => go({ step: 'dvote', stands: true, vcounts: day.accused ? { [day.accused]: 1 } : {}, vcur: day.accused })}>
          It stands
        </MainButton>
        <AltButton testid="day-alt" onClick={() => go({ step: 'dvote', stands: false, vcounts: {}, vcur: day.accused })}>
          It doesn’t stand
        </AltButton>
      </>
    )
    back = <BackButton to="the defence" onClick={() => go({ step: 'defence' })} />
  } else if (step === 'dvote') {
    const cur = day.vcur
    holder = (
      <>
        <b>Bar: {bar} votes</b> · <span data-testid="hands-left">{vLeft} of {vVoters}</span> hands left
        {day.stands && day.accused && ` · the Mayor’s 1½ is on seat ${seatOf(day.accused)}`}
      </>
    )
    say = ['Everyone, vote now.']
    doText = 'Everyone points at the player they want out at the same time, or keeps their hand down. Tap a player who got votes and count the hands with − and +; then the next player.'
    why = ['Who is cast out?', `Only the single player with the most votes, and only if they reach the bar: a third of the living players, rounded up (${bar}). A tie casts no one out.`]
    body = (
      <>
        <SeatCircle
          seats={seats}
          turn={turn}
          look={(s) => (atSeat(s)?.id === cur ? 'chosen' : undefined)}
          canTap={(s) => livingSeats.includes(s)}
          onTap={(s) => go({ vcur: atSeat(s)?.id ?? null })}
          badge={(s) => {
            const id = atSeat(s)?.id ?? ''
            return tally(id) ? { text: half(tally(id)), mine: id === cur } : null
          }}
          centre={cur ? <Counter seat={seatOf(cur)} value={day.vcounts[cur] ?? 0} min={floor(cur)} canPlus={vLeft > 0} onStep={vcount} /> : <CentreHint>tap a player</CentreHint>}
        />
      </>
    )
    note = castOut ? (
      <>
        <b>Seat {seatOf(castOut)} is cast out</b> · {half(vTop)} votes, bar {bar}
      </>
    ) : vLeaders.length > 1 ? (
      <>
        <b>Tie</b> · seats {join(vLeaders.map(seatOf).filter((x): x is number => x != null))} at {half(vTop)}: no one is cast out
      </>
    ) : vLeaders.length === 1 ? (
      <>
        <b>
          Seat {seatOf(vLeaders[0])} · {half(vTop)}
        </b>{' '}
        · below the bar of {bar}: no one is cast out
      </>
    ) : (
      <>
        No votes yet · the bar is <b>{bar}</b>
      </>
    )
    main = castOut ? (
      <ArmButton main kill testid="day-action" armed={`Tap again: seat ${seatOf(castOut)} loses a card`} onConfirm={submitVote}>
        Cast out seat {seatOf(castOut)}
      </ArmButton>
    ) : (
      <MainButton testid="day-action" disabled={busy} onClick={submitVote}>
        No one is cast out
      </MainButton>
    )
    back = mayorAlive ? (
      day.accused ? (
        <BackButton to="the Mayor’s decision" onClick={() => go({ step: 'stands' })} />
      ) : (
        <BackButton to="the accusation" onClick={() => go({ step: 'accuse' })} />
      )
    ) : (
      <BackButton to="the discussion" onClick={() => go({ step: 'talk' })} />
    )
  } else if (step === 'out') {
    const who = today.curse ?? today.eliminated
    if (today.curse) {
      holder = (
        <>
          <b>The Blood Moon curse</b> · seat {seatOf(today.curse)} holds until dawn
        </>
      )
      say = ['The village has decided. Nothing happens.']
      doText = 'Tonight the last wolf makes one final kill, then dies at dawn.'
    } else if (today.eliminated) {
      holder = (
        <b>
          Seat {seatOf(today.eliminated)} {alive(today.eliminated) > 0 ? 'loses a card' : 'is out'}
        </b>
      )
      say = [`The village has decided. ${cardLine(today.eliminated)}`]
    } else {
      holder = <b>No one is cast out</b>
      say = ['The village could not agree. No one is cast out.']
    }
    body = <SeatCircle seats={seats} turn={turn} look={(s): SeatLook | undefined => (who && atSeat(s)?.id === who ? 'hit' : undefined)} />
    main = (
      <MainButton testid="day-action" disabled={busy} onClick={nightFalls}>
        Night falls
      </MainButton>
    )
  }

  // A team has won (stage 5a, D33): from the news on, the win leads and the main
  // button ends the game; the rest of the day can't follow.
  const winNow = win && (step === 'news' || AFTER_NEWS.includes(step)) ? win : null
  if (winNow) main = <EndGameButton game={game} win={winNow} />

  const moons = firstDay ? DAY1 : DAYN
  const stage = ['start', 'speaking', 'talk'].includes(step) ? 'Speaking' : ['accuse', 'defence', 'stands'].includes(step) ? 'Accusation' : ['dvote', 'out'].includes(step) ? 'Vote' : step === 'news' ? 'News' : 'Mayor'
  const moon = Math.max(0, moons.indexOf(stage))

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
            {error && (
              <p data-testid="day-error" className="m-0 text-center text-ink">
                {error}
              </p>
            )}
            {main}
            {timed && (
              <AltButton testid="day-pause" onClick={() => setPaused((p) => !p)}>
                {paused ? 'Resume' : 'Pause'}
              </AltButton>
            )}
            {back}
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
        {winNow && <WinBanner win={winNow} />}
        {body}
      </Screen>
      <DayPowers game={game} players={players} cards={cards} roles={roles} priestUsed={priestUsed} show={powers} onClose={() => setPowers(false)} />
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          {menu === 'root' && (
            <>
              {powersLabel && (
                <SheetItem
                  title={powersLabel}
                  sub="Someone uses a day power · for your eyes only"
                  onClick={() => {
                    setMenu(null)
                    setPowers(true)
                  }}
                />
              )}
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
              <SheetItem title="End the game" sub="For everyone: then every card is shown" onClick={() => setMenu('end')} />
              <SheetItem title="Back to Your games" sub="The game waits for you in the list" onClick={onLeave} />
            </>
          )}
          {menu === 'players' && (
            <SheetPanel title="Players and cards" onClose={() => setMenu(null)}>
              <PlayersAndCards players={players} cards={cards} roles={roles} mayorId={game.mayor_player_id} />
            </SheetPanel>
          )}
          {menu === 'end' && <EndGamePanel game={game} win={win} onClose={() => setMenu(null)} />}
          {menu === 'rules' && (
            <SheetPanel title="House rules" onClose={() => setMenu(null)}>
              <HouseRules deck={game.deck ?? {}} settings={gameSettings(game)} />
            </SheetPanel>
          )}
        </Sheet>
      )}
    </div>
  )
}

// How today's vote went, from the server's log (PlayView reads it).
export type Today = {
  eliminated: string | null // cast out by the vote
  curse: string | null // voted out but held until dawn by the Blood Moon curse
}

// 2½, ½, 3
const half = (x: number) => (x % 1 ? `${x >= 1 ? Math.floor(x) : ''}½` : String(x))

// Counting one seat's hands, in the centre of the circle: + above, the count, − below.
function Counter({ seat, value, min = 0, canPlus, onStep }: { seat?: number | null; value: number; min?: number; canPlus: boolean; onStep: (d: 1 | -1) => void }) {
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
      <button type="button" data-testid="hand-minus" aria-label="One vote fewer" disabled={value <= min} onClick={() => onStep(-1)} className={btn}>
        −
      </button>
    </>
  )
}
