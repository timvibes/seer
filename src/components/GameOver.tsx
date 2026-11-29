import { useEffect, useState } from 'react'
import { fetchPlayers, fetchVisibleCards } from '../lib/games'
import { roleInfo, type RoleMap } from '../lib/roles'
import { Screen } from '../kit/Screen'
import { MainButton, AltButton } from '../kit/Buttons'
import { skinFor, useSkin } from '../kit/skin'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  roles: RoleMap
  isHost: boolean
  onLeave: () => void
  onNewGame: () => Promise<void>
}

// The end of the game, for everyone (DESIGN.md round 5; stage 5a, D33): the winner,
// then every card by seat, the dead ones struck through. Every card is readable only
// now that the game is 'ended' (RLS, migration 0014): secrecy held during play.
// The GM's phone adds New game. ("Play again with the same table" is in BACKLOG: it
// needs the server to move everyone into a new game.)
export function GameOver({ game, roles, isHost, onLeave, onNewGame }: Props) {
  useSkin(skinFor(game.scenario))
  const [players, setPlayers] = useState<Player[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchPlayers(game.id).then(setPlayers).catch(() => {})
    fetchVisibleCards(game.id).then(setCards).catch(() => {})
  }, [game.id])

  // Each player's two cards in their pick order; seats in order round the table.
  const byPick = (a: Card, b: Card) => Number(b.base_active) - Number(a.base_active)
  const seated = [...players].sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99))
  const lines = game.result ? game.result.split(/ · (?=The )/) : []

  return (
    <Screen
      top={<p className="m-0 text-center text-sm font-bold uppercase tracking-widest text-soft">The end</p>}
      thumb={
        <>
          {error && <p className="m-0 text-center text-ink">{error}</p>}
          {isHost ? (
            <>
              <MainButton
                testid="end-new"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  setError(null)
                  try {
                    await onNewGame()
                  } catch (e) {
                    setError((e as Error).message)
                    setBusy(false)
                  }
                }}
              >
                New game
              </MainButton>
              <AltButton testid="end-leave" onClick={onLeave}>
                Back to the start
              </AltButton>
            </>
          ) : (
            <MainButton testid="end-leave" onClick={onLeave}>
              Back to the start
            </MainButton>
          )}
        </>
      }
    >
      <div data-testid="end-result" className="flex flex-col gap-2 text-center">
        {lines.length > 0 ? (
          lines.map((l) => {
            const [who, ...why] = l.split(' · ')
            return (
              <p key={l} className="m-0">
                <span className="block font-title text-[34px] leading-tight [font-weight:var(--sk-title-weight)]">{who}</span>
                <span className="text-soft">{why.join(' · ')}</span>
              </p>
            )
          })
        ) : (
          <p className="m-0 font-title text-[28px] leading-tight [font-weight:var(--sk-title-weight)]">The Game Master ended the game</p>
        )}
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {seated.map((p) => {
          const pc = cards.filter((c) => c.player_id === p.id).sort(byPick)
          return (
            <li key={p.id} data-testid="end-player" className="flex items-baseline justify-between gap-3 border-b border-line py-2">
              <span className="min-w-0 truncate">
                {p.seat != null && <span className="text-soft">Seat {p.seat} · </span>}
                <b>{p.display_name}</b>
              </span>
              <span className="flex flex-none gap-2 text-right">
                {pc.map((c) => (
                  <span
                    key={c.id}
                    data-testid="end-card"
                    data-killed={c.killed}
                    className={c.killed ? 'text-dim line-through decoration-kill decoration-2' : 'font-bold'}
                  >
                    {roleInfo(roles, c.role).name}
                  </span>
                ))}
              </span>
            </li>
          )
        })}
      </ul>
    </Screen>
  )
}
