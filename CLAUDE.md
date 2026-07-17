# Seer — Working Agreement

Seer is a web app that game-masters **Werewolf** (social deduction). One host runs a game
room; players join from their own phones via a room code/QR; the app surfaces
**role-specific secret information** privately to each player. Tim is a non-developer
building this with Claude Code.

---

## Session Start — Always Do This First

Before writing any code or making design decisions, read these two files:
- **[DECISIONS.md](DECISIONS.md)** — all past design decisions with rationale and status.
  Check this before making any architectural choice so you don't contradict or relitigate
  something already decided.
- **[BACKLOG.md](BACKLOG.md)** — future improvements not yet in scope. Check this at the
  start of each new phase to see if any items should be promoted into the plan.

**Before any UI/design work, also read:**
- **[PRODUCT.md](PRODUCT.md)** — who Seer is for and why (the GM, one-handed at a dim table;
  "I never fumble"), the positioning, personality, anti-references, and design principles.
- **[DESIGN.md](DESIGN.md)** — the visual system: the "Signal Lamp" north star, the two colour
  budgets (console = instrument, player screen = moment), and the named rules. Currently a
  **seed** — colours/fonts resolve at implementation.

See DECISIONS D13 for the rationale behind both.

Then briefly say where we left off and what this session will tackle, before touching code.

---

## The One Hard Constraint — Server-Authoritative Secrecy

This is a hidden-role game; its secrets are the product. This rule is non-negotiable and
overrides convenience:

> **The server is the single source of truth. Each player's device only ever *receives* the
> information that specific player is allowed to see.** A werewolf's identity or the Seer's
> vision must **never be sent** to a phone that shouldn't have it — not hidden on screen,
> not sent at all.

Concretely: sensitive logic (role assignment, night resolution, vote tallying, deaths) runs
**server-side** (Supabase Edge/DB functions). Phones send *intents* ("vote for Anna"), never
decide outcomes. Secret data lives in rows locked by Row-Level Security so only the owning
player receives them. If any change risks sending a secret to the wrong device, stop and
flag it before proceeding.

---

## How We Work Together (Tim's preferences)

- **Explain before writing.** Walk through the plan and reasoning first; write code after.
- **Go step by step.** One coherent piece at a time; don't rush ahead multiple phases.
- **Assume a non-developer reader.** Define jargon; explain *why*, not just *what*.
- **Log as we go.** When a design choice is made, add it to DECISIONS.md. When an idea is
  deferred, add it to BACKLOG.md. Keep both current so future sessions stay oriented.
- **Verification is split:** Claude sets up automated checks where sensible and says exactly
  what to test and what success looks like; **browser-based testing is Tim's responsibility.**

---

## Coding Guidelines

Behavioral rules for every coding task, adapted from the
[Karpathy guidelines](https://github.com/multica-ai/andrej-karpathy-skills). These bias
toward caution over speed — for trivial edits, use judgment.

### 1. Think Before Coding — surface assumptions, don't hide confusion
- State assumptions explicitly before writing code, even one-liners ("I'm assuming the
  lobby list should refresh live as players join — confirm?").
- If a request has multiple reasonable interpretations, name them and present the choice.
  Don't pick silently.
- If something is genuinely unclear after a quick read of the relevant files, ask a
  specific question. Generic "what do you want?" questions are not acceptable — do a minute
  of reading/grep first.

### 2. Simplicity First — minimum code that solves the problem
- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or configurability that wasn't requested.
- No error handling for scenarios that can't happen (e.g. validating internal function
  inputs we control).
- If the implementation feels like a lot, ask: "would a senior engineer call this
  overcomplicated?" If yes, simplify before shipping.

### 3. Surgical Changes — touch only what the request requires
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style in the file, even if you'd write it differently.
- Remove only the imports/variables that *your* changes orphaned. Leave pre-existing dead
  code alone unless asked.
- Every changed line should trace directly back to the request.

### 4. Goal-Driven Execution — define success criteria, then loop until verified
Before non-trivial work, translate the request into a verifiable goal:
- "Add validation" → "invalid inputs return a clear error; valid inputs unchanged"
- "Fix the bug" → "the failing case reproduces, then no longer reproduces after the change"
- "Refactor X" → "behavior is identical before and after; verified by running [check]"

For multi-step work, state a brief plan with a verification step per item:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
```

Weak goals ("make it work") cause clarification round-trips that cost more than the
planning would have. Per project preference, browser-based verification is Tim's
responsibility — say what should be tested and what success looks like, then hand off.

---

## Stack (see DECISIONS.md for rationale)

React + Vite + TypeScript + Tailwind · PWA · hosted on Vercel · **Supabase** backend
(Postgres + Realtime + anonymous auth + Row-Level Security). Roles/rules stored as **data,
not hard-coded**, because Tim has custom Werewolf rules.
