# Redesign brief — Double Werewolf (offline play)

*For the design agent. Written 2026-11-01. Screenshots of every current screen are in
`design/current/` (captions in `design/current/manifest.json`).*

## 1. What this is

**Double Werewolf** is a web app (phone-first, installable PWA) that game-masters a custom variant of
the party game Werewolf / Mafia, played **in person** by 6–20 people around a table, in the evening, in
dim light. One person — the **Game Master (GM)** — runs the game from their phone. Every player has the
app open on their own phone, which privately shows **only their own two cards**.

All the game logic already works: setup, dealing, the night sequence, deaths and chains, votes, the Mayor,
win conditions, undo ("Rewind"), three scenario themes. **This redesign is about how all of it is exposed:
the flow, the UX and the UI.** Every screen may be rethought.

## 2. Who it's for

- **The GM — the primary user, and the one every decision serves.** Phone in one hand at the table,
  reading lines aloud, glancing down between announcements and straight back up. One thumb, dim light,
  a table waiting, no time to read. **The new goal: a first-time GM can run a full game guided step by
  step**, without knowing the rules in advance — the app always says what to do and say next.
- **Players — a deliberately tiny surface.** They pick which of their two cards is "active" before the
  game, then mostly put the phone down. Their screen is their cards — the private moment of learning who
  you are — plus a few short moments (a reveal, "dawn is breaking", game over).

**Focus: offline (in-person) play.** An online version would be designed separately later.

## 3. The game, in brief (what the screens must carry)

- **Two cards per player:** each player gets two secret role cards and chooses one as **active** (on
  top); only the active card's power works, and only it can be killed — when it dies, the reserve flips up.
  Two hits and you're out.
- **Teams:** Village (Villager, Seer, Witch, Guardian Angel, Hunter, Priest, Village Recluse; themes add
  Demon Hunter, Gravekeeper) vs Werewolves (Werewolf, Big Bad Wolf, Charming Wolf; themes add Blood Moon
  Apostle, Gargoyle). Holding any wolf card makes you a wolf for the whole game.
- **Night:** a **fixed ritual** — the GM calls every role in the deal, in order, every night, even dead or
  powerless ones ("theatre"), so the sleeping table can't tell who's still active from the rhythm. Each call
  has a line to read aloud. Real steps let the GM tap the player the role pointed at.
