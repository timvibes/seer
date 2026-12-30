# Seer — Design Decisions

A log of design/architecture decisions with rationale and status. Check this before making
any architectural choice so you don't contradict or relitigate something already decided.

**Status legend:** ✅ Decided · 🔄 Revisit later · ⚠️ Superseded

---

## D45 — The accounts launch, prepared 🔄 (waiting for the Impressum details and Tim's go-ahead)
*2026-12-30*

While the club sorts out its Impressum details, the launch itself is prepared so it's a checklist on the day (claude.ai project doc `launch-runbook.md`):
- **"Login settings" run, test or live:** live needs "live" typed, and returns links only to doublewerewolf.app (no previews, no local addresses). It leaves the human check (Attack Protection) alone. A read-only look at live (30 Dec) showed: the human check on, Google on but with an older client ID, links valid 1 hour, Supabase's own email sender.
- **"Wipe live data" run** (`supabase/launch/`): counts by default; deletes only with "delete all live data" typed. It empties games, seats, cards, the game log and reveals, and deletes every login (profiles go with them); it keeps `roles`, the rules data. Can't be undone. Count on 30 Dec: 69 games, 280 seats, 526 cards, 497 game events, 3 reveals, 156 logins; 14 roles.
- **Order on the day:** count → migrations 0044–0046 on live → login settings on live → wipe (Tim's go-ahead) → merge `accounts` into `main` → Tim's checks behind the site password → remove the password → publish Google. Rollback: revert the merge; the migrations only add things; the wipe is final.

---

## D44 — Privacy policy and Impressum ✅ (live with the accounts launch)
*2026-12-29*

**Who (Tim's choice):** Double Werewolf is "a project of Boardgame Buddy e.V. (in formation)", the club behind boardgamebuddy.org (not registered yet), with **Tim named as responsible**; contact support@doublewerewolf.app; **no postal address**, as on boardgamebuddy.org. Naming the club is Tim's call with the club. Whether a private, non-commercial site needs a postal address in its Impressum (§5 DDG) is worth checking; this isn't legal advice.

**Where:** `/privacy` and `/impressum` (`src/components/Legal.tsx`), readable without a login, in English like the app; linked from Welcome, from each other, and from the start screen's menu ("Privacy and Impressum"). `vercel.json` sends exactly those two addresses to the app (Vercel doesn't do that by itself), and the live site's password lock (D42) still applies until the launch.

**The privacy policy**, in our own words, takes boardgamebuddy.org's structure (controller, data, legal bases, services, retention, rights, changes) and says what Double Werewolf actually does: account data (email, username, password as a hash, Google's email/name/ID with Continue with Google), a guest's random login ID, game data (seat, name, cards, the game's course; cards shown only where the rules show them), browser storage for the login and a few settings, no tracking or analytics; services Supabase (EU: live Ireland, test Frankfurt), Vercel, Resend (EU, Ireland), Cloudflare Turnstile and Google; legal bases Art. 6(1)(b) and (f) GDPR; retention; rights and the BayLDA. It's worth a check by someone who knows the rules.

