import { useEffect, useState } from 'react'
import { resolveNight, fetchNightEvents } from './games'
import { gameSettings } from './settings'
import type { RoleMap } from './roles'
import type { Game, Player, Card, NightInputs } from '../types'

export type NightStep =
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

  // Only the roles that can act, in rules order. The Witch is two steps — a
  // binary (save?) and a target pick (kill?) — so that every step has exactly
  // one input, like all the others. Resolve always ends the night.
  const saveStep = witchActive && canSave
  // One potion a night: committing to the save removes the kill step entirely.
  const killStep = witchActive && !killUsed && !save
  const steps: NightStep[] = [
    ...(guardianActive ? (['guardian'] as const) : []),
    ...(wolvesActive ? (['wolves'] as const) : []),
    ...(charmActive ? (['charm'] as const) : []),
    ...(seerActive ? (['seer'] as const) : []),
    ...(saveStep ? (['witch_save'] as const) : []),
    ...(killStep ? (['witch_kill'] as const) : []),
    'resolve',
  ]
  const step = steps[Math.min(stepIndex, steps.length - 1)]

  // Which steps are answered by tapping a person. The rest leave the roster
  // inert — there is nothing to aim at.
  const takesTarget =
    step === 'guardian' ||
    step === 'charm' ||
    step === 'seer' ||
    step === 'witch_kill' ||
    (step === 'wolves' && !firstNightQuiet)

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
  const disabledIds = step === 'guardian' && lastGuard ? [lastGuard] : []

  const prompt =
    step === 'guardian'
      ? 'Guardian protects'
      : step === 'wolves'
        ? firstNightQuiet
          ? 'Wolves wake'
          : 'Wolves attack'
        : step === 'charm'
          ? 'Charming Wolf charms'
          : step === 'seer'
            ? 'Seer inspects'
            : step === 'witch_save'
              ? 'Witch'
              : step === 'witch_kill'
                ? 'Witch kill potion'
                : `Night ${game.phase_number} complete`

  // The pending choice, shown beside the prompt and updated as the GM taps.
  // It lives here rather than on the button because the button must never look
  // like it performs the action — see actionLabel.
  const choice =
    step === 'guardian'
      ? guardian
        ? name(guardian)
        : 'no one'
      : step === 'wolves'
        ? firstNightQuiet
          ? 'no kill tonight'
          : wolf
            ? name(wolf)
            : 'no one'
        : step === 'charm'
          ? charm
            ? name(charm)
            : 'no one'
          : step === 'seer'
            ? seer
              ? name(seer)
              : 'no one'
            : step === 'witch_kill'
              ? witchKill
                ? name(witchKill)
                : 'no one'
              : null

  const stepName = (st: NightStep) =>
    st === 'guardian'
      ? 'Guardian'
      : st === 'wolves'
        ? 'Wolves'
        : st === 'charm'
          ? 'Charming Wolf'
          : st === 'seer'
            ? 'Seer'
            : st === 'witch_save' || st === 'witch_kill'
              ? 'Witch'
              : 'Resolve'

  // The button means one thing everywhere: advance the sequence. It names where
  // it takes you and never claims to *do* anything — the Seer's read has already
  // happened by the time you can press it, so "Inspect Eve" was a lie.
  const actionLabel =
    step === 'resolve'
      ? busy
        ? 'Resolving…'
        : `Resolve night → Day ${game.phase_number}`
      : `Next: ${stepName(steps[stepIndex + 1] ?? 'resolve')}`

  // What the GM has to say out loud at this step, if anything.
  const info =
    step === 'guardian' && lastGuard
      ? `${name(lastGuard)} was protected last night — can't be protected again.`
      : step === 'wolves' && firstNightQuiet
        ? 'Quiet first night: the wolves wake and learn each other, but do not kill.'
        : step === 'seer' && seerRead
          ? `${name(seer)} reads ${seerRead.toUpperCase()} — signal this to the Seer.`
          : step === 'witch_save'
            ? `Tell the Witch: ${attackLine}.`
            : // Only relay the attack here if there was no save step to do it.
              step === 'witch_kill' && !saveStep
              ? `Tell the Witch: ${attackLine}.`
              : step === 'resolve'
                ? `Resulting deaths: ${deaths.length ? deaths.join(', ') : 'none'}`
                : null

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
      })
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return {
    step,
    stepIndex: Math.min(stepIndex, steps.length - 1),
    stepCount: steps.length,
    prompt,
    choice,
    info,
    actionLabel,
    spentPotions:
      step === 'witch_save' || step === 'witch_kill'
        ? [saveUsed && 'Save potion spent', killUsed && 'Kill potion spent']
            .filter(Boolean)
            .join(' · ') || null
        : null,
    takesTarget,
    selectedId: selectedId || null,
    disabledIds,
    select,
    // The Witch's save is the one true binary in the night, so it's the one step
    // that shows two buttons: ember to act, neutral to decline. Choosing the
    // save drops the kill step, so advancing lands on resolve either way.
    witchSave:
      step === 'witch_save'
        ? {
            saveLabel: `Save ${name(wolf)}`,
            choose: (doSave: boolean) => {
              setSave(doSave)
              // One potion a night. Reachable via Back: pick a kill target, go
              // back, then save — without this the stale target wins (`saving`
              // requires !witchKill) and she kills instead of saving.
              if (doSave) setWitchKill('')
              setStepIndex((i) => i + 1)
            },
          }
        : null,
    potions: { saveUsed, killUsed },
    act: () => (step === 'resolve' ? resolve() : setStepIndex((i) => i + 1)),
    back: () => setStepIndex((i) => Math.max(0, i - 1)),
    canBack: stepIndex > 0,
    busy,
    error,
  }
}
