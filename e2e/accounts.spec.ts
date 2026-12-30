import { test, expect } from '@playwright/test'
import { account, admin, phone, rpcError } from './support/supabase.ts'
import { closePhones, createGame, join, openPhone } from './support/table.ts'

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

  // A changed name frees the old one. The first choice didn't count; this change does.
  const newer = unique()
  expect((await anna.rpc('set_username', { p_name: newer })).data).toBe(newer)
  expect((await ben.rpc('check_username', { p_name: name })).data).toBe('free')
  // Once every 30 days (Tim, 28 Dec): another change is refused; the same name is fine.
  expect((await rpcError(anna, 'set_username', { p_name: unique() }))?.message).toContain('again on')
  expect(await rpcError(anna, 'set_username', { p_name: newer })).toBeNull()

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

test.describe('sign-up in the app', () => {
  test.afterEach(closePhones)

  test('email → inbox → link → password and username → Your games; then joins as the username', async ({ browser }) => {
    const taken = unique()
    await (await account()).client.rpc('set_username', { p_name: taken })

    const page = await openPhone(browser)
    await page.goto('/')
    await page.getByTestId('welcome-signup').click()

    // The test project only emails the team's own addresses, so the test stands in for
    // Supabase's "confirmation email sent" answer, then confirms the email with the
    // admin key, as tapping the link would.
    const email = `t-${crypto.randomUUID().slice(0, 12)}@seer.test`
    let uid = ''
    await page.route('**/auth/v1/user**', async (route) => {
      if (route.request().method() !== 'PUT') return route.fallback()
      const me = await (await route.fetch({ method: 'GET', postData: undefined })).json()
      uid = me.id
      await route.fulfill({ json: { ...me, new_email: email } })
    })
    await page.getByTestId('signup-email').fill(email)
    await page.getByTestId('signup-send').click()
    await expect(page.getByTestId('inbox')).toContainText(email)
    expect(uid).not.toBe('')

    // The inbox screen moves on by itself once the email is confirmed.
    const { error } = await admin().auth.admin.updateUserById(uid, { email, email_confirm: true })
    if (error) throw error
    await expect(page.getByTestId('finish-account')).toBeVisible({ timeout: 20_000 })

    // A taken name (any capitals) is flagged, with free ones offered.
    await page.getByTestId('finish-password').fill('A-good-passw0rd')
    // A broken name says what's wrong at once.
    await page.getByTestId('finish-username').fill('anna m')
    await expect(page.getByTestId('username-problem')).toContainText('No spaces')
    await expect(page.getByTestId('finish-save')).toBeDisabled()
    await page.getByTestId('finish-username').fill(taken.toUpperCase())
    await expect(page.getByTestId('username-taken')).toBeVisible()
    await expect(page.getByTestId('finish-save')).toBeDisabled()
    const tip = page.getByTestId('username-tip').first()
    const name = (await tip.textContent())!
    await tip.click()
    await expect(page.getByTestId('username-free')).toBeVisible()
    await page.getByTestId('finish-save').click()
    await expect(page.getByTestId('home-join')).toBeVisible()
    await expect(page.getByTestId('home-who')).toContainText(name)
    await expect(page.getByTestId('home-who')).toContainText('your account')

    // Joining by QR: no name to type; the seat carries the username.
    const gm = await openPhone(browser)
    const code = await createGame(gm, 6)
    await page.goto(`/?code=${code}`)
    await expect(page.getByTestId('join-as')).toContainText(name)
    await page.getByTestId('join-submit').click()
    await expect(page.getByTestId('lobby-waiting')).toBeVisible()
    await expect(gm.getByTestId('joined-count')).toHaveText('1 of 6 joined')
  })

  test('log in (a guest is warned about their games), wrong password, log out', async ({ browser }) => {
    const { client, email, password } = await account()
    const name = unique()
    await client.rpc('set_username', { p_name: name })

    // A guest in a game opens Log in from the start screen's menu: warned first.
    const gm = await openPhone(browser)
    const code = await createGame(gm, 6)
    const page = await openPhone(browser)
    await join(page, code, 'Gus', 'qr')
    await page.goto('/')
    await expect(page.getByTestId('home-who')).toContainText('Guest')
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: /^Log in to an account/ }).click()
    await expect(page.getByTestId('login-guest-warning')).toContainText('a game as a guest')

    // A wrong password says so; the right one opens the account's start screen.
    await page.getByTestId('login-email').fill(email)
    await page.getByTestId('login-password').fill('not-the-password')
    await page.getByTestId('login-submit').click()
    await expect(page.getByTestId('login-error')).toHaveText('Wrong email or password.')
    await page.getByTestId('login-password').fill(password)
    await page.getByTestId('login-submit').click()
    await expect(page.getByTestId('home-who')).toContainText(name)
    await expect(page.locator(`[data-testid="my-game"][data-code="${code}"]`)).toHaveCount(0) // the guest's game

    // Log out: back to Welcome; log in from there.
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: /^Log out/ }).click()
    await expect(page.getByTestId('welcome-guest')).toBeVisible()
    await page.getByTestId('welcome-login').click()
    await page.getByTestId('login-email').fill(email)
    await page.getByTestId('login-password').fill(password)
    await page.getByTestId('login-submit').click()
    await expect(page.getByTestId('home-who')).toContainText(name)
  })

  test('Continue with Google: signs in from Welcome, links for a guest; a taken Google account says so', async ({
    browser,
  }) => {
    // Google's own screens can't be driven in a test: check what the app asks Supabase for.
    const page = await openPhone(browser)
    await page.goto('/?code=ABCDEF')
    await page.route('**/auth/v1/authorize**', (route) => route.fulfill({ body: 'to Google' }))
    const signIn = page.waitForRequest((r) => r.url().includes('/auth/v1/authorize'))
    await page.getByTestId('welcome-google').click()
    const url = new URL((await signIn).url())
    expect(url.searchParams.get('provider')).toBe('google')
    expect(url.searchParams.get('redirect_to')).toContain('code=ABCDEF') // the QR's room survives

    // A guest links Google to the guest login instead (keeps their games).
    const guest = await openPhone(browser)
    await guest.goto('/')
    await guest.getByTestId('welcome-guest').click()
    await guest.getByRole('button', { name: 'Menu' }).click()
    await guest.getByRole('button', { name: /^Create an account/ }).click()
    await guest.route('**/auth/v1/user/identities/authorize**', (route) =>
      route.fulfill({ json: { url: new URL(guest.url()).origin + '/' } }),
    )
    const link = guest.waitForRequest((r) => r.url().includes('/user/identities/authorize'))
    await guest.getByTestId('signup-google').click()
    expect(new URL((await link).url()).searchParams.get('provider')).toBe('google')

    // Coming back with a Google account that already has its own account.
    const back = await openPhone(browser)
    await back.goto('/#error=server_error&error_code=identity_already_exists&error_description=x')
    await expect(back.getByTestId('welcome-error')).toHaveText(
      'This Google account already has its own account. Log in with Google instead.',
    )
  })

  test('forgot password: email → link → new password; change username', async ({ browser }) => {
    const { client, email, password } = await account()
    const name = unique()
    await client.rpc('set_username', { p_name: name })

    const page = await openPhone(browser)
    await page.goto('/')
    await page.getByTestId('welcome-login').click()
    await page.getByTestId('login-forgot').click()
    await page.getByTestId('forgot-email').fill(email)
    // The test project only emails the team; stand in for Supabase's "sent" answer.
    await page.route('**/auth/v1/recover**', (route) => route.fulfill({ json: {} }))
    await page.getByTestId('forgot-send').click()
    await expect(page.getByTestId('forgot-sent')).toContainText(email)

    // The emailed link, made with the admin key, opens "Choose a new password".
    const { data, error } = await admin().auth.admin.generateLink({
      type: 'recovery',
      email,
      options: { redirectTo: new URL(page.url()).origin },
    })
    if (error) throw error
    await page.goto(data.properties.action_link)
    await expect(page.getByTestId('new-password-screen')).toBeVisible()
    await page.getByTestId('new-password').fill('short')
    await expect(page.getByTestId('new-password-save')).toBeDisabled()
    // Long enough but only one kind of character (Tim's example): the list says what's missing.
    await page.getByTestId('new-password').fill('aaaaaaaaaa')
    await expect(page.getByTestId('new-password-save')).toBeDisabled()
    const rules = page.getByTestId('new-password-rules').locator('li')
    await expect(rules.filter({ hasText: 'uppercase' })).toHaveAttribute('data-met', 'false')
    await expect(rules.filter({ hasText: '8 characters' })).toHaveAttribute('data-met', 'true')
    // The current password is refused with the right reason (Tim, 28 Dec).
    await page.getByTestId('new-password').fill(password)
    await page.getByTestId('new-password-save').click()
    await expect(page.getByTestId('new-password-error')).toHaveText('That’s your current password. Choose a different one.')
    await page.getByTestId('new-password').fill('A-brand-new-passw0rd')
    await page.getByTestId('new-password-save').click()
    await expect(page.getByTestId('home-who')).toContainText(name)

    // Change username from the menu; the old name is free again.
    const newer = unique()
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: /^Change username/ }).click()
    await page.getByTestId('change-username').fill(newer)
    await expect(page.getByTestId('username-free')).toBeVisible()
    await page.getByTestId('change-save').click()
    await expect(page.getByTestId('home-who')).toContainText(newer)
    // …and not again for 30 days.
    await page.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('button', { name: /^Change username/ })).toContainText('next change from')
    await page.getByRole('button', { name: /^Change username/ }).click()
    await expect(page.getByTestId('change-locked')).toContainText('once every 30 days')
    await page.getByRole('button', { name: /Your games/ }).click()
    expect((await (await phone()).rpc('check_username', { p_name: name })).data).toBe('free') // asked by someone else

    // The new password works.
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: /^Log out/ }).click()
    await page.getByTestId('welcome-login').click()
    await page.getByTestId('login-email').fill(email)
    await page.getByTestId('login-password').fill('A-brand-new-passw0rd')
    await page.getByTestId('login-submit').click()
    await expect(page.getByTestId('home-who')).toContainText(newer)
  })
})

