import { useEffect, useRef, useState, type ReactNode } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { dealGame, fetchPlayers, subscribeToPlayers } from '../lib/games'
import { SCENARIOS, scenariosFor, type ScenarioKey } from '../lib/presets'
import type { RoleMap } from '../lib/roles'
import type { Game, Player } from '../types'
import { Screen, TopBar } from '../kit/Screen'
import { MainButton, BackButton } from '../kit/Buttons'
import { Sheet, SheetItem } from '../kit/Sheet'
import { setGuide } from '../kit/Say'
import { useSkin, skinFor } from '../kit/skin'
import { DeckGrid } from './DeckGrid'
import { HouseRules } from './HouseRules'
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
  loadSetup,
  saveSetup,
} from './setupState'

// The GM's setup walk-through (DESIGN.md §0, the setup; DECISIONS D27 stage 2a):
// one question per screen, in the house look until the tale is confirmed.
// Stage 2a ends at Gather; seats, turning, the introduction and the new deal/ready
// screens follow in 2b/2c — until then Gather deals straight into today's card screen.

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
    // 2b/2c screens aren't built yet: a saved step past Gather resumes at Gather.
    return STEPS.indexOf(saved.step) > STEPS.indexOf('gather') ? { ...saved, step: 'gather' } : saved
  })
  const [menu, setMenu] = useState(false)
  const [toast, setToast] = useState('')
  const [players, setPlayers] = useState<Player[]>([])
  const [dealing, setDealing] = useState(false)
  const [dealError, setDealError] = useState<string | null>(null)
  const mid = useRef<HTMLDivElement>(null)

  useEffect(() => saveSetup(game.id, s), [game.id, s])
  const i = STEPS.indexOf(s.step)
  // The tale's look arrives once the tale is confirmed (Next on the tale screen).
  useSkin(i >= 2 ? skinFor(s.tale) : 'house')
  useEffect(() => {
    if (mid.current) mid.current.scrollTop = 0
  }, [s.step])

  // Who has joined, live.
  useEffect(() => {
    let on = true
    const load = () => fetchPlayers(game.id).then((p) => on && setPlayers(p))
    load()
    const unsub = subscribeToPlayers(game.id, load)
    return () => {
      on = false
      unsub()
    }
  }, [game.id])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2200)
    return () => clearTimeout(t)
  }, [toast])

  const go = (step: Step) => setS((x) => ({ ...x, step }))
  const back = () => (i === 0 ? onLeave() : go(STEPS[i - 1]))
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

  async function deal() {
    setDealing(true)
    setDealError(null)
    try {
      await dealGame(game.id, chosenCards(s), s.settings)
      // On success the game moves to 'dealing' and App swaps the screen.
    } catch (e) {
      setDealError((e as Error).message)
      setDealing(false)
    }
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
      main = <MainButton testid="setup-next" onClick={() => go('wolves')}>Next: your wolves</MainButton>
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
      q = 'House rules'
      lead = s.rulesOpen ? 'Tap a rule to change it.' : 'The usual rules are set. Most games never change them.'
      body = (
        <>
          <HouseRules deck={s.deck} settings={s.settings} open={s.rulesOpen} onChange={(settings) => setS((x) => ({ ...x, settings }))} />
          {!s.rulesOpen && (
            <button
              type="button"
              data-testid="rules-open"
              onClick={() => setS((x) => ({ ...x, rulesOpen: true }))}
              className="min-h-11 self-start text-base text-soft underline underline-offset-4"
            >
              Change the rules
            </button>
          )}
        </>
      )
      main = (
        <MainButton testid="setup-next" onClick={() => go('guide')}>
          {s.rulesOpen ? 'Use these rules' : 'Use the usual rules'}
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
        <MainButton testid="setup-next" disabled={s.firstTime === null} onClick={() => go('gather')}>
          Next: gather the players
        </MainButton>
      )
      break
    case 'gather': {
      const joined = players.length
      const joinUrl = `${window.location.origin}/?code=${game.code}`
      q = 'Gather the players'
      lead =
        joined > s.n
          ? `${joined} players joined, but you set ${s.n}. Go back to the start and change the number of players.`
          : 'Each player scans the code or opens the app and types it in.'
      body = (
        <>
          <div className="flex items-center gap-4">
            <div className="flex-none rounded-md bg-white p-1.5">
              <QRCodeSVG value={joinUrl} size={112} />
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm text-muted">Room code</span>
              <b data-testid="room-code" className="text-[40px] leading-none tracking-[0.08em] tabular-nums">
                {game.code}
              </b>
              <span data-testid="joined-count" className="text-sm text-muted">
                {joined} of {s.n} joined
              </span>
            </div>
          </div>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {players.map((p) => (
              <li key={p.id} className="flex min-h-10 items-center rounded-full border border-line bg-surface px-3.5 py-1.5">
                {p.display_name}
              </li>
            ))}
            {Array.from({ length: Math.max(0, s.n - joined) }, (_, k) => (
              <li key={`w${k}`} className="flex min-h-10 items-center rounded-full border border-dashed border-line px-3.5 py-1.5 text-dim">
                waiting…
              </li>
            ))}
          </ul>
          {dealError && <p className="m-0 text-soft">{dealError}</p>}
        </>
      )
      // Stage 2a: deal straight from here into today's card screen; seats, turning
      // and the introduction come in between in 2b.
      main =
        joined === s.n ? (
          <MainButton testid="deal" disabled={dealing} onClick={deal}>
            {dealing ? 'Dealing…' : 'Deal the cards'}
          </MainButton>
        ) : (
          <MainButton disabled onClick={() => {}}>
            {joined < s.n ? `Waiting for ${s.n - joined} more…` : `${joined - s.n} too many`}
          </MainButton>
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
            <BackButton to={BACK_TO[s.step]} onClick={back} />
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
          <SheetItem title="Leave for now" sub="The game stays open: rejoin it from the home screen" onClick={onLeave} />
        </Sheet>
      )}
    </>
  )
}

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
