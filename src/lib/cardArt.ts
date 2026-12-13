// Which illustration a card shows. Art lives in public/cards/<role>.webp. The
// Villager has two variants; we pick one deterministically from the card id — so a
// given card is stable (never flickers across renders/deaths/reloads) but different
// Villager cards vary, and a Double Villager shows two different faces (Tim,
// 2026-07-31).
export function cardArtUrl(card: { id: string; role: string }): string {
  if (card.role !== 'villager') return `/cards/${card.role}.webp`
  let h = 0
  for (let i = 0; i < card.id.length; i++) h = (h * 31 + card.id.charCodeAt(i)) | 0
  return `/cards/villager_${(Math.abs(h) % 2) + 1}.webp`
}