test('the privacy policy and the Impressum open without a login, linked from Welcome (D44)', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('link-privacy').click()
  await expect(page.getByTestId('legal-privacy')).toContainText('Boardgame Buddy e.V. (in formation)')
  await expect(page.getByTestId('legal-privacy')).toContainText('support@doublewerewolf.app')
  await page.getByTestId('link-impressum').click()
  await expect(page.getByTestId('legal-impressum')).toContainText('Responsible for the content')
  await page.getByRole('button', { name: /the app/ }).click()
  await expect(page.getByTestId('welcome-guest')).toBeVisible()
})

test('delete my account: open games left or ended, "Deleted player" in old ones, the login gone (D44)', async () => {
  const host = await phone()
  const { client: anna } = await account()
  const name = unique()
  await anna.rpc('set_username', { p_name: name })
  const { data: me } = await anna.auth.getUser()

  // A lobby she sits in, a game that's over with her in it, and a game she runs.
  const { data: lobby } = await host.rpc('create_game')
  await anna.rpc('join_game', { p_code: lobby.code, p_display_name: 'x' })
  const { data: old } = await host.rpc('create_game')
  await anna.rpc('join_game', { p_code: old.code, p_display_name: 'x' })
  expect(await rpcError(host, 'close_game', { p_game_id: old.id })).toBeNull()
  const { data: hers } = await anna.rpc('create_game')

  expect(await rpcError(anna, 'delete_my_account', {})).toBeNull()

  // Her lobby seat opened up; her name in the finished game is gone; her own game ended.
  expect((await host.from('players').select('id').eq('game_id', lobby.id)).data).toEqual([])
  const { data: oldSeats } = await host.from('players').select('display_name, user_id').eq('game_id', old.id)
  expect(oldSeats).toEqual([{ display_name: 'Deleted player', user_id: null }])
  const { data: gone } = await admin().from('games').select('status, host_user_id').eq('id', hers.id).single()
  expect(gone).toEqual({ status: 'ended', host_user_id: null })

  // The username is free again and the login no longer exists.
  expect((await host.rpc('check_username', { p_name: name })).data).toBe('free')
  expect((await admin().auth.admin.getUserById(me.user!.id)).data.user).toBeNull()
})

