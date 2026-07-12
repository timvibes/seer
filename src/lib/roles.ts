// Display lookup for card roles, sourced from the `roles` table (DECISIONS D6)
// and passed in as a map so every screen labels roles the same way.
import type { Role } from '../types'

export type RoleMap = Record<string, Role>

export const roleInfo = (roles: RoleMap, key: string): { name: string; emoji: string } =>
  roles[key] ?? { name: key, emoji: '❓' }
