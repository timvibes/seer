<!-- Tokens (colour + type) are resolved and live in src/index.css. Components are NOT yet captured:
     re-run /impeccable document once the D14 redesign lands to document the real component set. -->
---
name: Seer
description: A confident co-pilot for game-mastering Double Werewolf — an instrument in the dark, an ember where it matters.
---

# Design System: Seer

## 1. Overview

**Creative North Star: "The Signal Lamp"**

A signal lamp is not a light that fills a room. It is an instrument that emits one deliberate beam at the moment it means something. That is Seer. The Game Master holds it in one hand at a dim table, glances down, acts, and looks straight back up. The room stays the room; the lamp only speaks when it has something to say.

The system runs on **two budgets, not one**. The **console** is the instrument: a near-monochrome dark ground where ember appears only on the single thing the GM should do next. Colour here is information, and spending it on decoration would blind the one signal that matters. The **player's card screen** is the opposite: it has nothing to signal and exactly one thing to say, so it is drenched in ember — the private, warm, faintly dangerous moment where you learn who you are, alone, in a dark room.

Dark is not a style choice; the room chose it. These games are played in low evening light, and a bright screen blinds the GM, kills their night vision, and shouts across the table. Everything else follows: high contrast, few words, large targets, and ember used the way fire is used in the dark — as a source, never as a wash.

**Key Characteristics:**
- Dark ground, forced by the room — not by fashion
- Two colour budgets: the console spends ember once; the moment spends it entirely
- Ember is emitted, never smeared
- One humanist sans carries everything; no display type in the UI
- Motion reports state; it never performs
- Legible at a glance, one-handed, in the dark

## 2. Colors: The Ember Palette

A cold, neutral dark ground carrying a single warm ember that behaves like a light source rather than a paint.

Resolved in OKLCH so lightness and warmth are tuned independently. These live in code as a
Tailwind `@theme` block in [src/index.css](src/index.css) — that file is the source in code, this
table is the source of intent. Contrast ratios are against Ground.

### Primary
- **Ember** — `oklch(0.74 0.165 62)` · `#f38f17` · 7.96:1 — amber/orange, a deliberate override of
  the olive palette seed. The one "act here" colour on the console, and the drenching colour on
  player card screens. Lightness 0.74 is chosen as the crossover point where ember works *equally*
  as text on the dark and as a fill with Ground-coloured text on it (both 7.96:1) — so one token
  serves the console's next-action button and the player's card screen without a second value.

### Neutral
- **Ground** — `oklch(0.17 0.012 260)` · `#0c1015` — the ground for every surface. Chroma 0.012 on a
  blue hue: cool, but far less blue than Tailwind's stock `slate` (chroma ~0.04), which reads as
  *blue* rather than *neutral-cool* and competes with the ember instead of setting it off. Not pure
  black — black plus ember halates on OLED.
- **Surface** — `oklch(0.22 0.012 260)` · `#171b20` — panels: one value up from Ground, never a
  shadow (see §4).
- **Line** — `oklch(0.32 0.012 260)` · `#2f3339` — hairlines and borders.
- **Muted** — `oklch(0.72 0.014 260)` · `#a0a5ae` · 7.71:1 — secondary text. Deliberately high on the
  ramp; roughly today's `slate-400`, **not** `slate-500` (~0.55 lightness), which fails the
  dim-room glance requirement.
- **Ink** — `oklch(0.97 0.004 260)` · `#f3f5f8` · 17.53:1 — primary text.

**No red, no green.** The palette is ember plus the neutral ramp, and nothing else. Death, alive,
abstained and confirmed are *state*, not signals — per The Spent Signal Rule they are carried by
the neutral ramp, shape, or a word. (Today's console uses `red` and `emerald` for exactly these;
that is a change the redesign has to make, not a rename.)

### Named Rules

**The Light Source Rule.** Ember is emitted, never smeared. It marks the one thing that matters; it never tints the room. The moment ember becomes an ambient wash, this stops being an instrument and becomes a candlelit tavern — the board-game look we banned.

**The Two Budgets Rule.** The console is Restrained: ember on ≤10% of the screen, reserved for the single next action. The player card screen is Committed: ember carries the surface. Same colour, opposite budgets, because one is an instrument and the other is a moment.

**The Cold Ground Rule.** The dark is neutral or cool. Never warm, never brown. Warmth lives in the ember alone — a warm ground *plus* a warm accent is the AI-warmth reflex, and it drags this straight into tavern pastiche.

**The Spent Signal Rule.** If ember appears on something the GM shouldn't act on, it is a bug. State that isn't actionable (dead, reserve, abstained) is carried by the neutral ramp, shape, or words — not by borrowing the signal.

