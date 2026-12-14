import { useEffect, useRef, useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  claimSeat,
  dealGame,
  fetchPlayers,
  fetchVisibleCards,
  publishDeck,
  publishSetup,
  setGameScenario,
  setSeatOrder,
  startGame,
  subscribeToCards,
  subscribeToPlayers,
} from '../lib/games'
import { makeLatest } from '../lib/latest'
import { useVisibilityRefetch } from '../lib/useVisibilityRefetch'
import { SCENARIOS, scenariosFor, type ScenarioKey } from '../lib/presets'
import type { RoleMap } from '../lib/roles'
import type { Card, Game, Player } from '../types'
import { Screen, TopBar } from '../kit/Screen'
import { MainButton, AltButton, BackButton } from '../kit/Buttons'
import { Sheet, SheetItem } from '../kit/Sheet'
import { setGuide, Say } from '../kit/Say'
import { SeatCircle } from '../kit/SeatCircle'
import { useSkin, skinFor } from '../kit/skin'
import { DeckGrid, IntroGrid } from './DeckGrid'
import { RulesSummary, RulesTopic, topicsFor, isUsual } from './HouseRules'
import {
  STEPS,
  STEP_LABEL,
  BACK_TO,
  MIN_PLAYERS,
  MAX_PLAYERS,
  type SetupState,
  type Step,
  freshSetup,
  withPreset,
  presetDeck,
  wolfRoles,
  specialRoles,
  count,
  tally,
  canAddCard,
  chosenCards,
  fullDeck,
  introLine,
  loadSetup,
  saveSetup,
} from './setupState'

// The GM's setup walk-through (DESIGN.md §0, the setup; DECISIONS D27 stage 2a):
// one question per screen, in the house look until the tale is confirmed.
// It runs from "How many players?" to "Players choose their card"; the deal screens
// stay here while the game is 'dealing', and the night begins when the GM starts it.

// What the tale screen says about each tale (the blurbs come from presets.ts).
const TALE_META: Record<ScenarioKey, { meta: string; tag?: string }> = {
  standard: { meta: 'Good for: first games, mixed groups', tag: 'Recommended' },
  blood_moon: { meta: 'Plays best at 8 · 7 to 10 players' },
  gravewatch: { meta: 'Any size · its look: Grimm' },
}

const keepTwo = 'Keep at least two Villagers: remove a card first.'

