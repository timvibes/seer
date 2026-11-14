import { useState } from 'react'
import { useSkin, type SkinKey } from './skin'
import { Screen, TopBar } from './Screen'
import { Holder, Say, Do, Why, ActItOut, useGuide, setGuide } from './Say'
import { MainButton, AltButton, BackButton, ArmButton } from './Buttons'
import { Sheet, SheetItem, SheetPanel } from './Sheet'
import { SeatCircle, CentreSmall, CentreHint, CentreBig, CentreRole, type CircleSeat } from './SeatCircle'
import { useCountdown, fmtTime, TimerBar } from './Timer'

// A hidden test page for the redesign kit (DECISIONS D27, stage 1): open the app
// with ?kit to try every building block on a phone. Example: Gravewatch, 8 players.
const SEATS: CircleSeat[] = [
  { n: 1, cards: 2 },
  { n: 2, cards: 1 },
  { n: 3, cards: 2 },
  { n: 4, cards: 2, mayor: true },
  { n: 5, cards: 2 },
  { n: 6, cards: 1 },
  { n: 7, cards: 0 },
  { n: 8, cards: 2 },
]
const EVIL = [2, 4, 6]
const SCENES = [
  ['seer', 'A night call', 'Seer · pick a seat, see the answer'],
  ['guardian', 'Act it out', 'A call nobody can answer'],
  ['wolves', 'A killing call', 'Red button, two taps to confirm'],
  ['speaking', 'Speaking round', 'Arrow, Change order, timer ring'],
  ['vote', 'Counting votes', '− / + in the centre'],
  ['defence', 'A short timer', 'One big bar, counts on past zero'],
] as const
type Scene = (typeof SCENES)[number][0]

export function KitPage() {
  const [skin, setSkin] = useState<SkinKey>('grimm')
  useSkin(skin)
  const guide = useGuide()
  const [scene, setScene] = useState<Scene>('seer')
  const [menu, setMenu] = useState<null | 'root' | 'about'>(null)
  const [pick, setPick] = useState<number | null>(null)
  const [done, setDone] = useState('')
  const go = (s: Scene) => {
    setScene(s)
    setPick(null)
    setDone('')
    setMenu(null)
  }
  const i = SCENES.findIndex((s) => s[0] === scene)
  const next = SCENES[(i + 1) % SCENES.length]
  const prev = SCENES[(i + SCENES.length - 1) % SCENES.length]

  const body =
    scene === 'seer' ? (
      <SeerScene pick={pick} setPick={setPick} />
    ) : scene === 'guardian' ? (
      <>
        <Holder>
          <b>Guardian Angel is out</b> · Seat 7 · Gus held it
        </Holder>
        <Say>“Guardian, open your eyes. Who do you want to protect this night?”</Say>
        <ActItOut>Read it the same way, and wait as if someone were choosing. Nothing to tap.</ActItOut>
        <Why q="Why call a role no one can use?">
          If you skipped it, the sleeping table would hear that the Guardian is gone.
        </Why>
        <SeatCircle seats={SEATS} look={(n) => (n === 7 ? 'holder' : undefined)} dimmed centre={<CentreHint>nothing to tap</CentreHint>} />
      </>
    ) : scene === 'wolves' ? (
      <>
        <Holder>
          <b>Seats 2 and 6</b> are the wolves
        </Holder>
        <Say>“Wolves, open your eyes. Who do you want to attack this night?”</Say>
        <Do>Watch the wolves agree on one player and tap that seat.</Do>
        <SeatCircle
          seats={SEATS}
          look={(n) => (n === pick ? 'chosen' : n === 2 || n === 6 ? 'holder' : undefined)}
          canTap={(n) => n !== 2 && n !== 6}
          onTap={(n) => setPick(pick === n ? null : n)}
          centre={
            pick ? (
              <>
                <CentreSmall>The wolves attack</CentreSmall>
                <CentreRole>Seat {pick}</CentreRole>
              </>
            ) : (
              <CentreHint>Tap the seat the wolves point at</CentreHint>
            )
          }
        />
        {done && <p className="m-0 text-center text-soft">{done}</p>}
      </>
    ) : scene === 'speaking' ? (
      <SpeakingScene />
    ) : scene === 'vote' ? (
      <VoteScene />
    ) : (
      <DefenceScene />
    )

  const thumb =
    scene === 'wolves' ? (
      pick ? (
        <ArmButton main kill armed={`Tap again: seat ${pick} loses a card`} onConfirm={() => setDone(`Seat ${pick} was attacked.`)}>
          Attack seat {pick}
        </ArmButton>
      ) : (
        <MainButton onClick={() => go(next[0])}>Attack no one</MainButton>
      )
    ) : (
      <MainButton onClick={() => go(next[0])}>Next: {next[1].toLowerCase()}</MainButton>
    )

  return (
    <>
      <Screen
        top={<TopBar chapter="Kit" step={i} steps={SCENES.length} label={SCENES[i][1]} onMenu={() => setMenu('root')} />}
        thumb={
          <>
            {thumb}
            <BackButton to={prev[1].toLowerCase()} onClick={() => go(prev[0])} />
          </>
        }
      >
        {body}
      </Screen>
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          {menu === 'root' ? (
            <>
              <SheetItem
                title="Guide me"
                sub={guide ? 'On: what to do and why · tap to turn off' : 'Off: only the line to read · tap to turn on'}
                onClick={() => {
                  setGuide(!guide)
                  setMenu(null)
                }}
              />
              <SheetItem
                title={`Skin: ${skin === 'grimm' ? 'Grimm' : 'House'}`}
                sub={`Tap for the ${skin === 'grimm' ? 'neutral house look' : 'Grimm look (Gravewatch)'}`}
                onClick={() => setSkin(skin === 'grimm' ? 'house' : 'grimm')}
              />
              {SCENES.map(([k, t, s]) => (
                <SheetItem key={k} title={t} sub={s} onClick={() => go(k)} />
              ))}
              <SheetItem title="About this page" onClick={() => setMenu('about')} />
            </>
          ) : (
            <SheetPanel title="The kit" onClose={() => setMenu(null)}>
              <p className="m-0">
                The building blocks of the redesign, before they go into real screens. Nothing here talks to a game.
              </p>
            </SheetPanel>
          )}
        </Sheet>
      )}
    </>
  )
}

