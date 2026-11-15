import { useEffect, useState, type ReactNode } from 'react'
import { Screen, TopBar } from '../kit/Screen'
import { Holder, Say, Do, Why, ActItOut, ClosedEye, useGuide, setGuide } from '../kit/Say'
import { MainButton, AltButton, BackButton } from '../kit/Buttons'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { SeatCircle, CentreSmall, CentreBig, CentreRole, type SeatLook } from '../kit/SeatCircle'
import { useSkin, skinFor } from '../kit/skin'
import { HouseRules } from '../setup/HouseRules'
import { loadSetup } from '../setup/setupState'
import { sendReveal } from '../lib/games'
import { gameSettings } from '../lib/settings'
import type { Night, NightStep } from '../lib/useNight'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card } from '../types'
import { roman } from './NightFalls'

// The GM's night (DESIGN.md §0, the night; prototype design/prototypes/night.html).
// One call per screen: who answers, the line to read, the table. The night's rules
// live in useNight; this only shows them. GM-screen only.

type Call = {
  label: string // the top bar
  the: string // "Back to the Seer", "next: the Seer"
  role: string | null // for "What does this role do?"
  verb?: string // the main button: "Protect seat 5"
  kills?: boolean // red once a seat is chosen
  points?: string // "Tap the seat the wolves point at"
  picked?: string // the centre once chosen: "The wolves attack"
}
const CALL: Record<NightStep, Call> = {
  double_villagers: { label: 'Double Villagers', the: 'the Double Villagers', role: null },
  guardian: { label: 'Guardian Angel', the: 'the Guardian', role: 'guardian_angel', verb: 'Protect', points: 'the Guardian points', picked: 'The Guardian protects' },
  wolves: { label: 'Wolves', the: 'the wolves', role: 'werewolf', verb: 'Attack', kills: true, points: 'the wolves point', picked: 'The wolves attack' },
  charm: { label: 'Charming Wolf', the: 'the Charming Wolf', role: 'charming_wolf', verb: 'Charm', points: 'the Charming Wolf points', picked: 'The Charming Wolf charms' },
  gargoyle: { label: 'Gargoyle', the: 'the Gargoyle', role: 'gargoyle', points: 'the Gargoyle points' },
  seer: { label: 'Seer', the: 'the Seer', role: 'seer', points: 'the Seer points' },
  gravekeeper: { label: 'Gravekeeper', the: 'the Gravekeeper', role: 'gravekeeper' },
  witch_save: { label: 'Witch: save', the: 'the Witch’s save', role: 'witch' },
  witch_kill: { label: 'Witch: poison', the: 'the poison', role: 'witch', verb: 'Poison', kills: true, points: 'the Witch points', picked: 'The Witch poisons' },
  demon_hunter: { label: 'Demon Hunter', the: 'the Demon Hunter', role: 'demon_hunter', verb: 'Hunt', kills: true, points: 'the Demon Hunter points', picked: 'The Demon Hunter hunts' },
  resolve: { label: 'Dawn', the: 'dawn', role: null },
}

// Guide me: what to do, and why (only shown with Guide me on).
const GUIDE: Record<NightStep, { do: string; why: [string, string] }> = {
  double_villagers: { do: 'Watch them open their eyes and see each other. Then: “Double Villagers, close your eyes.”', why: ['Why do they meet?', 'Players holding two Villager cards learn each other on the first night. The call is read the same whether or not anyone has two Villagers.'] },
  guardian: { do: 'Tap the seat the Guardian points at. Then: “Guardian, close your eyes.”', why: ['Why is one seat greyed out?', 'The Guardian may protect themselves, but never the same player two nights in a row.'] },
  wolves: { do: 'Watch the wolves agree on one player and tap that seat. Then: “Wolves, close your eyes.”', why: ['Why does no one die yet?', 'The attack is only noted now. The Witch may still act, and the night is worked out at dawn.'] },
  charm: { do: 'Tap the seat the Charming Wolf points at. Then: “Charming Wolf, close your eyes.”', why: ['What does the charm do?', ''] }, // answered from the role's description
  gargoyle: { do: 'Tap the seat it points at. Show the answer on your screen, or send it to its phone. Then: “Gargoyle, close your eyes.”', why: ['Why not give a sign?', 'The Gargoyle learns an exact role, which is hard to sign by hand. At a real table your screen is safer: a phone lighting up at night can give away who is acting.'] },
  seer: { do: 'Tap the seat the Seer points at, then give the answer with your sign. Then: “Seer, close your eyes.”', why: ['Why might a wolf look good?', 'The Seer only sees the top card. A wolf whose Villager card is on top reads as good, and so does a player holding two wolf cards.'] },
  gravekeeper: { do: 'Give the answer with your sign. Then: “Gravekeeper, close your eyes.”', why: ['Why this answer?', 'It reads the card that died in yesterday’s vote, never the card underneath it.'] },
  witch_save: { do: 'Point at the attacked player. If the Witch nods, tap Save. If they shake their head, tap Don’t save.', why: ['One potion a night', 'The Witch may use one potion per night. Saving now means no poison tonight.'] },
  witch_kill: { do: 'If the Witch points at someone, tap that seat. If they shake their head, leave it. Then: “Witch, close your eyes.”', why: ['One potion a night', 'The Witch may use one potion per night, a save or the poison, never both.'] },
  demon_hunter: { do: 'If the Demon Hunter points at someone, tap that seat. If they shake their head, leave it. Then: “Demon Hunter, close your eyes.”', why: ['Who loses a card?', 'If the hunted player’s top card is a wolf, it dies. If not, the Demon Hunter loses their own top card.'] },
  resolve: { do: 'Say nothing yet. When day breaks, tell the table who lost a card and who is out. Never which card.', why: ['Why one card each?', 'A player hit twice in one night still loses only one card.'] },
}
const THEATRE_DO = 'Read it the same way, and wait as if someone were choosing. Nothing to tap.'
const THEATRE_WHY: [string, string] = ['Why call a role no one can use?', 'If you skipped it, the sleeping table would hear that the role is gone. Every role in the deck is called, every night, in the same order.']