export function SetupFlow({ game, roles, onLeave }: { game: Game; roles: RoleMap; onLeave: () => void }) {
  const [s, setS] = useState<SetupState>(() => {
    const saved = loadSetup(game.id)
    if (!saved) return freshSetup()
    return saved
  })
  const [menu, setMenu] = useState(false)
  const [toast, setToast] = useState('')
  const [players, setPlayers] = useState<Player[]>([])
  const [dealing, setDealing] = useState(false)
  const [dealError, setDealError] = useState<string | null>(null)
  const [pick, setPick] = useState<string | null>(null) // seating: a name tapped first
  const [pickSeat, setPickSeat] = useState<number | null>(null) // seating: a seat tapped first
  const [busy, setBusy] = useState(false)
  const [cards, setCards] = useState<Card[]>([])
  const [cardFetch] = useState(makeLatest)
  const dealt = game.status === 'dealing'
  const mid = useRef<HTMLDivElement>(null)

  useEffect(() => saveSetup(game.id, s), [game.id, s])
  const i = STEPS.indexOf(s.step)
  // The tale's look arrives once the tale is confirmed (Next on the tale screen).
  useSkin(i >= 2 ? skinFor(s.tale) : 'house')
  useEffect(() => {
    if (mid.current) mid.current.scrollTop = 0
  }, [s.step])

  // Who has joined, and which seats they've tapped, live — with a backstop poll while
  // gathering and seating, when players are tapping and the GM is watching.
  const watching = s.step === 'gather'
  // A refresh that started before the GM's latest seat change would bring back the old
  // seating (a moved player reappearing as unseated), so only the newest one applies,
  // and none while a change is still on its way to the server.
  const seatChanges = useRef({ version: 0, busy: 0 })
  const loadPlayers = () => {
    const v = seatChanges.current.version
    return fetchPlayers(game.id)
      .then((p) => {
        if (seatChanges.current.version === v && seatChanges.current.busy === 0) setPlayers(p)
      })
      .catch(() => {})
  }
  useEffect(() => {
    let on = true
    const load = () => on && loadPlayers()
    load()
    const unsub = subscribeToPlayers(game.id, load)
    const poll = watching ? setInterval(load, 3000) : undefined
    return () => {
      on = false
      unsub()
      clearInterval(poll)
    }
  }, [game.id, watching])

  // Once dealt, the deal screens (the GM sees every card; players see only theirs).
  useEffect(() => {
    if (dealt && STEPS.indexOf(s.step) < STEPS.indexOf('deal')) setS((x) => ({ ...x, step: 'deal' }))
  }, [dealt, s.step])
  useEffect(() => {
    if (!dealt) return
    const load = () => cardFetch.run(fetchVisibleCards(game.id), setCards)
    load()
    const unsub = subscribeToCards(game.id, load)
    // A backstop while players choose: live updates can arrive late (or not at all)
    // when many phones are busy, and here the GM is watching for exactly those changes.
    const poll = setInterval(() => {
      load()
      loadPlayers()
    }, 3000)
    return () => {
      unsub()
      clearInterval(poll)
    }
  }, [dealt, game.id, cardFetch])
  useVisibilityRefetch(() => {
    if (dealt) cardFetch.run(fetchVisibleCards(game.id), setCards)
    loadPlayers()
  })

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2200)
    return () => clearTimeout(t)
  }, [toast])

  const go = (step: Step) => setS((x) => ({ ...x, step }))
  // Going through the house rules, Back steps back through the topics first (D37).
  const topics = topicsFor(s.deck, s.settings)
  const page = Math.min(s.rulesPage ?? 0, topics.length - 1)
  const inWalk = s.step === 'rules' && s.rulesOpen
  const back = () =>
    inWalk
      ? setS((x) => (page > 0 ? { ...x, rulesPage: page - 1 } : { ...x, rulesOpen: false, rulesPage: 0 }))
      : i === 0
        ? onLeave()
        : go(STEPS[i - 1])
  const backTo = inWalk ? (page > 0 ? topics[page - 1].title.replace(/^How /, 'how ').replace(/^The /, 'the ') : 'the summary') : BACK_TO[s.step]
  const t = tally(s, roles)
  const canAdd = canAddCard(s, roles)
  const taleName = SCENARIOS.find((x) => x.key === s.tale)?.name ?? 'Standard'
  const rec = presetDeck(s.n, s.tale)
  const deckTally = (
    <>
      <b className="text-ink">{t.wolves} wolves</b> · <b className="text-ink">{t.specials} special roles</b> · {t.villagers} villagers
      fill the rest · {t.cards} cards
    </>
  )
  const toggle = (k: string) => {
    if (count(s.deck, k) > 0) setS((x) => ({ ...x, deck: { ...x.deck, [k]: 0 } }))
    else if (canAdd) setS((x) => ({ ...x, deck: { ...x.deck, [k]: 1 } }))
    else setToast(keepTwo)
  }
  const wolves = (d: number) => {
    if (d > 0 && !canAdd) return setToast(keepTwo)
    setS((x) => ({ ...x, deck: { ...x.deck, werewolf: Math.max(0, count(x.deck, 'werewolf') + d) } }))
  }

  // Seating (DESIGN.md §0, the setup): players tap the number in front of them on their
  // phones; on Gather the GM checks the seats and fixes any by swapping two. The claims
  // live on the server, so the GM's screen and every phone agree.
  const seatOf: Record<number, string> = {}
  for (const p of players) if (p.claimed_seat != null && p.claimed_seat <= s.n) seatOf[p.claimed_seat] = p.id
  const seated = new Set(Object.values(seatOf))
  const unseated = players.filter((p) => !seated.has(p.id))
  const nameOf = (id?: string) => players.find((p) => p.id === id)?.display_name ?? ''
  // Move a player into seat k; whoever sat there takes the mover's old seat (or none).
  const move = async (id: string, k: number) => {
    const from = players.find((p) => p.id === id)?.claimed_seat ?? null
    const other = seatOf[k]
    const back = from != null && from <= s.n ? from : null
    // Show it at once (quick taps must see the seats change), then confirm with the server.
    setPlayers((ps) => ps.map((p) => (p.id === id ? { ...p, claimed_seat: k } : p.id === other ? { ...p, claimed_seat: back } : p)))
    seatChanges.current.version++
    seatChanges.current.busy++
    try {
      if (other) await claimSeat(game.id, null, other)
      await claimSeat(game.id, k, id)
      if (other && back) await claimSeat(game.id, back, other)
    } catch (e) {
      setToast((e as Error).message)
    }
    seatChanges.current.busy--
    seatChanges.current.version++
    loadPlayers()
  }
  // Fixing works both ways round: a name (or a seated player) then a seat, or an open seat
  // then a name. Tapping two filled seats swaps them.
  const tapName = (id: string) => {
    if (pickSeat) {
      move(id, pickSeat)
      setPickSeat(null)
      setPick(null)
    } else setPick(pick === id ? null : id)
  }
  const tapSeat = (k: number) => {
    if (pick) {
      if (seatOf[k] !== pick) move(pick, k)
      setPick(null)
    } else if (seatOf[k]) setPick(seatOf[k])
    else setPickSeat(pickSeat === k ? null : k)
  }
  const circleSeats = Array.from({ length: s.n }, (_, k) => ({ n: k + 1, cards: 2 as const }))
  const turnStep = 360 / s.n

  // Run a server step, then move on; a failure shows as a toast and stays put.
  async function thenGo(step: Step, work: () => Promise<void>) {
    setBusy(true)
    try {
      await work()
      go(step)
    } catch (e) {
      setToast((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function deal() {
    setDealing(true)
    setDealError(null)
    try {
      await dealGame(game.id, chosenCards(s), s.settings)
      // On success the game moves to 'dealing' and the deal screen follows.
    } catch (e) {
      setDealError((e as Error).message)
    }
    setDealing(false)
  }

  // ── each screen: its question, a lead line, the body, and the main button ──
  let q = ''
  let lead: ReactNode = null
  let body: ReactNode = null
  let main: ReactNode = null
  let alt: ReactNode = null

  switch (s.step) {
    case 'count': {
      const btn = 'size-16 rounded-full border border-soft bg-raised text-[32px] font-bold leading-none disabled:opacity-30'
      q = 'How many players?'
      lead = 'Count everyone who plays. You, the Game Master, are not counted.'
      body = (
        <>
          <div className="flex items-center justify-center gap-[22px] pb-2 pt-7">
            <button type="button" aria-label="One fewer" data-testid="count-minus" className={btn} disabled={s.n <= MIN_PLAYERS} onClick={() => setS((x) => withPreset(x, x.n - 1, x.tale))}>
              −
            </button>
            <span data-testid="count-value" className="min-w-24 text-center text-[84px] font-bold leading-none tabular-nums">
              {s.n}
            </span>
            <button type="button" aria-label="One more" data-testid="count-plus" className={btn} disabled={s.n >= MAX_PLAYERS} onClick={() => setS((x) => withPreset(x, x.n + 1, x.tale))}>
              +
            </button>
          </div>
          <p className="m-0 text-center text-[15px] text-muted">The tales are balanced for 6 to 10 players.</p>
        </>
      )
      main = <MainButton testid="setup-next" onClick={() => go('tale')}>Next: choose a tale</MainButton>
      break
    }
    case 'tale':
      q = 'Which tale will you tell?'
      lead = (
        <>
          These fit <b className="text-ink">{s.n} players</b>. First time? Choose Standard.
        </>
      )
      body = scenariosFor(s.n).map((sc) => (
        <Option
          key={sc.key}
          testid={`tale-${sc.key}`}
          pressed={s.tale === sc.key}
          onClick={() => setS((x) => (x.tale === sc.key ? x : withPreset(x, x.n, sc.key)))}
          name={sc.name}
          tag={TALE_META[sc.key].tag}
          blurb={sc.blurb}
          meta={TALE_META[sc.key].meta}
        />
      ))
      // Confirming the tale tells every phone which look to wear.
      main = (
        <MainButton testid="setup-next" disabled={busy} onClick={() => thenGo('wolves', () => setGameScenario(game.id, s.tale))}>
          Next: your wolves
        </MainButton>
      )
      break
    case 'wolves':
      q = 'Your wolves'
      lead = deckTally
      body = (
        <>
          <DeckGrid
            roles={wolfRoles(roles)}
            count={(k) => count(s.deck, k)}
            recommended={(k) => (rec[k] ?? 0) > 0}
            onToggle={toggle}
            onWolves={wolves}
            canAdd={canAdd}
          />
          <p className="m-0 text-[15px] text-muted">
            ★ recommended for {taleName} at {s.n} players · press and hold a card to see what it does
          </p>
        </>
      )
      main = <MainButton testid="setup-next" onClick={() => go('specials')}>Next: special roles</MainButton>
      alt = (
        <button type="button" data-testid="reset-deck" onClick={() => setS((x) => ({ ...x, deck: presetDeck(x.n, x.tale) }))} className="h-10 text-base text-muted">
          Reset to the recommended deck
        </button>
      )
      break
    case 'specials':
      q = 'Special roles'
      lead = deckTally
      body = (
        <>
          <DeckGrid
            roles={specialRoles(roles)}
            count={(k) => count(s.deck, k)}
            recommended={(k) => (rec[k] ?? 0) > 0}
            onToggle={toggle}
            onWolves={wolves}
            canAdd={canAdd}
          />
          <p className="m-0 text-[15px] text-muted">★ recommended · every card left over is a Villager</p>
        </>
      )
      main = <MainButton testid="setup-next" onClick={() => go('rules')}>Looks good</MainButton>
      break
    case 'rules':
      if (inWalk) {
        // One topic per screen, each opening with what it means at the table (D37).
        const t = topics[page]
        const lastPage = page === topics.length - 1
        q = t.title
        lead = t.intro
        body = (
          <>
            <p data-testid="rules-page" className="m-0 text-sm text-muted">
              House rules · {page + 1} of {topics.length}
            </p>
            <RulesTopic topic={t} deck={s.deck} settings={s.settings} onChange={(settings) => setS((x) => ({ ...x, settings }))} />
          </>
        )
        main = (
          <MainButton
            testid="setup-next"
            onClick={() => (lastPage ? (setS((x) => ({ ...x, rulesOpen: false, rulesPage: 0 })), go('guide')) : setS((x) => ({ ...x, rulesPage: page + 1 })))}
          >
            {lastPage ? 'Use these rules' : 'Next'}
          </MainButton>
        )
        break
      }
      q = isUsual(s.settings) ? 'Play with the usual rules?' : 'Play with these rules?'
      lead = 'Most games never change them. Go through them to see what each one means.'
      body = (
        <>
          <RulesSummary settings={s.settings} />
          <button
            type="button"
            data-testid="rules-open"
            onClick={() => setS((x) => ({ ...x, rulesOpen: true, rulesPage: 0 }))}
            className="min-h-11 self-start text-base text-soft underline underline-offset-4"
          >
            Go through them
          </button>
        </>
      )
      main = (
        <MainButton testid="setup-next" onClick={() => go('guide')}>
          {isUsual(s.settings) ? 'Use the usual rules' : 'Use these rules'}
        </MainButton>
      )
      break
    case 'guide':
      q = 'First time running a game?'
      lead = 'With the guide on, every step tells you what to do and why. You can switch it in the menu at any time.'
      body = (
        <>
          <Option
            testid="guide-yes"
            pressed={s.firstTime === true}
            onClick={() => (setGuide(true), setS((x) => ({ ...x, firstTime: true })))}
            name="Yes, guide me"
            blurb="Every step comes with what to do, and a “why?” for the curious."
          />
          <Option
            testid="guide-no"
            pressed={s.firstTime === false}
            onClick={() => (setGuide(false), setS((x) => ({ ...x, firstTime: false })))}
            name="No, I know the game"
            blurb="Just the line to read and the table."
          />
        </>
      )
      main = (
        <MainButton
          testid="setup-next"
          disabled={s.firstTime === null || busy}
          onClick={() =>
            // Gathering shows phones the seats to pick from, the house rules and the tale's cards.
            thenGo('gather', async () => {
              await publishSetup(game.id, s.n, s.settings)
              await publishDeck(game.id, fullDeck(s, roles))
            })
          }
        >
          Next: gather the players
        </MainButton>
      )
      break
    case 'gather': {
      // Gathering and seating on one screen (Tim, 2026-11-15): players join and tap the
      // number in front of them; the GM checks the seats, swaps any that are wrong, confirms.
      const joined = players.length
      const allIn = joined === s.n
      const done = allIn && unseated.length === 0
      const joinUrl = `${window.location.origin}/?code=${game.code}`
      q = 'Gather the players'
      // A different number turned up: offer the matching table size in one tap (it reloads
      // the recommended deck for that size, so the deck is checked again).
      const resize = joined !== s.n && joined >= MIN_PLAYERS && joined <= MAX_PLAYERS ? joined : null
      lead = pick
        ? seated.has(pick)
          ? `Now tap the seat to swap ${nameOf(pick)} with.`
          : `Now tap ${nameOf(pick)}’s seat.`
        : pickSeat
          ? `Now tap the name for seat ${pickSeat}.`
          : !allIn
            ? 'Each player scans the code or opens the app and types it in, then taps the seat number in front of them.'
            : unseated.length
              ? 'Everyone is in. Tap a name, then their seat, or wait for them to pick it.'
              : 'Check everyone sits at the number they picked. Wrong? Tap two seats to swap them.'
      body = (
        <>
          {allIn ? (
            // Everyone is in: the code shrinks to make room for the seats.
            <p className="m-0 text-sm text-muted">
              Room code <b data-testid="room-code" className="tracking-[0.08em] text-soft tabular-nums">{game.code}</b>
            </p>
          ) : (
            <div className="flex items-center gap-4">
              <div className="flex-none rounded-md bg-white p-1.5">
                <QRCodeSVG value={joinUrl} size={112} />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm text-muted">Room code</span>
                <b data-testid="room-code" className="text-[36px] leading-none tracking-[0.08em] tabular-nums">
                  {game.code}
                </b>
              </div>
            </div>
          )}
          <p data-testid="joined-count" className="m-0 text-[28px] font-bold leading-none tabular-nums">
            {joined} of {s.n} joined
          </p>
          {unseated.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted">No seat yet:</span>
              {unseated.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-testid="seat-chip"
                  aria-pressed={pick === p.id}
                  onClick={() => tapName(p.id)}
                  className={`min-h-11 rounded-full px-3.5 py-1.5 text-base ${pick === p.id ? 'border-2 border-ink bg-raised font-bold text-ink' : 'border border-line bg-surface text-soft'}`}
                >
                  {p.display_name}
                </button>
              ))}
            </div>
          )}
          <ol className="m-0 grid list-none grid-cols-2 gap-2 p-0">
            {Array.from({ length: s.n }, (_, k) => {
              const n = k + 1
              const who = seatOf[n]
              const chosen = (who && pick === who) || pickSeat === n
              return (
                <li key={n}>
                  <button
                    type="button"
                    data-testid="gather-seat"
                    data-seat={n}
                    aria-pressed={chosen}
                    onClick={() => tapSeat(n)}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 py-2 text-left ${
                      chosen ? 'border-2 border-ink bg-raised' : who ? 'border border-line bg-surface' : 'border border-dashed border-line'
                    }`}
                  >
                    <span className="w-5 flex-none text-right font-bold tabular-nums text-muted">{n}</span>
                    <span className={`truncate ${who ? 'text-ink' : 'text-dim'}`}>{who ? nameOf(who) : 'open'}</span>
                  </button>
                </li>
              )
            })}
          </ol>
          {resize && (
            <button
              type="button"
              data-testid="resize"
              onClick={() => {
                setS((x) => ({ ...withPreset(x, resize, x.tale), step: 'wolves' }))
                setToast(`Set to ${resize} players, with the recommended deck: check it again.`)
              }}
              className="min-h-11 self-start text-base text-soft underline underline-offset-4"
            >
              {joined > s.n ? `${joined} joined: make it ${joined} players` : `Only ${joined}? Make it ${joined} players`}
            </button>
          )}
        </>
      )
      // Confirming saves the seat numbers, and players' phones show their seat.
      main = done ? (
        <MainButton
          testid="setup-next"
          disabled={busy}
          onClick={() =>
            thenGo('turn', () =>
              setSeatOrder(
                game.id,
                Array.from({ length: s.n }, (_, k) => seatOf[k + 1]),
              ),
            )
          }
        >
          Seats are right: turn the table
        </MainButton>
      ) : (
        <MainButton disabled onClick={() => {}}>
          {joined < s.n
            ? `Waiting for ${s.n - joined} more…`
            : joined > s.n
              ? `${joined - s.n} too many`
              : `Waiting for ${unseated.length} to pick a seat…`}
        </MainButton>
      )
      break
    }
    case 'turn': {
      const arrow = 'h-11 w-12 rounded-full border border-soft bg-raised text-[22px] font-bold leading-none'
      q = 'Turn the table'
      lead = 'Turn it to match the real table: you sit in the gap at the bottom. Drag it, or use the arrows.'
      body = (
        <SeatCircle
          seats={circleSeats}
          noCards
          turn={s.turn}
          onTurnEnd={(turn) => setS((x) => ({ ...x, turn }))}
          name={(k) => nameOf(seatOf[k])}
          centre={
            <>
              <span className="flex gap-2.5">
                <button type="button" aria-label="Turn left" className={arrow} onClick={() => setS((x) => ({ ...x, turn: x.turn - turnStep }))}>
                  ↺
                </button>
                <button type="button" aria-label="Turn right" className={arrow} onClick={() => setS((x) => ({ ...x, turn: x.turn + turnStep }))}>
                  ↻
                </button>
              </span>
              <Hint>seat numbers stay</Hint>
            </>
          }
        />
      )
      // Moving on publishes the deck, so every phone can show the tale's cards.
      main = (
        <MainButton testid="setup-next" disabled={busy} onClick={() => thenGo('intro', () => publishDeck(game.id, fullDeck(s, roles)))}>
          Next: introduce the tale
        </MainButton>
      )
      break
    }
    case 'intro':
      q = 'Introduce the tale'
      lead = 'Read it out before the deal. Every player sees these cards on their phone too, and can look them up all game.'
      body = (
        <>
          <Say>{introLine(s, roles)}</Say>
          <IntroGrid deck={fullDeck(s, roles)} roles={roles} />
          <p className="m-0 text-[15px] text-muted">Tap a card to see what it does.</p>
          {dealError && <p className="m-0 text-soft">{dealError}</p>}
        </>
      )
      main = (
        <MainButton testid="deal" disabled={dealing} onClick={deal}>
          {dealing ? 'Dealing…' : 'Next: deal the cards'}
        </MainButton>
      )
      break
    case 'deal': {
      // Every hand, for the GM's eyes only, top card first and live as players choose,
      // with a tick for each player who is ready (one screen: Tim, 2026-11-15).
      const bySeat = [...players].sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99))
      const ready = players.filter((p) => p.ready)
      const all = players.length > 0 && ready.length === players.length
      q = 'Deal and check'
      lead = (
        <>
          <b className="text-ink">For your eyes only.</b> Every player’s two cards, top card first. Each player puts a card on top and taps “I’m ready”.
        </>
      )
      body = (
        <>
          <p className="m-0 text-[28px] font-bold leading-none tabular-nums">
            <span data-testid="ready-count">{ready.length}</span> of {players.length} ready
          </p>
          <ul className="m-0 flex list-none flex-col border-t border-line p-0">
            {bySeat.map((p) => {
              const hand = cards.filter((c) => c.player_id === p.id).sort((a, b) => Number(b.is_active) - Number(a.is_active))
              return (
                <li key={p.id} data-testid="deal-player" data-name={p.display_name} data-seat={p.seat} data-ready={p.ready} className="flex items-center gap-3 border-b border-line py-2.5 text-base">
                  <span className="w-[62px] flex-none tabular-nums text-muted">Seat {p.seat}</span>
                  <span className="min-w-0 flex-1">
                    {p.display_name} ·{' '}
                    {hand.map((c, k) => (
                      <span key={c.id}>
                        {k > 0 && ' + '}
                        <span data-testid="deal-card" data-role={c.role} data-active={c.is_active} className={c.is_active ? 'font-bold text-ink' : 'text-soft'}>
                          {roles[c.role]?.name ?? c.role}
                        </span>
                      </span>
                    ))}
                  </span>
                  <span aria-label={p.ready ? 'ready' : 'choosing'} className={`flex size-7 flex-none items-center justify-center rounded-full text-sm font-bold ${p.ready ? 'bg-ink text-ground' : 'border border-dashed border-line'}`}>
                    {p.ready ? '✓' : ''}
                  </span>
                </li>
              )
            })}
          </ul>
          {dealError && <p className="m-0 text-soft">{dealError}</p>}
        </>
      )
      main = all ? (
        <MainButton testid="start-game" disabled={busy} onClick={() => thenGo('deal', () => startGame(game.id))}>
          Night falls
        </MainButton>
      ) : (
        <MainButton disabled onClick={() => {}}>
          Waiting for {players.length - ready.length} more…
        </MainButton>
      )
      alt = (
        <>
          {!all && (
            <AltButton disabled={busy} onClick={() => thenGo('deal', () => startGame(game.id))}>
              <span data-testid="start-game">Start anyway</span>
            </AltButton>
          )}
          <button type="button" data-testid="redeal" onClick={deal} disabled={dealing} className="h-10 text-base text-muted disabled:opacity-40">
            {dealing ? 'Redealing…' : 'Redeal'}
          </button>
        </>
      )
      break
    }
  }

  return (
    <>
      <Screen
        midRef={mid}
        top={
          <TopBar
            chapter={i >= 2 ? taleName : 'New game'}
            step={i}
            steps={STEPS.length}
            label={STEP_LABEL[s.step]}
            onMenu={() => setMenu(true)}
          />
        }
        thumb={
          <>
            {main}
            {alt}
            {!(dealt && s.step === 'deal') && <BackButton to={backTo} onClick={back} />}
          </>
        }
      >
        <h1 className="m-0 text-balance font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">{q}</h1>
        <p className="m-0 text-soft">{lead}</p>
        {body}
      </Screen>
      {toast && (
        <div role="status" className="fixed bottom-[calc(130px+env(safe-area-inset-bottom,0px))] left-1/2 z-30 max-w-[calc(100%-32px)] -translate-x-1/2 rounded-md border border-soft bg-raised px-3.5 py-2.5 text-[15px] text-ink">
          {toast}
        </div>
      )}
      {menu && (
        <Sheet onClose={() => setMenu(false)}>
          <SheetItem
            title="Start the setup again"
            sub="Back to how many players, with the recommended deck"
            onClick={() => {
              setS(freshSetup())
              setMenu(false)
            }}
          />
          <SheetItem title="Back to Your games" sub="The game stays open: tap it in the list to come back" onClick={onLeave} />
        </Sheet>
      )}
    </>
  )
}

// An instruction in the middle of the table. Unlike the night's small lines, it stays
// on a compact circle: during the setup it is the only instruction there.
const Hint = ({ children }: { children: ReactNode }) => <span className="text-sm leading-tight text-muted">{children}</span>

// A big choice card (the tales, the guide question).
function Option({
  name,
  tag,
  blurb,
  meta,
  pressed,
  onClick,
  testid,
}: {
  name: string
  tag?: string
  blurb: string
  meta?: string
  pressed: boolean
  onClick: () => void
  testid: string
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-testid={testid}
      onClick={onClick}
      className={`flex w-full flex-col gap-1 rounded-md px-4 py-3.5 text-left ${pressed ? 'border-2 border-ink bg-raised' : 'border border-line bg-surface'}`}
    >
      <span className="flex items-baseline gap-2.5 font-title text-[28px] leading-[1.05] [font-weight:var(--sk-title-weight)]">
        {name}
        {tag && (
          <span className="rounded-[3px] bg-soft px-[7px] py-0.5 font-sans text-[13px] font-bold uppercase tracking-[0.08em] text-ground">
            {tag}
          </span>
        )}
      </span>
      <span className="text-base text-soft">{blurb}</span>
      {meta && <span className="text-sm text-muted">{meta}</span>}
    </button>
  )
}
