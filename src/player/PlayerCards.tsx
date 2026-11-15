import { useEffect, useState } from 'react'
import { fetchPlayers, fetchVisibleCards, setActiveCard, setReady, subscribeToCards, subscribeToPlayers } from '../lib/games'
import { makeLatest } from '../lib/latest'
import { useVisibilityRefetch } from '../lib/useVisibilityRefetch'
import { SCENARIOS } from '../lib/presets'
import type { RoleMap } from '../lib/roles'
import type { Card, Game, Player } from '../types'
import { Screen, PlayerBar } from '../kit/Screen'
import { Sheet, SheetItem, SheetPanel } from '../kit/Sheet'
import { HouseRules } from '../setup/HouseRules'
import { gameSettings } from '../lib/settings'
import { MainButton, AltButton } from '../kit/Buttons'
import { useSkin, skinFor } from '../kit/skin'
import { RoleArt } from '../kit/RoleArt'
import { RolesInGame } from './RolesInGame'

// A player's two cards after the deal (DESIGN.md §0, the player's phone; DECISIONS
// D27 stage 2c): fanned, the front card on top. Tap the back card to put it on top,
// then "I'm ready"; "Change my top card" un-readies until the GM starts the night.
// The phone only ever receives its own two cards (row-level security); the filter by
// player also covers a GM who sits in as a player on the same login.