// Why a call is theatre, said as the fact that leads the holder line.
const FACT: Record<string, string> = {
  'healing potion already used': 'Save potion is used',
  'killing potion already used': 'Poison is used',
  'potion used to heal': 'The Witch saved tonight: one potion a night',
  'no one was attacked': 'No one was attacked',
  'learns from night 2 — give no signal': 'The Gravekeeper learns from night 2: give no sign',
  'hunts from night 2': 'The Demon Hunter hunts from night 2',
  'sealed by the Blood Moon — give the blocked signal': 'Sealed by the Blood Moon: give the blocked sign',
}

const join = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const Line = ({ children, testid }: { children: ReactNode; testid?: string }) => (
  <span data-testid={testid} className="text-sm leading-tight text-muted">
    {children}
  </span>
)

export function NightConsole({
  game,
  players,
  cards,
  roles,
  night,
  onFall,
  onRewind,
  onLeave,
}: {
  game: Game
  players: Player[]
  cards: Card[]
  roles: RoleMap
  night: Night
  onFall: () => void // back to Night falls
  onRewind?: () => void
  onLeave: () => void
}) {
  useSkin(skinFor(game.scenario))
  const guide = useGuide()
  const [menu, setMenu] = useState<null | 'root' | 'players' | 'role' | 'rules'>(null)
  const [showing, setShowing] = useState(false)
  const [sent, setSent] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(t)
  }, [toast])

  const n = game.phase_number ?? 1
  const step = night.step
  const call = CALL[step]
  const byId = (id: string | null | undefined) => players.find((p) => p.id === id)
  const who = (id: string | null | undefined) => {
    const p = byId(id)
    return p ? `Seat ${p.seat} · ${p.display_name}` : ''
  }
  const roleName = (k: string) => roles[k]?.name ?? k
  const alive = (pid: string) => cards.filter((c) => c.player_id === pid && !c.killed).length
  const atSeat = (k: number) => players.find((p) => p.seat === k)
  const sel = night.selectedId
  const ids = night.holderIds
  const real = night.real && !(step === 'double_villagers' && ids.length === 0)
  const quiet = step === 'wolves' && night.firstNightQuiet
  const next = night.steps[night.index + 1]
  const nextThe = next ? CALL[next].the : ''
  // The last call ends the night: its button says so ("Done · day breaks").
  const last = next === 'resolve'
  const then = last ? 'day breaks' : `next: ${nextThe}`
  // The moons count the calls only; day breaks isn't a call.
  const calls = night.steps.filter((x) => x !== 'resolve').length
  const reveal = night.reveal
  const revealHolder = ids[0] ?? null

  // ── who answers: a live call leads with who to watch; theatre leads with the fact ──
  let holder: ReactNode = null
  if (step === 'resolve') {
    holder = (
      <>
        <b>For your eyes only.</b> This is how Night {roman(n)} ends.
      </>
    )
  } else if (real) {
    const seats = ids.map((id) => `${byId(id)?.seat} · ${byId(id)?.display_name}`)
    holder =
      step === 'wolves' ? (
        <>
          <b>{ids.length > 1 ? `Seats ${join(seats)}` : `Seat ${seats[0]}`}</b> {ids.length > 1 ? 'are the wolves' : 'is the wolf'}
        </>
      ) : step === 'double_villagers' ? (
        <>
          <b>{ids.length > 1 ? `Seats ${join(seats)}` : `Seat ${seats[0]}`}</b> {ids.length > 1 ? 'hold two Villagers each' : 'holds two Villagers'}
        </>
      ) : (
        <>
          <b>{who(ids[0])}</b> holds the {roleName(call.role ?? '')}
        </>
      )
  } else {
    const key = call.role ?? ''
    const ofRole = cards.filter((c) => (step === 'wolves' ? roles[c.role]?.team === 'werewolf' && c.role !== 'gargoyle' : c.role === key))
    const allDead = ofRole.length > 0 && ofRole.every((c) => c.killed)
    const fact =
      step === 'double_villagers'
        ? 'No one holds two Villagers'
        : night.note && FACT[night.note]
          ? FACT[night.note]
          : step === 'wolves'
            ? allDead
              ? 'Every wolf is out'
              : 'No wolf is on top'
            : `${roleName(key)} is ${allDead ? 'out' : 'not on top'}`
    const live = ofRole.find((c) => c.is_active && !c.killed)
    const dead = ofRole.find((c) => c.killed)
    const under = ofRole.find((c) => !c.is_active && !c.killed)
    const held =
      step === 'wolves' || step === 'double_villagers'
        ? ''
        : live
          ? `${who(live.player_id)} holds the ${roleName(key)}`
          : under
            ? who(under.player_id)
            : dead
              ? `${who(dead.player_id)} held it`
              : ''
    holder = (
      <>
        <b>{fact}</b>
        {held && ` · ${held}`}
      </>
    )
  }

  // ── the centre of the circle: the choice or the answer ──
  let centre: ReactNode = null
  if (!real) {
    centre = (
      <>
        <span className="text-soft">
          <ClosedEye />
        </span>
        <Line>nothing to tap</Line>
      </>
    )
  } else if (quiet) {
    centre = <Line>no kill tonight</Line>
  } else if (step === 'seer' && night.seerVerdict && sel) {
    const evil = night.seerVerdict.read === 'EVIL'
    centre = (
      <div data-testid="seer-verdict" className="contents">
        <Line>{who(sel)} is</Line>
        <CentreBig kill={evil}>{evil ? 'Evil' : 'Good'}</CentreBig>
        <span className="group-data-[compact=true]:hidden">
          <Line>give the Seer your sign</Line>
        </span>
      </div>
    )
  } else if (step === 'gargoyle' && reveal && sel) {
    centre = (
      <>
        <Line>{who(sel)} is</Line>
        <span data-testid="reveal-text" className="contents">
          <CentreRole>{reveal.text}</CentreRole>
        </span>
      </>
    )
  } else if (step === 'gravekeeper' && reveal) {
    const none = reveal.text === 'No card died'
    centre = (
      <>
        <CentreSmall>Yesterday’s vote took</CentreSmall>
        <span data-testid="reveal-text" className="contents">
          <CentreRole>{none ? 'no card' : `a ${reveal.text}`}</CentreRole>
        </span>
      </>
    )
  } else if (step === 'witch_save' && night.witchSave) {
    centre = (
      <>
        <CentreSmall>The wolves attack</CentreSmall>
        <CentreRole>{who(night.attackedId)}</CentreRole>
      </>
    )
  } else if (night.stripActive) {
    centre = sel ? (
      <>
        <CentreSmall>{call.picked ?? 'Chosen'}</CentreSmall>
        <CentreRole>{who(sel)}</CentreRole>
      </>
    ) : (
      <Line>Tap the seat {call.points} at</Line>
    )
  } else if (step === 'double_villagers') {
    centre = <Line>they see each other</Line>
  }

  // ── the main button: names the action, or what comes next ──
  const selSeat = byId(sel)?.seat
  let main: ReactNode
  if (step === 'resolve') {
    main = (
      <MainButton testid="night-action" disabled={night.busy} onClick={night.act}>
        {night.busy ? 'Day breaks…' : 'Day breaks'}
      </MainButton>
    )
  } else if (night.witchSave) {
    const ws = night.witchSave
    main = (
      <>
        <MainButton testid="witch-save" onClick={() => ws.choose(true)}>
          Save seat {byId(night.attackedId)?.seat}
        </MainButton>
        <AltButton testid="witch-no-save" onClick={() => ws.choose(false)}>
          Don’t save
        </AltButton>
      </>
    )
  } else {
    const label = !real
      ? `Continue · ${then}`
      : night.stripActive && call.verb
        ? sel
          ? `${call.verb} seat ${selSeat}${last ? ' · day breaks' : ''}`
          : `${call.verb} no one${last ? ' · day breaks' : ''}`
        : night.stripActive
          ? sel
            ? `Done · ${then}`
            : `${step === 'seer' ? 'No inspection' : 'No look'} · ${then}`
          : `Done · ${then}`
    main = (
      <MainButton testid="night-action" kill={real && !!call.kills && !!sel} disabled={night.busy} onClick={night.act}>
        {night.busy ? 'Day breaks…' : label}
      </MainButton>
    )
  }

  async function send() {
    if (!reveal) return
    setSending(true)
    try {
      await sendReveal(game.id, reveal.kind, reveal.targetId)
      setSent(`${reveal.kind}:${reveal.targetId}`)
      setToast(`Sent. ${byId(revealHolder)?.display_name ?? 'Their'}’s phone shows it for 5 seconds.`)
    } catch (e) {
      setToast((e as Error).message)
    }
    setSending(false)
  }
  const isSent = !!reveal && sent === `${reveal.kind}:${reveal.targetId}`
  const ghost = 'min-h-12 flex-1 rounded border px-2.5 py-1.5 text-base font-bold disabled:font-medium'

  // Show on my screen: only the role, nothing else, until tapped (DESIGN.md §0).
  if (showing && reveal) {
    return (
      <div className="fixed inset-0 z-30 bg-ground">
        <button
          type="button"
          data-testid="reveal-screen"
          onClick={() => setShowing(false)}
          className="mx-auto flex h-dvh w-full max-w-[440px] flex-col items-center justify-center gap-3.5 p-6 text-center text-ink"
        >
          <span className="text-muted">Show this to {who(revealHolder)} only</span>
          <span className="text-soft">{who(reveal.targetId)} is</span>
          <span className="font-title text-[64px] leading-none [font-weight:var(--sk-title-weight)]">{reveal.text}</span>
          <span className="mt-5 text-muted">Tap to hide</span>
        </button>
      </div>
    )
  }

  const g = GUIDE[step]
  const seats = players
    .filter((p) => p.seat != null)
    .sort((a, b) => a.seat! - b.seat!)
    .map((p) => ({ n: p.seat!, cards: Math.min(2, alive(p.id)) as 0 | 1 | 2, mayor: p.id === game.mayor_player_id }))
  const look = (k: number): SeatLook[] => {
    const p = atSeat(k)
    if (!p) return []
    const l: SeatLook[] = []
    if (real && ids.includes(p.id)) l.push('holder')
    if (p.id === sel) l.push('chosen')
    if (step === 'witch_save' && night.witchSave && p.id === night.attackedId) l.push('hit')
    return l
  }
  const guarded = step === 'guardian' && night.stripActive ? night.disabledIds[0] : null

  return (
    <div className="fixed inset-0 z-10 bg-ground">
      <Screen
        top={
          <TopBar
            chapter={`Night ${roman(n)}`}
            step={Math.min(night.index, calls - 1)}
            steps={Math.max(calls, 1)}
            label={call.label}
            labelTestid="night-role"
            onMenu={() => setMenu('root')}
          />
        }
        thumb={
          <>
            {/* The private answer's two ways out are actions, so they sit in the thumb zone. */}
            {reveal && (step === 'gravekeeper' || sel) && (
              <div data-testid="reveal-card" className="flex flex-none gap-2">
                {reveal.kind === 'gargoyle' && (
                  <button type="button" data-testid="reveal-show" onClick={() => setShowing(true)} className={`${ghost} border-soft text-ink`}>
                    Show on my screen
                  </button>
                )}
                <button
                  type="button"
                  data-testid="reveal-send"
                  onClick={send}
                  disabled={sending || isSent}
                  className={`${ghost} ${isSent ? 'border-line text-muted' : 'border-soft text-ink'}`}
                >
                  {isSent ? `Sent to ${byId(revealHolder)?.display_name}’s phone` : sending ? 'Sending…' : `Send to ${byId(revealHolder)?.display_name}’s phone`}
                </button>
              </div>
            )}
            {main}
            {night.index > 0 ? (
              <BackButton to={CALL[night.steps[night.index - 1]].the} onClick={night.back} />
            ) : (
              <BackButton to="Night falls" onClick={onFall} />
            )}
          </>
        }
      >
        <Holder testid="night-holders">{holder}</Holder>
        {step === 'resolve' ? (
          <>
            <ul data-testid="dawn-list" className="m-0 flex list-none flex-col gap-2 p-0">
              {night.deathIds.length ? (
                night.deathIds.map((id) => (
                  <li key={id} className="flex justify-between gap-3 rounded border border-line bg-surface px-3.5 py-3">
                    <b>{who(id)}</b>
                    <span className="text-muted">{alive(id) <= 1 ? 'is out' : 'loses a card'}</span>
                  </li>
                ))
              ) : (
                <li className="flex justify-between gap-3 rounded border border-line bg-surface px-3.5 py-3">
                  <b>No one</b>
                  <span className="text-muted">loses a card tonight</span>
                </li>
              )}
            </ul>
            <Do>{g.do}</Do>
            {night.error && <p className="m-0 text-ink">{night.error}</p>}
          </>
        ) : (
          <>
            {night.action && <Say testid="night-script">“{night.action}”</Say>}
            {!real ? <ActItOut>{THEATRE_DO}</ActItOut> : <Do>{g.do}</Do>}
            {night.error && <p className="m-0 text-ink">{night.error}</p>}
            {night.relay && (
              <p data-testid="night-relay" className="m-0 text-ink">
                {night.relay}
              </p>
            )}
            {!real ? <Why q={THEATRE_WHY[0]}>{THEATRE_WHY[1]}</Why> : <Why q={g.why[0]}>{step === 'charm' ? roles.charming_wolf?.description : g.why[1]}</Why>}
            <SeatCircle
              seats={seats}
              turn={loadSetup(game.id)?.turn ?? 0}
              look={look}
              canTap={(k) => {
                const p = atSeat(k)
                return !!p && night.stripActive && !night.disabledIds.includes(p.id)
              }}
              onTap={(k) => {
                const p = atSeat(k)
                if (p) night.select(p.id)
              }}
              dimmed={!real}
              centre={centre}
            />
            {guarded && <p className="m-0 text-center text-sm text-muted">Seat {byId(guarded)?.seat} was protected last night, so not again.</p>}
          </>
        )}
      </Screen>
      {toast && (
        <div role="status" className="fixed bottom-[calc(130px+env(safe-area-inset-bottom,0px))] left-1/2 z-30 max-w-[calc(100%-32px)] -translate-x-1/2 rounded-md border border-soft bg-raised px-3.5 py-2.5 text-[15px] text-ink">
          {toast}
        </div>
      )}
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          {menu === 'root' && (
            <>
              <SheetItem title="Players and cards" sub="Every hand, for your eyes only" onClick={() => setMenu('players')} />
              {call.role && <SheetItem title="What does this role do?" sub={`About ${call.the}`} onClick={() => setMenu('role')} />}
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
          {menu === 'role' && call.role && (
            <SheetPanel title={step === 'wolves' ? 'Wolves' : roleName(call.role)} onClose={() => setMenu(null)}>
              <p className="m-0">{roles[call.role]?.description}</p>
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

// Every hand, for the GM's eyes only: the top card, the one under it, and the dead
// cards struck through.
export function PlayersAndCards({
  players,
  cards,
  roles,
  mayorId,
}: {
  players: Player[]
  cards: Card[]
  roles: RoleMap
  mayorId: string | null
}) {
  const name = (k: string) => roles[k]?.name ?? k
  const td = 'border-t border-line py-[7px] align-top'
  return (
    <>
      <p className="m-0">For your eyes only.</p>
      <table className="w-full border-collapse text-base">
        <tbody>
          {[...players]
            .sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99))
            .map((p) => {
              const pc = cards.filter((c) => c.player_id === p.id)
              const top = pc.find((c) => c.is_active && !c.killed)
              const under = pc.find((c) => !c.is_active && !c.killed)
              const dead = pc.filter((c) => c.killed)
              return (
                <tr key={p.id}>
                  <td className={`${td} w-9 tabular-nums text-muted`}>{p.seat}</td>
                  <td className={`${td} pr-2 text-ink`}>
                    {p.display_name}
                    {p.id === mayorId && <span className="text-muted"> · Mayor</span>}
                  </td>
                  <td className={td}>
                    {top && <span className="text-ink">{name(top.role)}</span>}
                    {under && <span className="text-muted"> over {name(under.role)}</span>}
                    {dead.map((c) => (
                      <s key={c.id} className="ml-1.5 text-dim decoration-kill decoration-2">
                        {name(c.role)}
                      </s>
                    ))}
                    {!top && !under && <span className="text-muted"> · out</span>}
                  </td>
                </tr>
              )
            })}
        </tbody>
      </table>
    </>
  )
}
