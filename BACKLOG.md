# Seer — Backlog

Future improvements and ideas **not yet in scope**. Check this at the start of each new
phase to see if anything should be promoted into the plan. Nothing here is committed —
it's a parking lot so good ideas aren't lost and don't derail the current step.

**How to use:** when we defer something, add it here with a one-line why. When we start a
phase, scan this list and pull in anything that now fits.

---

## Deferred features
- **Mayor recusal mid-election (2026-11-15).** The rules let a candidate withdraw at any moment, after which they neither vote nor can be voted for. Today the GM goes back and untaps them, which turns them into a voter, so the hand cap is one too high. Rare. A "withdraws" tap would fix it.
- **The news's "next" when the night decided the game (2026-11-15, stage 4b/5).** If the night killed the last wolf card (or the wolves won), the news button still says "next: the speaking round". The win banner then shows straight after. Name the end instead, once the end screen is redesigned (stage 5).
- **The screen tour (`e2e/tour.spec.ts`, run with TOUR=1) is out of date.** It still walks the setup and day screens from before the redesign. Rewrite it after stage 5.
- **Change the number of players from anywhere in the setup (Tim, 2026-11-15).** Today: Gather offers a one-tap "make it N players" when a different number turns up. A general +1 / −1 from any step (re-offering only the screens that change: the deck, the seats) would save walking back through the setup.
- **Turn Vercel's preview protection back on before opening up to a wider crowd (Tim, 2026-11-15).** Vercel Authentication on preview links (Settings → Deployment Protection) was switched **off**, so friends can join redesign test games without a Vercel login.
  - Previews connect only to the **test** database, and their addresses are hard to guess, so the risk is small for now.
  - But anyone with a preview link can open it. Switch it back on, and hand testers Vercel **Share** links instead, once more features land or more people get involved.
- **"Wolf" vs "Werewolf" wording (decide later).** The app mixes them: "Wolves, open your eyes…" (Tim's
  script), "Wolf sacrifice", "Forbid Seer + Wolf", "Wolves win when…", history labels. Tim's working idea:
  **"Wolves" for the pack, "Werewolf" for a single card** — but undecided, so the existing wording stays.
  Already "Werewolf": the Gravekeeper's answer (2026-11-01).
- **"Send to their phone" for the Seer (online play).** Once Gravewatch's private reveal exists (D24), the
  Seer's good/evil read could be sent to the Seer's phone the same way, for online games. (2026-11-01.)
- **Card art for the Blood Moon roles (very late — with the UX/UI redesign).** `blood_moon_apostle.png`
  and `demon_hunter.png` in `public/cards` (D23). Tim may redesign all the cards in the redesign, so this
  waits for it; until then those two cards show their name on a dark background. (2026-11-01.)
- **Playtest findings, Blood Moon test game 2026-10-25 — FIXED 2026-10-25** (each reproduced first by a
  test: `e2e/regressions.spec.ts`, plus the dawn-win step in `e2e/blood-moon.spec.ts`). Fixes: the win
  banner leads every day screen; player/pick screens filter to the viewer's own cards; a rejoin notice
  ("You're already in this game as N"); back is a no-op inside a game. Root cause of 2 was deeper: tabs of
  one browser share a login, and a second tab signing in replaced it under the first, whose screen kept the
  old user id — App now follows `onAuthStateChange`.
  Verified working at the table: Demon Hunter night-1 theatre ("hunts from night 2"), the seal, the
  last-wolf curse (voted out → night → final kill → game over). The findings were:
  1. **A win decided at dawn shows only after the day's opening steps.** WinCheck lives in the day hub,
     so the GM first clicks through the speaking round (or the Mayor on day 1) before "Win condition met
     → End game". When the night decides the game, the win banner should come first.
  2. **Player screens show every card when the GM's login also holds a seat** (testing with tabs of one
     browser). The host can read all cards, so PlayView/CardScreen (non-host branch) render all 16 and
     PlayerHand shows the last two — another player's. Not a leak (only the GM's login can read them), but
     both screens should filter to the viewer's own cards as a safeguard.
  3. **Rejoining with a different name is silently ignored** (join_game returns an existing player's
     game unchanged once play has started). Say "You're already in this game as N — rejoining."
  4. **The browser's back button throws the GM out of the console**; getting back means the home
     screen's "Your active games" list. Back should not leave the game (or land on that list).
  Testing note for Tim: each test player needs its own login — a separate browser or private window,
  not another tab of the GM's browser.
