// Death causes the GM can tag a hit with, and their labels. Shared by the
// play console's cause dropdown and the history timeline.
export const DEATH_CAUSES: { value: string; label: string }[] = [
  { value: 'day_vote', label: 'Day vote' },
  { value: 'day_sacrifice', label: 'Wolf sacrifice (day)' },
  { value: 'wolf_pack_night', label: 'Wolf pack (night)' },
  { value: 'witch_kill', label: 'Witch potion' },
  { value: 'priest', label: 'Priest' },
  { value: 'hunter_shot', label: 'Hunter shot' },
  { value: 'bbw_shot', label: 'Big Bad Wolf shot' },
  { value: 'charm_link', label: 'Charming link' },
  { value: 'demon_hunt', label: 'Demon Hunter hunt' },
  { value: 'demon_hunt_backfire', label: 'Demon Hunter backfire' },
  { value: 'left', label: 'Left the game' }, // the player quit (D40): nothing triggers
]

export const causeLabel = (value: string) =>
  DEATH_CAUSES.find((c) => c.value === value)?.label ?? value