function SeerScene({ pick, setPick }: { pick: number | null; setPick: (n: number | null) => void }) {
  const evil = pick != null && EVIL.includes(pick)
  return (
    <>
      <Holder>
        <b>Seat 3 · Cleo</b> holds the Seer
      </Holder>
      <Say>“Seer, open your eyes. Who do you want to inspect this night?”</Say>
      <Do>Tap the seat the Seer points at, then give the answer with your sign.</Do>
      <Why q="Why might a wolf look good?">The Seer only sees the active card. A wolf whose Villager card is on top reads as good.</Why>
      <SeatCircle
        seats={SEATS}
        look={(n) => (n === pick ? 'chosen' : n === 3 ? 'holder' : undefined)}
        canTap={(n) => n !== 3}
        onTap={(n) => setPick(pick === n ? null : n)}
        centre={(compact) =>
          pick ? (
            <>
              {!compact && <CentreSmall>Seat {pick} is</CentreSmall>}
              <CentreBig kill={evil}>{evil ? 'Evil' : 'Good'}</CentreBig>
              {!compact && <CentreHint>give the Seer your sign</CentreHint>}
            </>
          ) : (
            <CentreHint>Tap the seat the Seer points at</CentreHint>
          )
        }
      />
    </>
  )
}

function SpeakingScene() {
  const [dir, setDir] = useState<1 | -1>(1)
  const [first, setFirst] = useState<number | null>(null)
  const [running, setRunning] = useState(false)
  const living = SEATS.filter((s) => s.cards > 0).map((s) => s.n)
  const order = first ? orderFrom(first, dir, living) : []
  const [k, setK] = useState(0)
  const { left, fraction } = useCountdown(60, `${running}-${k}`, running)
  const speaker = running ? order[k] : null
  return (
    <>
      <Holder>
        <b>{running ? `Speaker ${k + 1} of ${order.length}` : 'Who starts?'}</b>
      </Holder>
      <Say>{running ? `“Player ${speaker}, you have one minute.”` : '“The Mayor chooses who starts.”'}</Say>
      <SeatCircle
        seats={SEATS}
        arrow={running ? undefined : { dir, from: first ?? undefined }}
        ring={running ? fraction : null}
        look={(n) => (n === (running ? speaker : first) ? 'chosen' : running && order.indexOf(n) < k ? 'spoken' : undefined)}
        canTap={() => !running}
        onTap={(n) => setFirst(first === n ? null : n)}
        centre={(compact) =>
          running ? (
            <>
              {!compact && <CentreSmall>seat {speaker}</CentreSmall>}
              <span className={`font-bold leading-none tabular-nums ${compact ? 'text-[30px]' : 'text-[40px]'}`} role="timer">
                {fmtTime(left)}
              </span>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setDir(dir === 1 ? -1 : 1)}
              className={`min-h-11 rounded-full border border-soft bg-raised font-bold text-ink ${
                compact ? 'px-2 text-[13px] leading-tight' : 'whitespace-nowrap px-3 text-sm'
              }`}
            >
              Change order
            </button>
          )
        }
      />
      <div className="flex gap-2">
        {running ? (
          <>
            <AltButton onClick={() => setK((k + 1) % order.length)}>Next speaker: seat {order[(k + 1) % order.length]}</AltButton>
            <AltButton onClick={() => setRunning(false)}>Stop</AltButton>
          </>
        ) : (
          <AltButton disabled={!first} onClick={() => (setK(0), setRunning(true))}>
            Start the round
          </AltButton>
        )}
      </div>
    </>
  )
}

