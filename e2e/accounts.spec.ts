import { test, expect } from '@playwright/test'
import { account, phone, rpcError } from './support/supabase.ts'

// Accounts and usernames (DECISIONS D41), checked against the server directly, the way
// a phone with developer tools could: usernames are unique ignoring case, only accounts
// have one, nobody reads anyone else's profile, and an account joins a game under its
// username whatever name the phone sends.

const unique = () => `u${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`

test('usernames: unique ignoring case, accounts only, private profiles', async () => {
  const anna = (await account()).client
  const ben = (await account()).client
  const guest = await phone()
  const name = unique()

  // Only accounts have a username.
  expect((await rpcError(guest, 'set_username', { p_name: unique() }))?.message).toContain('Only accounts')

  // Format: 3–20 letters, numbers, dots, underscores.
  for (const bad of ['ab', 'a b c', 'anna!', 'x'.repeat(21)]) {
    expect((await anna.rpc('check_username', { p_name: bad })).data).toBe('invalid')
    expect(await rpcError(anna, 'set_username', { p_name: bad })).not.toBeNull()
  }

  // Claim, then the same name in other capitals is taken for everyone else.
  expect((await anna.rpc('check_username', { p_name: name })).data).toBe('free')
  expect((await anna.rpc('set_username', { p_name: name })).data).toBe(name)
  expect((await anna.rpc('check_username', { p_name: name.toUpperCase() })).data).toBe('free') // her own
  expect((await ben.rpc('check_username', { p_name: name.toUpperCase() })).data).toBe('taken')
  expect((await rpcError(ben, 'set_username', { p_name: name.toUpperCase() }))?.message).toContain('taken')

  // Suggestions are free names.
  const { data: tips } = await ben.rpc('suggest_usernames', { p_name: name })
  expect(tips.length).toBeGreaterThan(0)
  for (const tip of tips as string[]) expect((await ben.rpc('check_username', { p_name: tip })).data).toBe('free')

  // A changed name frees the old one.
  const newer = unique()
  expect((await anna.rpc('set_username', { p_name: newer })).data).toBe(newer)
  expect((await ben.rpc('check_username', { p_name: name })).data).toBe('free')

  // Profiles: each account reads only its own; a guest reads none.
  const { data: seenByBen } = await ben.from('profiles').select('username')
  expect(seenByBen).toEqual([])
  const { data: seenByAnna } = await anna.from('profiles').select('username')
  expect(seenByAnna).toEqual([{ username: newer }])
  expect((await guest.from('profiles').select('username')).data).toEqual([])
  // And nobody writes a profile directly.
  expect((await ben.from('profiles').insert({ username: unique() })).error).not.toBeNull()
  expect((await anna.from('profiles').update({ username: unique() }).neq('username', '')).data ?? []).toEqual([])
  expect((await anna.from('profiles').select('username')).data).toEqual([{ username: newer }])
})

test('joining: an account joins under its username, a guest under the typed name', async () => {
  const host = await phone()
  const { data: game, error } = await host.rpc('create_game')
  if (error) throw error

  const anna = (await account()).client
  const noName = (await account()).client
  const guest = await phone()
  const name = unique()
  await anna.rpc('set_username', { p_name: name })

  // An account without a username can't join yet.
  expect((await rpcError(noName, 'join_game', { p_code: game.code, p_display_name: 'Zed' }))?.message).toContain(
    'Choose a username',
  )
  // The phone's name is ignored for an account; a guest's is used.
  expect(await rpcError(anna, 'join_game', { p_code: game.code, p_display_name: 'Somebody else' })).toBeNull()
  expect(await rpcError(guest, 'join_game', { p_code: game.code, p_display_name: 'Gus' })).toBeNull()
  const { data: players } = await host.from('players').select('display_name').eq('game_id', game.id).order('seat')
  expect(players!.map((p) => p.display_name)).toEqual([name, 'Gus'])
})