## 3. Typography

**Display Font:** none. Display type is prohibited in this interface.
**Body / UI Font:** **Fira Sans** (400, 500, 600) — `"Fira Sans", ui-sans-serif, system-ui, sans-serif`
**Numerals:** tabular, always.

**Why Fira Sans.** It is humanist, and it was drawn specifically for legibility on small phone
screens at small sizes — which is the whole brief. It carries warmth without asking to be noticed,
and it has true tabular figures. Explicitly **not Inter**: Linear is the one positive reference, but
its font is a neutral grotesque, and taking it would contradict "humanist rather than geometric,
because this is a game among friends, not a work tool." We borrow Linear's discipline, not its
typeface.

**Character:** One warm, humanist sans carries headings, buttons, labels and data. Humanist rather than geometric because this is a game among friends, not a work tool — but it is still one voice, tuned and unremarkable. You should never notice the type; you should only ever notice what it says.

### Hierarchy

Fixed rem scale (not fluid/clamped — the GM views at one consistent distance), with a tight ratio of ~1.125–1.2 between steps.

- **Headline** (`1.375rem` / 22px, 600, lh 1.2): the phase and the single next action. The only thing that should win a glance.
- **Title** (`1.125rem` / 18px, 500, lh 1.3): panel and section names; player names in the list.
- **Body** (`1rem` / 16px, 400, lh 1.5): the rare full sentence — the day-start announcement, an outcome line. Cap prose at 65–75ch.
- **Label** (`0.875rem` / 14px, 500, lh 1.2): control labels, tags, states. Sentence case.
- **Numeric** (`1rem` / 16px, tabular, lh 1.2): seat numbers, timers, tallies, thresholds.

Steps are 14 → 16 → 18 → 22. The first three hold the ~1.125 ratio; **Headline breaks it at 1.22 on
purpose** — it is the glance target and has to win, while the rest stay a tight, even block. Tabular
is a property, not a size: apply `tabular-nums` to any changing number at *any* step, not only to
the Numeric one.

### Named Rules

**The One Family Rule.** One sans carries everything. No pairing, no display face, no second family for flavour. If a screen needs hierarchy, it earns it with weight, size and space — never with a new typeface.

**The Tabular Rule.** Every number that changes in place — timers counting down, vote tallies climbing, seat numbers in a list — is tabular. Digits that jitter while you're reading them are a defect, not a detail.

**The Glance Rule.** If a screen requires reading rather than glancing, it has failed. Cut words until it can be understood in the time it takes to look down and back up.

## 4. Elevation

Flat by default. Depth comes from tonal layering — a panel is a slightly different value of the dark, not a card floating on a shadow. Shadows, when they appear at all, are a response to state (a thing lifting under your thumb), never ambient decoration. In a dim room a soft shadow reads as mud; value separation reads as structure.

### Named Rules

**The Flat-By-Default Rule.** Surfaces are flat at rest. If you are reaching for a shadow to separate two things, the values are wrong — fix the values.

## 5. Do's and Don'ts

### Do:
- **Do** keep the ground neutral-to-cool and let ember be the only warmth on screen.
- **Do** reserve ember on the console for the single next action; if two things are ember, one of them is wrong.
- **Do** drench the player's card screen — it has nothing to signal, so colour there costs nothing and buys the whole moment.
- **Do** size every target for one thumb, in the dark, while someone is talking to you.
- **Do** make every changing number tabular.
- **Do** carry non-actionable state (dead, reserve, abstained, used) with the neutral ramp, shape, or a word.
- **Do** give every animation a `prefers-reduced-motion` alternative — a crossfade or an instant change.
- **Do** keep motion in the 150–250 ms range, reporting state and nothing else.

### Don't:
- **Don't** build **a SaaS dashboard**: no card grids, stat tiles, admin chrome, or analytics aesthetic — despite the data underneath.
- **Don't** build **a board-game app**: no felt, wood, faux cards, or tabletop skeuomorphism.
- **Don't** do **cliché horror**: no blood, blackletter, fog, claw marks, or Halloween-store werewolf imagery.
- **Don't** build **a config screen**: no walls of toggles, labels, and dropdowns competing for attention — which is largely what the console is today.
- **Don't** drift into **candlelit tavern**. This is the specific failure mode of a warm accent in this category: warm ground + warm accent + a table = pastiche. Ember is a light source, not an atmosphere.
- **Don't** drift into **phosphor-green terminal**. It is the obvious second reflex once horror, board-game and SaaS are ruled out, and it is just as generic as the things it replaces.
- **Don't** use a display typeface, decorative motion, or colour on anything the GM shouldn't touch.