export function PlayerCards({
  game,
  roles,
  userId,
  onLeave,
}: {
  game: Game
  roles: RoleMap
  userId: string | null
  onLeave: () => void
}) {
  useSkin(skinFor(game.scenario))
  const [cards, setCards] = useState<Card[]>([])
  const [players, setPlayers] = useState<Player[]>([])
  const [cardFetch] = useState(makeLatest)
  const [menu, setMenu] = useState<null | 'root' | 'roles' | 'rules'>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let on = true
    const loadCards = () => cardFetch.run(fetchVisibleCards(game.id), (c) => on && setCards(c))
    const loadPlayers = () => fetchPlayers(game.id).then((p) => on && setPlayers(p))
    loadCards()
    loadPlayers()
    const a = subscribeToCards(game.id, loadCards)
    const b = subscribeToPlayers(game.id, loadPlayers)
    // A backstop: a live update can go missing when many phones are busy, and a
    // redeal must still reach this phone (the GM's deal screen does the same).
    const poll = setInterval(() => {
      loadCards()
      loadPlayers()
    }, 3000)
    return () => {
      on = false
      a()
      b()
      clearInterval(poll)
    }
  }, [game.id, cardFetch])
  useVisibilityRefetch(() => {
    cardFetch.run(fetchVisibleCards(game.id), setCards)
    fetchPlayers(game.id).then(setPlayers).catch(() => {})
  })

  const me = players.find((p) => p.user_id === userId)
  // Fixed order (by the original deal) so the swap animates instead of snapping.
  const mine = cards.filter((c) => c.player_id === me?.id).sort((a, b) => Number(b.base_active) - Number(a.base_active))
  const top = mine.find((c) => c.is_active) ?? mine[0]
  const under = mine.find((c) => c !== top)
  const tale = SCENARIOS.find((x) => x.key === game.scenario)?.name
  const readyCount = players.filter((p) => p.ready).length
  const ready = !!me?.ready

  // After every tap, fetch the fresh state straight away rather than waiting for the
  // live update, which can arrive late when many phones are busy at once.
  const refresh = () => {
    cardFetch.run(fetchVisibleCards(game.id), setCards)
    fetchPlayers(game.id).then(setPlayers).catch(() => {})
  }
  const act = (work: () => Promise<void>) => {
    setError(null)
    work()
      .then(refresh)
      .catch((e) => {
        // Right after a redeal the screen can still show the old cards for a moment:
        // the fresh fetch fixes that, so only show errors that aren't that.
        refresh()
        if (!/card not found/i.test((e as Error).message)) setError((e as Error).message)
      })
  }

  // the fan's width: the column (at most 440 px, less the side gutters), capped at 360
  const W = Math.min(Math.min(window.innerWidth, 440) - 32, 360)
  const pos = (front: boolean) =>
    front
      ? { left: W / 2 - 150, top: 34, transform: 'rotate(-5deg)', zIndex: 2 }
      : { left: W / 2 - 50, top: 6, transform: 'rotate(6deg)', zIndex: 1 }

  return (
    <>
      <Screen
        top={<PlayerBar name={me?.display_name ?? ''} sub={`Seat ${me?.seat ?? '–'}${tale ? ` · ${tale}` : ''} · your cards`} onMenu={() => setMenu('root')} />}
        thumb={
          !top ? undefined : ready ? (
            <AltButton onClick={() => act(() => setReady(game.id, false))}>
              <span data-testid="unready">Change my top card</span>
            </AltButton>
          ) : (
            <MainButton testid="ready" onClick={() => act(() => setReady(game.id, true))}>
              I’m ready · {roles[top.role]?.name ?? top.role} on top
            </MainButton>
          )
        }
      >
        <h1 className="m-0 font-title text-[34px] leading-[1.05] [font-weight:var(--sk-title-weight)]">Your two cards</h1>
        {!top ? (
          <p className="m-0 text-soft">The Game Master is dealing…</p>
        ) : (
          <>
            <div className="relative mx-auto h-[330px] flex-none" style={{ width: W }}>
              {mine.map((c) => {
                const front = c === top
                const canSwap = !front && !ready
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-testid="hand-card"
                    data-role={c.role}
                    data-state={c.is_active ? 'active' : 'reserve'}
                    disabled={!canSwap}
                    onClick={() => act(() => setActiveCard(c.id))}
                    aria-label={`${roles[c.role]?.name ?? c.role}${front ? ', on top' : ', underneath: tap to put it on top'}`}
                    className={`absolute flex h-[290px] w-[200px] flex-col rounded-[10px] bg-soft p-2 text-ground transition-[left,top,transform,filter] duration-200 ease-out disabled:cursor-default motion-reduce:transition-none ${
                      front ? '' : 'brightness-[0.6]'
                    }`}
                    style={pos(front)}
                  >
                    <span className="relative flex flex-1 items-center justify-center overflow-hidden rounded-md bg-ground">
                      <RoleArt role={c.role} emoji={roles[c.role]?.emoji} size={110} />
                    </span>
                    <span className="px-1 pb-0.5 pt-2 text-center font-title text-[26px] leading-none [font-weight:var(--sk-title-weight)]">
                      {roles[c.role]?.name ?? c.role}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="m-0 text-center font-tale text-[19px] text-soft">{roles[top.role]?.description}</p>
            {ready ? (
              <p className="m-0 text-center tabular-nums text-soft">
                <b className="text-ink">You’re ready</b> · {readyCount} of {players.length} ready
              </p>
            ) : (
              <p className="m-0 text-center text-[15px] text-muted">
                The front card is on top: it’s the one the night sees.{under ? ' Tap the back card to swap.' : ''}
              </p>
            )}
            {error && <p className="m-0 text-center text-soft">{error}</p>}
          </>
        )}
      </Screen>
      {menu && (
        <Sheet onClose={() => setMenu(null)}>
          {menu === 'root' && (
            <>
              {game.deck && <SheetItem title="Roles in this game" sub="Every card and what it does" onClick={() => setMenu('roles')} />}
              <SheetItem title="House rules" sub="Timers and special rules" onClick={() => setMenu('rules')} />
              <SheetItem title="Leave for now" sub="Keep your seat: rejoin from the home screen" onClick={onLeave} />
            </>
          )}
          {menu === 'rules' && (
            <SheetPanel title="House rules" onClose={() => setMenu(null)}>
              <HouseRules deck={game.deck ?? {}} settings={gameSettings(game)} open={false} everything />
            </SheetPanel>
          )}
          {menu === 'roles' && game.deck && <RolesInGame deck={game.deck} roles={roles} onClose={() => setMenu(null)} />}
        </Sheet>
      )}
    </>
  )
}
