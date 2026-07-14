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

- **Clickable history timeline (GM undo/redo upgrade)** — today reversal is a back/forward
  step-through. Replace/augment it with an actual **history list** the GM can scan — each locked
  step labelled ("Night 2: wolves kill X", "Day 2: vote-out of Y", "Priest kills Z", …) — and
  click any point to jump the draft there, then Accept to restore it. All the data is on the
  event log (`game_events`); this is a presentation + click-to-set-draftSeq layer over the
  existing commit_to mechanism. (Raised 2026-07-13.)

## Open questions to resolve before relevant phases
- What are Tim's exact custom roles, night abilities, and win conditions? (Blocks the role
  data model.)
- QR-code join flow vs. typed room code — build one or both?

## Nice-to-haves (unprioritized)
- Game history / recap after a match ends.
- Configurable role counts per player count (presets for common table sizes).
