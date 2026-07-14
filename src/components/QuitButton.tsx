// "Quit game" — leave a game for good (removes your seat), with a confirm.
// Distinct from "Leave", which keeps the seat and just returns home.
export function QuitButton({ onQuit }: { onQuit: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        if (window.confirm("Quit this game for good? You'll be removed and can't rejoin."))
          onQuit()
      }}
      className="w-full text-sm text-red-400 hover:text-red-300"
    >
      Quit game
    </button>
  )
}
