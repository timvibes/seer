# Seer — Backlog

Future improvements and ideas **not yet in scope**. Check this at the start of each new
phase to see if anything should be promoted into the plan. Nothing here is committed —
it's a parking lot so good ideas aren't lost and don't derail the current step.

**How to use:** when we defer something, add it here with a one-line why. When we start a
phase, scan this list and pull in anything that now fits.

---

## Deferred features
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
- **GM pre-game rule tweaks (balancing settings)** — several rules have no single "correct"
  value; they depend on how a given group wants to play. Let the Game Master adjust selected
  rules before a game starts to tune/balance it. Prime candidates: the on-death firing rules
  by cause (e.g. does the Big Bad Wolf shot / Charming linked death fire on a witch kill, a
  priest kill, a wolf-on-wolf night kill, etc.), and whether the **Witch is told about a pack
  victim the Guardian Angel already protected** (default: **not** told, to avoid wasting the
  save potion), and the **win-condition thresholds** (e.g. change the wolves' "special-roles
  down to one" bar to *down to two*, adjust the Double-Villager condition, etc.). For now these
  ship as fixed defaults (see GAME_RULES *Ability timing schema*, the Guardian Angel / Witch
  entries, and *Win conditions*); making them GM-configurable is deferred. Builds on the
  roles-as-data model (DECISIONS D6).

- **Public event log / tracker for players** — a screen players can open to see the
  publicly-available history: who was hit and in which phase (Night 2, Day 3, …). Shows only
  public info — *who* lost a card / went out, **never the card identity** (per D10's verbal
  reveal rule). Rides naturally on the phase-loop event log (DECISIONS D11) once that exists.
  Deferred from the phase-loop phase itself (Tim, 2026-07-12) to keep that step thin.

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

- **GM game log / history view** — a GM-only screen, openable at any time, that lays out the
  whole game phase by phase (Night 1, Day 1, Night 2, …) and what happened in each: who the
  Guardian protected, the wolves' victim, the Seer's target + read, Witch save/kill, votes,
  deaths and their causes, etc. Pure reference for the GM to reconstruct the game. All of this
  is already on the event log (`game_events`: `night`, `phase`, `death` events carry the data),
  so it's mostly a read + presentation layer. Distinct from the player-facing **Public event
  log** above (which shows only public info); this GM log shows everything. (Raised 2026-07-13.)

- **Guided shot resolver (E3 Model A)** — instead of the GM recording each owed shot by hand
  (current Model B: the app advises via the "Shots owed" banner), have the app auto-prompt the
  GM for each shot target as a death chain unfolds and apply it step by step. Smoother at the
  table; deferred because Model B reuses existing controls and is far less to build. Revisit if
  the manual chain proves clunky in real play. (Raised 2026-07-13 during E3 scoping.)

- **End-game recap — built (2026-07-13).** Game-over screen shows the public result plus a full
  reveal of everyone's two cards (unlocked only once `status='ended'`, RLS migration 0014), with
  a 🐺 allegiance marker. Remaining optional follow-up: a **phase-by-phase match history** in
  the recap (overlaps with the GM game log / clickable history timeline items below).

- **Clickable history timeline — built (2026-07-13).** Replaced the Step back/forward buttons
  with a "History" panel: every locked step labelled (🌙 Night 2, 💀 Anna — day vote, night-
  action summaries), click a row to jump the draft there, Accept to restore. Doubles as a
  lightweight GM game log. (This substantially covers the *GM game log / history view* item
  above too; that could still get a dedicated, richer read-only screen later.)

- **History timeline UX overhaul** — the clickable history works functionally (GM-only; jump to
  a step, preview, Accept to restore) but the UI is confusing and needs a major pass: clearer
  visual structure (group by day/night, indent sub-steps), better labels, an obvious indication
  of where "live" vs the previewed point is, clearer entry/exit from preview mode, and a cleaner
  relationship between the History panel and the Accept/Cancel controls. (Raised 2026-07-13 —
  the mechanic is solid; this is polish/clarity.)

- **Village Recluse protection (not yet implemented)** — the Recluse's ability is currently a
  no-op (it dies like any card). Per GAME_RULES: the **first** time the Recluse is **voted out**
  (cause `day_vote`) while its Recluse card is active, it is **not killed** — instead the vote is
  registered (on the log, reversible) and the Recluse's **identity is revealed to everyone**;
  the protection is then spent (subsequent votes kill normally). Applies to `day_vote` only —
  not night kills, shots, or other causes. Implementation sketch: in `kill_active_card`, if
  cause=`day_vote` and the dying (active) card is `village_recluse` and no prior reveal event
  exists for that player → append a `recluse_reveal` event instead of a death (no card lost),
  and show the GM the power is used (history label + a tag). Reveal to *players'* phones can be
  verbal (GM) at first, app-surfaced later (like the end-game reveal, but one card mid-game).
  Fits with E4 day-voting territory but can be built standalone. (Raised 2026-07-13 in testing.)

- **Witch prompt: protected victim reads as "no one attacked"** — when the Guardian Angel
  protected the wolves' victim, the night panel currently tells the GM "X was protected —
  nothing to save," which can confuse the GM's script. It should instead read like a quiet
  night — "Tell the Witch: no one was attacked" — so the GM relays exactly that and the Witch
  doesn't waste her save (this is the optional GAME_RULES rule: don't reveal a Guardian-saved
  victim to the Witch). Small wording/logic tweak in NightPanel; ties to the GM pre-game rule
  tweaks item (could later be a toggle). (Raised 2026-07-13.)

- **Show the player's own name on their screen** — the player views (card pick + play view)
  show a player's cards but not their display name; surface it so each player can confirm which
  seat/name they're in. Small, self-contained (the name is already on their `players` row).
  (Raised 2026-07-13.)

## Open questions to resolve before relevant phases
- What are Tim's exact custom roles, night abilities, and win conditions? (Blocks the role
  data model.)
- QR-code join flow vs. typed room code — build one or both?

## Nice-to-haves (unprioritized)
- Game history / recap after a match ends.
- Configurable role counts per player count (presets for common table sizes).