- **Day:** night deaths are announced (only *that* someone lost a card, never which card). Day 1 opens with
  a **Mayor election** (before announcing the night's deaths). Then a timed **speaking round**, then a public
  **vote** (most votes AND at least a third of living players; the Mayor's vote can count 1.5×). Dying
  abilities (Hunter, Big Bad Wolf shots) interrupt the day.
- **Scenarios (themes):** Standard; **Blood Moon** (a wolf whose sacrifice "seals" the next night; a Demon
  Hunter who gambles every night); **Gravewatch** (a lone Gargoyle that reads exact roles; a Gravekeeper who
  learns what was voted out). Recommended per table size.
- **Private reveals:** when a role must be shown an exact result, the GM either holds up their own phone
  (full-screen, nothing else visible) or sends it to that player's phone for 5 seconds.
- **Rewind:** any committed step can be walked back from a timeline.

The full rules are in `GAME_RULES.md`; decisions and rationale in `DECISIONS.md`.

## 4. The whole flow, screen by screen (today → `design/current/`)

| Stage | Who | Today | What's wrong today |
|---|---|---|---|
| Home / create / join | both | A01–A04 | Plain; size + scenario picked before the lobby, explained in one line each |
| Setup ("lobby") | GM | A05–A12 | A config screen: room code + QR, size, scenario, then 7 collapsible settings sections. A first-time GM can't tell what matters, what's recommended, or why |
| Waiting | player | D01 | Fine but bare |
| Deal review | GM | D02 | A list of every player's cards, Redeal / Start |
| Pick your active card | player | D03 | The cards are illustrated (moody pencil-sketch art) and fanned; tap the back card to swap |
| Night steps | GM | A14–A21, B01, B04, C01, C04 | Good bones: who holds the role, the line to read, a roster to tap, one button naming the action. But it reads like a form; the roster is a long list; "theatre" steps look like errors |
| Private reveal | GM / player | B02, B03 | Works; very bare |
| Day break / phase change | GM | A22, A42, C03 | The one dramatic, full-screen moment ("The Fall") |
| Dawn gate | player | A23 | "Dawn is breaking…" until the Mayor is elected |
| Mayor election | GM | A24–A26 | Target-first voting on big rows; works but heavy |
| Night results (Day 1) | GM | A27 | Full-screen announcement after the Mayor |
| Owed shot | GM | A28 | Interrupts the day: tap the target or decline |
| Speaking round, day hub | GM | A29–A30 | The hub is a roster + buttons; unclear what's next |
| Day actions | GM | A33, C02 | Priest / wolf sacrifice in a panel with dropdowns |
| Vote | GM | A34–A37 | Accusation step, then a roster to assign votes, live outcome, Apply |
| Menu: Players / Settings / Rewind | GM | A38–A41 | Behind a "More" menu; Rewind's timeline shows a raw label ("shot_declined") |
| In play | player | A13, A31, A32 | Their two cards; lost cards struck; Mayor marker |
| Win / game over | both | D04–D06 | A banner in the day hub, then a plain results list |

## 5. What the redesign must achieve

1. **One thing at a time.** Every GM screen has exactly one job and one obvious next action. The GM
   never hunts through menus or reads a wall of options during play.
2. **Guided for a first-time GM.** The app leads: what's happening, what to say, what to tap — with short
   explanations available (not forced) for roles, rules and scenarios.
3. **A walk-through setup.** "How many players?" → the scenarios that fit, each explained, with a
   recommendation → review the deck (roles explained, adjustable) → the few rules that matter (advanced
   ones tucked away, role-specific ones only for roles in the deck) → invite players (code + QR) → deal →
   start. It should feel like being led, not like a settings page.
4. **More atmosphere.** The current design (DESIGN.md) deliberately held the theme back while features
   were being built. **Now push the atmosphere further:** the night should feel like night, the phase
   change like a moment, the cards like something secret. Still legible at a glance in a dim room — and
   still not Halloween-store cliché (no dripping blood, blackletter, claw marks).
5. **Thumb-first.** The primary action always within the bottom of the screen; big targets; nothing
   important at the top edge.
6. **Calm player screens.** Players see their cards and a few moments. Their phones must not light up or
   animate in ways that draw attention at a dark table.

## 6. Constraints (non-negotiable)

- **Secrecy:** a player's phone only ever shows that player's own cards and their own private reveals.
  The GM's phone shows everything — so any GM screen meant to be **held up to a player** (a reveal) must show
  only that one thing, full-screen.
- **Dim-room legibility:** high contrast, large type for anything read at a glance, `prefers-reduced-motion`
  respected. Dark overall (a bright screen blinds the GM and shouts across the table).
- **The fixed night ritual:** every role in the deal is called every night; a "theatre" call (role dead,
  powerless or not yet active) must look calm and intentional, not like an error — the GM still performs it.
- **Phone web app:** ~360–430px wide portrait first; works one-handed.

## 7. DESIGN.md — starting point, not a cage

`DESIGN.md` ("The Signal Lamp") and `PRODUCT.md` describe the current intent: a dark, cool ground; one warm
ember colour used only for the next action on the GM console and *drenching* the player's card screen; one
humanist sans (Fira Sans); flat surfaces; motion that reports state. Treat these as **guidance with room for
creativity**: keep what serves the dim table and the one-thumb GM (contrast, one clear action, calm), but
you're free to propose a different palette, type, texture or mood — especially to raise the atmosphere.

## 8. What to deliver

**Three distinct design directions.** For each:
- a name and one-paragraph concept (the mood, and how it serves the GM at the table);
- palette, type and key components (buttons, the night step card, the roster/player picker, the
  reveal/phase moment);
- mockups (phone portrait) of these screens:
  1. the **setup walk-through** — the scenario choice step (with explanations + recommendation);
  2. a **GM night step** — e.g. the Seer: who holds it, the line to read, picking a player, the answer;
  3. a **GM night "theatre" step** — a role called but not active;
  4. the **GM day vote** — recording votes and seeing the outcome;
  5. the **phase change** — night falls / day breaks;
  6. the **player's card screen** — their two cards (active + reserve).

The three should differ meaningfully (in mood and in UX approach), so we can pick and combine elements.
