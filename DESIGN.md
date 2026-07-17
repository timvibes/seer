<!-- SEED: re-run /impeccable document once there's code to capture the actual tokens and components. -->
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

### Primary
- **Ember** (`[to be resolved during implementation]` — amber/orange family; a deliberate override of the olive palette seed): the one "act here" colour on the console, and the drenching colour on player card screens.

### Neutral
- **The Dark** (`[to be resolved during implementation]` — genuinely neutral to cool; never brown): the ground for every surface, tuned so ember reads as light against it in a dim room.
- **Ink / Muted** (`[to be resolved during implementation]`): text and secondary text, held far enough up the ramp to stay readable at a glance in low light.

### Named Rules

**The Light Source Rule.** Ember is emitted, never smeared. It marks the one thing that matters; it never tints the room. The moment ember becomes an ambient wash, this stops being an instrument and becomes a candlelit tavern — the board-game look we banned.

**The Two Budgets Rule.** The console is Restrained: ember on ≤10% of the screen, reserved for the single next action. The player card screen is Committed: ember carries the surface. Same colour, opposite budgets, because one is an instrument and the other is a moment.

**The Cold Ground Rule.** The dark is neutral or cool. Never warm, never brown. Warmth lives in the ember alone — a warm ground *plus* a warm accent is the AI-warmth reflex, and it drags this straight into tavern pastiche.

**The Spent Signal Rule.** If ember appears on something the GM shouldn't act on, it is a bug. State that isn't actionable (dead, reserve, abstained) is carried by the neutral ramp, shape, or words — not by borrowing the signal.

## 3. Typography

**Display Font:** none. Display type is prohibited in this interface.
**Body / UI Font:** a single humanist sans `[family to be chosen at implementation]`
**Numerals:** tabular, always.

**Character:** One warm, humanist sans carries headings, buttons, labels and data. Humanist rather than geometric because this is a game among friends, not a work tool — but it is still one voice, tuned and unremarkable. You should never notice the type; you should only ever notice what it says.

### Hierarchy

Fixed rem scale (not fluid/clamped — the GM views at one consistent distance), with a tight ratio of ~1.125–1.2 between steps.

- **Headline** (`[to be resolved]`): the phase and the single next action. The only thing that should win a glance.
- **Title** (`[to be resolved]`): panel and section names; player names in the list.
- **Body** (`[to be resolved]`): the rare full sentence — the day-start announcement, an outcome line. Cap prose at 65–75ch.
- **Label** (`[to be resolved]`): control labels, tags, states. Sentence case.
- **Numeric** (`[to be resolved]`, tabular): seat numbers, timers, tallies, thresholds.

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
