import type { Game } from '../types'

type Props = {
  game: Game
  onLeave: () => void
}

// End state shown to everyone (E6 follow-up). Shows the public result (who won
// + why); the full recap / role-reveal summary is a BACKLOG item.
export function GameOver({ game, onLeave }: Props) {
  return (
    <div className="w-full max-w-sm space-y-4 text-center">
      <p className="text-3xl font-bold">🏁 Game over</p>
      {game.result ? (
        <p className="text-lg font-semibold text-slate-100">{game.result}</p>
      ) : (
        <p className="text-slate-400">The GM has ended the game.</p>
      )}
      <button
        type="button"
        onClick={onLeave}
        className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold hover:bg-indigo-500"
      >
        Back to home
      </button>
    </div>
  )
}
