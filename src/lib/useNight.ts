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
  | 'seer'
  | 'witch_save'
  | 'witch_kill'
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
) {
  const [nights, setNights] = useState<NightInputs[]>([])
  const [guardian, setGuardian] = useState('')
  const [wolf, setWolf] = useState('')
  const [seer, setSeer] = useState('')
  const [charm, setCharm] = useState('')
  const [save, setSave] = useState(false)
  const [witchKill, setWitchKill] = useState('')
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

  const guardianActive = living.some((p) => activeRoleOf(p.id) === 'guardian_angel')
  const wolvesActive = living.some((p) => isWolf(activeRoleOf(p.id)))
  const seerActive = living.some((p) => activeRoleOf(p.id) === 'seer')
  const witchActive = living.some((p) => activeRoleOf(p.id) === 'witch')
  const charmActive = living.some((p) => activeRoleOf(p.id) === 'charming_wolf')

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
  const deaths = [packDies && name(wolf), witchKill && name(witchKill)].filter(Boolean) as string[]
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
    ...(inPool('seer') ? (['seer'] as const) : []),
    ...(inPool('witch') ? (['witch_save'] as const) : []),
    ...(inPool('witch') ? (['witch_kill'] as const) : []),
    'resolve',
  ]
  const stepIdx = Math.min(stepIndex, steps.length - 1)
  const step = steps[stepIdx]

  // Real vs theatre: real = the role can genuinely act right now.
  const witchSaveReal = canSave // witch alive, potion unspent, a victim to save
  const witchKillReal = witchActive && !killUsed && !save
  const stepReal =
    step === 'guardian'
      ? guardianActive
      : step === 'wolves'
        ? wolvesActive
        : step === 'charm'
          ? charmActive
          : step === 'seer'
            ? seerActive
            : step === 'witch_save'
              ? witchSaveReal
              : step === 'witch_kill'
                ? witchKillReal
                : true

  // The strip shows only when it's actually tappable (Tim, 2026-07-27): a theatre
  // step (role not in play) or the quiet first night has nothing to choose, so we
  // hide the roster rather than render a dead, confusing list.
  const targetSteps: NightStep[] = ['guardian', 'wolves', 'charm', 'seer', 'witch_kill']
  const stripActive =
    stepReal && targetSteps.includes(step) && !(step === 'wolves' && firstNightQuiet)
  // The Seer is a reveal, not a commit (Idea 1, 2026-07-27): once a player is
  // tapped the roster collapses into a verdict card (the button turns to "Done").
  // Tapping the card clears the pick and brings the roster back to re-choose.
  const seerVerdict =
    step === 'seer' && seerActive && seer && seerRead
      ? { name: name(seer), read: seerRead === 'evil' ? 'EVIL' : 'GOOD' }
      : null
  const showStrip = stripActive && !seerVerdict

  const selectedId =
    step === 'guardian'
      ? guardian
      : step === 'wolves'
        ? wolf
        : step === 'charm'
          ? charm
          : step === 'seer'
            ? seer
            : step === 'witch_kill'
              ? witchKill
              : ''

  // Tapping the selected player again clears the choice — so "no one" is always
  // reachable without hunting for a separate control.
  function select(playerId: string) {
    const next = playerId === selectedId ? '' : playerId
    if (step === 'guardian') setGuardian(next)
    else if (step === 'wolves') setWolf(next)
    else if (step === 'charm') setCharm(next)
    else if (step === 'seer') setSeer(next)
    else if (step === 'witch_kill') setWitchKill(next)
  }

  // The Guardian can't protect the same player two nights running.
  const disabledIds = step === 'guardian' && stripActive && lastGuard ? [lastGuard] : []

  // ── Display for Treatment A (D16 step 2): the step owns the screen. `role` and
  // its call/payload lead; the strip is a subordinate tap surface. When a step is
  // theatre, these words fill the space the inert strip vacates.
  const attackSentence = attackLine.charAt(0).toUpperCase() + attackLine.slice(1) + '.'

  const roleOf = (st: NightStep): string | null =>
    st === 'double_villagers'
      ? 'Double Villagers'
      : st === 'guardian'
      ? 'Guardian Angel'
      : st === 'wolves'
        ? 'Wolves'
        : st === 'charm'
          ? 'Charming Wolf'
          : st === 'seer'
            ? 'Seer'
            : st === 'witch_save' || st === 'witch_kill'
              ? 'Witch'
              : null
  const role = roleOf(step)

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
  } else if (step === 'seer') {
    action = 'Seer, open your eyes. Who do you want to inspect this night?'
    if (!seerActive) note = 'not active'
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
    }
  } else {
    payload = `Night ${game.phase_number} complete`
    relay = `Deaths: ${deaths.length ? deaths.join(', ') : 'none'}`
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
                : step === 'witch_kill'
                  ? targetLabel('Poison')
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
        charm_active: charmActive,
        dv_revealed: dvMeet,
      })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return {
    step,
    role,
    action,
    note,
    payload,
    relay,
    showStrip,
    seerVerdict,
    stripActive,
    selectedId: selectedId || null,
    disabledIds,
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
    act: () => (step === 'resolve' ? resolve() : setStepIndex((i) => i + 1)),
    back: () => setStepIndex((i) => Math.max(0, i - 1)),
    canBack: stepIdx > 0,
    busy,
    error,
  }
}

export type Night = ReturnType<typeof useNight>
