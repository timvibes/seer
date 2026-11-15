import { useEffect, useState } from 'react'
import { resolveNight, fetchNightEvents } from './games'
import { gameSettings } from './settings'
import type { RoleMap } from './roles'
import type { Game, Player, Card, NightInputs } from '../types'

export type NightStep =
  | 'double_villagers'
  | 'guardian'
  | 'wolves'
  | 'charm'
  | 'gargoyle'
  | 'seer'
  | 'gravekeeper'
  | 'witch_save'
  | 'witch_kill'
  | 'demon_hunter'
  | 'resolve'

// The night as a sequence (D14): a strict rules-defined order, showing only the
// roles that can actually act, one step at a time. The GM taps a player in the
// roster; this holds which step we're on and what's been chosen so far.
//
// Lives in a hook because the spine splits the night across two zones — the
// roster (middle, the target surface) and the thumb zone (bottom, the prompt +
// choice + relay line + action) — and both need the same state. Everything the
// GM reads or acts on is in the thumb zone; the roster is only for tapping.
//
// `enabled` is a secrecy guard, not an optimisation (D1): this hook must be
// called before PlayView's non-host early return, so without it a *player's*
// phone would ask the server for every night payload — the wolf victim, the
// Seer's target, the Witch's kill. Secrets are never sent, not merely hidden.
export function useNight(
  game: Game,
  players: Player[],
  cards: Card[],
  roles: RoleMap,
  enabled: boolean,
  // Blood Moon (D23): a night sealed by the Apostle's sacrifice blocks every Village
  // night action; `cursedId` is the last wolf held over from the day's vote, who
  // dies at dawn after the pack's final kill. The server enforces both.
  sealed = false,
  cursedId: string | null = null,
  // Gravewatch (D24): the role of the card that died in the previous day's vote
  // (null = no card died) — what the Gravekeeper learns.
  votedCard: string | null = null,
) {
  const [nights, setNights] = useState<NightInputs[]>([])
  const [guardian, setGuardian] = useState('')
  const [wolf, setWolf] = useState('')
  const [seer, setSeer] = useState('')
  const [charm, setCharm] = useState('')
  const [save, setSave] = useState(false)
  const [witchKill, setWitchKill] = useState('')
  const [hunt, setHunt] = useState('')
  const [gargoyleTarget, setGargoyleTarget] = useState('')
  const [stepIndex, setStepIndex] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Past nights drive the one-shot rules (potions spent, last night's guard).
  // Keyed on the phase, not just the game: unlike the old panel this hook never
  // unmounts between nights, so it has to refetch deliberately.
  useEffect(() => {
    if (!enabled) return
    fetchNightEvents(game.id).then(setNights).catch(() => {})
  }, [enabled, game.id, game.phase_kind, game.phase_number])

  // Same reason: a new night must start clean, or night 2 inherits night 1.
  useEffect(() => {
    setGuardian('')
    setWolf('')
    setSeer('')
    setCharm('')
    setSave(false)
    setWitchKill('')
    setHunt('')
    setGargoyleTarget('')
    setStepIndex(0)
    setError(null)
    // Critically including busy: resolve() only clears it on failure, because
    // the old panel unmounted at dawn and got a fresh one. A hook doesn't, so a
    // *successful* resolve would leave every later night's button disabled.
    setBusy(false)
  }, [game.phase_kind, game.phase_number])

  const isWolf = (role?: string) => !!role && roles[role]?.team === 'werewolf'
  const cardsOf = (pid: string) => cards.filter((c) => c.player_id === pid)
  const activeRoleOf = (pid: string) =>
    cards.find((c) => c.player_id === pid && c.is_active && !c.killed)?.role
  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => players.find((p) => p.id === pid)?.display_name ?? '—'

  const guardianActive = living.some((p) => activeRoleOf(p.id) === 'guardian_angel') && !sealed
  const seerActive = living.some((p) => activeRoleOf(p.id) === 'seer') && !sealed
  const witchActive = living.some((p) => activeRoleOf(p.id) === 'witch') && !sealed
  const charmActive = living.some((p) => activeRoleOf(p.id) === 'charming_wolf')
  // The Demon Hunter (Blood Moon, D23): hunts from night 2; immune to the Witch's
  // poison while active. The server decides the hunt's outcome — this mirrors it for
  // the GM's death preview.
  const hunterId = living.find((p) => activeRoleOf(p.id) === 'demon_hunter')?.id ?? ''
  const huntAllowed = (game.phase_number ?? 0) >= 2

  const saveUsed = nights.some((n) => n.witch_save)
  const killUsed = nights.some((n) => !!n.witch_kill_target)
  const lastGuard = nights.length ? nights[nights.length - 1].guardian_target : null

  // The Seer reads the active card as it stands going into the night; a player
  // holding two live Werewolf cards reads good (the double-wolf trap).
  const seerRead = (() => {
    if (!seer) return null
    const pc = cardsOf(seer)
    const active = pc.find((c) => c.is_active && !c.killed)
    if (!active) return null
    const alive = pc.filter((c) => !c.killed)
    if (alive.length === 2 && alive.every((c) => isWolf(c.role))) return 'good'
    return isWolf(active.role) ? 'evil' : 'good'
  })()

  const s = gameSettings(game)
  const firstNightQuiet = s.no_first_night_kill && game.phase_number === 1

  // The Gargoyle (Gravewatch, D24): a lone wolf. It checks one player's exact role
  // each night, alone, and joins the pack's kill only once the rest of the pack is
  // gone — when exactly is a GM setting. Until then it is not part of the pack.
  const gargoyleId = living.find((p) => activeRoleOf(p.id) === 'gargoyle')?.id ?? ''
  const isPackWolf = (role?: string) => isWolf(role) && role !== 'gargoyle'
  const gargoyleJoined =
    !!gargoyleId &&
    (s.gargoyle_joins_pack === 'all_wolf_cards_dead'
      ? !cards.some((c) => !c.killed && isPackWolf(c.role))
      : !living.some((p) => isPackWolf(activeRoleOf(p.id))))
  const wolvesActive = living.some((p) => isPackWolf(activeRoleOf(p.id))) || gargoyleJoined
  const gargoyleRead = gargoyleTarget ? (activeRoleOf(gargoyleTarget) ?? null) : null
  // The Gravekeeper (D24): from night 2, the team of the card voted out yesterday.
  const gravekeeperId = living.find((p) => activeRoleOf(p.id) === 'gravekeeper')?.id ?? ''
  const gravekeeperRead: 'wolf' | 'villager' | 'none' = !votedCard
    ? 'none'
    : isWolf(votedCard)
      ? 'wolf'
      : 'villager'
  // Night 1 only, when enabled: open with the one-time Double Villager meet (they
  // wake and acknowledge each other; GAME_RULES / DECISIONS D16). Performed
  // regardless of how many Double Villagers there are, so the sleeping table can't
  // infer the count — the toggle is public, the deal is not (a fixed-ritual point).
  const dvMeet = game.phase_number === 1 && s.double_villagers_know
  const victimProtected = !!wolf && guardian === wolf
  // The Witch isn't told about a victim the Guardian already saved (unless the
  // game opts in) — so it reads as a quiet night to her.
  const hideAttack = victimProtected && !s.witch_told_when_protected
  const canSave = witchActive && !saveUsed && !!wolf && !hideAttack
  // The Witch may use only one potion per night — a save or a kill, not both.
  const saving = canSave && save && !witchKill
  const packDies = !!wolf && !victimProtected && !saving && !firstNightQuiet
  // The night's hits in night order: pack, Witch (nothing to an active Demon
  // Hunter), then the hunt (a wolf card dies, else the Demon Hunter's own).
  const poisonLands = !!witchKill && witchKill !== hunterId
  const huntHit = hunt ? (isWolf(activeRoleOf(hunt)) ? hunt : hunterId) : ''
  // One card per player per night (D23): a player hit twice still loses one card,
  // so list each player once (resolve_night keeps the first hit in night order).
  const deathIds = [
    ...new Set(
      [packDies ? wolf : '', poisonLands ? witchKill : '', huntHit, cursedId ?? ''].filter(Boolean),
    ),
  ]
  const deaths = deathIds.map(name)
  const attackLine =
    !wolf || hideAttack ? 'no one was attacked' : `${name(wolf)} was attacked`

  // The night is a FIXED RITUAL (DECISIONS D16c). The step SET is a function of
  // the game's configured pool — the roles actually dealt — not of who's alive or
  // what's spent. The GM performs the same calls every night; only this private
  // screen knows whether a step is real or theatre. A step that vanished when a
  // role died or a potion ran out would leak that to the whole table.
  const inPool = (roleKey: string) => cards.some((c) => c.role === roleKey)
  const wolfInPool = cards.some((c) => isWolf(c.role))
  // The Witch is always two calls when dealt (heal, then dagger); committing to
  // the heal no longer deletes the dagger call — it turns it into theatre.
  const steps: NightStep[] = [
    ...(dvMeet ? (['double_villagers'] as const) : []),
    ...(inPool('guardian_angel') ? (['guardian'] as const) : []),
    ...(wolfInPool ? (['wolves'] as const) : []),
    ...(inPool('charming_wolf') ? (['charm'] as const) : []),
    ...(inPool('gargoyle') ? (['gargoyle'] as const) : []),
    ...(inPool('seer') ? (['seer'] as const) : []),
    ...(inPool('gravekeeper') ? (['gravekeeper'] as const) : []),
    ...(inPool('witch') ? (['witch_save'] as const) : []),
    ...(inPool('witch') ? (['witch_kill'] as const) : []),
    ...(inPool('demon_hunter') ? (['demon_hunter'] as const) : []),
    'resolve',
  ]
  const stepIdx = Math.min(stepIndex, steps.length - 1)
  const step = steps[stepIdx]

  // Real vs theatre: real = the role can genuinely act right now.
  const witchSaveReal = canSave // witch alive, potion unspent, a victim to save
  const witchKillReal = witchActive && !killUsed && !save
  const hunterReal = !!hunterId && huntAllowed && !sealed
  const gravekeeperReal = !!gravekeeperId && (game.phase_number ?? 0) >= 2 && !sealed
  const stepReal = (
    {
      double_villagers: true,
      guardian: guardianActive,
      wolves: wolvesActive,
      charm: charmActive,
      gargoyle: !!gargoyleId,
      seer: seerActive,
      gravekeeper: gravekeeperReal,
      witch_save: witchSaveReal,
      witch_kill: witchKillReal,
      demon_hunter: hunterReal,
      resolve: true,
    } satisfies Record<NightStep, boolean>
  )[step]

  // The strip shows only when it's actually tappable (Tim, 2026-07-27): a theatre
  // step (role not in play) or the quiet first night has nothing to choose, so we
  // hide the roster rather than render a dead, confusing list.
  const targetSteps: NightStep[] = [
    'guardian',
    'wolves',
    'charm',
    'gargoyle',
    'seer',
    'witch_kill',
    'demon_hunter',
  ]
  const stripActive =
    stepReal && targetSteps.includes(step) && !(step === 'wolves' && firstNightQuiet)
  // The Seer is a reveal, not a commit (Idea 1, 2026-07-27): once a player is
  // tapped the roster collapses into a verdict card (the button turns to "Done").
  // Tapping the card clears the pick and brings the roster back to re-choose.
  const seerVerdict =
    step === 'seer' && seerActive && seer && seerRead
      ? { name: name(seer), read: seerRead === 'evil' ? 'EVIL' : 'GOOD' }
      : null
  // The Gargoyle's check and the Gravekeeper's answer are shown privately (D24):
  // on the GM's own screen, sent to the player's phone, or signalled by hand. The
  // Gargoyle's, like the Seer's, collapses the roster once a player is tapped.
  const seatNo = (pid: string) => players.find((p) => p.id === pid)?.seat ?? '?'
  const reveal =
    step === 'gargoyle' && gargoyleId && gargoyleTarget && gargoyleRead
      ? {
          kind: 'gargoyle' as const,
          title: `Player ${seatNo(gargoyleTarget)} · ${name(gargoyleTarget)}`,
          text: roles[gargoyleRead]?.name ?? gargoyleRead,
          hint: 'Show the Gargoyle this role. Tap to change.',
          targetId: gargoyleTarget,
          onScreen: true,
        }
      : step === 'gravekeeper' && gravekeeperReal
        ? {
            kind: 'gravekeeper' as const,
            title: "Yesterday's vote",
            text:
              gravekeeperRead === 'wolf'
                ? 'Werewolf'
                : gravekeeperRead === 'villager'
                  ? 'Villager'
                  : 'No card died',
            hint: 'Signal the answer to the Gravekeeper.',
            targetId: null,
            onScreen: false,
          }
        : null
  const showStrip = stripActive && !seerVerdict && !(reveal && reveal.kind === 'gargoyle')

  // Who answers this call: the living players whose ACTIVE card is the role (the
  // whole pack for the wolves; the Double Villagers for their meet). Empty when the
  // step is theatre — the "(not active)" note covers that.
  const holdersOf = (role: string) => living.filter((p) => activeRoleOf(p.id) === role).map((p) => p.id)
  const holderIds: string[] =
    step === 'double_villagers'
      ? living
          .filter((p) => {
            const pc = cardsOf(p.id)
            return pc.length === 2 && pc.every((c) => c.role === 'villager')
          })
          .map((p) => p.id)
      : step === 'wolves'
        ? living
            .filter((p) => isPackWolf(activeRoleOf(p.id)) || (gargoyleJoined && p.id === gargoyleId))
            .map((p) => p.id)
        : step === 'witch_save' || step === 'witch_kill'
          ? holdersOf('witch')
          : step === 'resolve'
            ? []
            : holdersOf(
                {
                  guardian: 'guardian_angel',
                  charm: 'charming_wolf',
                  gargoyle: 'gargoyle',
                  seer: 'seer',
                  gravekeeper: 'gravekeeper',
                  demon_hunter: 'demon_hunter',
                }[step as string] ?? '',
              )
  const holders = holderIds.length
    ? `${holderIds.length > 1 ? 'Players' : 'Player'} ${holderIds.map(seatNo).join(', ')} · ${holderIds
        .map(name)
        .join(', ')}`
    : null

  // Each targeting step's current pick (and its setter, for `select`).
  const picks: Partial<Record<NightStep, [string, (id: string) => void]>> = {
    guardian: [guardian, setGuardian],
    wolves: [wolf, setWolf],
    charm: [charm, setCharm],
    gargoyle: [gargoyleTarget, setGargoyleTarget],
    seer: [seer, setSeer],
    witch_kill: [witchKill, setWitchKill],
    demon_hunter: [hunt, setHunt],
  }
  const selectedId = picks[step]?.[0] ?? ''

  // Tapping the selected player again clears the choice — so "no one" is always
  // reachable without hunting for a separate control.
  function select(playerId: string) {
    picks[step]?.[1](playerId === selectedId ? '' : playerId)
  }

  // The Guardian can't protect the same player two nights running; the Demon
  // Hunter can't hunt themselves.
  const disabledIds =
    step === 'guardian' && stripActive && lastGuard
      ? [lastGuard]
      : step === 'demon_hunter' && stripActive
        ? [hunterId]
        : step === 'gargoyle' && stripActive
          ? [gargoyleId]
          : []
  const disabledLabel =
    step === 'demon_hunter' ? 'the Demon Hunter' : step === 'gargoyle' ? 'the Gargoyle' : 'guarded last night'

  // ── Display for Treatment A (D16 step 2): the step owns the screen. `role` and
  // its call/payload lead; the strip is a subordinate tap surface. When a step is
  // theatre, these words fill the space the inert strip vacates.
  const attackSentence = attackLine.charAt(0).toUpperCase() + attackLine.slice(1) + '.'

  const role = (
    {
      double_villagers: 'Double Villagers',
      guardian: 'Guardian Angel',
      wolves: 'Wolves',
      charm: 'Charming Wolf',
      gargoyle: 'Gargoyle',
      seer: 'Seer',
      gravekeeper: 'Gravekeeper',
      witch_save: 'Witch',
      witch_kill: 'Witch',
      demon_hunter: 'Demon Hunter',
      resolve: null,
    } satisfies Record<NightStep, string | null>
  )[step]

  // The call prompt (`action`) is the line the GM says aloud — Tim's per-role
  // scripts (DECISIONS 16d), each opening with the role's wake call. It stays
  // visible even in theatre, because the GM performs the same call whether or not
  // the role is really there. `note` is the muted parenthetical marking theatre
  // and why ("not active", a spent potion). Only a *real* step produces the ink
  // `payload` (the attacked player the Witch must be told); the Seer's read is its
  // own verdict card (`seerVerdict`), not a payload line.
  let action: string | null = null
  let note: string | null = null
  let payload: string | null = null
  let relay: string | null = null

  if (step === 'double_villagers') {
    action = 'Double Villagers, please wake up and acknowledge each other.'
  } else if (step === 'guardian') {
    action = 'Guardian, open your eyes. Who do you want to protect this night?'
    if (!guardianActive) note = 'not active'
  } else if (step === 'wolves') {
    if (firstNightQuiet) {
      action = 'Wolves, open your eyes. No kill tonight — they only learn each other.'
    } else {
      action = 'Wolves, open your eyes. Who do you want to attack this night?'
      if (!wolvesActive) note = 'not active'
    }
  } else if (step === 'charm') {
    action = 'Charming Wolf, open your eyes. Who do you want to charm this night?'
    if (!charmActive) note = 'not active'
  } else if (step === 'gargoyle') {
    action = 'Gargoyle, open your eyes. Point to the player you want to look at.'
    if (!gargoyleId) note = 'not active'
  } else if (step === 'seer') {
    action = 'Seer, open your eyes. Who do you want to inspect this night?'
    if (!seerActive) note = 'not active'
  } else if (step === 'gravekeeper') {
    action = 'Gravekeeper, open your eyes.'
    if (!gravekeeperId) note = 'not active'
    else if ((game.phase_number ?? 0) < 2) note = 'learns from night 2 — give no signal'
  } else if (step === 'witch_save') {
    action =
      'Witch, open your eyes. The following player got attacked last night. Do you want to save that player?'
    if (witchSaveReal) {
      payload = attackSentence
    } else {
      note = saveUsed
        ? 'healing potion already used'
        : !witchActive
          ? 'not active'
          : 'no one was attacked' // witch alive, but nothing to heal
    }
  } else if (step === 'witch_kill') {
    action = 'You also have a poison potion. Do you want to attack a player?'
    if (!witchKillReal) {
      note = killUsed
        ? 'killing potion already used'
        : save
          ? 'potion used to heal'
          : 'not active'
    } else if (witchKill && witchKill === hunterId) {
      relay = 'The Demon Hunter is immune — the potion would be spent for nothing.'
    }
  } else if (step === 'demon_hunter') {
    action = 'Demon Hunter, open your eyes. Point to the player you want to hunt, or shake your head.'
    if (!hunterId) note = 'not active'
    else if (!huntAllowed) note = 'hunts from night 2'
  } else {
    payload = `Night ${game.phase_number} complete`
    relay = `Deaths: ${deaths.length ? deaths.join(', ') : 'none'}`
  }

  const villageSteps: NightStep[] = [
    'guardian',
    'seer',
    'gravekeeper',
    'witch_save',
    'witch_kill',
    'demon_hunter',
  ]
  if (sealed && villageSteps.includes(step)) {
    note = 'sealed by the Blood Moon — give the blocked signal'
    payload = null
    relay = null
  }
  if (step === 'wolves' && gargoyleJoined && !firstNightQuiet) {
    relay = 'The Gargoyle wakes with the pack now — the rest of the pack is gone.'
  }
  if (step === 'wolves' && cursedId) {
    relay = `${name(cursedId)} is the cursed last wolf — one final kill, then it dies at dawn.`
  }

  // The advance button carries the committed action (Tim, 2026-07-27): tap a
  // player and the button names it — "Protect Player 5" — so one press both locks
  // the choice and moves on. Seat number, matching the shot resolver's "Player N".
  // A theatre step has nothing to lock, so it just reads "Continue"; the GM still
  // performs the motion (the phone is private — D16c constrains observable rhythm,
  // not what this screen may honestly say).
  const seatOf = (pid: string) => players.find((p) => p.id === pid)?.seat ?? '?'
  const targetLabel = (verb: string) =>
    selectedId ? `${verb} Player ${seatOf(selectedId)}` : `${verb} no one`
  const actionLabel =
    step === 'resolve'
      ? busy
        ? 'Resolving…'
        : `Resolve night → Day ${game.phase_number}`
      : !stepReal
        ? 'Continue'
        : step === 'guardian'
          ? targetLabel('Protect')
          : step === 'wolves'
            ? firstNightQuiet
              ? 'Continue'
              : targetLabel('Attack')
            : step === 'charm'
              ? targetLabel('Charm')
              : step === 'seer'
                ? selectedId
                  ? 'Done'
                  : 'No inspection'
                : step === 'gargoyle'
                  ? selectedId
                    ? 'Done'
                    : 'No check'
                : step === 'witch_kill'
                  ? targetLabel('Poison')
                  : step === 'demon_hunter'
                    ? targetLabel('Hunt')
                    : 'Continue' // witch_save real → the two-button witchSave drives it

  async function resolve() {
    setBusy(true)
    setError(null)
    try {
      await resolveNight(game.id, {
        guardian_target: guardian || null,
        wolf_victim: firstNightQuiet ? null : wolf || null,
        seer_target: seer || null,
        witch_save: saving,
        witch_kill_target: witchKill || null,
        charm_target: charm || null,
        // Recorded for the Rewind timeline (real-vs-theatre + the read), not used
        // by resolution — resolve_night stores the inputs verbatim (DECISIONS 16f).
        guardian_active: guardianActive,
        wolves_active: wolvesActive && !firstNightQuiet,
        seer_active: seerActive,
        seer_read: seerRead,
        witch_save_active: witchSaveReal,
        witch_kill_active: witchKillReal,
        hunt_target: hunt || null,
        demon_hunter_active: hunterReal,
        charm_active: charmActive,
        dv_revealed: dvMeet,
        gargoyle_target: gargoyleTarget || null,
        gargoyle_read: gargoyleId ? gargoyleRead : null,
        gargoyle_active: !!gargoyleId,
        gravekeeper_active: gravekeeperReal,
        gravekeeper_read: gravekeeperReal ? gravekeeperRead : null,
      })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return {
    // For the redesigned console (D27 stage 3): where we are in the night, who
    // answers, and whether the call is real or theatre. Display only.
    steps,
    index: stepIdx,
    real: stepReal,
    holderIds,
    firstNightQuiet,
    attackedId: wolf && !hideAttack ? wolf : null,
    deathIds,
    sealed,
    step,
    role,
    action,
    note,
    payload,
    relay,
    showStrip,
    seerVerdict,
    reveal,
    holders,
    stripActive,
    selectedId: selectedId || null,
    disabledIds,
    disabledLabel,
    select,
    actionLabel,
    // The Witch's heal is the night's one true binary — the one step that shows
    // two buttons (ember heals, neutral declines). Shown only when it's real;
    // committing to the heal clears any kill target and turns the dagger call to
    // theatre (reachable via Back — without the clear, the stale target wins
    // because `saving` requires !witchKill, so she'd kill instead).
    witchSave:
      step === 'witch_save' && witchSaveReal
        ? {
            saveLabel: `Save Player ${seatOf(wolf)}`,
            choose: (doSave: boolean) => {
              setSave(doSave)
              if (doSave) setWitchKill('')
              setStepIndex((i) => i + 1)
            },
          }
        : null,
    // The last call's button ends the night: Day breaks (D27 stage 4, the Dawn
    // summary is gone; the day's news replaces it). 'resolve' stays as the step after
    // the last call, reached only on a night with no calls at all.
    act: () => (step === 'resolve' || steps[stepIdx + 1] === 'resolve' ? resolve() : setStepIndex((i) => i + 1)),
    back: () => setStepIndex((i) => Math.max(0, i - 1)),
    canBack: stepIdx > 0,
    busy,
    error,
  }
}

export type Night = ReturnType<typeof useNight>
