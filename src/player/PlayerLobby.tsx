import { useEffect, useState, type ReactNode } from 'react'
import { fetchPlayers, subscribeToPlayers } from '../lib/games'
import { SCENARIOS } from '../lib/presets'
import type { RoleMap } from '../lib/roles'
import type { Game, Player } from '../types'
import { Screen, PlayerBar } from '../kit/Screen'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { ArmButton } from '../kit/Buttons'
import { useSkin, skinFor } from '../kit/skin'
import { RoleArt } from '../kit/RoleArt'
import { IntroGrid } from '../setup/DeckGrid'
import { deckOrder } from '../setup/setupState'

// A player's phone while the GM sets up (DESIGN.md §0, the player's phone; DECISIONS
// D27 stage 2b). It follows the setup's public stage: "You're in" → "You sit in seat
// 3, between…" → the tale's cards. It wears the tale's look from the moment the GM
// confirms the tale. Everything shown here is public: names, seats, the deck counts.

export function PlayerLobby({
  game,
  roles,
  userId,
  onLeave,
  onQuit,
}: {
  game: Game
  roles: RoleMap
  userId: string | null
  onLeave: () => void
  onQuit: () => void
}) {
  useSkin(skinFor(game.scenario))
  const [players, setPlayers] = useState<Player[]>([])
  const [menu, setMenu] = useState<null | 'root' | 'roles' | 'leave'>(null)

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

  const me = players.find((p) => p.user_id === userId)
  const tale = SCENARIOS.find((s) => s.key === game.scenario)?.name
  const seatedStage = game.setup_stage !== null && me?.seat != null
  // The players either side of me, going round the table.
  const bySeat = [...players].filter((p) => p.seat != null).sort((a, b) => a.seat! - b.seat!)
  const at = bySeat.findIndex((p) => p.id === me?.id)
  const left = at >= 0 ? bySeat[(at - 1 + bySeat.length) % bySeat.length] : undefined
  const right = at >= 0 ? bySeat[(at + 1) % bySeat.length] : undefined

  const sub = seatedStage ? `Seat ${me!.seat}${tale ? ` · ${tale}` : ''}` : `Room ${game.code}`
  let q: string
  let lead: ReactNode
  let body: ReactNode = null
  if (game.setup_stage === 'introduced' && game.deck) {
    q = `The tale: ${tale ?? 'Double Werewolf'}`
    lead = 'These are all the cards in this game. Tap one to see what it does. You can look them up all game in the ⋯ menu.'
    body = <IntroGrid deck={game.deck} roles={roles} />
  } else if (seatedStage) {
    q = `You sit in seat ${me!.seat}`
    lead =
      left && right && left.id !== me!.id ? (
        <>
          Between <b className="text-ink">{left.display_name} in seat {left.seat}</b> and{' '}
          <b className="text-ink">{right.display_name} in seat {right.seat}</b>. If that’s wrong, tell the Game Master.
        </>
      ) : (
        'If that’s wrong, tell the Game Master.'
      )
  } else {
    q = 'You’re in'
    lead = `${players.length} player${players.length === 1 ? ' has' : 's have'} joined. The Game Master will seat you next.`
  }

  return (
    <>
      <Screen top={<PlayerBar name={me?.display_name ?? 'New player'} sub={sub} onMenu={() => setMenu('root')} />}>
        <h1 data-testid="lobby-waiting" className="m-0 text-balance font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">
          {q}
        </h1>
        <p className="m-0 text-soft">{lead}</p>
        {body}
      </Screen>
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          {menu === 'root' && (
            <>
              {game.deck && <SheetItem title="Roles in this game" sub="Every card and what it does" onClick={() => setMenu('roles')} />}
              <SheetItem title="Leave for now" sub="Keep your seat: rejoin from the home screen" onClick={onLeave} />
              <SheetItem title="Leave the game" sub="Give up your seat (only before the cards are dealt)" onClick={() => setMenu('leave')} />
            </>
          )}
          {menu === 'roles' && game.deck && (
            <SheetPanel title="Roles in this game" onClose={() => setMenu(null)}>
              <p className="m-0">All {Object.values(game.deck).reduce((a, b) => a + b, 0)} cards, exactly as dealt. This never shows who holds what, or which cards have died.</p>
              <ul className="m-0 flex list-none flex-col p-0">
                {deckOrder(roles, game.deck)
                  .map((r) => (
                    <li key={r.key} className="flex items-start gap-3 border-t border-line py-2.5">
                      <RoleArt role={r.key} emoji={r.emoji} size={36} />
                      <span>
                        <b className="block text-base text-ink">
                          {r.name}
                          {game.deck![r.key] > 1 ? ` ×${game.deck![r.key]}` : ''}
                        </b>
                        <span className="text-sm text-soft">{r.description}</span>
                      </span>
                    </li>
                  ))}
              </ul>
            </SheetPanel>
          )}
          {menu === 'leave' && (
            <SheetPanel title="Leave the game?" onClose={() => setMenu(null)}>
              <p className="m-0">You give up your seat. To play, you’d have to join again before the cards are dealt.</p>
              <ArmButton armed="Tap again: give up my seat" onConfirm={onQuit}>
                Leave the game
              </ArmButton>
            </SheetPanel>
          )}
        </Sheet>
      )}
    </>
  )
}
