import { Screen, TopBar } from '../kit/Screen'
import { Holder, Say, Do } from '../kit/Say'
import { AltButton, ArmButton } from '../kit/Buttons'
import { SeatCircle, CentreBig, CentreHint, CentreSmall } from '../kit/SeatCircle'
import { skinFor, useSkin } from '../kit/skin'
import { loadSetup } from '../setup/setupState'
import { roman } from '../night/NightFalls'
import type { OwedShot } from '../lib/shots'
import type { Card, Game, Player } from '../types'

// An owed dying shot, in the kit's look (stage 5b, D34): the interrupt that walks
// the GM through each shot one at a time (D16). It names only the dying player's
// seat, never the ability, so the table never learns whether it was the Hunter or
// the Big Bad Wolf. The GM taps the target, or the player doesn't shoot. A Charming
// Wolf's link has no choice: the linked player loses a card. Red, two taps: a card dies.
export function ShotScreen({
  game,
  players,
  cards,
  shot,
  target,
  onTarget,
  onShoot,
  onDecline,
  error,
}: {
  game: Game
  players: Player[]
  cards: Card[]
  shot: OwedShot
  target: string
  onTarget: (id: string) => void
  onShoot: (id: string) => void
  onDecline: () => void
  error: string | null
}) {
  useSkin(skinFor(game.scenario))
  const seatOf = (id: string | null | undefined) => players.find((p) => p.id === id)?.seat
  const atSeat = (k: number) => players.find((p) => p.seat === k)
  const alive = (pid: string) => cards.filter((c) => c.player_id === pid && !c.killed).length
  const seats = players
    .filter((p) => p.seat != null)
    .sort((a, b) => a.seat! - b.seat!)
    .map((p) => ({ n: p.seat!, cards: Math.min(2, alive(p.id)) as 0 | 1 | 2, mayor: p.id === game.mayor_player_id }))
  const turn = loadSetup(game.id)?.turn ?? 0
  const shooter = seatOf(shot.shooterId)
  const charm = shot.kind === 'charm'
  const victim = charm ? shot.target : target || null

  return (
    <Screen
      top={<TopBar chapter={`Day ${roman(game.phase_number ?? 1)}`} label="A card was killed" />}
      thumb={
        <>
          {error && <p className="m-0 text-center text-ink">{error}</p>}
          {victim ? (
            <ArmButton main kill testid="shot-action" armed={`Tap again: seat ${seatOf(victim)} loses a card`} onConfirm={() => onShoot(victim)}>
              {charm ? `Seat ${seatOf(victim)} loses a card` : `Shoot seat ${seatOf(victim)}`}
            </ArmButton>
          ) : null}
          {!charm && (
            <AltButton testid="shot-decline" onClick={onDecline}>
              {target ? 'No shot instead' : 'No shot'}
            </AltButton>
          )}
        </>
      }
    >
      <Holder testid="shot-holder">
        <b>Seat {shooter} lost a card</b> · {charm ? 'their link takes another' : 'they may shoot'}
      </Holder>
      {charm ? (
        <Do>The player linked to seat {shooter} loses a card with them.</Do>
      ) : (
        <>
          <Say>“Player {shooter}, you may take someone with you.”</Say>
          <Do>Tap the player they point at, or No shot.</Do>
        </>
      )}
      <SeatCircle
        seats={seats}
        turn={turn}
        look={(s) => (atSeat(s)?.id === victim ? 'hit' : atSeat(s)?.id === shot.shooterId ? 'holder' : undefined)}
        canTap={charm ? undefined : (s) => !!atSeat(s) && alive(atSeat(s)!.id) > 0 && atSeat(s)!.id !== shot.shooterId}
        onTap={charm ? undefined : (s) => onTarget(atSeat(s)!.id)}
        centre={
          victim ? (
            <>
              <CentreSmall>{charm ? 'Linked' : 'Target'}</CentreSmall>
              <CentreBig kill>{seatOf(victim)}</CentreBig>
            </>
          ) : (
            <CentreHint>Tap the target</CentreHint>
          )
        }
      />
    </Screen>
  )
}
