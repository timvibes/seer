# Product

## Register

product

## Platform

web

## Users

The **Game Master** is the primary user and the one every design decision serves. They are running a live game in a room of people: phone in one hand, at the table, glancing down between announcements and looking straight back up. That context is the real constraint — one thumb, dim evening light, a table waiting on them, and no time to read. When the GM's needs and the players' needs conflict, the GM wins.

**Players** are a secondary audience with a deliberately tiny surface. A player's phone shows them their own two cards and nothing else for the entire game — no other roles, no public history, no deductions the app could easily compute. Everything else lives in their memory and in the conversation at the table.

## Product Purpose

Seer game-masters **Double Werewolf**, a custom two-card variant that no existing app or product runs. It does three jobs:

1. It **enforces rules that exist nowhere else** — the two-card mechanic, permanent allegiance, cause-based on-death firing and chaining, the custom win conditions.
2. It **carries the bookkeeping a human GM cannot reliably hold** — night resolution, death chains, vote thresholds, one-time abilities, win conditions.
3. It **records how each game actually played**, so the ruleset itself can be tuned: which side is favoured, and what needs rebalancing.

Success is a GM who never fumbles — who always knows what to do next, never mis-taps, and never loses their place, even under pressure with everyone watching.

## Positioning

The only thing that runs this ruleset — and the only way to find out whether the ruleset is fair.

## Brand Personality

A **confident co-pilot**. Assured and directive: it tells the GM what happens next rather than presenting options to interpret. Quiet, exact, and free of decoration. It speaks in the fewest words that can be read at a glance in a dim room, and it is never the most interesting thing in the room — the table is.

## Anti-references

- **Not a SaaS dashboard.** No card grids, stat tiles, admin chrome, or analytics aesthetic — despite the data underneath.
- **Not a board-game app.** No felt, wood, faux cards, or tabletop skeuomorphism.
- **Not cliché horror.** No blood, blackletter, fog, claw marks, or Halloween-store werewolf imagery.
- **Not a config screen.** No walls of toggles, labels, and dropdowns competing for attention — which is largely what the console is today.

The one positive reference is **Linear**, specifically for its zero chrome, its refusal to decorate, and the way every screen has one obvious next action.

## Design Principles

**Answer "what now?" before it's asked.** The console's job is to make the next action obvious at a glance. If the GM has to read the screen, hunt for a control, or work out what the app meant, it has failed — however good it looks.

**Borrow Linear's discipline, not its density.** The zero chrome, the exactness, the refusal to decorate: those travel. Linear's *form* does not — it is a keyboard-driven desktop tool, and this is one thumb at a table in dim light. Take the restraint, leave the density.

**The table is the game; the app is the crew.** The room is where the fun happens. The app never competes for attention — look down, act, look up. Being forgettable during play is the goal, not a lack of ambition.

**Certainty is the feature.** The GM stakes their authority on what this says. It must never look unsure, never lose state, never surprise. It earns that right by being reversible: any mistake can be walked back.

**Every game is evidence.** The event log exists so the ruleset can be argued about with data. Running the game and learning from it are the same product, not a feature bolted on later.

## Accessibility & Inclusion

**Dim-room legibility is the governing requirement.** These games are played in low evening light by someone glancing, not reading — so contrast and size are functional requirements here, not a compliance exercise. Motion must respect `prefers-reduced-motion`.
