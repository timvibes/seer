// Display info for card roles. Kept in one place so every screen labels them
// the same way. (Roles are data — this is just presentation.)
const ROLE: Record<string, { label: string; emoji: string }> = {
  villager: { label: 'Villager', emoji: '🧑‍🌾' },
  werewolf: { label: 'Werewolf', emoji: '🐺' },
  seer: { label: 'Seer', emoji: '🔮' },
}

export const roleInfo = (role: string) => ROLE[role] ?? { label: role, emoji: '❓' }