test.describe('delete account in the app', () => {
  test.afterEach(closePhones)

  test('from the menu, two taps, then Welcome', async ({ browser }) => {
    const { client, email, password } = await account()
    await client.rpc('set_username', { p_name: unique() })
    const page = await openPhone(browser)
    await page.goto('/')
    await page.getByTestId('welcome-login').click()
    await page.getByTestId('login-email').fill(email)
    await page.getByTestId('login-password').fill(password)
    await page.getByTestId('login-submit').click()
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: /^Delete account/ }).click()
    await expect(page.getByText('It can’t be undone.')).toBeVisible()
    await page.getByTestId('delete-account').click()
    await page.getByTestId('delete-account').click() // the second tap
    await expect(page.getByTestId('welcome-guest')).toBeVisible()
    // The account is gone: logging in again fails.
    await page.getByTestId('welcome-login').click()
    await page.getByTestId('login-email').fill(email)
    await page.getByTestId('login-password').fill(password)
    await page.getByTestId('login-submit').click()
    await expect(page.getByTestId('login-error')).toHaveText('Wrong email or password.')
  })
})

test('the server refuses a weak password, whatever the app sends (D41)', async () => {
  const { client } = await account()
  for (const weak of ['aaaaaaaaaa', 'Aaaaaaaaaa', 'Aaaaaaaaa1']) {
    const { error } = await client.auth.updateUser({ password: weak })
    expect(error?.code, weak).toBe('weak_password')
  }
  expect((await client.auth.updateUser({ password: 'Strong-enough-1' })).error).toBeNull()
})