**Delete account (Tim's choices, 29 Dec), migration 0046:** the account menu's "Delete account" explains what happens, then takes two taps. `delete_my_account()` on the server, in order: ends the games you run that aren't over (as End the game); leaves the games you're in that aren't over (as Quit: a lobby seat opens up, cards in a running game die as `left`, nothing triggers); renames you **"Deleted player"** in every game; deletes the login, and with it the email, password, Google link and username. The other players' games stay. Games and seats used to point at the login with no rule for its deletion, so Supabase refused to delete anyone who had played: their links (`games.host_user_id`, `players.user_id`) may now be empty and are emptied on deletion. The phone then forgets the login and shows Welcome. The privacy policy says so. Tested on the server (lobby seat gone, a finished game showing "Deleted player", her own game ended, username free, login gone) and in the app.

**Named as responsible:** Tim Lukas Natter (29 Dec).

---

## D43 — Three fixes from Tim's table (28 Dec) ✅
*2026-12-29*

- **The Mayor tie-break: everyone but the tied candidates votes.** A candidate who drops out after round 1 votes again in the tie-break; recusing yourself only costs your vote in round 1. It was a bug: the app kept every first-round candidate out of the count, and the server refused the extra hands because it was sent the first-round candidates. Now the tie-break sends the tied candidates, so the recorded Mayor event lists the candidates of the deciding round. The screen says "All but the tied candidates vote · 4 of 4 hands left".
- **Players and cards keeps each hand in a fixed order:** 1st card (the one put on top at the start, `cards.base_active`), then 2nd. A dead card is struck through in its place, the live top card is highlighted (bold), the card under it grey. Before, the dead card moved to the end and the cards seemed to swap places.
- **Timers count by the clock.** They counted "minus one each second", which a phone pauses while the app is in the background, so time away was lost. A timer now remembers when it started (and what it had counted before a pause) and works the time out from the clock; it redraws at once when the app comes back. The day screen's timers also keep that on the phone (`localStorage`, only the current game and day), so closing and reopening the app mid-speech carries on instead of starting again.
- Tested: `e2e/day-fixes.spec.ts` replays all three (a reload mid-speech; a 40-second jump of the clock without the per-second ticks; a tie-break where the dropped candidate's hand makes 4 of 4).

---

## D42 — The live site behind a password until accounts launch ✅
*2026-12-28*

**Why (Tim):** accounts are close, but there's no privacy page or imprint yet, and anyone who finds doublewerewolf.app could use it. Until step 4 of the accounts plan ships, the live site asks for a password.

**How:** `middleware.ts` (Vercel Routing Middleware) runs on Vercel's server before anything is sent, the app's code included. It asks with the browser's own login box (HTTP Basic auth); any username works, only the password counts. The password is the Vercel environment variable `SITE_PASSWORD`, set by Tim for **Production only**, so previews (test database) stay open. The repo is public, so the password is never in the code; with the variable absent nothing is locked. Supabase isn't affected (phones talk to it directly), so this hides the app, not the database, which the existing login rules already protect.

**Setting it up (28 Dec):** Tim first added the variable on Vercel's team-wide **Shared** tab, which reaches only the projects it's linked to; after linking it to the double-werewolf project and a fresh deploy, the site asked for the password (checked from outside: "Double Werewolf isn't open yet."). A Vercel setting takes effect only with the next deploy.

**Remove it** when accounts go live with the privacy page (step 4), by deleting the variable in Vercel; the file can stay or go.
## D41 — Accounts: email sign-up, usernames, guests kept 🔄 (steps 2 and 3 built on the test project; going live is step 4)
*2026-12-13*

Step 2 of the accounts plan (claude.ai project doc `accounts-and-login-plan.md`), built on branch `accounts` in four pieces: (1) usernames on the server, (2) a Welcome screen with guest play, (3) sign-up, (4) log in, forgotten password and the menu. Google sign-in is step 3; going live (with the wipe) is step 4.

**Tim's choices (13 Dec):**
- **A guest who logs in to an existing account** is warned that their guest games stay with the guest login and will be gone from the phone, then logged in.
- **Usernames:** 3–20 letters, numbers, dots or underscores; unique ignoring upper and lower case.
- **Deleting an account** comes in step 4, with the privacy page and imprint.
- **Emails:** Supabase's built-in sender on the test project for now (team addresses only, a couple an hour); a real sender from doublewerewolf.app in step 4.

**Sign-up order: email → link → password and username.** Supabase turns a guest (anonymous) login into an account only in that order: the email must be confirmed before a password can be set. Everyone signs up this way, so there's one path, and a guest who signs up keeps their games (same login). This moves the password from the mockup's first screen to after the link.

**Piece 1 (done):**
- Migration 0044: table `profiles` (one username per account, unique on `lower(username)`), readable only by its owner and written only through `set_username`. `check_username` (free / taken / invalid), `suggest_usernames` (up to three free names close to a taken one). Only accounts (logins that aren't anonymous) can have a username.
- `join_game`: an account joins under its username and the name the phone sends is ignored; an account without a username can't join yet; guests join under their typed name as before.
- **Login settings in code:** the "Login settings" run (`scripts/auth-config.mjs`) sets the test project: links in emails work 24 hours (was 1 hour), and they may lead back to any preview link or the tests' local address.
- **Test accounts:** the test run fetches the test project's admin key with the Supabase token, hides it in the log, and gives it only to the test process (never to the app's settings), to create pre-confirmed accounts without sending email. `e2e/accounts.spec.ts` checks uniqueness ignoring case, guests can't have a username, nobody reads another's profile or writes one directly, and joining uses the username.
- Secrecy unchanged: other phones see a username only as the player's name in a game; email addresses never leave Supabase's own user table.

**Piece 2 (built, for Tim's test):**
- **No more invisible login on opening.** A phone with no login sees **Welcome**: the title, "Two cards. One night. Nobody to trust.", and Continue with Google, Sign up with email, I have an account: log in, and a quieter **Play as guest**. Google, sign-up and log in stay greyed out until their pieces are built.
- **Play as guest** creates the guest (anonymous) login, after the human check (D25) as before, and opens the start screen. A scanned QR code keeps its room: Welcome says "You're joining room …", and the guest lands on that game's name step.
- A phone that's already logged in goes straight to Your games, as before. **Test players' panes** (`?testers=`) still become guests by themselves.
- The automated tests and the "Join test players" run tap Play as guest on a fresh phone.
- The human check stays on guest logins for now; sign-up, log in and password reset get it in step 4, when live turns it on for them.

**Piece 3 (built, for Tim's test): sign up with email.**
- Welcome → **Sign up with email** → *Your email* (step 1 of 3). A phone with no login becomes a guest first (human check as for Play as guest), then asks Supabase for the confirmation email: the link leads back to the same app (preview or live) and works 24 hours.
- *Check your inbox* (step 2): Send it again, Use a different email, Back to Your games (stays a guest). **Send it again asks for the email again** (fresh link; the older one stops working): Supabase's own resend looks the login up by its current email, which a guest doesn't have, and silently sends nothing (found in Tim's test, 14 Dec). It **moves on by itself**: every 4 seconds it refreshes the login, so tapping the link on another phone or in the mail app's browser also works. The email it waits on is kept across reloads (in the browser's storage) until confirmed.
- *Email confirmed* (step 3): choose a password (at least 8 characters; the server agrees) and a username, checked as you type ("✓ Free" / "That name is taken" with up to three free ones to tap). Then Your games. A confirmed account without a username always lands here first.
- **Who you are (Tim, 14 Dec):** the start screen's top line shows your username and "your account", or "Guest · games stay on this phone". The menu (log out, change username) joins it in piece 4.
- **Errors say what's wrong (Tim, 14 Dec):** a username with a space, a symbol or too few letters says so at once ("No spaces: use a dot or underscore instead, like anna.m"), and a taken name says "That name is taken. Try one of these:", with the field outlined. A too-short password counts down ("2 more"). They're in **ember**, the signal colour, not red: red stays reserved for a card dying (DESIGN.md, Blood).
- **Log out and log in (Tim, 14 Dec), brought forward from piece 4:** the start screen's top line has a ⋯ menu. An account gets **Log out** (back to Welcome). A guest gets **Create an account** (the sign-up steps; same login, games kept) and **Log in to an account**. Log in is email and password; a wrong pair says "Wrong email or password." A guest in games is warned on the log-in screen that those games stay with the guest login and will be gone from this phone. Log out and log in come together, since Welcome's Log in was still greyed out.
- **Joining as an account:** no name to type — "Join room KXRTQM · You join as anna" — the server uses the username anyway (piece 1).
- **An expired or used link** comes back with an error in the address; Welcome or the inbox screen says "That link has expired or was already used. Send a new one."
- **Email wording:** Supabase sends its "confirm your new email address" message, since a guest *adds* an email. Our own text is ready in `scripts/auth-config.mjs` but Supabase allows custom text only with our own email sender, so it comes with step 4.
- Tested: `e2e/accounts.spec.ts` walks Welcome → email → inbox → (confirmed with the admin key, standing in for the email, which the test project can't send to made-up addresses) → password and username, a taken name in other capitals with a tip tapped → Your games → joining by QR as the username.

**Piece 4 (built, for Tim's test): forgot password and change username.**
- **Forgot password:** Log in → "Forgot your password?" → email → "Check your inbox". The screen says "If there's an account for …, we sent it a link", so it never reveals who has an account. The link logs in and opens **Choose a new password** (at least 8 characters), then Your games. The app recognises such a link by `type=recovery` in the address, read once at start-up.
- **Password refusals say the real reason (Tim, 28 Dec):** re-entering the current password ("New password should be different from the old password") was shown as "at least 8 characters". Now: "That's your current password. Choose a different one." Too short, missing character types or a leaked password each get their own line (the test project has only the 8-character rule).
- **Once every 30 days (Tim, 28 Dec), migration 0045:** `profiles.username_changed_at` records the last change; choosing the name at sign-up and saving the same name don't count. `set_username` refuses a second change within 30 days ("You can change your username again on 27 Jan 2027"), whatever a phone sends. The menu says "next change from …" and the Change username screen explains instead of showing the field.
- **Change username** (account menu): the same live checks as sign-up; the old name is free again at once. Games already joined keep the name they were joined under (`players.display_name` is copied at joining, as planned).
- The username and password fields (with their checks) are now shared by sign-up, Change username and the new-password screen.
- Tested: forgot password with a link made by the admin key (standing in for the email), a too-short password refused, the new password logs in; Change username frees the old one.

**Step 3 (built, for Tim's test): Continue with Google.**
- **Google Cloud** (Tim's account): OAuth client "Web application", redirect URIs = both Supabase projects' `/auth/v1/callback`; app in "Testing", so only listed test users can sign in until it's published (step 4). The client ID is in `scripts/auth-config.mjs`; the secret is the GitHub secret `GOOGLE_CLIENT_SECRET`, read only by the "Login settings" run. The test project had Google on already with an older client ID from an earlier dashboard setup; the run replaced it.
- **The button** follows Google's branding rules (the "G" mark, "Continue with Google", dark theme) on Welcome, Log in and the sign-up screen.
- **Who gets what:** Welcome and Log in *sign in* with Google (a returning Google user lands on Your games; a new one on "choose your username", with no email link and no password). A **guest** who picks Google on the sign-up screen *links* it to the guest login, so it becomes an account and keeps its games (Supabase "manual linking", switched on). A Google account that already has its own account comes back with "This Google account already has its own account. Log in with Google instead."
- **Google first (Tim, 28 Dec):** on the sign-up and log-in screens, Continue with Google sits at the top, then "or use your email". It used to sit below the email field, whose keyboard opened at once and covered it on a phone. The keyboard now opens only when the email field is tapped. The sign-up screen's title is "Create an account".
- A QR code's room survives the round trip to Google (the return address keeps `?code=`).
- Tested: what the app asks Supabase for (sign-in vs. linking, the room code kept) and the taken-account message. Google's own screens can't be driven in a test: Tim tests them.

**Step 4, first part: our own email sender (29 Dec).** Resend (Tim's account, signed in with Google), domain doublewerewolf.app in the EU region, verified with Resend's DNS records at Porkbun (DKIM, SPF, DMARC). The "Login settings" run connects it to the **test project** when the GitHub secret `RESEND_API_KEY` is there: login emails come from **Double Werewolf <support@doublewerewolf.app>** (Porkbun forwards support@ to Tim, so replies reach him), with our own texts for sign-up ("Confirm your email") and password reset ("Choose a new password"). Any address can now get emails on the test project, not only the team's. The live project gets the same at the launch.

**Step 4: the human check on log in and forgot password (29 Dec).** The live project's Attack Protection (D25) makes Supabase refuse a password log-in and a forgotten-password email without a Turnstile token, as it already did a guest login. So both screens now run the same invisible check before sending (a fresh one each try, removed when done). Sign-up needs none of its own (it starts by creating a guest login, which carries the check), nor does Google. Previews and the tests skip the check as before (the widget only accepts our live domain, and the test project doesn't require it), so it can only really be tried on the live site: **part of the launch checklist** is to sign up, log in and reset a password there right after the switch.

**Step 4: the password rule (Tim's backlog note, 30 Dec).** A password needs at least 8 characters, a lowercase and an uppercase letter, a number and a symbol (`!@#$%^&*()_+-=[]{};'\:"|<>?,./\`~`, the set Supabase counts). The server enforces it (`password_required_characters` in the "Login settings" run; Supabase's own spelling of the option has the backslash twice); every password field shows the rules as a list that ticks off while typing, Save stays off until all are met, and a refusal from the server says which kinds are missing. Accounts made before keep their old passwords. Tested: `aaaaaaaaaa` refused by the screen and by the server.

**The two ways out of a game (Tim, 14 Dec):** "Leave for now" and "Leave the game" sat side by side meaning opposite things. Now, in every menu:
- **Back to Your games**: your seat stays; tap the game in the list to come back. The GM's menus say the same ("the game waits for you in the list").
- **Quit this game**: the same words as the start screen's ⋯ sheet, the same confirm ("Quit this game?"). In a lobby your seat opens up; in a running game your cards are removed, with the red button (D40). It's now also in the **running game's player menu**, not only on the start screen. During the deal there's only Back to Your games.

---

## D40 — Your games on the start screen; quitting; idle games end after 24 h ✅
*2026-12-06*

Step 1 of the accounts plan (claude.ai project doc `accounts-and-login-plan.md`; mockup "Seer: Your games and login"). Prompted by a game the GM left without ending, which kept pulling everyone back in.
- **No more jumping into a game.** The app used to open your game by itself when you had exactly one (D8). Now the start screen lists **Your games**: one row per game you run or play in, with where it stands ("Lobby · 5 of 8 joined", "Night III", "Day II"), the tale, room code and your seat; "You run it" on yours. Tap a row to open it. Up to 10 **Finished** games below. Buttons: **Join with a code** (main) and **New game**.
- **A row's ⋯** opens what you can do: **press and hold** to see your own cards (hidden while a night's outcome is unannounced), **Open the game**, and **Quit this game** (a player) or **End the game** (the GM, two taps). The mockup had press-and-hold on the whole row; a ⋯ button is easier to find and works with one thumb.
- **Quitting** (Tim): in a lobby you leave and the seat frees up. In a running game, after a confirmation, your remaining cards die with the new cause `left`, which is in no role's trigger list, so nothing fires (no shot, link or curse). You can't rejoin; the GM's timeline says "Left the game". There is no "hide from my list".
- **Idle games end after 24 hours** (Tim): `games.last_activity_at` moves on every change to the game row (every recorded step, deal and setup step changes it). Not on player changes: touching the game from a player's seat claim or card pick deadlocked against the GM's deal (the tests caught it). A job in the database's scheduler (pg_cron) runs **once an hour** and ends games idle for 24 hours, with the result "Ended · 24 h without play" (so up to an hour late). A first version ended them inside `my_games`, on every start screen; those writes made the server slow enough to break other tests.
- **Server:** migration 0043 (`my_games`, a new `quit_game`, `join_game` refuses a player who left). `my_games` returns only the caller's own cards. It's read-only and looks only at the caller's own games, using two new indexes (who runs a game, who plays in it).
- **Test players** (`?testers=`): a pane keeps its room code in the address, so a reload rejoins its game.
- **Test players** fix (Tim's test): a pane joins its room once per page load, so "Leave for now" or "Leave the game" stays left instead of rejoining a second later. A reload of the pane still rejoins.
- **Startup runs once per page load.** In development (and the automated tests) React runs start-up code twice, so a brand-new phone could sign in twice at once and end up holding a different login from the one it joined with (flaky tests: an empty hand after a redeal, a reloaded test pane coming back as a new player). The list of your games now loads during start-up, before the start screen shows, like the old lookup (D8). Live phones weren't affected (production runs it once), but it's fixed everywhere.
- **Branches:** this work was pushed to `main` by mistake for about 3 minutes; `main` deploys live, so it was undone with a revert commit. **New work goes on its own branch** (preview link, tests run there) and reaches `main` only with Tim's go-ahead.
- **Menu wording, live 2026-12-14 (Tim):** every menu says **Back to Your games** (seat kept) and **Quit this game** (same confirm as the ⋯ sheet); a player can now also quit from the running game's menu. During the deal there's only Back to Your games. Built on branch `accounts` and brought to `main` on its own; the rest of that branch (D41) waits for accounts.
- **Live (2026-12-06, Tim's go-ahead):** 0043 installed on the live project ("Apply migration" run; the hourly job is scheduled there too), then `your-games` merged into `main` (the revert e10e2cd undone first). **To go back:** revert the merge on `main`; the database additions can stay (the old app ignores them).

---

## D39 — The app's own address: doublewerewolf.app ✅
*2026-12-06*

Needed before accounts (the email sender and Google's sign-in screen use our own domain), and nicer than the Vercel address.
- **Bought at Porkbun** by Tim (doublewerewolf.app; .app always uses HTTPS). No forwarding domains for now. The shortlist and the reasons are in the claude.ai project doc `domain-shortlist.md`.
- **DNS at Porkbun:** an A record for `@` → 216.198.79.1, and a CNAME for `www` → the `…vercel-dns-017.com` address Vercel gave.
- **Vercel:** `doublewerewolf.app` serves Production; `www.doublewerewolf.app` is a 308 redirect to it. Tip: when adding www, untick "Include apex and www variants", or Vercel refuses with "A domain cannot redirect to itself".
- **Cloudflare Turnstile (D25):** `doublewerewolf.app` and `www.doublewerewolf.app` added to the widget's hostnames, next to `double-werewolf.vercel.app` and `localhost`. Without this the human check fails on the new address.
- `double-werewolf.vercel.app` keeps working. Nothing in the code depended on the old address.
- Which login Tim uses for each service is kept in the Sheet "Seer: service logins registry" (claude.ai).
- Still to do when accounts are built: Supabase Auth's Site URL and redirect URLs, and the email sender's DNS records on this domain.

---

## D38 — The redesign is live ✅
*2026-12-05*

Tim's go-ahead after his test of D36–D37.
- **Live database:** migrations 0037–0042 installed in order through the "Apply migration" run. All additive or replace-only, so the old app kept working during the install.
- **`main` = `redesign`** (fast-forward f900f95 → 0c639cd; nothing on `main` was lost). Vercel deploys `main` to the live address.
- **To go back:** reset `main` to f900f95; the database additions can stay (the old app ignores them).
- From now on, work happens on `main` again; `redesign` can be deleted. Clean-up for later: the old day screens (vote panel, speaking timer, hub) and `ShotResolver`, no longer reachable.

---

## D37 — House rules as a guided walk ✅
*2026-12-05*

Tim: the old house-rules screen crammed 13 settings into one list with no explanation ("the Mayor's round" meant nothing before a game).
- **First a summary**: "Play with the usual rules?", three plain lines (Day, Night, Winning), and **Use the usual rules** in one tap. Most games stop here.
- **Go through them** walks one topic per screen, each opening with what it means at the table, in Tim's order:
  1. **How the day's talk works**: big choices **Speaking round** (the Mayor picks who starts, everyone speaks in turn, then free talk) or **Free talk**, with the times on the same screen. "The Mayor's round" is gone.
  2. **The night**: quiet first night, Double Villagers meet, and the Gargoyle and Witch rules when those cards are in the deck.
  3. **The deal**: never deal X with a wolf card, only for cards in the deck.
  4. **How each side wins.**
  5. **How the powers work**: the fixed rules for this deck, nothing to choose (one card a night, actions use the cards as the night began, what the poison does and doesn't kill, the Guardian Angel, shots, the Priest, the sacrifice).
  Back steps through the topics, then to the summary; the last topic's button is **Use these rules**.
- **The menus' House rules** (GM and phones) show the same topics and wording, read-only.
- No server change: the same settings are saved.

---

## D36 — Tim's test, 5 Dec: the night's button says Next; the day powers move into the menu ✅
*2026-12-05*

- **The night's main button is short.** An action still names itself ("Attack seat 3", "Hunt no one", "Save seat 6"). Every other call just says **Next**, and the last call says **Day breaks**. Gone: "Done · next: the Witch", "Continue · next: …", "No inspection · next: …", and the "· day breaks" tail on actions. Tim: the next call names itself on the next screen, and no extra tap. The day's buttons keep their "Done · next: …" for now.
- **The day's powers move into the ⋯ menu** (reverses D28's button beside Back, which felt odd sitting there all day). The menu's first item names who could act, e.g. "Priest · Wolf sacrifice", and opens the same list. It shows only while someone could.
- **Checked, no change:** in game TJPKQX the Demon Hunter didn't backfire; the wolves had attacked his seat (D35). Actions use the cards as they went into the night, and a player loses at most one card a night (D23).
- **Next:** the house rules at setup, redesigned as a guided walk by topic (planned with Tim before building).

---

## D35 — "Inspect game": a read-only look at a playtest game ✅
*2026-12-05*

A GitHub run (Actions → Inspect game → room code) prints one game from both databases: each seat's two cards (on top at the deal, on top now, dead) and every event the server recorded, with player ids shown as seats. Read-only (SELECTs only, run with `read_only`). Added to check Tim's Demon Hunter question in game TJPKQX: the server had resolved it correctly (the wolves had attacked the Demon Hunter's own seat).

---

## D34 — Stage 5b: the dying shot and Rewind in the kit's look ✅
*2026-11-29*

- **The dying shot** is its own kit screen that interrupts the redesigned day ("Seat 4 lost a card · they may shoot", "Player 4, you may take someone with you."). It still names only the seat, never the ability. Tap the target in the circle; **Shoot seat N** is red and takes two taps; **No shot** declines. A Charming Wolf's link shows the linked seat with "Seat N loses a card". The day picks up where it was afterwards.
- **Rewind** uses the kit's screen: "Rewind" with **Back to now** at the top, the step being viewed, the timeline, the dimmed table, and **Restore to here** as a two-tap button that names how many later steps it discards. The timeline and table inside keep their current layout.
- New test `e2e/shot.spec.ts`: a Hunter killed at night shoots after the news, then the day continues; Rewind opens and closes.
- With this, every in-game screen the GM and players see is in the redesign. What's left of the old day screens (the old vote panel, speaking timer, hub) is no longer reachable; removing that code is a clean-up for after the switch.

---

## D33 — Stage 5a: the end of the game ✅
*2026-11-29*

- **The win leads the day.** From the news on, when a team has won, a banner says it in the end screen's words ("The village wins · Every wolf card is dead") and the main button becomes **End the game** (two taps). This replaces the old "Win condition met" box and fixes the news saying "next: the speaking round" after a deciding night (BACKLOG). An owed dying shot still comes first; the win shows once it's resolved.
- **End the game is in the GM's menu**, at night and by day, for a win the app doesn't know or a game abandoned at the table. It shows the win if there is one, otherwise "the Game Master ended the game".
- **The end screen**, for the GM and every phone, in the tale's skin: the winner large, the reason under it, then every player by seat with both cards, dead ones struck through in red. The GM gets **New game** (straight into setup) and Back to the start; players get Back to the start.
- The public result now reads "The village wins · …" / "The wolves win · …" (no emoji). The win logic moved to `lib/win.ts`, unchanged except the wording.
- **Play again with the same table** is parked in BACKLOG: it needs a server addition to move everyone into a new game.
- Stage 5b next: the leftover screens (Rewind, the dying shot) in the kit's look.

---

## D32 — Test players in one tab: `?testers=ROOMCODE` ✅
*2026-11-28*

Tim needs to see and use the players' screens while testing, from a laptop, with nothing installed (the old `npm run players` windows only work on a machine he sits at; the GitHub "Join test players" run only fills seats).
- **`/?testers=ROOMCODE`** (optionally `&n=6`, up to 12) shows phone-sized player screens side by side, A, B, C…, each joined to the room by itself. Zoom 50–100% (remembered), a Reload per phone. Without a code it asks for one.
- **Each pane is the app itself** with `?as=A`. That name gives the pane's login its own storage key, so the panes are different anonymous players in one tab, and a reload brings back the same player. The pane keeps `?as=` after joining.
- **Only on preview links, local dev and the automated tests** (`VITE_HUMAN_CHECK=off`, dev, test mode). On the live site `?as=` is ignored and the page says it isn't available, so test players never reach the real database. Nothing about secrecy changes: each pane is an ordinary player login and receives only its own cards.
- An automated test checks two panes join as two players and a reload keeps the player (`e2e/testers.spec.ts`).

---

## D31 — Feedback on stage 4b: a standing accusation is the Mayor's vote; one line fewer at night ✅
*2026-11-28*

From Tim's first test of the new day:
- **A standing accusation is the Mayor's vote** (a rule change, now in GAME_RULES). When the Mayor lets it stand, their vote goes on the accused automatically and counts 1½; they can't vote elsewhere or abstain. On screen the accused starts at one hand (worth 1½), − stops there, and the "+½" toggle is gone. The server already insists that the ½ sits on a hand on the accused (0042), so no migration.
- **The Mayor vote highlights only the candidates**; the other seats recede (a new `faded` seat look in the kit).
- **A call that can't act says so in the top bar**, as a small outlined tag after "4 of 8": "not active", "save potion used", "hunts from night 2", "sealed by the Blood Moon · give the blocked sign". The line under the bar that repeated it (with who holds or held the role) is gone: one line fewer. Not red: red stays for a card dying.

---

## D30 — The rest of the day: speaking round, accusation, counted vote, cast out ✅
*2026-11-28 (stage 4b)*

Built as designed in round 3 (DESIGN.md §0, the day); what had to be decided on the way:
- **The day vote is counted on the server** (`resolve_vote_counts`, migration 0042, as planned in D27). The GM sends hands per player, the accused, and whether the Mayor's +½ applies. The server refuses:
  - more hands than living players, fractions, or hands for anyone not alive in this game;
  - an accusation without a Mayor, or of the Mayor themselves;
  - the +½ without an accusation, with the Mayor out, or when the accused has no hand to be the Mayor's;
  - a second vote the same day.

  It applies the ⅓ bar and the tie rule, keeps the Blood Moon curse, and writes the same `vote` event as before (counts instead of names), so the timeline, Rewind and the Gravekeeper read it unchanged. The old `resolve_vote` stays until the switch.
- **Migrations are installed from GitHub** ("Apply migration" run, D29) with a Supabase token stored as a repo secret. 0042 is on the test project; live gets it at the switch.
- **Free speech** skips who-starts and the speaking round; its discussion timer is the game's whole-round time (10:00 by default). After a speaking round the free discussion is 2:00, as in the prototype.
- **No living Mayor** skips the accusation; who-starts then says "the table agrees".
- **The +½ toggle** counts only once the accused has at least one hand (the Mayor's own).
- **Still on the old screens until stage 5** (Tim, 2026-11-28): an owed dying shot (the redesigned day steps aside and picks up where it was once it's resolved) and the win banner, which now shows inside the redesigned day from the news on. The curse is told on the cast-out screen ("Nothing happens").
- A wolf sacrifice already ends the day on the server, so it needs no screen of its own here.
- The speaking round is still recorded on the timeline (first speaker, direction, seconds each).

---

## D29 — Tests and test players run on GitHub, not on Tim's machine ✅
*2026-11-28*

Tim lost access to the machine Seer was built on. Work now happens in a Claude cloud workspace, which can reach GitHub but not Supabase or Vercel, so nothing that needs the database can run there.
- **The test suite runs on GitHub Actions** (`.github/workflows/e2e.yml`): on every push to `main` or `redesign`, and on demand ("Run workflow" in the Actions tab). Same `npm run test:e2e` as D21, against the **test** project only. Its two browser-safe values are repo secrets (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`); the workflow writes them into `.env.test.local`. The HTML report is a download on each run's page for 14 days.
- **Test players join from GitHub too** (`.github/workflows/players.yml`, "Join test players"): the headless mode of `npm run players`. Type the room code; A, B, C… take their seats and stay up to 2 hours. They only fill seats; nobody can click as them. A page with several clickable player phones in one tab is the better option, parked in BACKLOG.
- The test project still pauses after ~7 idle days (D21): restore it in the dashboard if a run fails to connect.

---

## D28 — The day's powers live on one button beside Back; the news is published by the server ✅
*2026-11-15 (stage 4a)*

**The Priest and the wolf sacrifice: a button that names the powers.** Both can happen at any moment of the day, and a sacrifice ends it at once. The old "Day actions" button sat on the old day screen, which goes away.
- **Not in the ⋯ menu.** D16 already said these "can't be buried in an overflow menu", and Tim agreed: they're part of the game's flow.
- **Not on a seat tap.** That was Tim's own idea (tap the person who speaks up), but on several day screens a seat tap already means something else: choosing candidates, picking the accused, counting votes.
- **What was chosen:** one quiet, rounded button beside Back, on every day screen, always in the same spot.
  - Its label names what's possible right now, e.g. **"Priest · Wolf sacrifice"**. Once the Priest has used his power or is out it reads "Wolf sacrifice". With no power left it disappears.
  - It stays during the vote too. Tim: "the GM will decide how to play that".
  - Tapping it lists **only the players who could act**, by seat and role ("Seat 4 · Dan · Werewolf · Sacrifices: the day ends at once"). The GM taps the one who spoke up. The Priest then picks a target; the outcome is previewed; anything that kills a card takes two taps.
  - The label hints that a Priest is still alive with his power. Tim accepted that and will rename it ("Day powers") if it bothers him.
  - Adding a role with a day power later means adding one entry to the button's list.
- **Sizing:** it measures 172 × 44 px and fits beside Back on an iPhone SE.

**The night's news comes from the server** (migration 0041).
- `day_news` works the news out from the night's deaths: seat, first or second card, and whether the player is out. It never includes names, roles or causes. The GM's screen and every phone use the same lines.
- A phone gets the news **only once the GM opens the news screen** (`publish_news`). On Day I that is after the Mayor election, as the rules say. On later days it is a few seconds after Day breaks, not at the very moment the night ends.

**The Mayor election is counted** (`elect_mayor_counts`, as planned in D27).
- The GM sends the candidates and a number of hands per candidate.
- The server refuses:
  - more hands than living non-candidates;
  - votes for someone not running;
  - a "winner" who doesn't strictly lead;
  - fractions;
  - doubled candidates.
- A lone candidate becomes Mayor without a vote.
- The old `elect_mayor` stays until the switch.

**The night ends on its last call.** The Dawn summary screen is gone. The last call's button says "Done · day breaks" (or "Poison no one · day breaks") and ends the night, and the Day breaks moment follows.

---

## D27 — Building the redesign: five stages on a branch, one switch at the end ✅
*2026-11-14*

The D26 designs get built on the git branch `redesign`. `main` (the live app) stays exactly as it is until everything is finished and tested; then it switches over in one go. Tim chose this over shipping stage by stage, which would have left the live app half old and half new for weeks.

**What stays:** the game engine. Dealing, night resolution, deaths, Mayor, reveals, Rewind and the end-of-game reveal all run on the server and are tested. The redesign is mostly new screens on top of them.

**Server changes, all additions, so the live app keeps working during the build:**
- store the **tale** (scenario) on the game, so players' phones wear its skin too;
- store the **deck list** (role counts only) at the deal, for "Introduce the tale" and "Roles in this game". This is public by the round-4 decision, and never says who holds what or which cards died;
- a **ready** flag per player ("I'm ready", "5 of 8 ready");
- **count-based voting** for the day vote and the Mayor election (the GM counts hands with − / +). The server still checks the cap on hands, the ⅓ bar and ties.

Everything else is on the device only: turning the table, Guide me, locked cards, timers.

**The stages**, each ending with something Tim tests on his phone:
1. **The kit and the skins.** Grimm and house colours and fonts as swappable tokens, plus the shared pieces: moon top bar, Say/Do/Why, buttons, menu sheet, seat circle, timers, two-tap arming. Shown on a hidden test page (`?kit`).
2. **Setup and joining**, the GM walk-through and the player side up to "I'm ready".
3. **The night**: the GM console, the player's dark screen, locked cards, reveals.
4. **The day**: news, Mayor election, speaking order, accusation, the − / + vote.
5. **The end and the leftovers**: the end screen and menus. The screens that weren't redesigned (Rewind, Hunter shot, Priest, wolf sacrifice, Blood Moon's special steps) get the kit's look on their current layout. Then a full 8-phone run.

Blood Moon and Standard games use the neutral house look until their skins are designed, which is a later round per D26.

---

## D26 — The big redesign: one structure, a swappable skin per scenario; Grimm first ✅ (process) · ✅ (screens designed) · 🔄 (code not started)
*2026-11-01*

Tim asked for a full UX/UI redesign, built around:
- **offline play first**;
- **far more atmosphere** than D13's Signal Lamp allowed;
- **one thing at a time** for the GM;
- **a first-time GM guided step by step**;
- **setup as a walk-through**: player count → recommended scenarios explained → …

**How it was explored.** The brief is `design/BRIEF.md`; the current app was screenshotted into `design/current/` (`TOUR=1 npx playwright test tour`). The directions live on a private Claude Design canvas, https://claude.ai/artifact/PDoCTKFGCfSmUmom79ahAK, with sources in `design/canvas/`:
- three directions: A Moon Rite, B Ember Console, C Folk Tale;
- then two more variants each of A and C: A2 Blood Moon Rite, A3 Silver Vigil, C2 Grimm, C3 Illuminated Book.

Tim liked **C, C2, A2 and A3**. B (closest to today) was not picked.

**Decided:**
- **One structure, several skins.** What is on each screen, its order and behaviour, is designed once: the top progress bar, the Say / Do / Why block, the seat circle, how votes are counted, where Back and the menu sit. Colours, fonts, ornaments and wording are a swappable "skin", stored as data like the roles, so the app is built once.
  - Later intended mapping: **Gravewatch → Grimm (C2) or Folk Tale (C)**, **Blood Moon → A2**, **Standard → A3** with adaptations.
  - Setup starts in a neutral house look and takes on the skin the moment a scenario is chosen.
- **Design the whole game in C2 Grimm first**, establish every element, then do the other skins.
- **The seat circle stays**, from A, and must also show **how many cards each player has left** (two marks per seat; options in round 1). It is on the GM's screen only, so nothing secret reaches a phone.
- **Seating is modelled now.** This reverses GAME_RULES' "the app does not model seating". Players join in any order, and the **GM drags each one to their real seat number** in the lobby, so the on-screen circle matches the table.
- **Rounds.** For each round, Claude draws on the canvas, Tim comments, Claude revises, and the settled result goes into DESIGN.md. Code starts after rounds 1–3.
  - Round 0: the map, every GM moment in a full game.
  - Round 1: the kit, in Grimm: top bar/progress, Say/Do/Why, main button + Back, menu/Rewind, timers, and the seat circle with card marks (2–3 options).
  - Round 2: the night: real, theatre and unheld calls, then dawn and deaths.
  - Round 3: the day: Mayor election (candidates, 30 s speeches, vote, tie/re-speak), discussion round (speaker + round timers), Mayor accusation + 30 s defence, the vote with the 1.5 weight, cast-out, win check.
  - Round 4: the setup walk-through, including drag-to-seat.
  - Round 5: the player's phone and the end of the game.

**Rounds 0 + 1 settled (2026-11-02).** The map was approved as drawn. The kit is written into DESIGN.md §0, and is GM-screen only, so no secrecy change. It covers:
- waxing-moon top bar without "next";
- the seat circle with two card marks, numbers only, turned to the GM's seat;
- Say/Do/Why style B, plus the Guide me setting;
- red only on killing actions, two-tap arming for irreversible steps;
- timers in the circle, with a clockwise/counter-clockwise switch, counting on past zero, and one buzz.

No marker for the GM's own spot: turning the table is enough, and the circle is on the GM's screen only.

**Rounds 2–5 settled (2026-11-14).** Every round was built as a phone prototype Tim tested on his own phone, and each is written into DESIGN.md §0: the night, the day, the setup, and the player's phone. Round 5 settled two secrecy-relevant points:
- **No public seat circle on players' phones.** Tim: "no need to look at the phones". The backlog idea is dropped. Players get only the GM's spoken news, their own cards and private reveals.
- **Cards are locked during the game.** Seeing your own cards takes two deliberate steps: tap "My cards", then press and hold. Letting go hides them. This guards against showing a card by accident; it is a screen behaviour, not a data change, because the phone only ever holds its own player's cards.

All of the redesign's screens are now designed. Code has not started; the build plan comes next.

---

## D25 — Bot protection: a human check on first sign-in, plus server volume limits ✅
*2026-11-01*

Before playing with strangers online (D22 closed cheating; this closes volume abuse). Anyone could script
unlimited anonymous logins, games, and fake lobby players.
- **Human check (Cloudflare Turnstile + Supabase "Attack Protection").** On a device's very first visit the
  app gets a Turnstile token (usually invisible; a checkbox only if Cloudflare asks) and passes it to
  `signInAnonymously`; Supabase verifies it server-side and refuses logins without one. Once a device is
  logged in it never sees the check again. The site key is public and committed (`src/lib/captcha.ts`,
  domain-bound in Cloudflare: `double-werewolf.vercel.app` + `localhost`); the secret key lives only in the
  Supabase dashboard (Tim entered it — never in chat or the repo). Skipped in `test` mode: the test project
  doesn't require it, so the automated tests are unaffected. **Rollout order matters:** the app that sends
  the token deploys first, then Attack Protection is switched on — the other way round, new visitors
  couldn't log in.
- **Server limits (0036):** a GM may have at most **3 open games** (lobby/dealing/in play) created in the
  last 24 h — older forgotten games don't count, so nobody is locked out by stale tests; at most **20
  players per game** (seated players still rejoin). Security tests cover both.
- Also: Vite updated (8.3.5) — the 4 `npm audit` advisories (dev server only) are gone.
- Not done (judged unnecessary for now): rate-limiting join attempts (6-letter codes make guessing
  impractical), automatic clean-up of old games.

---

## D24 — Gravewatch theme; private reveals on the GM's phone or the player's ✅
*2026-11-01*

Second theme from the roles spec (rules in GAME_RULES.md → "Theme roles — Gravewatch"):
- **Gargoyle** (lone wolf, nightly exact-role check). Doesn't know the pack, the pack doesn't know it (spec
  Q1). **When it joins the pack's kill is a GM setting** (Tim: "program it so we can change it"):
  `gargoyle_joins_pack` = `no_active_wolves` (default — once no other player has an active wolf card) or
  `all_wolf_cards_dead` (the spec's version, which can leave kill-less nights since reserve wolves can't
  kill). Never dealt onto a player holding another wolf card.
- **Gravekeeper** (Village special): reads the **team of the card** that died in the previous day's vote —
  any wolf card → Wolf, any village card → Villager; never the bottom card; nothing died → "No card died"
  (spec Q2, Tim's call). Only `day_vote` deaths count.
- **Offered at every size 6–10:** Standard deck with one plain Werewolf → Gargoyle, one Villager →
  Gravekeeper.
- **Private reveals, chosen each time by the GM** (Tim: offline today, online later):
  1. **Show on my screen** — the GM's phone shows only that one role, full-screen, tap to hide.
  2. **Send to their phone** — the player's phone shows it for 5 s. The **server** computes the answer and
     delivers it to that player's phone only (RLS, like the cards) — a secret that must never reach
     another device, so it goes into the security tests.
  The Gargoyle gets both; the Gravekeeper gets the hand-signal instruction (thumbs down / up / flat) plus
  "Send to their phone". Sending suits online play — at a table a phone lighting up at night (or a
  neighbour moving) gives away who is acting; Tim agrees, so offline play uses the GM's screen or hands.
  The Seer could later get "Send to their phone" too (BACKLOG).

**Built (2026-11-01), migrations 0033–0034:**
- 0033: the two roles; deal_game never pairs the Gargoyle with another wolf card (always, not a setting);
  `record_death` stamps the dying card's `role` into the death event (the Gravekeeper needs it — once a card
  is dead the cards table can't say which of a player's two it was).
- 0034: the `reveals` table — RLS lets a player read only rows for their own seat; `select` granted to
  `authenticated` only; in the realtime publication (Realtime honours RLS). `send_reveal(game, kind, target)`
  is host-only, night-only, and computes the text itself from the cards/log, writing it only for the player
  who actually holds the active Gargoyle / Gravekeeper card.
- Console: the Gargoyle step (after the wolves) and the Gravekeeper step (after the Seer) return a `reveal`
  rendered as a card with "Show on my screen" (Gargoyle only) and "Send to their phone"; `RevealScreen` is
  the full-screen view (the GM's console is replaced entirely while it shows); the phone listens via
  `usePhoneReveal` and shows a reveal for 5 s. The wolves' step excludes the Gargoyle until it joins (per
  `gargoyle_joins_pack`) and tells the GM when it does. Rewind timeline labels both roles.
- Tests: security (a reveal reaches only its player, incl. realtime; players can't send or forge one; no
  login gets nothing; `reveals` in the outsiders check), rules (pairing, the death's card role, the
  Gravekeeper's three answers), app (`e2e/gravewatch.spec.ts`: both reveal paths, the join setting both
  ways, the Gravekeeper night 1 → vote → night 2). 49/49 pass.

**Playtest follow-ups (Tim, 2026-11-01)** — reveals and the Gargoyle/Gravekeeper verified at the table:
- **Role rules section in setup:** rules that belong to a role appear only while that role is in the deck
  (Forbid GA/Seer/Demon Hunter + Wolf, Tell the Witch when protected, Gargoyle joins the kill). "Night & deal
  rules" keeps only the general ones (quiet first night, Double Villager meet).
- **Who answers the call:** every night step shows the holder(s) above the role title — "Player 3 · Anna";
  the whole pack on the wolves' step; the Double Villagers at their meet — so the GM never opens the roster
  to find someone who didn't wake.
- **Day 1 order made explicit:** the Day-1 day-break no longer lists the night's deaths ("First, elect the
  Mayor. The night's results come after."); after the election a full-screen **"Night 1 — what happened"**
  results screen gives the GM the announcement, then the day continues. Day 2+ unchanged. (Completes D18's
  "elect first, announce after" on the GM side.)
- **Wording:** the Gravekeeper's answer is "Werewolf" (not "Wolf"), and the hint is a neutral "Signal the
  answer to the Gravekeeper" — groups signal differently. Wolf/Werewolf consistency elsewhere → BACKLOG.
- Migration 0035 (the phone text: "a Werewolf card"). 50/50 tests pass.

---

## D23 — New roles come as themes; Blood Moon first; one card per player per night ✅
*2026-10-25*

Tim researched new roles (adapted from 狼人杀 / GodLie) into a spec, "Double Werewolf: new roles spec
v0.1": seven roles in themed variants — **Blood Moon** (Blood Moon Apostle + Demon Hunter), **Gravewatch**
(Gargoyle + Gravekeeper), **Clockwork** (Mechanical Wolf + Medium), and the **Nightmare** / **Black Bat**
add-ons. Rules now in GAME_RULES.md.
- **Roles ship as themes (scenarios), not a free mix.** Setup becomes a walk-through: number of players →
  the scenarios that fit that size (with a recommendation) → pick → adjust. **Standard** = the game as
  played so far; a later **Custom** option opens every role. Which characters go where is decided per
  scenario. **Blood Moon is offered at 7–10 players** (where the Standard deck has a Priest): Standard deck
  with Priest → Demon Hunter, one plain Werewolf → Blood Moon Apostle. The Demon Hunter replaces the Priest
  only there.
- **One card per player per night (applies to ALL games, not just themes).** A card can only die once:
  the **first hit in night order** kills it and sets the cause; later hits do nothing; a Witch potion spent
  on an already-hit player is still used up. Tim's call over my suggestion ("any hit that would trigger an
  ability counts") — night order is public knowledge, so first-hit is the clean rule. Replaces the old
  behaviour where wolves + Witch on one player removed both cards.
- **Blood Moon Apostle:** sacrifice → the next night all Village night actions are sealed; the GM announces
  "the blood moon rises" and shows sealed roles a blocked signal. **Last-wolf curse built now** (Tim: build
  and test it, despite being the trickiest piece): voted out as the last wolf card → survives the night,
  the pack kills once more, dies at dawn; **wolves win** if that kill met their condition. The table
  effectively learns who the last wolf is (the vote visibly does nothing) — accepted, since the night
  follows immediately. A last wolf that sacrifices just dies (Village wins).
- **Demon Hunter:** from night 2 (on purpose), after the Witch; immune to the Witch's poison while active.
- **New death causes:** `demon_hunt` (fires the Big Bad Wolf's shot), `demon_hunt_backfire`.
- Spec questions answered: Q3 seal announced (yes); Q4 last-wolf clause (now); Q8 reserve wolves don't wake
  with the pack (confirmed — the pack is active wolf cards only); Q9 replaced by the one-card rule above.
  Q1, Q2, Q5–Q7 belong to the later themes (BACKLOG).

**Built (2026-10-25), migrations 0029–0032:**
- 0029 one card per night; 0030 the two roles, Big Bad Wolf fires on `demon_hunt`, dealing recognises any
  wolf-team card (the wolf list was hardcoded) + `forbid_dh_wolf` (default on); 0031 the hunt (the server
  judges it from start-of-night cards) + poison immunity; 0032 the seal (`seal: true` on the sacrifice death;
  a sealed night drops every Village input and records `sealed`) and the curse (`blood_moon_curse` event at
  the vote; the dawn death `{cause: day_vote, curse: true}` comes after every other hit).
- Console: Demon Hunter step after the Witch ("Hunt Player N"; night 1 theatre "hunts from night 2"); sealed
  Village steps read "sealed by the Blood Moon — give the blocked signal"; the night-fall screen says "The blood
  moon rises."; a curse banner tells the GM to announce that nothing happens; the win advisory gives the
  wolves a simultaneous win after a curse dawn. Setup: Create offers Standard / Blood Moon (7–10, "plays best
  at 8"), the lobby has a scenario row and an Apostle toggle.
- Tests: `e2e/rules.spec.ts` (15 server scenarios) + `e2e/blood-moon.spec.ts` (5 app scenarios). Card art for the
  two roles is Tim's to supply (`public/cards/blood_moon_apostle.png`, `demon_hunter.png`); until then the card
  shows its name on a dark background.

---

## D22 — Lock the server down: no anonymous calls, internal helpers closed, closed by default ✅
*2026-10-25*

Found while writing the security tests, before any were run against live. Tim intends to play with
strangers online, so the bar is "a player with developer tools tries everything", not "friends won't".
**The holes (all present on live since the early migrations):**
1. **Host checks failed open for callers with no login.** Every check read `if v_host <> auth.uid()`; with
   no login `auth.uid()` is null, the comparison is null, and `if null` is false — so the refusal never
   fired. Anyone with a game's id (every player has it) could call any GM function from a raw request,
   including `preview_state`, which returns **every card's role** — a breach of the one hard constraint.
2. **Internal helpers were callable.** Supabase grants EXECUTE on every new function to `anon` and
   `authenticated` by default; the "never granted to clients" comments were wrong. `record_death` (no host
   check) let any player kill anyone; `materialize_game` let anyone rewrite card state.
3. **`set_active_card` had no status check** — a player could swap their active card mid-game.
4. **`join_game` had no status check** — anyone with the 4-character code could join a running game (and
   see its players), or rename themselves mid-game.
D19's RLS review missed 1–2 because it audited table policies, not function privileges.

**The fix — migration 0027:** revoke EXECUTE on all functions from `public`/`anon` (the app always signs in
anonymously first, so the `anon` role needs nothing); revoke `record_death`/`materialize_game` from
`authenticated`; rewrite every `<> auth.uid()` check to null-safe `is distinct from auth.uid()`;
`set_active_card` only while `dealing`; `join_game` only in the `lobby` for new players (a returning player
just gets the game back; renames only in the lobby; names 1–24 chars, also enforced by the input); revoke
every table write privilege from `anon`/`authenticated` (all writes go through functions; RLS stays the
read filter); `anon` keeps only `roles` read (fetched before sign-in).

**Follow-up — migration 0028 (anti-griefing, Tim's call 2026-10-25):**
- **Quit only before the game starts** (lobby / dealing). Quitting deletes the seat and, by cascade, its
  cards — mid-game that rips a player out of the GM's record. In play the player screen shows only
  **Leave** (keeps the seat; come back any time).
- **Room codes: 6 letters** from `ABCDEFGHJKLMNPQRSTUVWXYZ` (no I/O), ~191 million codes, drawn from
  `gen_random_uuid()` (cryptographic) instead of `random()`. The old 4 hex characters (65,536 codes) let a
  script find open lobbies in minutes. Old 4-character codes still join.
- Bot sign-ups (CAPTCHA on anonymous sign-in) deferred to BACKLOG.

**Rules for every future migration (closed by default):**
- New functions are **not** callable until granted: add `grant execute on function … to authenticated` for
  anything the app calls; never grant internal helpers.
- New tables are **not** readable until granted: `grant select on … to authenticated` plus an RLS policy.
- Write host checks as `if v_host is distinct from auth.uid()` — never `<>`.
- Add the new function/table to `e2e/security.spec.ts` (a player and a no-login caller must be refused).

**Verified:** `e2e/security.spec.ts` (11 tests) failed 5/10 before the fix and passes 11/11 after, on the test
project; a full API happy path (create → join → seat → deal → pick → start → night → vote → preview →
advance) and realtime delivery still work. The new realtime test confirms a player's live updates carry
only their own cards.

---

## D21 — Automated tests run against a separate test Supabase project ✅
*2026-10-25*

Tim was testing by hand with ~8 browser clients. We're adding automated end-to-end tests (Playwright: one
GM + N player browser sessions, phone-sized) in three tiers — a **smoke** run and **secrecy** checks for
every release, plus **role/scenario** suites for bigger changes (each new role ships with its own scenario).

The tests run against **a second free Supabase project, `double-werewolf-test`** (ref
`rdembkppnqaonqzuvsqi`, eu-central-1), never the live one — tests create real games and anonymous users,
and shouldn't litter live data or fail when live is paused.
- Built by applying **all migrations 0001–0026** in order (no manual dashboard SQL), so it mirrors what the
  migration files describe. **Every new migration must now be applied to both projects.**
- Auth config (via Management API): anonymous sign-ins **on**; anonymous sign-up limit **1000/h** and token
  refresh **1000/h** (defaults 30/150 would block repeated multi-player runs). Live keeps its defaults.
- Client settings live in gitignored `.env.test.local` (Vite loads it only in `test` mode, so the normal
  dev app keeps using live).
- It pauses after ~7 idle days like live — restore it in the dashboard before a test run after a break.
- Run on demand from Tim's machine for now; CI on push is a later option.

**Running them (from the project folder):**
- `npm run test:e2e` — everything (~30 s): it starts its own copy of the app on port 5174 in `test`
  mode, so it never touches live and doesn't clash with a normal `npm run dev`.
- `npm run test:e2e:headed` — the same, with the browser windows visible.
- `npm run test:report` — opens the HTML report: pass/fail per step, screenshots of the GM and players
  at each beat, and on a failure the screenshots of every phone at that moment.

**What exists (2026-10-25):**
- `e2e/security.spec.ts` — 13 server-side cheat attempts (D22); each must be refused and leave the game
  untouched.
- `e2e/smoke.spec.ts` — GM + 8 phone-sized players through the real app: create (6-letter code) → join
  (half by code, half by QR link) → deal (each phone shows exactly its own two cards) → pick active cards
  → Night 1 (Guardian protects, wolves attack, Seer reads a wolf as EVIL, Witch told the victim) →
  dawn gate holds every phone → Mayor election → dawn lifts, victim sees the lost card → day vote voting
  out the wolf → Night 2; key buttons checked to sit in the thumb zone. The deal is random, so the test
  reads it from the GM's review and casts the night around it (redealing if needed).
- `e2e/rules.spec.ts` — server-level rules scenarios (set up a game directly, play the exact situation,
  check the outcome); `e2e/blood-moon.spec.ts` — the Blood Moon theme through the app. New rules/roles add
  scenarios to these.
- Elements the tests use carry `data-testid` labels (invisible), so the tests survive the redesign.
  Keep them when restyling.

**Proven useful on day one:** the smoke test failed ~1 run in 4 and exposed a real race: a realtime
refetch and a wake-up refetch (`useVisibilityRefetch`) of the game row could answer out of order; the
stale row made `committed_seq` step backwards, which the GM console reads as a Rewind, resetting the day
(GM bounced back to the speaking round after applying a vote). Fix: `src/lib/latest.ts` — only the most
recently started fetch may apply (game row in App, card lists in PlayView/CardScreen); 8/8 runs pass
after. A deliberately planted bug (Seer reads inverted) was caught at the Seer step with a clear message.

---

## D20 — The day vote is two big steps: accusation, then target-first on the roster ✅
*2026-07-31*

The GM day-vote (`VotePanel`) felt clunky — tiny chips, a confusing target→voters mode-switch, and the
Mayor's accusation crammed above the votes. Rebuilt from an approved interactive mockup; target-first is kept
(Tim's call) but made big and stepped:
- **Step 1 — the Mayor's accusation** (only when a Mayor is alive): tap the accused on a big roster, and the
  **stance button in the thumb** — *"[name] stands · 1.5×"* / *"Doesn't stand"* — both records the stance
  **and** starts the vote. No separate in-roster "does it stand?" selection, no separate Next. Tap none →
  *"Start the vote →"*.
- **Step 2 — voting**, big roster rows: tap a player → a focused screen to tap their voters (add via big
  rows, remove via pills) → a big **✓ Done** returns to the roster. The **roster is the overview** — each row
  shows the player, their weighted count, and who voted for them — and **Apply vote result** (with the live
  outcome) lives there, where you see everything at once.

Data/logic unchanged: same `resolve_vote(votes, accused)` call and 1.5× weighting (auto-applies when the
Mayor's recorded vote is on the accused and it stands).

**The Mayor election (`MayorPanel`) reuses this voting pattern** — and drops the old voter/candidate/recused
standing step: whoever receives votes is a candidate. Plurality wins (most votes, no threshold). A **tie for
the top runs a head-to-head second round** among the tied candidates — client-side rounds (the room re-votes;
round 2's roster is restricted to the tied set); a clear winner elects, **still tied → No Mayor** (no third
round). Only the *final* round's votes + result reach `elect_mayor` (no server change; the RPC already
validates the elected mayor is the outright top of the submitted votes).

---

## D19 — `game_events` is host-only (RLS secrecy-leak fix) ✅
*2026-07-31*

An RLS audit (prompted by the public deploy) caught a **D1 break**. `game_events` was **member-readable**
(policy from 0004, on the assumption "secrets never go in the payload"), but night/death/vote events added
since carry **the wolves' victim, the Seer's target *and* read, the Witch's actions, the charm target,
deaths, and full vote tallies** — so any player could read the entire hidden-role log, by direct query *or*
realtime subscription (the table is in the realtime publication). Fixed in **migration 0026**: reads
restricted to the **host**. No player feature needs the log — the phase lives on `games`, a player learns of
their own death via their own `cards` (owner-scoped RLS), and a player-facing event log was explicitly ruled
out (D1 refinement / BACKLOG). Verified on the live DB: only the `host can read game events` policy remains,
and RLS is enabled on every sensitive table (`cards`, `game_events`, `games`, `players`). **Rule going
forward: `game_events` must never be member-readable again** — anything a player legitimately needs belongs
on `games`/`cards` or a purpose-built, secret-free projection.

---

## D18 — The player screen is a hand of illustrated cards, and Day 1 holds its dawn ✅
*2026-07-31*

The player's own view — the card-pick screen and the in-play view — was a pair of flat buttons; it becomes
the **"moment"** DESIGN.md always intended: an art-drenched hand of cards, the deliberate opposite of the
restrained console.

- **The cards.** Each role has a full-bleed illustration (`public/cards/<role>.png` — Tim's muted, pale-on-
  black pencil/manga sketches: a *stylised* moment, not the banned tabletop skeuomorphism). Role name over
  the top, a state tab at the foot (`PlayerCard`; art map `cardArt.ts`). The **Villager has two variants**,
  picked **deterministically from the card id** — stable per card (no flicker), varied across cards, so a
  Double Villager shows two faces.
- **The hand.** `PlayerHand` fans the two cards — **active in front (down-left), reserve tucked up-right**
  with its name peeking so it stays readable; the front/back **swap animates**. On the **pick screen** you
  tap the reserve to make it active; **in play** it's read-only (the active card only changes on death).
  Fixed element order (by original pick) so the DOM nodes persist and the swap tweens instead of snapping.
- **States.** Active wears the single **ember frame**; reserve is quiet; a **lost** card is **"extinguished"**
  — desaturated + a heavy dark wash + a thicker, brighter strike through the name. Chosen over a "Lost"
  banner, which fought the art (Tim, 2026-07-31).

**The Day-1 dawn gate.** Night deaths commit at resolution, which flips player phones to the day (and a
killed player's struck card) immediately — but on Day 1 the GM elects the Mayor *before* announcing the
night. New `games.night_shown` (migration 0025) gates the **player view only**: `resolve_night` leaves it
false when it opens Day 1; `elect_mayor` sets it true when the election concludes (elected *or* skipped).
While false the player sees a **"Dawn is breaking…"** screen. Default true, so day 2+ and existing games are
unaffected; the death model is untouched (client-read only, `=== false` never gates a pre-migration
undefined). Chosen over delaying the death commit itself, which would ripple into the win-check and roster.

---

## D17 — The Double Villagers meet on night 1 (a GM-toggled balance option) ✅
*2026-07-30*

A balance option (off by default): when **Double Villagers know each other** is on, the night sequence opens
— **night 1 only, before the Guardian** — with a one-time **Double Villager meet**. The GM says *"Double
Villagers, please wake up and acknowledge each other,"* they see one another, and it's never repeated. Spec
settled with Tim (GAME_RULES has the rule; BACKLOG had the build map).

- **Fixed-ritual aligned (D16c).** The step is performed **whenever the option is on, regardless of how many
  Double Villagers exist** (the deal guarantees ≥1), so the sleeping table can't infer the count. The option
  itself is public; the deal stays secret. It's night-1-only by design — a publicly-known one-time beat, like
  the wolves' night-1 meet — so its presence on night 1 leaks nothing.
- **A prompt step, not a target step.** No roster tap and **no seat list** (Tim: the GM just calls all Double
  Villagers to wake). In `useNight` it's a `double_villagers` step prepended to the night-1 sequence
  (`dvMeet = phase 1 && double_villagers_know`); `NightStage` renders the role title-card + the spoken line;
  the advance button is "Continue".
- **Recorded for Rewind.** Resolve stamps `dv_revealed: true` on the night-1 `night` payload, and the timeline
  shows *"Double Villagers — acknowledged each other"* as the night's first line. **No migration** — like the
  other night flags and `double_villager_win`, it's stored verbatim and read only client-side.
- **Setting** `double_villagers_know` (GameSettings, default **false**), toggle in the Lobby's *Night & deal
  rules* category, read-only row in `SettingsView`.

---

## D16 — The console gets a spine, a moment, and a mask: day is a guided-then-free sequence, the phase transition is the one atmospheric screen, and the night is a fixed ritual that hides the deal ✅
*2026-07-20*

Reopened during the D14 build (step 4 was next) because Tim's play-testing surfaced that the console
still *reads* like a player dashboard even where it now *behaves* like a sequence, and that the night
model leaks the deal. Three connected decisions. **This supersedes parts of D14** (noted inline); the
roster/spine/token work from D14 steps 1–3 stands.

### 16a — Day is a spine with a free-flow middle, not a checklist (supersedes D14's "day is a checklist")

D14 framed day as *"a checklist with a suggested path, never a wizard."* Tim's actual model is neither
a checklist nor a wizard — it's a **short guided opening, then the table takes over, with actions
always on hand and interrupts that hand control back:**

- **Anchored beats (the app drives, in order):** day opens → **announce the dead** → *Day 1 only:*
  elect Mayor · *other days:* **Mayor names the first speaker** → **speaking round + timer**.
- **The free-flow middle:** after speaking, the app **stops driving**. Discussion belongs to the
  table, not the app. **This is the one and only place the roster legitimately owns the screen** —
  during discussion "who's alive, who's spoken, who's Mayor" genuinely *is* the answer to "what now?".
  Everywhere else the roster is a tap surface, not the subject.
- **Anytime actions (always reachable, never sequenced):** **Priest**, **wolf sacrifice**. A Priest
  firing mid-discussion is a one-thumb moment — these can't be buried in an overflow menu.
- **Interrupts (the app prompts, then returns to free flow):** a shot **chain** — e.g. the Priest
  kills a Big Bad Wolf → the app prompts for the BBW's target, resolves it, hands control back. This
  is the D14 "guided shot resolver" (still promoted into scope), living inside the day spine.
- **The vote ends the day** → advance to night.

**Why:** matches how the day is actually run — the opening is mechanical (announce, seat, speak), the
middle is social, and the fiddly bits (chains) are where GM error actually happens. A wizard would trap
the GM; a flat checklist buries the ordered opening. So: **drive the opening, get out of the way, stay
reachable.**

### 16b — The phase transition is the console's one atmospheric screen ("The Fall")

The night/day boundary is the most dramatic beat in the game and today it's the least visible thing on
screen — a small grey label in the corner while the roster holds the view. It becomes a **full-screen
moment**, chosen from a three-treatment mockup (2026-07-20):

- **Treatment: B's frame + light, C's copy.** Scale (a **display type step ~52px** that exists on no
  other screen — breaks the 14/16/18/22 scale on purpose, as Headline already does), a **low ember
  "lamp"** rising from the bottom edge (≤30% alpha, anchored *below* the frame — a light source, not a
  wash; The Light Source Rule made literal), and a **staged reveal** (word → rule → line, ~340ms;
  collapses to one crossfade under `prefers-reduced-motion`). The **day** transition leads with **what
  the GM says aloud** ("Anna lost a card. Ben is out."), not the phase number they already know.
- **No action button — tap anywhere to proceed.** There's exactly one way forward, so the whole screen
  is the target (same reasoning that removed the night's separate "skip"). This is what frees ember
  *honestly*: a control deleted, not decoration added.
- **No auto-advance.** The GM controls the room's pace; an app that advances itself advances at the
  wrong moment. Confirmed by Tim.
- **No imagery, ever** — no moon, wolf, or fog. The PRODUCT.md anti-references hold; atmosphere is
  scale, light, and timing only. **This is a licensed exception, not a loosening:** the transition
  qualifies for ember the same way the player card screen does in DESIGN.md — it *has nothing to
  signal* (one thing to say, no competing action), so colour costs nothing. Operating screens stay the
  restrained instrument.

### 16c — The night is a fixed ritual that never varies with the deal (supersedes D14 step 3's state-built sequence)

**The leak:** players can't see the GM's screen, but they can see and hear the GM. If the night only
calls the roles actually in play, the *rhythm of the night is a tell* — skip the Guardian call and the
table knows there's no Guardian; stop asking the Witch about her potion and the table knows it's spent.
This is a D1-class secrecy failure one level up from the database: **secrets leak through the GM's
observable behaviour.**

**The rule:** the night is a **fixed ritual** — same calls, same order, **every night**, independent of
who was dealt, who is still alive, and what one-shot resources are spent. The set of calls is fixed **at
setup**: every night-acting role in **this game's configured pool** (the specials the GM selected in the
lobby = the distinct roles across all dealt cards, killed ones included). Scope chosen by Tim over the
more conservative "call every role the rules define": the pool is known to the table, the *deal* is the
secret.

**The app's job inverts.** Today [useNight.ts](src/lib/useNight.ts) *builds* the sequence from live
state (`guardianActive`, `witchActive`, `saveUsed` decide whether a step exists). Now the sequence is a
function of the deal, computed once; those same booleans stop deciding *whether a step appears* and
instead annotate whether it's **real or theatre** — shown **privately to the GM**, who is the trusted
referee entitled to know everything (D1 refinement). Two states per step:
- **Real** — normal prompt, live roster, the GM takes an actual target.
- **Theatre** — "make the call for the room, then continue"; no live input, ignored in resolution.

**Three concrete reversals from the D14 step-3 build:**
1. **A dead role-holder is still called.** A death never reveals which card died (D10), so a Guardian
   that was dealt and has since died is still called (theatre). "In play" = *this game could contain
   it*, not *someone alive holds it*.
2. **Spent potions are still offered.** D14 step 3 *removes* the Witch save step once the potion is
   used — a leak. Both Witch prompts fire every night; a spent potion just annotates "already used —
   call it anyway."
3. **The Witch's one-potion-per-night collapse is re-thought.** Today choosing the save *drops* the
   kill step. The rule (one potion a night) stays enforced, but the *call* stays constant: perform
   both Witch calls; if she saved, the kill step is theatre ("she's used her potion tonight").

Wolves are never a concern (base Werewolf, always present). The pool roles that need masking are
**Guardian Angel, Charming Wolf, Seer, Witch.** Resolution should also **defensively ignore** inputs
for theatre steps server-side.

### 16d — The night's advance button *is* the committed action (2026-07-27)

The advance button was generic forward motion (`Next: Seer`, `Continue`), with the pending choice on a
separate grey line above it. Tim's model: **the button should carry the action** — tap a player and the
button reads **"Protect Player 5"**, so one press both locks the choice and moves on. It updates live as
the GM taps; the grey choice line is gone (the button says it). Per-role verbs + **seat number** (not
name, matching the shot resolver's "Player N"):

| Step | Selected | Empty |
| --- | --- | --- |
| Guardian | Protect Player N | Protect no one |
| Wolves | Attack Player N | Attack no one *(quiet night 1 → Continue)* |
| Charming Wolf | Charm Player N | Charm no one |
| Seer | Inspect Player N *(one press reveals the read + advances)* | Inspect no one |
| Witch heal | Save Player N / Don't save *(the night's one two-button step)* | — |
| Witch poison | Poison Player N | Poison no one |
| Theatre step | Continue | — |
| Resolve | Resolve night → Day N | — |

**This does not touch secrecy or resolution** — the label is cosmetic over the same held state, committed
only at resolve. It's allowed because **the GM's phone is private**: 16c constrains the GM's *observable*
rhythm, not what this screen may honestly say, so a theatre step can plainly read "Continue".

**The role heading + the spoken line (2026-07-27).** The acting role now reads as a **ceremonial title
card** — same 22px (headline), but centered, uppercase, letter-spaced, flanked by two short rules —
chosen over a raw size bump (treatment "B") from a side-by-side mockup. Rationale: it makes "which
character am I" unmistakable *without* out-shouting the Seer's read (also 22px) or the ember thumb button,
and it doesn't erode the 52px display step fenced off to The Fall (16b). Directly below sits the **line
the GM says aloud**, in ink at Title (18px), centered — the "say this" tier. Tim's **per-role scripts**
(replacing placeholders) each open with the role's wake call: *"Guardian, open your eyes. Who do you want
to protect this night?"* · *"Wolves… Who do you want to attack…"* · *"Seer… inspect…"* · *"Charming Wolf…
charm…"* · Witch heal *"Witch, open your eyes. The following player got attacked last night. Do you want
to save that player?"* then poison *"You also have a poison potion. Do you want to attack a player?"* The
script is the always-visible `action`, so it shows even on a theatre step (the GM makes the same call).

**The Seer is a reveal, not a commit (2026-07-27).** Every other night step records an *input* (tap →
"Attack Player 5" → nothing shown until resolve). The Seer is the only step that *outputs* — the read must
surface live so the GM can signal it back. So it can't wear the commit-button costume: after a tap the
verb "Inspect Player 5" is a lie (the inspection already happened) and the read floated awkwardly above the
roster. Fix (chosen from three, over a "keep the roster, read on the row" variant): **the roster collapses
into a verdict card** — the tapped player's name + **GOOD / EVIL** (ink only, no red/green per DESIGN) +
"Signal this to the Seer." — and the thumb button becomes **Done** (before any tap it reads **No
inspection**). **Tapping the card** clears the pick and restores the roster to re-choose (the one-extra-tap
undo Tim accepted over the always-visible-roster variant). The Seer earns a different button honestly
because it is a different kind of step.

### 16a addendum — Day 1 elects the Mayor *before* night-death consequences (2026-07-27)

Play-testing (a Hunter killed on night 1) surfaced that the owed-shot interrupt preempted the Day-1 Mayor
election — the shot resolver is checked before the Mayor panel in the render order. Tim's rule: **on the
first day only, the Mayor is elected first; then the deaths and anything that follows from them (shots,
chains) resolve.** Fix: on Day 1, owed shots are held until a `mayor` event lands, then they interrupt as
normal. Every other day is unchanged (shots interrupt at the top). The atmospheric "Fall" dawn screen may
still name the deaths before the election — Tim confirmed that's fine as flavour; only the interactive shot
waits for the Mayor.

### 16e — Reversal is a full-screen "Rewind" mode, and Restore is guarded-destructive (2026-07-29)

The first slice of build-order step 4. Reversing the game used to render as a **banner layered on the live
console** (a "Previewing — not applied" strip + Accept/Cancel + the history list + a read-only roster, all
inside the normal three zones) — mechanically a separate state, but it *looked* almost identical to live
play, which was the BACKLOG confusion. Now it's its own **full-screen mode** (`RewindMode`, early-returned
from PlayView the same way "The Fall" takes over the viewport): a distinct top bar (`◄◄ Viewing the past`
+ **Back to now**), the viewed point as a headline, a **dimmed, inert snapshot** of the table at that
instant (reads as memory, not now), and the clickable **timeline**. It's **cold and ember-free except the
single Restore action** — the deliberate opposite of The Fall's dawn, and the fastest tell that you're not
live. Opened from the overflow (renamed **History → Rewind**); host-only and private (phones stay on the
live state until Restore commits). Chosen name/entry/snapshot all confirmed by Tim.

**Restore stays destructive, guarded (option A, over a true-redo option B).** [commit_to](supabase/migrations/0005_reversal.sql#L186)
`delete`s every event after the chosen point — there is **no redo**; recovery from a bad Restore is
replaying. Rather than take on option B (make commit_to non-destructive + have every log-writing RPC
truncate the abandoned tail on its next append — a broad change across the secrecy-critical functions,
deferred to BACKLOG), Restore is guarded by an **armed two-tap**: tap one flips the button to
*"Restore — discards N later steps · tap again"* (naming the cost); tap two commits; moving to another
point disarms. One-handed, no modal, and impossible to fire blind. Tim chose A now, B later.

### 16f — The Rewind timeline is a phase-grouped tree of readable steps (2026-07-29)

The old timeline was a flat list of raw events with cryptic labels — worst of all a single
`Night actions — 🐺 Ben, 🛡 Cara, 🔮 Dan, 🧪 kill Eve` row that crammed the whole night into one line.
Rebuilt (`HistoryPanel`) as a **collapsible accordion grouped by phase** (Night 1 · Day 1 · Night 2 …),
single-open, auto-opening the phase that holds the live tip (marked "now"). Every label reads
**"Role — what happened"** in plain words with **seat numbers** (Player N), matching the rest of the UI:
*Guardian Angel — protected Player 3* · *Wolves — attacked Player 7* · *Seer — inspected Player 2 (evil)* ·
*Witch (poison) — poisoned Player 5* · *Mayor — Player 2 elected* · *Vote — Player 4 voted out*.

**The night/day asymmetry is load-bearing.** A **day** records each step as its own event, so each is an
individually **clickable rewind target**. A **night** is one atomic event (all taps resolve together at
dawn — the Seer-timing rule, 16c), so it can't be split into per-step rewind points: its sub-actions are a
**read-only breakdown**, with a single **"↩ Rewind to the start of this night"** action (re-run the whole
night). Days get the same start-of-phase action too. Confirmed with Tim that this is the honest model.

**Skipped vs not-active needs recorded state.** To label an empty night action as **"skipped"** (the role
was active, GM chose no one) vs **"not active"** (theatre — dead holder or spent potion, 16c), the log must
know which steps were really acting that night — which can't be reconstructed after the fact without
replaying who was alive. So `useNight` now records, in the night event's payload at resolve time, per-role
`*_active` flags **and the Seer's `seer_read`**. **No migration** — `resolve_night` stores the inputs
verbatim and ignores the extra fields; they're display-only and GM-only (players never read `game_events`).
Nights resolved before this change lack the flags, so their lines fall back to did/skipped (never
"not active"). Seat labels and showing skipped + the read all chosen by Tim.

**Day noise removed (option 1, 2026-07-29).** Two structural quirks dumped raw death events into the day:
the night's pack/potion kills are written at *dawn* (after the Day marker), so they landed in the day; and
a vote/Priest writes a `death` event *on top of* its `vote`/`priest` action event, so the same kill showed
twice. Fix: the day lists only genuine decision points — Start of day (first), Mayor, Speaking round, Vote,
and any day-action kills (wolf sacrifice, Hunter/BBW/charm shots, led by the action). Deaths with cause
`day_vote`/`priest` (echoes) and `wolf_pack_night`/`witch_kill` (night's) are dropped from the day. The
night's kills are instead **lifted onto the end of the night** as a read-only dawn-style summary — *"Player 7
— killed by the wolves · Player 5 — poisoned"*, or *"No one died."* Tim chose the specific per-kill wording
over a plain out-list.

### 16g — Setup is size-seeded: pick a table size at creation, load a preset, override freely (2026-07-30)

The last build-order piece (the setup sequence / Lobby, also the last legacy-palette screen). Reworked
around Tim's model: **the GM picks an expected table size (6–10) when creating the game, which _loads_ a
preset deck + win thresholds — a one-time seed, never a live rule.** Later joins never re-apply it, so a
straggler can't clobber the GM's tweaks; everything stays overridable. Deliberately **not dynamic** (Tim's
anti-clobber point): picking "8" doesn't cap players at 8, it just seeds the rules.

**The presets** (`src/lib/presets.ts`, Tim's balance) — villagers fill the rest of the 2×players cards:

| Size | Wolves | Specials (priority: Seer, Witch, Guardian, Hunter, Priest, Recluse) | Wolves win when specials ≤ |
| --- | --- | --- | --- |
| 6 | 2 plain | first 4 | 0 |
| 7 | 1 plain + 1 BBW | first 5 | 1 |
| 8 | 3 plain | all 6 | 1 |
| 9 | 2 plain + 1 BBW | all 6 | 1 |
| 10 | 1 plain + 1 BBW + 1 Charming | all 6 | 1 |

Quiet-nights-to-win stays 3 at every size; only the specials-remaining threshold varies. Slice 1 (built):
`presets.ts`; a **size picker on Home's Create** (`onEnter` gained an optional `size`, threaded through App
as unpersisted `setupSize`); the Lobby **seeds its deck + the two win-threshold settings** from the preset
and gained a **size selector** that re-applies on demand (handles a reload or a change of mind); Home + Lobby
+ App's stray bits moved onto the design tokens. **Deferred:** slice 2 = the pre-deal preview step (deal is
already a reshuffle — [deal_game](supabase/migrations/0002_cards.sql#L56) — so Redeal/Start sits naturally on
a preview screen); slice 3 = persisting the working setup so a mid-setup reload keeps the GM's overrides
(today the seed survives via the size selector, but manual overrides don't survive a reload).

**Phone redesign (2026-07-30).** The seeded one-screen lobby read as a clumsy long scroll on a phone. Reworked
onto the **same three-zone spine as the console** (App's `fullHeight` now covers the host lobby too, not just
in-play): fixed top = room code + "N joined"; scrolling middle = the size selector then the config as
**collapsed categories, each with a one-line summary** (Players & seating · Special roles · Wolves · Winning
conditions · Discussion & timers · Night & deal rules) — a single-open accordion so it reads as a short list,
not a wall of ~8 settings; pinned thumb = the deck tally + the one ember Deal. The preset does the work, so
the GM opens a category only to override. Non-host players keep a simple centred waiting screen. Categories
are provisional — Tim will tune them.

**Slice 2 — the pre-deal review (2026-07-30).** It turned out to already exist: the host's `'dealing'`
screen ([CardScreen](src/components/CardScreen.tsx)) already had **Redeal** (re-run `deal_game`, a reshuffle)
+ **Start game**. So slice 2 was: give the host view the **console spine** (App `fullHeight` now covers host
`'dealing'` too), add a **composition summary** ("16 cards — 3 wolves, 6 specials, 7 villagers" — what the
settings dealt, which is what Tim wanted to see), and restyle both the host and the player card-pick views
onto the tokens (CardScreen was the actual last legacy-palette screen — the earlier "last" claim missed it).
Flow: Lobby **Deal cards →** runs `deal_game` (status `'dealing'`) → the GM reviews every hand + the summary,
**Redeal** to reshuffle or **Start game →** (`start_game`) to begin; players pick their active card meanwhile.
Slice 3 (persist a mid-setup reload) is **deferred to BACKLOG** — D16 is called done without it (Tim,
2026-07-30): it only bites on a rare mid-setup browser refresh.

**Double-Villager win is now a toggle (2026-07-30).** The wolves-win condition "every Double Villager
eliminated" was hard-on; Tim wanted it optional. Added `double_villager_win` to `GameSettings` (default
**true**, so existing games keep it via the `gameSettings` merge), a checkbox in the Lobby's Winning
conditions, a read-only row in `SettingsView`, and gated `allDvOut` in `WinCheck` on it. **No migration** —
it's read only client-side (the win advisory), never by a server RPC.

### Build-order consequence

D14's remaining order was: 4 day-checklist → 5 shot-resolver → 6 setup + reversal. Revised (**all done
2026-07-30** — one exception in BACKLOG):
1. **Phase transition ("The Fall")** ✅ — small, self-contained, fully speced by 16b. Good first landing.
2. **Night rework** ✅ — fixed ritual (16c) + inverted proportions; honest buttons (16d) + Tim's scripts +
   the Seer reveal.
3. **Day as a spine** (16a) ✅ — absorbs DayReveal / Mayor / Speaking / Vote / DayActions, folds in the
   shot resolver as interrupts; Day-1 ordering fix.
4. **Reversal mode** ✅ (16e/f — full-screen Rewind + readable timeline) and **setup sequence** ✅ (16g —
   size-seeded, category spine, steppers, pre-deal review). Only the reload-persistence polish is deferred
   (BACKLOG). The whole app is now on the design tokens.

---

## D15 — The tokens are resolved: ember on a cool-neutral ground, Fira Sans, fixed 14/16/18/22 ✅
*2026-07-17*

D13 deliberately left DESIGN.md's colours and fonts as `[to be resolved during implementation]`.
They are now resolved and live in code as a Tailwind v4 `@theme` block in
[src/index.css](src/index.css). **[DESIGN.md](DESIGN.md) holds the values + full rationale; this
entry is the pointer and the consequences.**

**The calls that were made:**
- **Ember = `oklch(0.74 0.165 62)` (`#f38f17`).** Lightness 0.74 is not arbitrary — it is the
  crossover where ember hits the same contrast (7.96:1) *as text on the dark* and *as a fill with
  dark text on it*. So a single token serves both colour budgets: the console's next-action button
  and the drenched player card screen. No second ember value needed.
- **The ground is cooler and less blue than stock `slate`** (chroma 0.012 vs ~0.04). Slate reads as
  *blue*, not *neutral-cool*, and competes with the ember rather than setting it off (The Cold
  Ground Rule). Ground is also not pure black — black + ember halates on OLED.
- **Muted sits high on the ramp** (0.72, ≈`slate-400`), because `slate-500` (~0.55) fails the
  dim-room glance requirement. The console uses `slate-500` 33× today.
- **Fira Sans**, not Inter. Linear is the positive reference but its font is a neutral grotesque,
  which contradicts DESIGN.md's explicit "humanist rather than geometric". Fira was drawn for
  small phone screens, which is the entire brief. Loaded from Google Fonts for now.
- **Headline breaks the ratio on purpose** (1.22 vs the stated ~1.125–1.2). It is the glance target
  and has to win; the other three steps stay a tight even block.

**Two consequences for the D14 build:**
1. **No red, no green.** The resolved palette is ember + the neutral ramp and nothing else. Death /
   alive / abstained are *state*, not signals, and The Spent Signal Rule puts them on the neutral
   ramp, shape, or a word. The console currently uses `red` (~20×) and `emerald` (~11×) for exactly
   these — that is a **behavioural change to make, not a find-and-replace**.
2. **Nothing is migrated yet, by design.** Components still use stock `slate`/`red`/`emerald`, so
   the app looks identical today. Tailwind v4 tree-shakes unused theme variables, so the colour
   tokens don't even emit until a component uses them. `--font-sans` is the exception: Preflight
   wires it to `--default-font-family`, so **Fira Sans applies document-wide immediately** — the one
   visible change from this session.

## D1 — Server-authoritative secrecy is the north star ✅
*2026-07-06*

The server is the single source of truth; each device only ever *receives* what that player
may see. Secrets are never sent to phones that shouldn't have them (not hidden — not sent).
Sensitive logic runs server-side; phones send intents only.

**Why:** It's a hidden-role game — any secret that reaches the wrong device is readable via
browser tools, which breaks the game. This is the one constraint that overrides convenience.

**Refinement (2026-07-11) — the GM is a trusted, all-knowing referee.** Secrecy is enforced
**player-to-player**: no *player's* phone ever receives another player's secret (still enforced
server-side via RLS). But the **GM's device is an entitled recipient of every secret**, because
the GM enters all actions (see D9) and thus necessarily sees Seer reads, wolf identities, and
all cards — exactly as a tabletop narrator does. So "never sent to the wrong device" means the
wrong *player's* device; the GM device is never the wrong device.

**Refinement (2026-07-13) — player phones show a player only their own cards, and nothing else
during the game.** Beyond a player's own two cards (and their own state as those cards die), the
app displays **no other information** on a player's phone while the game is running — not other
players' roles, not public deductions (e.g. a voted-out player who survives can *only* be the
Village Recluse — that inference stays off their phone), not a public who-died-when event log.
All such information lives in **players' memory and table talk**; the GM announces public events
**verbally**. This is a deliberate product boundary, stronger than secrecy alone: the app is a
secret-role *dealer* and a GM *console*, **not a player-facing information aid**. (The end-game
recap is the one full reveal, and only once the game is `ended`.) Rules out any "surface X to
players' phones" feature during play (see BACKLOG).

---

## D2 — Web-first (PWA), native deferred but not foreclosed ✅
*2026-07-06*

Build a mobile-friendly web app delivered as a PWA (open a URL / scan a QR). Defer native
iOS/Android; keep the door open via a future React Native/Expo UI over the *same* backend.

**Why:** For a party game played in one room, a link beats an app install — zero friction,
fast iteration, no app-store review. Putting all logic in the backend makes a later native
build a UI rebuild, not a restart.

---

## D3 — Backend: Supabase ✅
*2026-07-06*

Use Supabase for database, realtime sync, auth, and hosting of server-side functions.

**Why:** One managed service, minimal to maintain for a non-developer. Its Postgres +
Row-Level Security is the right tool to enforce per-player secrecy (D1) at the database
level. Well-documented, so Claude Code works reliably with it. Free tier covers early work.
(Firebase considered; Supabase's relational model + RLS fit hidden-role visibility better.)

---

## D4 — Frontend: React + Vite + TypeScript + Tailwind; host on Vercel ✅
*2026-07-06*

**Why:** Most common, best-documented web stack → fewest Claude Code mistakes. TypeScript
catches errors before players do (matters when Tim can't debug by hand). Tailwind for fast
mobile UI. Vercel for free, auto-deploying hosting so players just open a URL.

---

## D5 — Identity: anonymous auth + room codes ✅
*2026-07-06*

Players join with a display name + short room code/QR via Supabase anonymous auth — no
signup wall. Host may *optionally* get a real account later (to save history / rule sets).

**Why:** Party games must start in seconds. Anonymous auth still gives each player a secure
hidden identity the server uses to enforce "only you see your role."

---

## D6 — Roles and rules stored as data, not hard-coded ✅
*2026-07-06*

Represent roles and their abilities/win-conditions as configurable data, not baked into code.

**Why:** Tim has custom Werewolf rules and will add/tweak roles. Hard-coding would force a
rewrite each time. (Custom rules being documented in `GAME_RULES.md`.)

**Refinement (2026-07-06) — ability timing schema:** every ability that targets/affects/kills
another player stores **separate fields**, because *when it activates*, *when its effect lands*,
and *the cause of a death* are different things:
- `trigger` — `on_death_day` / `on_death_night` / `on_death_any` / `night_action` / `day_action`
- `resolves` — `immediate` / `night_resolution` / `next_day` / `next_night`
- `on_sacrifice` — `yes` / `no`: does a death-triggered ability still fire on a self-inflicted
  death? A death carries a **`cause`** = `killed` (by another) or `sacrifice` (self-inflicted: a
  day self-vote, or a wolf self-target at night). Wolves may deliberately sacrifice themselves as a strategy;
  exact per-role effects **pending Tim's explanation**.

Keeps the whole role set a consistent dataset instead of per-role prose. Full table in
`GAME_RULES.md` → *Ability timing schema*.

**Refinement (2026-07-11) — death causes drive on-death abilities (`fires_on` replaces
`on_sacrifice`):** whether a death-triggered ability fires depends on the **exact cause** of the
death, not a day/night split or a single sacrifice flag. Deaths now carry a **`cause`** from a set
(`day_vote`, `day_sacrifice`, `wolf_pack_night`, `witch_kill`, `priest`, `hunter_shot`/`bbw_shot`,
`charm_link`), and each `on_death` ability lists the causes it **`fires_on`**. This collapses the
old `on_death_day`/`on_death_night`/`on_death_any` triggers into a single `on_death` trigger +
`fires_on` list. Established values: Big Bad Wolf fires on `day_vote`, `witch_kill`, `priest`
(**not** `day_sacrifice` or `wolf_pack_night`); Charming Wolf fires **only** on `day_vote` and
`priest`; Hunter fires on **any** death that can reach it. All dying abilities also fire on the
shot/link causes (`hunter_shot` / `bbw_shot` / `charm_link`), so **deaths chain** (a shot that
kills another shooter sets off that shooter too).
**Why:** Tim's rulings showed the same trigger-event (a card dying) yields different results by
cause — a Witch kill fires BBW but not Charming; a Priest kill fires both; the pack killing its
own wolf, or a day sacrifice, fires neither wolf ability; while the Village Hunter fires on
essentially everything. A boolean couldn't express this. These specific values are balancing
choices → candidates for GM pre-game tweaks (BACKLOG).

---

## D7 — Public vs. per-player-private data split ✅
*2026-07-06*

Keep public state (phase, who's alive, vote counts) readable by all in a game; keep private
state (your role, your night results) in rows locked by RLS to that single player. Realtime
honors RLS, so each phone only receives what it's allowed to.

**Why:** A single shared "game state" blob would re-leak secrets (violates D1). This split is
painful to change later, so it's fixed now.

---

## D8 — Session persistence, reconnection, and a future upgrade to full accounts ✅
*2026-07-06*

Identity lives in the database (the player's user row), not in the live connection. On every
page load the app does *restore session → find my active game → rejoin it.*

**Committed scope now (Cases A + B):**
- **A — brief network blip (page still open):** realtime auto-reconnects and re-fetches
  state. Automatic; free.
- **B — page reload / browser reopened on the same device:** the anonymous login token
  persisted on the device restores the same user, who is dropped back into the same game and
  seat. This is the committed reconnection guarantee.

**Deferred (Case C):** recovering a seat on a *different* device or after the token is gone
(Incognito, cleared site data). Backstop is a per-seat secret rejoin link. See BACKLOG.

**Keep-open — anonymous → full account:** anonymous auth already creates a real user with a
persistent ID. Full signup later = *linking* email/password or OAuth onto that same user,
keeping the same ID and all data (no migration, no separate user systems). To preserve this:
(1) treat every player as a user-with-an-ID from day one; (2) attach game data to the user
ID, never to the fact that they're anonymous.

**Why:** Token persistence covers ~95% of real disconnect cases at near-zero cost, while the
user-ID-centric model keeps a full account system a later add-on rather than a rewrite.

**Refinement (2026-07-13) — "your active games" chooser instead of a single guessed restore.**
One identity can be in several games (a hosted lobby it created + a game it joined), so silently
restoring "the best guess" mis-fired (a stale hosted lobby hijacked players on reload). Now on
load the app fetches **all** the identity's rejoinable games — hosted or joined, not `ended`, and
**< 24h old** (in-person games auto-expire off the list; no background job, just a filter). If
there's **exactly one** it auto-enters (fast path unchanged); **more than one** shows a chooser
on Home so the user picks — the app never guesses wrong. The **host can "Close"** a game to drop
it from the list (`close_game`, migration 0017). Supersedes the earlier `findActiveGame` priority
heuristic.

---

## D9 — App-vs-GM operating model: "app computes, GM confirms; GM enters all actions" ✅
*2026-07-11*

> **Scope note:** D9 is the **eventual/target** model. **v1 is scoped down by D10** — in v1 the
> GM runs night resolution by hand and the app only tracks cards + records deaths. The
> trusted-referee secrecy (D1 refinement) and the event-sourced state below still hold from v1.

The app runs as the **GM's console** — not a thin secret-dealer, not a full-auto engine:

- The app knows full game state, walks the sequence, and **resolves all outcomes server-side**
  (night resolution, vote tally, deaths, on-death firing + chaining).
- The **GM is the single input authority.** Players do **not** submit night actions; the GM
  enters every action on their behalf (the tabletop-narrator model). See the D1 refinement —
  this is why the GM device holds all secrets.
- The app shows the GM each computed outcome; the **GM confirms or can override** it before it
  becomes official, and can **step the game backward/forward (undo/redo)** to fix a wrong entry.
- **Player phones are receivers, not action-inputters:** each player sees their own two cards +
  active/reserve choice, privately receives their own results ("you were attacked", card flip,
  etc.), and each wolf sees their packmates — but players don't input actions.

**Why:** mirrors how Werewolf is actually run in a room; gives the GM the authority Tim wants; a
single input point makes confirm/override/undo simple; and it keeps the app from having to
perfectly automate every custom-rule edge case — the GM makes the table ruling, the app records
and resolves it.

**Architectural implication:** game state must advance as a **sequence of discrete, reversible
steps/events** (each action, each resolution, each vote recorded), not one mutable state blob —
so undo/redo and edits are possible. This shapes the DB schema.

**Deferred escape hatch:** if GM data-entry proves heavy at the table, offload specific actions
to players' own phones (a hybrid input model). See BACKLOG.

---

## D10 — v1 app scope: a thin secret two-card tracker; the GM runs the game by hand ✅
*2026-07-11*

For the **first version**, the app is intentionally a thin slice of the D9 vision:

- **What the app does:** deal two cards per player; let each player **see their own two cards and
  pick active vs. reserve**; **track the two-card state** per player; and **record deaths**.
- **What the GM does by hand (not in the app):** the entire night — role actions, Seer reads,
  Guardian/Witch saves — plus discussion, voting, and win-condition checks. This is done at the
  table, largely **nonverbally** (e.g. the Seer points to a player, the GM signals good/evil
  back). The app does **not** prompt roles, compute reads, tally votes, or check win conditions
  in v1.
- **The one in-play state change — recording a death:** the GM marks a hit player; the app
  **removes that player's active card and flips the reserve up** (second hit = fully out). The
  player's phone shows their **new active role**; no one else sees the identity. The GM can
  **undo** a mis-recorded death (un-flip).
- **Death reveal (day-start):** the GM **verbally announces which players were hit** (lost a
  card / are out), but **never the identity** of the eliminated card — Villager/Wolf/role stays
  secret. In-app the card is just removed.

**Why:** proves the one thing that matters — **secret, correct per-player card state on each
phone, updating as cards die** — without building a rules engine. The full D9 console (app
computes/resolves, confirm/override across all phases) is the target for later versions. This is
the versioned split the rules already anticipate (GAME_RULES setup: *[TBD by app version]*).

**MVP build order under D10:** lobby/join → deal two cards + per-player active/reserve pick
(this alone proves secrecy) → GM death-recording that flips cards → (later) phase loop, then the
D9 engine.

**Status update (2026-07-12):** the D10 v1 MVP is **built and verified end-to-end** (lobby +
live join, secret deal confirmed at the DevTools level, active/reserve pick, GM hit/undo with
live reserve flip, D8 reload-resume). Next phase: the phase loop (D11).

---

## D11 — Phase loop: numbered Night/Day phases the GM steps through, with accept-gated reversal ✅
*2026-07-12*

The next build after v1. Introduces game *time* — a sequence of phases the GM advances:

- **Phases are alternating and numbered, starting with night:** Night 1 → Day 1 → Night 2 →
  Day 2 → … The number is part of the state (matters for undo and for the public log).
- **The GM is the sole advancer** (D9's single-input-authority) — a GM-only "advance" control.
  Players never advance the phase.
- **Reversal is multi-step and accept-gated.** The GM can step **backward through multiple
  steps**, but this happens in a **GM-only draft**: player phones stay frozen on the last
  **committed** state and only jump to the new point when the GM presses **Accept**. This
  refines D9's "GM confirms before it becomes official" into an explicit committed-pointer vs.
  draft-pointer model, so undo doesn't flicker every phone mid-scrub.
- **Players see only what they already saw + a phase indicator** (e.g. "Night 2"). No new
  secret data flows to phones in this phase.

**Why:** mirrors how a table game is run (the GM calls night/day); numbering gives undo and the
future public log (BACKLOG) a stable spine; the accept-gate keeps the players' view stable and
authoritative while the GM corrects mistakes privately.

**Architectural implication (fork to resolve when scoping implementation):** the accept-gated,
step-into-the-past model requires game state to be an **ordered event log you can point into**
(committed vs. draft pointer) — this is the event-sourced spine D9 already mandates. The open
question is whether the **existing death-recording** (which today mutates card rows directly)
gets **migrated onto that same event log** so phases + deaths form one reversible timeline
(cleaner, unifies undo; a refactor of working v1 code), or stays separate with only phase
transitions logged (simpler now; timeline not unified). To be decided at implementation planning.

**Deferred out of this phase (see BACKLOG):** the public event log / tracker players can open,
and any spectator/dead-player view — kept out to keep the phase loop thin.

**Implemented (2026-07-12) — fork resolved toward the unified timeline.** Both steps built:
- **Step A** — `game_events` append-only log, materialized `phase_kind`/`phase_number`/
  `committed_seq` on the game, `start_game` opens on Night 1, host-only `advance_phase`.
- **Step B** — deaths are now `'death'` events on the same log; `kill_active_card` appends +
  re-materializes. Reversal is a host-only private preview (`preview_state`) + `commit_to`,
  which erases the abandoned tail and re-materializes. Per-player Undo replaced by global Step
  back / Step forward / **Accept** in the GM's play view.
- **Derivation trick:** a player's live state = count of their `'death'` events up to a line
  (0 → pick active; 1 → reserve flipped up; 2 → out), given `cards.base_active` (their pick,
  snapshotted at start). So "state at line N" is a pure function of the log — one
  `materialize_game(game, seq)` helper serves both forward hits and reversals.
- **Invariant:** `committed_seq` always equals the max event seq (forward appends move it up;
  Accept truncates the tail down to it).
- **Known minor inefficiency (accepted):** `materialize_game` rewrites every card row in the
  game on each hit/accept, so uninvolved players get a no-op realtime update. Kept for a single
  correct rebuild path over two divergent ones; negligible at table sizes.

---

## D14 — The console is a phase machine, not a dashboard ✅
*2026-07-13*

The confirmed design brief for the **GM's whole journey** (create → lobby → deal → in-play → end),
shaped with `/impeccable shape` against D13's direction. Scope: production-ready; 6–8 players
typical (the roster fits one phone screen); player-facing screens are **not** in this brief.

**The thesis.** Today the console exposes every action always — 7 toggles (Settings/History/Mayor/
Speaking/Actions/Run vote/Advance) plus stacked panels — regardless of phase. That is the disease.
Instead every screen is one step in a sequence, on a fixed three-zone spine:
- **Top — where am I:** phase + number, quiet, never competing.
- **Middle — the roster:** all 6–8 players always visible (seat, name, cards, state).
- **Bottom (thumb) — what now:** the step's prompt and *the* primary action; the only ember on screen.

**The roster is the input surface.** The single biggest win: the night is currently a form of
`<select>` dropdowns — indefensible one-handed in the dark. A step says "Guardian protects —" and
the GM **taps a player in the roster**. One vocabulary everywhere: tap a person.

**Sequence honesty.** Night is a strict rules-defined order (Guardian → Wolves → Seer → Witch →
resolve), so it steps through, showing only roles that can act. Day is *not* strictly ordered (the
Priest fires any time; a sacrifice ends it abruptly), so day is a checklist with a suggested path,
never a wizard that traps you. Setup is a sequence too (who's here → seating → roles → rules →
deal), so it doesn't feel like a different app.

**This kills the cause dropdown.** If the console knows the step, it knows the cause (`day_vote`,
`priest`, `hunter_shot`). Asking the GM to pick a cause from a menu is the config-screen smell and a
fumble waiting to happen. **Consequence:** the backlogged *guided shot resolver* (E3 Model A) is
**promoted into scope** — the chain must prompt for targets, not advise via banner. Manual hit +
cause survives only as an explicit override inside the overflow.

**Also:** 7 toggles collapse to **one overflow** (history/settings are escape hatches, not
fixtures); reversal/preview becomes a full-screen mode you're unmistakably *in*.

**Build order (agreed 2026-07-17):** 1. roster → 2. spine (3 zones + overflow) → 3. night as a
sequence → 4. day as a checklist → 5. guided shot resolver → 6. setup sequence + reversal mode.

**Implementation (step 1, 2026-07-17) — the roster + the state vocabulary.**
The console today spends **four accent colours 100×** (indigo 40, red 24, emerald 18, amber 18).
**Indigo is the de facto primary** — phase banner, seat numbers, active card, Advance — so the
redesign's real change is not "drop red/green" (as D15 first framed it) but **all four collapse to
one ember + the neutral ramp**, with ember reserved for the single next action.

**The state vocabulary — "recede + the word"** (chosen by Tim from three options). Everything
downstream inherits it:
- **Living row:** Ink name on a `surface` chip with a `line` border. **Out row:** the whole row drops
  to `muted` on the bare ground, chip gone, labelled "Out". So the GM's #1 glance question — *who's
  still in?* — is answered by **brightness, before a single character is read** (The Glance Rule).
- **Cards:** active = Ink; reserve = Muted; killed = Muted + strikethrough. Card state is never
  actionable, so it never takes ember (The Spent Signal Rule).
- **The out row keeps a `border-transparent`** so rows never resize as players die — a roster that
  reflows under the GM's thumb is a mis-tap waiting to happen.
- **No reordering, ever.** Dead players do *not* sink to the bottom: seat order is load-bearing
  (E5b seating order + the ordered speaking round), so the roster always reads in seat order.
- **Badges are words, not emoji** (`Mayor`, `Recluse used`, formerly 🎖️/🕯️). **Role emoji stay for
  now**, earning their keep as identity at a glance — but they are a known hole: emoji are the only
  thing on the console that can't ride the ramp (they stay full-colour and full-brightness even on a
  struck-through killed card, because they ignore `currentColor`). Confirmed 2026-07-17 that they
  should become monochrome SVG icons → **BACKLOG**.
- **Per-row "Hit" is deliberately neutral, not ember** — there is one per row, and ember marks *one*
  thing. The bottom zone claims ember in step 2; Hit disappears in step 3 when the roster itself
  becomes the input surface.

**Verified mechanically:** `--color-ember` does not appear in the built CSS at all — nothing in the
roster is actionable, so the two-budget rule is now enforced by the build, not just documented.

**Implementation (step 2, 2026-07-17) — the spine.**
- **The console owns the viewport.** `h-dvh`, and the app's `<h1>Seer</h1>` and the debug user-id are
  **dropped on the console only** (other screens keep them). A title above the phase line is exactly
  the chrome D14's top zone forbids, and the debug line collided with the thumb zone.
- **Three zones:** top = phase label, quiet (`text-label`/`muted`, no longer indigo); middle = roster
  + whatever panel is open, and **the only scrolling region**; bottom = the thumb zone.
- **7 toggles → 1 "More" overflow.** Settings / History / Elect Mayor / Speaking round / Day actions
  / Run vote all move inside, plus **Leave** (which the spine had no other home for). Panels still
  render inline in the middle zone — step 4 promotes the day ones into a checklist.
- **Ember arrives, exactly once.** The thumb zone owns it: `Advance to Night N` by day. The night's
  `Resolve` was lifted to ember too (it was emerald, buried at the bottom of NightPanel) so the
  invariant — *one ember on screen, and it is the next action* — holds in **both** phases. `bg-ember`
  appears exactly twice in `src/`, day and night, never co-occurring: the rule is greppable.
- **The prose help paragraph is gone** ("a hit removes the active card…"). A wall of instructions on
  the console is the config-screen smell; the GM learns the mechanic once.
- **Flexbox trap worth remembering:** `min-h-0` is required at every level of the spine. A flex child
  defaults to `min-height:auto`, so without it the roster grows the column instead of scrolling
  inside it — shoving the thumb zone off-screen, the one thing it must never do.

**Where the legacy palette now survives on the console: one control.** The **cause dropdown** is the
only thing left un-migrated in the GM's console (everything else is 100% tokens; the remaining
`indigo`/`slate` in PlayView is all in the *player* view, which D14 excludes). Fittingly, step 5
deletes that dropdown outright.

**Implementation (step 3, 2026-07-17) — the night is a sequence; the roster is the input.**
D14's biggest win lands: **all five night `<select>` dropdowns are gone.** NightPanel drops from
**217 lines to 42**, and now renders only what the GM must *say out loud* (the Seer's read, the
Witch's "who was attacked") plus the save potion — the one night choice that isn't a person.

- **`src/lib/useNight.ts`** holds the sequence. It's a hook, not panel state, because the spine
  splits the night across two zones — roster (middle) and prompt + action (bottom) — and both need
  the same state. This is why Resolve was stranded in a box in step 2. Matches the `useOwedShots`
  precedent.
- **Select, then confirm** (chosen by Tim). Tapping marks a player with an **Ink outline — a choice,
  not an action**, same vocabulary as the Witch's save toggle. The thumb zone keeps the one ember.
  Rejected: tap-to-advance, which is one tap fewer but commits a dark-room mis-tap silently, against
  the "never mis-taps" goal.
- **The ember button's label carries the choice** — "No one" until you tap someone, then "Protect
  Cara". So *skip needs no second control* and no step ever shows two actions. Tapping the selected
  player again clears it, so "no one" is always reachable.
- **Rules stay enforced by making things untappable, not by failing on tap:** last night's Guardian
  target and (once the kill potion is spent) the whole roster at the Witch step go dim and inert,
  with the info line saying why.
- **Lifecycle trap:** the old panel unmounted at dawn, so its state reset for free. A hook in
  PlayView never unmounts — so it explicitly resets on phase change, and refetches past nights on
  phase change too. Without that, night 2 silently inherits night 1's targets and potion state.

**Fixes from Tim's first play-test (2026-07-17):**
- **🐛 Every night after the first was bricked.** `resolve()` sets `busy` and only clears it on
  *failure* — fine when the old panel unmounted at dawn and remounted fresh. The hook doesn't
  unmount, and the reset effect (written for exactly this class of bug!) cleared eight fields and
  missed `busy`. So a *successful* resolve disabled every subsequent night's action button forever.
  Diagnosed from Tim's description of the colour: `disabled:opacity-50` on ember reads as **dark
  orange** on the dark ground — the button wasn't restyled, it was disabled.
- **The Witch step was the one step with two input mechanisms** (a toggle up-screen *and* a roster
  tap), which is why it felt wrong: the save drifted far from the thumb, so Tim went straight for
  the big bottom button and committed "No potion" without seeing there was a decision. A fumble in
  the core screen. **The Witch is now two steps** — `witch_save` (a true binary: two thumb-sized
  buttons, ember acts / neutral declines, roster inert) then `witch_kill` (an ordinary tap-a-player
  step). Committing to the save drops the kill step, so advancing lands on resolve either way. Every
  step now has exactly one input.
- **`takesTarget`** makes "does this step aim at a person?" explicit — the roster was tappable at the
  resolve step and on a quiet first night, where there is nothing to aim at.
- **🐛 One-potion-per-night was violable via Back:** pick a kill target → Back → "Save Anna" left the
  stale target set, and since `saving` requires `!witchKill`, the server got a *kill* while the
  screen said save. Choosing the save now clears the target.

**Fixes from Tim's second play-test (2026-07-17) — the button was lying, and info was split.**
- **The ember button claimed to *do* the action, but the action had already happened.** Tapping the
  Seer's target computes the read instantly; by the time "Inspect 5" appeared, the inspection was
  done — so the button read as an imperative for a thing already finished. (Root cause: the mockup
  Tim approved said **"Confirm — Cara"**; the build "improved" it to an action verb, which is exactly
  what broke the honesty.) **The button now means one thing everywhere — advance — and names where
  it goes: "Next: Witch", and "Resolve night → Day 2" at the end.** It never claims to perform
  anything. Bonus: it names the role to call next, so the GM can say "Witch, wake up" off the button.
- **Information was split across both ends of the screen** (prompt at the bottom, the read at the
  top), forcing the GM to read both ends of a dark screen for one step. **Everything the GM reads or
  acts on now lives in the thumb zone**: prompt, the pending choice (`— Eve`, live as you tap), the
  relay line ("Eve reads GOOD"), spent-potion note, and the action. The roster is purely the tap
  surface. **NightPanel.tsx is deleted** — the spine has no top-half night content left.
- **General principle banked:** a button label must describe *pressing it*, not the state it produces.
  If the effect is already visible when the button appears, an action verb on it is a lie. This will
  govern the day steps too.

**⚠️ Secrecy near-miss, caught pre-commit (D1).** Hooks must run before PlayView's non-host early
return, so `useNight` initially ran **on player phones** and called `fetchNightEvents` — asking the
server for every night payload: wolf victim, Seer target, Witch kill, charm. Fixed with an
`enabled` guard, exactly as `useOwedShots` already did for the same function. **The lesson worth
keeping: any hook added above that early return is, by default, running on players' devices.**
Secrets are never sent, not merely hidden.

---

## D13 — Redesign direction: "The Signal Lamp"; the console is an instrument, the phone is a moment ✅
*2026-07-13*

Scoped with the `impeccable` skill once v1 was feature-complete (per D12's "build first, then one
design pass"). **The strategic and visual direction now lives in two dedicated root files —
[PRODUCT.md](PRODUCT.md) (who/what/why) and [DESIGN.md](DESIGN.md) (how it looks). Read both
before any UI work; they are the source of truth and this entry is only the pointer + rationale.**

**The decisions that shape everything:**
- **The GM is the primary user**, on a **phone, one-handed, at a dim table**, with people waiting.
  Success is *"I never fumble."* When GM and player needs conflict, the GM wins.
- **Dark is forced by the room, not chosen for style.** A bright screen in low evening light blinds
  the GM, kills night vision, and shouts across the table.
- **Two surfaces, opposite colour budgets.** The **console is an instrument** (Restrained: ember
  ≤10%, reserved for the single next action — colour is information). The **player card screen is a
  moment** (Committed: ember-drenched; it has nothing to signal, so colour costs nothing there).
- **Ember/amber anchor**, a deliberate override of the palette seed's olive. Earned by keeping the
  ground neutral-to-cool: warm ground + warm accent is the reflex that lands in tavern pastiche.
- **One humanist sans**, no display type; tabular numerals. **Responsive motion** (state only, no
  choreography), always with a `prefers-reduced-motion` alternative.
- **Anti-references (all four):** not a SaaS dashboard, not a board-game app, not cliché horror, not
  a config screen — plus two second-order traps named during scoping: **candlelit tavern** and
  **phosphor-green terminal**.

**Why it's recorded here:** CLAUDE.md's session ritual only points at DECISIONS.md and BACKLOG.md,
so without this entry a future session would never discover PRODUCT.md / DESIGN.md and would
contradict them. DESIGN.md is currently a **seed** — colours and fonts are intentionally unresolved
until implementation; re-run `/impeccable document` once the redesign lands to capture real tokens.

---

## D12 — The D9 engine: build the resolution spine first; day/vote/Mayor stay GM-run ✅
*2026-07-12*

Scoping the move from the phase-loop tracker to the D9 console. The engine decomposes into six
modules with a dependency order; we commit to building the **resolution spine now** and leaving
the **social/timing** parts GM-run for now.

**In scope now (the resolution spine):**
- **E1 — Roles as data + setup/deal.** Roles become a real dataset (team, `is_special`,
  night-order, and the D6 `trigger`/`resolves`/`fires_on` fields), replacing the bare
  `villager`/`werewolf`/`seer` strings. Real setup: GM picks which specials are in + wolf count;
  the deal respects constraints (≥1 Double Villager, no forbidden pairing — [GA+Wolf] forbidden
  by default). Foundation for everything else.
- **E2 — Night resolution.** GM walks the fixed order (Guardian → Wolves → Seer → Witch),
  enters each action; the server resolves protection/save into **deaths with a `cause`** and
  delivers private results (Seer good/evil, "you were attacked"). The heart of D9.
- **E3 — On-death abilities + chaining.** Hunter / Big Bad Wolf shots and the Charming linked
  death, firing by `cause`, with chaining and day-start timing.
- **E6 — Win conditions.** All four checks (incl. the three-quiet-nights counter), surfaced to
  the GM after each resolution.

**Deferred — GM runs by hand for now (records the resulting elimination via existing death-
recording):**
- **E4 — Day voting** (⌈alive÷3⌉ threshold, tie rules, Priest, wolf sacrifice).
- **E5 — Mayor** (election, 1.5 weighted vote) **+ speaking-rights/timers.**

**Update (2026-07-13) — E4/E5 promoted into v1.** Tim decided to build the full day phase before
the planned UX/UI overhaul (so the game is feature-complete first, then polished once). So E4/E5
are now in scope. **Open fork to resolve when scoping (next session):** how votes are entered —
**players vote on their own phones** (recommended; the D9 hybrid-input escape hatch, natural for
simultaneous voting; GM announces the result, nothing shown on phones) **vs. GM enters every
vote**. Priest, wolf sacrifice, and Mayor accusation stay GM-entered either way.

**Refinement (2026-07-12) — night info flow: "GM signals; app resolves" + reveal-at-day.**
Two rulings from Tim shape E2:
- **No victim notification, ever.** A night victim learns nothing at night; at day-start their
  card simply flips (they privately see their new active card) — the flip *is* the reveal. This
  is the same rule as the Seer's timing ("reads the active card as it stood going into the
  night; a top card killed during the night only takes effect the following day"). So
  **night deaths are *resolved* at night but only *materialize* (become visible) at the
  Night→Day transition.** Nothing on any player's phone changes during the night.
- **The app does not push private night info to player phones.** The Seer's good/evil read, the
  Witch's "who was attacked", and wolf packmates are **computed by the app and shown on the GM
  console for the GM to relay** (the GM signals nonverbally at the table, as today). This keeps
  E2 lean — no private-result rows / no new RLS. The GM's client legitimately holds all cards
  (trusted referee, D1), so these reads are computed client-side for GM display; only the
  authoritative death-recording is server-side.

**Implementation (E3, 2026-07-13) — Model B "app advises, GM records" for on-death chaining.**
Consistent with the night's "app advises" pattern, the app does **not** auto-drive a shot
resolver; it detects every owed shot/link and walks the GM through the chain via banners, and
the GM records each resulting death with the existing Hit + cause controls (Model A's guided
auto-prompting is deferred to BACKLOG).
- **Firing rules are data** — each on-death role carries an `on_death_fires_on` list (+ an
  `on_death_kind` of `shot` vs `charm_link`) on the `roles` table. Sets up the deferred
  "GM tweaks firing rules" backlog item.
- **The counting trick (no fragile queue):** for each death the app derives *which card died*
  (1st hit = the player's picked/base card, 2nd = the other) and its role; owed shots =
  (shooters that fired on their cause) − (shot-cause deaths already recorded), per shot type.
  This self-clears as the GM records each shot and naturally covers chaining + simultaneous
  shots. Firing includes the three shot causes, so chains propagate.
- **Charm capture** — the Charming Wolf's nightly charm target is recorded in the night inputs
  (Night panel gains a charm select); the linked death names that player.
- Dying-shot **day-start timing** falls out for free: night-triggered deaths only materialize at
  day-start, so the owed-shots advisory first shows then — during the day, where shots resolve.

**Implementation (E6, 2026-07-13) — win conditions as a GM advisory (completes the spine).**
All four conditions are computed client-side from data already present — no migration:
- **Village:** all werewolf-team cards killed; **or** ≥3 trailing resolved nights with an empty
  stamped `deaths` (the quiet-nights streak).
- **Wolves:** every Double-Villager player (two `villager` cards) fully out; **or** living
  `is_special` cards ≤ 1 (guarded by total specials ≥ 2 so a low-special deal can't false-fire).
A `WinCheck` banner surfaces the moment a condition holds and names the winner + reason; day
voting is GM-run, so the GM ends the game at the table (an actual 'ended' status / game-over
screen for players is a separate BACKLOG item). **This completes the D12 resolution spine
(E1–E3, E6).** E4/E5 (day voting, Mayor, timers) remain GM-run.

**Cross-cutting (early, foundational):** every death must record its **`cause`**
(`day_vote`, `wolf_pack_night`, `witch_kill`, `priest`, the shot/link causes) — this is what
drives all on-death firing. Death events gain a `cause` field. **DONE (2026-07-12, migration
0009):** `kill_active_card(player, cause)` validates + stores the cause in the death payload;
the GM tags each hit via a "Cause of next hit" dropdown. Card-state derivation is cause-agnostic
(a death is a death), so `materialize_game`/`preview_state` were untouched.

**Why this split:** the app's unique value is **secret, correct information** and **removing GM
error on fiddly resolution** — exactly E2/E3/E6. Day voting, Mayor choreography, and speaking
timers are social/convenience and the GM can keep running them verbally, then record the one
resulting elimination. This reaches real value faster and keeps each module independently
verifiable. Building order: E1 → (death `cause`) → E2 → E3 → E6. E4/E5 promoted later if real
play shows GM data-entry for the day is worth automating.