function orderFrom(first: number, dir: 1 | -1, living: number[]) {
  const N = SEATS.length
  const out: number[] = []
  for (let k = 0; k < N; k++) {
    const n = ((((first - 1 + dir * k) % N) + N) % N) + 1
    if (living.includes(n)) out.push(n)
  }
  return out
}

function VoteScene() {
  const voters = SEATS.filter((s) => s.cards > 0).length
  const [counts, setCounts] = useState<Record<number, number>>({})
  const [cur, setCur] = useState<number | null>(null)
  const left = voters - Object.values(counts).reduce((a, b) => a + b, 0)
  const step = (d: number) => cur && setCounts({ ...counts, [cur]: Math.max(0, (counts[cur] ?? 0) + d) })
  const btn = 'h-10 w-12 rounded-full border border-soft bg-raised text-2xl font-bold leading-none text-ink disabled:opacity-30'
  return (
    <>
      <Holder>
        <b>The vote</b> · {left} of {voters} hands left to count
      </Holder>
      <Say>“Who votes to cast out this player? Raise your hand.”</Say>
      <SeatCircle
        seats={SEATS}
        look={(n) => (n === cur ? 'chosen' : undefined)}
        canTap={() => true}
        onTap={setCur}
        badge={(n) => (counts[n] ? { text: String(counts[n]), mine: n === cur } : null)}
        centre={
          cur ? (
            <>
              <button type="button" className={btn} aria-label="One vote more" disabled={left <= 0} onClick={() => step(1)}>
                +
              </button>
              <CentreSmall>seat {cur}</CentreSmall>
              <span className="text-[40px] font-bold leading-none tabular-nums">{counts[cur] ?? 0}</span>
              <button type="button" className={btn} aria-label="One vote fewer" disabled={!counts[cur]} onClick={() => step(-1)}>
                −
              </button>
            </>
          ) : (
            <CentreHint>tap a seat</CentreHint>
          )
        }
      />
    </>
  )
}

function DefenceScene() {
  const [k, setK] = useState(0)
  const { left } = useCountdown(30, k)
  return (
    <>
      <Holder>
        <b>The defence</b> · seat 5
      </Holder>
      <Say>“Player 5, you have 30 seconds to defend yourself.”</Say>
      <TimerBar big label="Defence" left={left} total={30} />
      <AltButton onClick={() => setK(k + 1)}>Restart the timer</AltButton>
    </>
  )
}