- **More role themes (after Blood Moon, DECISIONS D23).** From Tim's "new roles spec v0.1", suggested
  order: **Gravewatch** (Gargoyle + Gravekeeper; builds a GM "show-to-player" screen) → **Nightmare / Black
  Bat** add-ons → **Clockwork** (Mechanical Wolf + Medium; copied abilities — the most expensive). Open
  spec questions Q1, Q2, Q5–Q7, plus issues found in review:
  - **Gargoyle / Mechanical Wolf gain the kill only when every other wolf card is dead, reserve included.**
    A reserve wolf can't kill either, so a stretch with no pack kill at all is possible (→ 3 quiet nights →
    Village win). Simpler alternative: they join the pack when no other player has an *active* wolf card.
  - **Mechanical Wolf copying the Hunter** fires on "any cause" — including the pack killing it, where the
    Big Bad Wolf deliberately stays silent. Decide.
  - **Show-to-player screen:** the GM holds a phone that shows everything up to a player at night — it
    must show only the role name, full-screen, and hide itself afterwards.
  - The Hunter's trigger list is explicit: Black Bat's `reflect` must be added to it.
  - Simultaneous wins in general (not just the Blood Moon curse): decide a rule if it comes up.
- **DONE 2026-11-01 (DECISIONS D25) — bot & abuse protection.** D22 closed the
  cheating holes; what's left is volume abuse. Anyone can create unlimited anonymous logins (live keeps
  Supabase's default 30 sign-ups/hour per IP) and unlimited games. Options: a free **Cloudflare Turnstile**
  "are you human" check on anonymous sign-in (Supabase supports it natively), a cap on open games per
  host. Also update **Vite** (the local dev server has 4 high-severity `npm audit` advisories — dev-only,
  not in the live app). (Raised 2026-10-25.)
- **▶ NEXT SESSION (discuss first) — make the player views scenic (cosmetic).** Before the first real
  play-test, Tim wants the **player-facing screens** to feel less like a form and more like a game — the
  player's own cards should read as **actual cards you select**, not the current bordered buttons/chips.
  Scope is **the player view only, and mostly cosmetic** (the GM console stays the restrained instrument):
  - **The card-pick screen** ([CardScreen.tsx](src/components/CardScreen.tsx), non-host) and **the in-play
    "your cards" view** ([PlayView.tsx](src/components/PlayView.tsx), non-host `!isHost` branch) — today
    both render the two cards as flat buttons with active/reserve labels. Turn them into **card objects**
    you tap to pick active vs. reserve.
  - **Role art:** Tim will supply artwork per role; the cards should show it. (Assets don't exist yet —
    this is a dependency; also revisit the BACKLOG item "Replace role emoji with monochrome icons," which
    may be superseded or reconciled with real card art on the player side.)
  - **"A few other things"** — TBD; Tim will bring specifics to the discussion.
  This is squarely the **player-card "moment" budget** in [DESIGN.md](DESIGN.md) (committed / drenched /
  licensed for richer colour + imagery — the deliberate opposite of the console). **Next session: discuss
  the visual direction (card frame, how art is framed, the pick interaction, light/dark) before building.**
  (Raised by Tim 2026-07-30.)
