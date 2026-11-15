import { useEffect, useState } from 'react'
import { subscribeToReveals } from './games'

// A player's phone listens for a private reveal sent by the GM (D24) — the
// Gargoyle's check, the Gravekeeper's answer — and shows it for 5 seconds. The
// server writes it to a table only this player can read, so no other phone ever
// receives it (the same secrecy as the cards).
export function usePhoneReveal(playerId: string | null) {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (!playerId) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsub = subscribeToReveals(playerId, (t) => {
      setText(t)
      // One short buzz on arrival (DESIGN.md §0, the player's phone).
      try {
        navigator.vibrate?.(60)
      } catch {
        // no vibration on this device
      }
      clearTimeout(timer)
      timer = setTimeout(() => setText(null), 5000)
    })
    return () => {
      clearTimeout(timer)
      unsub()
    }
  }, [playerId])
  return { text, hide: () => setText(null) }
}
