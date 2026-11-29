import { useState } from 'react'
import { ArmButton } from '../kit/Buttons'
import { SheetPanel } from '../kit/Sheet'
import { endGame } from '../lib/games'
import type { Win } from '../lib/win'
import type { Game } from '../types'

// The win, as the GM sees it inside the day (stage 5a, D33): what to announce, in
// the same plain words every phone's end screen will show.
export function WinBanner({ win }: { win: Win }) {
  return (
    <div data-testid="win-banner" className="flex flex-col gap-1 rounded border border-ink p-3 text-center">
      {win.lines.map((l) => {
        const [who, ...why] = l.split(' · ')
        return (
          <p key={l} className="m-0">
            <span className="block font-title text-[26px] leading-tight [font-weight:var(--sk-title-weight)]">{who}</span>
            <span className="text-soft">{why.join(' · ')}</span>
          </p>
        )
      })}
    </div>
  )
}

// "End the game": two taps, then every phone shows the end screen with every card.
export function EndGameButton({ game, win, testid = 'end-game' }: { game: Game; win: Win | null; testid?: string }) {
  const [error, setError] = useState<string | null>(null)
  return (
    <>
      {error && <p className="m-0 text-center text-ink">{error}</p>}
      <ArmButton
        main
        testid={testid}
        armed="Tap again: end it for everyone"
        onConfirm={() => endGame(game.id, win?.result ?? '').catch((e: Error) => setError(e.message))}
      >
        End the game
      </ArmButton>
    </>
  )
}

// The menu's "End the game", for any moment (a win the app doesn't know, or a game
// abandoned at the table).
export function EndGamePanel({ game, win, onClose }: { game: Game; win: Win | null; onClose: () => void }) {
  return (
    <SheetPanel title="End the game" onClose={onClose}>
      {win ? <WinBanner win={win} /> : <p className="m-0">No team has won yet. Every phone will read: the Game Master ended the game.</p>}
      <p className="m-0">Then everyone sees every card.</p>
      <EndGameButton game={game} win={win} testid="menu-end-game" />
    </SheetPanel>
  )
}