- **"Double Villagers know each other" (night-1 meet) — BUILT 2026-07-30 (DECISIONS D17).** A GM-toggled
  setup option: when on, the **first night opens with a one-time Double Villager meet** — the GM wakes all
  Double Villagers (players holding two Villager cards) to see one another, then they close their eyes.
  **Night 1 only, never repeated.** Performed **whenever the option is on, even with only one Double
  Villager**, so the sleeping table can't infer the count (fixed-ritual, DECISIONS D16c; parallels the
  wolves' night-1 meet). Already sketched in [GAME_RULES.md](GAME_RULES.md) (Villager role note + Turn
  structure + Setup) — this promotes it to build. **Implementation surface (no migration — read client-side
  only, like `double_villager_win`):**
  1. **Settings** — add `double_villagers_know: boolean` to `GameSettings` (types.ts) + `DEFAULT_SETTINGS`
     (settings.ts). Default **TBD (proposed off** — it's an added village advantage).
  2. **Setup UI** — a toggle in the Lobby (proposed category: *Night & deal rules*) + a read-only row in
     `SettingsView`.
  3. **Night sequence** — `useNight.ts`: on **night 1 only**, when the toggle is on, **prepend a
     `double_villagers` step** before the Guardian. A reveal/prompt step (spoken script + advance) — **no
     roster tap and no seat list**; the GM simply calls "all Double Villagers, wake up". Stamp
     `dv_revealed: true` on the night-1 `night` payload (verbatim-stored, still no migration) so the Rewind
     timeline records it.
  4. **Night rendering** — `NightStage`: the step shows the role card + spoken script only — no tap strip,
     no seat list. Reuses the existing display fields (role + action), like a theatre/prompt step.
  5. **Timeline** — `HistoryPanel`: show "Double Villagers — acknowledged each other" in the night-1
     breakdown (reads `dv_revealed`).
  6. **Docs** — DECISIONS entry when built; GAME_RULES already updated.
  **Decisions (settled 2026-07-30):** default **off**; toggle lives in **Night & deal rules**; **no seat
  list** shown (the GM calls all Double Villagers to wake); **record it** in the Rewind timeline; spoken
  script is **"Double Villagers, please wake up and acknowledge each other."** (Raised + settled by Tim
  2026-07-30.)
- **Persist an in-progress setup across a reload — setup slice 3, deferred 2026-07-30 (DECISIONS 16g).**
  The lobby seeds its deck + win thresholds from the chosen table size, but the working config lives only in
  local React state — a mid-setup **page reload** loses the GM's manual overrides (the size selector reseeds
  the preset, but hand-tweaks to roles/wolves/settings are gone). Fix: persist the working deck + settings on
  the game so re-entering the lobby restores them. Needs somewhere to store the pre-deal deck (settings has a
  column since 0016; the deck does not) — either a new column or a `setup` jsonb, plus a save-on-change (or
  save-on-leave) path. Low urgency: only bites if the GM refreshes the browser mid-setup, which is rare.
  (Raised 2026-07-30 while wrapping D16.)
- **True "undo the undo" for Rewind (redo) — option B, deferred 2026-07-29 (DECISIONS 16e).** Today
  Restore is destructive: [commit_to](supabase/migrations/0005_reversal.sql#L186) deletes every event
  after the restored point, so a mistaken Restore can only be recovered by replaying. Shipped mitigation
  is option A (an armed two-tap that names how many steps it discards). Option B makes it truly
  reversible: `commit_to` stops deleting — it only moves `committed_seq` back, leaving the abandoned tail
  in place — so the GM can jump *forward* again to recover, right up until they take a **new** action,
  which is when the old future is discarded (a branched timeline). Cost/risk: every log-writing RPC
  (`resolve_night`, vote, mayor, `record_death`, `advance_phase`, `decline_shot`, recluse, day actions)
  must truncate `seq > committed_seq` before it inserts — a broad change across the secrecy-critical
  server functions, so it wants to be its own focused, well-tested step. (Raised by Tim 2026-07-29.)
- **Night thumb-zone hierarchy is inverted — PROMOTED (2026-07-20, DECISIONS D16, build step 2).**
  Now part of the night rework (payload should dominate; the advance button recedes). Kept below for
  the full rationale.
- **Night thumb-zone hierarchy is inverted** — the ember button only means "advance", yet it's the
  biggest thing on screen, while the line that carries the *actual* moment (the Seer read to signal,
  "tell the Witch X was attacked", the resulting deaths) is set small above it. The eye lands on the
  least important element. The relay/info line should visually dominate the step; the advance button
  can recede once the choice is made — it's the payload that matters, not the "next". Possible
  directions: make the info line the headline of the zone and demote the button to a quieter bar;
  or fold the button's meaning into the info so there aren't two competing focal points. Whole-night
  concern, not just the Witch. Ties into D14's "answer 'what now?' before it's asked" — right now the
  *what* is smaller than the *next*. (Raised by Tim 2026-07-17, after step 3 held in play-testing.)

- **Replace role emoji with monochrome icons** — the role emoji (🐺 🔮 👤 …) are the **only thing on
  the console that can't participate in the token system**. A single-colour SVG inherits
  `currentColor`, so a killed card's icon dims to `muted` with its text for free; an emoji stays
  full-colour and full-brightness regardless, so a struck-through "🐺 Werewolf" still has a bright
  wolf beside it. That is a hole in the two-budget rule (DESIGN.md), not a taste preference. Also
  fixes emoji rendering differently per-platform. Notes: **[game-icons.net](https://game-icons.net)**
  is the strong candidate — it's the one library with real werewolf/seer/witch/guardian
  iconography, monochrome SVG, permissively licensed; generic sets (Lucide, Phosphor) have the UI
  glyphs but not the roles. Icons should be inlined/subsetted, not a runtime font. Badge emoji
  (🎖️ Mayor / 🕯️ Recluse) are already gone — replaced by plain words (DECISIONS D14, step 1).
  (Raised by Tim 2026-07-17.)

- **Self-host Fira Sans** — the font currently loads from Google Fonts (`index.html`), which is the
  minimum that works and is fine today because there is no service worker yet. **When the PWA lands,
  this must move to self-hosted, subsetted `woff2` files in `public/`** — an offline PWA that
  fetches its typeface from a third-party CDN will fall back to a system font exactly when the GM
  has no signal at the table. Also removes a render-blocking cross-origin request on the one screen
  that has to be readable at a glance. (Deferred 2026-07-17, DECISIONS D15.)

- **QR-code join flow — BUILT 2026-07-31** (`qrcode.react` in the lobby; scan → name-only Join; code
  read from `?code` on load, then stripped). Original note kept below. A faster way to join than typing a room code. The GM's lobby shows a
  **QR code** encoding a join link (e.g. `/join?code=ABCD`); a player scans it, the app opens
  straight to a "type your name → Join" screen with the room code already filled in, then joins
  the lobby. Complements the typed-code flow (keep both). Notes: needs client-side QR generation
  (a small lib is fine — this is the app, not a shared artifact) and the app reading a `code`
  query param on load to pre-fill/auto-advance the join. Realises the "party games must start in
  seconds" goal (DECISIONS D5). (Raised 2026-07-13.)

- **Native iOS/Android app** — via React Native/Expo over the same Supabase backend, once
  the web app is proven and there's demand. (See DECISIONS D2.)
- **Host accounts** — optional real login for the host to save game history and custom rule
  sets. (See DECISIONS D5.)
- **Custom rules engine** — Tim's specific Werewolf rule variations. Needs the rules written
  down first; will build on the roles-as-data model (DECISIONS D6).
- **Polish** — animations, sound, theming. Explicitly *after* the secrecy plumbing works.
- **Case-C seat recovery** — reclaim a seat on a *different* device or after the login token
  is gone (Incognito / cleared site data), via a per-seat secret rejoin link so no one can
  steal a seat. Cases A + B (blip + same-device reload) are committed scope; see DECISIONS D8.
- **Full account upgrade** — "create an account to save your history" that links
  email/password or OAuth onto the existing anonymous user (same ID). Architecture kept open
  now; see DECISIONS D8.
- **Spectator / dead-player view** — what eliminated players see while the game continues.
- **Hybrid night input (offload from GM)** — let players submit some night actions on their own
  phones instead of the GM entering everything, if GM data-entry proves heavy at the table. The
  committed model is GM-enters-all (DECISIONS D9); this is the escape hatch, decided after real
  play. Secret-sensitive actions would move to phones first (e.g. the Seer's target).
- **GM pre-game rule tweaks (balancing settings) — v1 built (2026-07-13).** A per-game
  `settings` blob (migration 0016) set in the lobby, with these levers: forbidden pairing
  toggles ([Guardian|Seer] + Wolf), win thresholds (specials-remaining, quiet-nights count),
  Witch-told-when-protected, and a "quiet first night" (no pack kill night 1). **Remaining:**
  per-game **on-death firing rules** (`fires_on`) overrides — deferred as the complex one (needs
  per-game overrides of the global roles data); and any other rules that come up. Builds on
  roles-as-data (DECISIONS D6).

- ~~**Public event log / tracker for players**~~ — **RULED OUT (2026-07-13)** by the DECISIONS
  D1 refinement: player phones show only their own cards during the game — no public who-died-
  when history on a player's phone, even though it's public info. Players track that themselves;
  the GM announces verbally. (A GM-facing log is fine — see the GM history/timeline items.)

- **Accidental-leave recovery UX** — "Leave" is currently local-only (it doesn't remove your
  seat), so a page reload already drops you back into your game — but there's no obvious way to
  know that. Add a safeguard: a confirm prompt on Leave and/or a one-tap "Rejoin your game"
  button on the Home screen (the app already knows how to find your active game via
  `findActiveGame`). Small, self-contained. (Raised 2026-07-12 during E1 testing.)

- **Day-start reveal summary for the GM (next step after E2)** — the moment a night resolves,
  show a GM-only summary of what to announce for the new day: e.g. "Player X lost a card"
  / "Player Y is out" / "No one died last night," plus a suggested line for the GM to read
  aloud. Turns the resolved night into a clear script so the GM announces consistently (identity
  of the dead card still stays secret). Computable from the just-resolved night's death events.
  (Raised 2026-07-12 during E2 testing — strong candidate for the very next build.)

- **Surface who-voted-for-whom in the history/GM log** — the `vote` event already stores the full
  assignment map (`{target: [voter ids]}`) plus outcome/threshold/living (migration 0019), so the
  data is there and reversible. The History row currently only summarises it ("Vote — Anna voted
  out"). Add an expandable/detail view showing each target and who voted for them. Pure
  presentation; pairs with the GM game log + history UX items. (Raised 2026-07-13.)

- **GM game log / history view** — a GM-only screen, openable at any time, that lays out the
  whole game phase by phase (Night 1, Day 1, Night 2, …) and what happened in each: who the
  Guardian protected, the wolves' victim, the Seer's target + read, Witch save/kill, votes,
  deaths and their causes, etc. Pure reference for the GM to reconstruct the game. All of this
  is already on the event log (`game_events`: `night`, `phase`, `death` events carry the data),
  so it's mostly a read + presentation layer. Distinct from the player-facing **Public event
  log** above (which shows only public info); this GM log shows everything. (Raised 2026-07-13.)

- ~~**Guided shot resolver (E3 Model A)**~~ — **PROMOTED INTO SCOPE (2026-07-13, DECISIONS D14).**
  The redesign's thesis (the console knows the step, so it knows the cause) makes the advise-via-
  banner + hand-pick-a-cause flow untenable. The chain must prompt for each shot target and apply
  it step by step. No longer deferred; it's part of the console rebuild.

- **End-game recap — built (2026-07-13).** Game-over screen shows the public result plus a full
  reveal of everyone's two cards (unlocked only once `status='ended'`, RLS migration 0014), with
  a 🐺 allegiance marker. Remaining optional follow-up: a **phase-by-phase match history** in
  the recap (overlaps with the GM game log / clickable history timeline items below).

- **Clickable history timeline — built (2026-07-13).** Replaced the Step back/forward buttons
  with a "History" panel: every locked step labelled (🌙 Night 2, 💀 Anna — day vote, night-
  action summaries), click a row to jump the draft there, Accept to restore. Doubles as a
  lightweight GM game log. (This substantially covers the *GM game log / history view* item
  above too; that could still get a dedicated, richer read-only screen later.)

- **UI/UX overhaul (the planned one — v1 features are now complete)** — per DECISIONS D12 the
  whole app gets one design pass. **Direction is now scoped (2026-07-13): see DECISIONS D13 →
  [PRODUCT.md](PRODUCT.md) + [DESIGN.md](DESIGN.md).** The mechanics are sound; this is purely
  presentation/clarity. Surfaces that need rework, as flagged during testing:
  - **GM day console** — it's accreting toggles (Settings / History / Actions / Run vote /
    Advance) plus stacked panels (DayReveal, ShotsOwed, cause dropdown, player list). Needs a
    coherent information architecture, not a pile of buttons. (Raised 2026-07-13.)
  - **Day actions panel** (Priest / wolf sacrifice), the **vote panel**, the **Mayor election**
    panel, and the **speaking round** — all functional but rough.
  - **History timeline** — the mechanic is solid (jump to a step, preview, Accept) but the UI is
    confusing: needs clearer structure (group by day/night, indent sub-steps), better labels, an
    obvious "live vs previewed point" indicator, and a cleaner entry/exit from preview mode.
  - **Night panel**, lobby/setup, and the player views generally.

- **Village Recluse protection — done (2026-07-13).** First `day_vote` on an active Recluse
  logs a `recluse_reveal` (reversible) instead of killing (0015); the GM sees a "🕯️ Recluse
  used" tag + history entry; later votes kill normally. The reveal to players is **GM-verbal by
  design** — NOT surfaced on players' phones (DECISIONS D1 refinement 2026-07-13: player phones
  show only their own cards during the game). Nothing further to build.

- **Witch prompt: protected victim reads as "no one attacked" — done (2026-07-13).** When the
  Guardian saved the wolves' victim, the NightPanel now tells the GM "Tell the Witch: no one was
  attacked" (instead of revealing the protection), matching the optional GAME_RULES rule. Could
  later become a GM-configurable toggle (see GM pre-game rule tweaks).

- **Player view of settings + hide-my-cards** — two player-side additions:
  (1) let players open the same read-only **game settings** the GM can see (SettingsView) — fine
  under the player-info principle since settings are the shared rules of this game, not another
  player's secret; and (2) a **"Hide cards"** button that covers the player's own roles behind a
  cover screen, so they can read the rules/settings on their phone without fear of someone
  glimpsing their cards — revealing again requires an explicit **click + confirm** (not a single
  tap). (Raised 2026-07-13.)

- **Show the player's own name on their screen — done (2026-07-13).** The card-pick and play
  views now show "Playing as {name}" (matched via the player's user id).

- **Abandoned hosted games / lobby cleanup — largely addressed (2026-07-13).** The "your active
  games" chooser (DECISIONS D8 refinement) now: lists only non-ended games < 24h old (older ones
  auto-expire off the list), lets the host **Close** a game (`close_game`, 0017), and shows a
  chooser instead of guessing. Players can also now **Quit game** (leave for good; removes their
  seat + cards, `quit_game` 0018). Remaining nice-to-have: actually delete/GC very old game rows
  from the DB (they linger, just filtered out).

## Open questions to resolve before relevant phases
- What are Tim's exact custom roles, night abilities, and win conditions? (Blocks the role
  data model.)
- ~~QR-code join flow vs. typed room code~~ — **resolved (2026-07-13): build both** (QR is now a
  deferred feature above; typed code already exists).

## Nice-to-haves (unprioritized)
- Game history / recap after a match ends.
- Configurable role counts per player count (presets for common table sizes).
