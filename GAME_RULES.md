# Double Werewolf — Game Rules (DRAFT v0.4)

> **Status: DRAFT for Tim to edit.** v0.4 renames the daytime self-elimination action to
> **wolf sacrifice** throughout (incl. the `day_sacrifice` cause). v0.3 introduced that action and
> reworked on-death abilities into a **death-cause firing model** (`fires_on`). v0.2 folded in the
> card mechanic,
> allegiance, death, and the role roster. Remaining unresolved items are collected under
> **Open questions** at the bottom. Places still needing a decision are marked **[TBD]**.

---

## What the game is

Double Werewolf is a social-deduction party game for a group (roughly 6–20 players) run by
one **Game Master (GM)** — that's what the Seer app does. Players are secretly split into a
hidden **Werewolf** team and a **Village** team. The game alternates between:

- **Night** — players "sleep" (close the app / look away). One at a time, roles with night
  powers act secretly. The Werewolves choose a victim.
- **Day** — everyone "wakes," learns the night's outcome, then debates, accuses, and holds a
  public **vote** to eliminate one suspect.

This repeats until one team meets its win condition.

---

## The core twist: two cards per player (active + reserve)

At setup, the GM deals **two role cards to every player**, kept secret from everyone else.
Each player then **secretly chooses which card is on top (active) and which is on the bottom
(reserve).** This one choice decides two things at once:

- **Which ability they have** — only the **top (active) card's** ability can be used. There
  are **no double abilities**; the reserve card does nothing while it's on the bottom.
- **Which card dies first** — only the **top card** can be killed. Whenever a player is hit
  (voted out, killed by wolves, or otherwise), the **top card dies and is removed**, and the
  **reserve card flips up to become the new active card.** Its ability now becomes usable.
- **A second hit** — once a player's second (final) card is killed, they are fully
  eliminated and out of the game.

So it takes **two hits to knock a player out**, and players stay involved longer.

- **At most one card per player per night.** Every night attack hits the player's active card,
  and a card can only die once — so however many night attacks land on the same player, they
  lose **one** card. **The first hit in night order kills it and sets the cause**; later hits on
  that player do nothing (and a Witch kill potion spent on them is still used up). *Example:* the
  wolves attack a player and the Witch also poisons them → one card lost, cause = the wolf attack
  (the wolves act before the Witch). Day deaths are unaffected (a day can still chain shots).
- **When a flipped-up card can act.** A reserve card that flips up **during the night** (at the
  night's resolution) can use its night ability from the **next** night. One that flips up
  **during the day** (vote, shot, sacrifice) can use it **that same night**.

### Allegiance — "once a werewolf, always a werewolf"
A player is considered a **Werewolf** if they **ever** hold a Werewolf-team card — whether
it's on top or in reserve. You don't have to have it active to be on the wolf team.

**This allegiance is permanent.** Even if your Werewolf card is later killed and only a
Village card remains, you **stay on the Werewolf team for the rest of the game**. There is no
switching sides.

Note — allegiance and what the Seer sees are **separate things**. The Seer reads your
**active card**, not your true team. So a Werewolf whose wolf card has been killed (leaving a
Village card active) will now read as **good** to the Seer, even though they remain a Werewolf
and still win with the wolves.

---

## The roles

Roles are stored as data so the roster can grow. Reminder for every role below: **an
ability only works while that role is the player's active (top) card.**

### Village team

- **Villager** — no power. Wins by deduction, discussion, and voting out Werewolves.
  - **[Later feature] Double Villager recognition (GM-toggled balance option):** if enabled at
    setup, at the **start of the first night only** the GM wakes **all Double Villagers** (players
    holding two Villager cards); they open their eyes, see one another, and close them again, so
    they know they can trust each other. It happens **once**, on night 1, and is never repeated.
    The GM performs the call **whenever the option is on — even if only one Double Villager exists**
    — so the sleeping table can never infer how many there are (a fixed-ritual point, like the
    wolves' night-1 meet; see DECISIONS D16c). *(Planned — see BACKLOG. The deal already guarantees
    ≥1 Double Villager, so the reveal always has someone to wake.)*

- **Seer** — each night, secretly inspects one player and is privately told whether that
  player is **good or evil**. Key rules:
  - The Seer only reads the player's **active (top) card**, not the reserve card.
  - The result reflects the active card **as it stood going into that night**. If a player's
    top card is killed *during* the same night, that change only takes effect in the following
    day phase — so it does **not** affect this night's reading. *(Example: a player enters the
    night as Villager (top) / Werewolf (reserve); the wolves kill his top card that night. He
    is now effectively a Werewolf, but because he entered the night as a Villager, the Seer's
    inspection that night still shows **good**. It would only read evil from the next night on.)*
  - **Special exception — Double Wolf reads as good:** a player holding **two Werewolf cards**
    is still fully a Werewolf, but the Seer's inspection shows them as **good**. (A deliberate
    trap: the "most evil" players look innocent.)

- **Guardian Angel** *(renamed from Doctor/Protector)* — each night, secretly protects one
  player; if the Werewolves target that player this night, the kill is prevented (no card is
  lost).
  - **May** protect themselves.
  - **May not** protect the same player on two consecutive nights — the target must rotate.
  - **Only blocks the standard Werewolf pack kill** (`cause` = `wolf_pack_night`), and **only at
    night**. It does **not** stop the Witch's kill potion, the Priest, a dying shot, a Charming
    linked death, or any daytime elimination.
  - **Interaction with the Witch:** if the pack's victim was protected by the Guardian Angel,
    the attack is already nullified, so to avoid the Witch wasting her save potion the GM does
    **not** tell the Witch anyone was attacked that night. *(This "don't reveal a protected
    victim" behaviour is an optional rule — see BACKLOG.)*

### Werewolf team

All Werewolf variants are Evil, count as **wolf cards** for the Village win condition, and are
**not** special roles. Each still acts as part of the pack in the nightly kill. Their extra
abilities (like all abilities) only work while the wolf card is the player's **active** card.

- **Werewolf** — each night, the Werewolves collectively agree on one victim to attack (the
  victim loses their active card). Simple majority of the wolves is sufficient.

- **Big Bad Wolf** — a Werewolf combined with a Hunter. When it dies (on a firing cause), it
  **shoots one player**, who loses their active card (same effect as the Hunter's dying shot).
  **The shot always resolves during the day:** if the Big Bad Wolf was killed **during the day**
  it fires **immediately**; if killed **at night** it fires **at day-start, the moment the
  night's deaths are announced** (before discussion). **Whether the shot fires at all depends on
  the cause of death** (see *Ability timing schema → death causes*):
  - **Fires** on a normal **day vote-out**, a **Witch kill potion**, a **Priest** kill, or when
    it is itself killed by **another dying shot / linked death** (a Hunter shot, another Big Bad
    Wolf shot, or a Charming linked death — deaths **chain**; see *Death chaining* in the schema).
  - **Does not fire** on a **day sacrifice** (see *Wolf sacrifice* — the day just ends, nothing
    triggers), nor on a **wolf-on-wolf night kill** (when the pack kills one of its own wolves,
    the shot stays silent).

  *(Note: unlike the plain Hunter — which fires on essentially any death — the Big Bad Wolf's
  wolf side means the pack killing it, or its own sacrifice, do not set off the shot.)*

- **Charming Wolf** — each night, in addition to the pack kill, this wolf secretly **charms one
  player.** It may **keep the same** charmed player or **switch** to a new one each night; the
  charm action happens **during the Werewolf step** of the night. **When the Charming Wolf dies,
  the player it charmed on the most recent night may die with it** (that player loses their
  active card). When the linked death does fire, it **cannot be prevented** by the Guardian
  Angel or Witch. **Whether it fires depends on the cause of the Charming Wolf's death** (see
  *Ability timing schema → death causes*):
  - **Fires** on a normal **day vote-out**, a **Priest** kill, or when the Charming Wolf is
    itself killed by **another dying shot / linked death** (deaths **chain**).
  - **Does not fire** on a **day sacrifice**, a **wolf-on-wolf night kill**, or a **Witch kill
    potion**.

  *(In short: the linked death fires only when the Village removes the Charming Wolf by its own
  daytime action — a vote-out or the Priest — not when the wolves or the Witch kill it, and
  never on a sacrifice.)*
  - **[TBD]** Whether the charmed player is told they're charmed (assumed **no**).

**Wolf sacrifice (a daytime action).** A wolf may **sacrifice itself** — but this is a specific
daytime action, **not** a self-vote. At any point during the day, a wolf (while its **Werewolf card is
the active/top card**) may **declare that it kills itself**. This **immediately ends the day**
— there is **no vote** — and **no on-death ability fires** (not the Big Bad Wolf's shot, not
the Charming Wolf's linked death). The wolf loses its active card (the reserve flips up, or it
is fully eliminated if that was its final card), and play goes straight to night. It's a
strategic "burn the day" tool — e.g. to cut off a vote that was about to remove an ally. In the
data model this death carries **`cause` = `day_sacrifice`**.

*There is no separate "night sacrifice."* A wolf removed at night comes from the **pack choosing
to kill one of its own** — **`cause` = `wolf_pack_night`** — which is not a sacrifice, and (like a
day sacrifice) sets off **neither** the Big Bad Wolf's shot **nor** the Charming Wolf's linked
death. Deaths caused by other roles (Witch kill potion, Priest) are their own causes again and
can differ — see the full death-cause firing rules in the *Ability timing schema*.

### Additional roles (in for v1)

- **Hunter** — when the Hunter's active card is killed, they take one other player down with
  them (that target loses their active card too). **The shot always resolves during the day:**
  **immediately** if the Hunter was killed during the day, or **at day-start (the moment the
  night's deaths are announced)** if killed at night. The Hunter's shot **fires on essentially
  any death that reaches it** — voted out or killed by a daytime shot (Charming linked death,
  Big Bad Wolf shot), killed by the wolves at night, or poisoned by the Witch. It does not have
  to be the player's final elimination.

- **Witch** — has a **one-time save potion** and a **one-time kill potion**.
  - **One potion per night:** the Witch may use **at most one** potion on any given night — a
    save **or** a kill, **never both in the same night**.
  - **Save:** while the save potion is still available, the GM tells the Witch **who was
    attacked** that night, so she can choose to save them. Once the save potion has been used,
    the Witch is **no longer told** who was attacked on later nights. **She is also not told**
    when the pack's victim was already **protected by the Guardian Angel** (the attack is
    nullified, so there's nothing to save) — this avoids wasting the potion. *(Optional rule —
    see BACKLOG.)*
  - **Kill:** may use the kill potion once to eliminate a player's active card.

- **Priest** — a **one-time** ability, usable during the **day** at any point **except the
  final voting phase**. The Priest points at a player:
  - If that player's **active card is a Werewolf**, that Werewolf card dies.
  - If that player's **active card is not a Werewolf**, the **Priest** dies instead.
  - (High-risk inquisition — right target removes a wolf, wrong target costs you.)

- **Village Recluse** — **once** in the game, if the Village Recluse is voted out during the day,
  the card is **not** killed — they stay in the game, but their identity is **revealed to
  everyone** (now the group knows this player is the Village Recluse). This protection only
  works the **first** time they are voted out; after that they are treated normally. The
  protection applies **only to a daytime vote** — it does **not** save them from a night kill.

### Theme roles — Blood Moon (7–10 players)

Some roles only appear in a **theme** (see *Game setup → Scenarios*). The **Blood Moon** theme
takes the Standard deck for the table size and swaps **one plain Werewolf → Blood Moon Apostle**
and **Priest → Demon Hunter**. *(Adapted from 狼人杀; full source spec: "Double Werewolf: new
roles spec v0.1". The Demon Hunter replaces the Priest **only** in this theme.)*

- **Blood Moon Apostle** *(Wolf; not a special role; reads evil)* — a pack wolf with two extras:
  - **The seal.** If this card dies by **wolf sacrifice** (`day_sacrifice`), the **following
    night every Village night action is sealed**: Guardian Angel, Seer, Witch (no save, no kill,
    and she isn't told who was attacked), Demon Hunter. The GM still calls every role (fixed
    ritual) and shows each sealed role a **blocked signal** (crossed arms). On-death shots are
    **not** sealed. The GM **announces the seal** to the table: *"The blood moon rises."*
    **No seal** if the Apostle was the last wolf card (it simply dies → normal win check).
  - **The last-wolf curse.** If this card is the **last living wolf card** in the game (active
    or reserve) and is **voted out** (`day_vote`), it **does not die yet**: the GM announces that
    nothing happens (as with the Village Recluse) and the game goes to night. That night the pack
    — this player — **makes one more kill**; then the card **dies at dawn** (cause `day_vote`).
    The win check waits for dawn, and **if the wolves' kill met a wolf win condition, the wolves
    win** (their kill landed before the wolf card died). No seal (it was a vote). A last wolf that
    **sacrifices** gets no curse — it just dies and the Village wins.
  - Otherwise a normal pack wolf (Priest/Witch/vote kill it as usual; no seal, no curse).
- **Demon Hunter** *(Village; **special role**; reads good)* — from **night 2**, each night may
  **hunt** one living player other than themselves (or pass). If the target's **active card at
  the start of the night** is a wolf card, that card dies (`demon_hunt`). If not, the **Demon
  Hunter's own card dies** (`demon_hunt_backfire`). **Passive:** while active, **immune to the
  Witch's kill potion** (the potion is spent; nothing happens). Acts **after the Witch** (so she
  can't save a hunted card). Learns the result only from the morning announcement.
  - *Two-card trap:* a wolf with a Villager card active reads as "not a wolf" → the hunt
    backfires. A double-wolf target loses its active wolf card; the reserve wolf flips up.
  - The Guardian Angel doesn't block a hunt (it only blocks the pack). A hunted Big Bad Wolf
    shoots; a hunted Charming Wolf's link does not fire (not a daytime removal).
  - Called on night 1 too (theatre — no action).

### Theme roles — Gravewatch (6–10 players)

The **Gravewatch** theme takes the Standard deck for the table size and swaps **one plain Werewolf
→ Gargoyle** and **one Villager → Gravekeeper**. *(From the "new roles spec v0.1".)*

- **Gargoyle** *(Wolf; not a special role; reads evil)* — a **lone wolf**. Each night it wakes
  **alone** and checks one living player other than itself, learning the **exact role of their
  active card** (as it stood at the start of the night). It does **not** wake with the pack, the
  pack doesn't know who it is, and it doesn't know the pack. It **joins the pack's kill** (still
  checking too) once the rest of the pack is gone — when exactly is a **GM setting**:
  - *once no other player has an active wolf card* **(default)**, or
  - *once every other wolf card is dead*, reserve cards included (the spec's version — note that a
    reserve wolf can't kill either, so this can leave nights with no kill at all).

  **Dealing:** never on the same player as another wolf card. Checks from the night it's active
  (a card flipped up at night checks from the next night). The Priest and Seer treat it as a wolf.
- **Gravekeeper** *(Village; **special role**; reads good)* — each night (from night 2; called on
  night 1 as theatre) learns the **team of the card that died in the previous day's vote**: any
  wolf card (the Gargoyle included) → **"Wolf"**; any village card → **"Villager"**. It reads the
  card that died, never the bottom card — *Villager on top, Wolf underneath, the Villager card is
  voted out → "Villager"*. If no card died in the vote (no vote, a tie, the Village Recluse's
  survival, the day ended by a sacrifice) → **"No card died"**. Only `day_vote` deaths count — not
  sacrifices, shots or links. The answer reads **"Werewolf"** / **"Villager"** / **"No card died"**;
  at the table the GM signals it however the group usually signals (no fixed gestures).

**Showing a role privately.** An exact role (the Gargoyle's check) is hard to signal by hand, so
the GM can, **each time**, either **show it on the GM's own phone** (full-screen, only that role —
nothing else of the console visible — tap to hide) or **send it to the player's phone** (shown for
5 seconds, then hidden; the server works out the answer and sends it to that player's phone only).
The Gravekeeper's answer is signalled by hand at the table and can also be sent to the phone.
*Sending to a phone suits online play: at a real table a phone lighting up at night can give away
who is acting, so in person the GM's screen or a hand signal is safer.*

### Overlay abilities (not cards)

Distinct from the two role cards, some abilities sit **on top of** a player and can't be
killed on their own — they're modifiers attached to the player, not one of their cards.

- **Mayor** — an extra ability granted to **one player, determined by a vote** (see *Mayor
  election* below). It is layered onto whatever two cards that player already holds; it is
  **not** a separate killable card. The Mayor has **two abilities**:

  1. **Controls speaking rights during the day phase** — the Mayor decides who may speak / has
     the floor during the day discussion. *(See the "Speaking rights" subsection below.)*
  2. **End-of-day accusation with a weighted vote** — **once per day, at the very end of the
     day phase**, the Mayor **may** accuse one player of being a werewolf (this is **optional**
     — the Mayor need not accuse anyone). The accused gets ~**30 seconds to defend**
     themselves, after which **the Mayor decides whether the accusation stands.** If it stands,
     **the Mayor's vote is on the accused, automatically, and counts as 1.5 votes**: the Mayor
     cannot vote for anyone else or abstain that day (Tim, 2026-11-28). This is the game's
     **tie-breaker**: a fractional vote can break an otherwise even tie.

### Mayor election (start of the first day)

The Mayor is chosen at the **end of the first night**. The game **starts with a night phase**;
as always the night's death is **not announced** — instead the first day opens **immediately
with the Mayor election** (before any normal discussion):

1. Any player may **put themselves on the ballot** (raise hand / opt in as a candidate).
2. Each candidate gets **30 seconds** of speaking time.
3. The **non-candidate players vote** (abstaining allowed). **The candidate with the most votes
   wins** — a simple **plurality**, *not* a majority: no threshold has to be cleared. Because
   few votes may be cast, a Mayor can be elected on very little — e.g. in a 9-player game with
   **7 candidates**, only the **2 non-candidates** vote, so a **single vote** can win it.
4. If **two or more candidates tie for the most votes**, the tied candidates each get **another
   30 seconds** of speaking, then a **second vote** is held.
5. If it's **still tied**, the game simply has **no Mayor** for the whole game.

**Recusal:** at **any moment during the election phase**, a candidate may **recuse** themselves.
Once recused they are **out of the election entirely** — they **cannot be voted for** (removed
from the ballot) and **cannot cast any votes** (recusing does *not* turn them into a voter). A
recused player is therefore neither a candidate nor part of the voting pool.

**Confirmed:** only **non-candidates** vote — players running for Mayor do **not** cast
ballots (and **recused** players don't vote either). *(Assumed for round 2: all candidates tied
for the most votes advance to the 30-second re-speak; confirm later.)*

### Speaking rights (day phase)

The day discussion can run in different **modes**, chosen as a game setting at setup. "Speaking
rights" = who is allowed to talk, and in what order, during the day.

- **Free speech** — open, unstructured discussion with no turn order. In this mode the Mayor
  has **no** special power over speaking.
- **Managed round-robin** *(the usual / default mode — used nearly all the time)* — the Mayor
  controls the floor; the **app does not model seating** — it's a **GM-driven, timer-assisted**
  round:
  1. The Mayor decides who speaks (verbally names a **starting player** and the order); the
     **GM taps "Start speaking round"** on the console.
  2. A **per-player countdown** runs for the current speaker — its length is a **game-creation
     setting** (default ~60s). It's an **indicator, not a hard cutoff**: it just shows the GM
     when time is up. The **GM taps "Next player"** to advance, which **resets the per-player
     timer** for the next speaker. An **overall round timer** also counts down for the whole
     round.
  3. A **short, brief free-discussion** round follows.
  4. The Mayor then chooses whether to **make an accusation** (see Mayor above), and the day
     moves to **voting**.

  *(No fixed seating order is stored; the Mayor directs the order live and the GM operates the
  buttons — consistent with the GM being the sole input authority, DECISIONS D9.)*

---

## Turn structure (one full round)

*(This describes the **game's** flow, independent of app version. In **v1** the GM runs the
whole night by hand at the table — see DECISIONS D10; app-managed prompting/resolution is the
later D9 target.)*

**Night**
1. Night falls; everyone stops looking.
2. Each active night-role acts, **in this fixed order**:
   **① Guardian Angel** protects → **② Werewolves** pick a victim → **③ Seer** inspects →
   **④ Witch** (if applicable, and told the victim only while her save potion remains) →
   **⑤ Demon Hunter** hunts (Blood Moon theme only).
   *(Gravewatch adds the **Gargoyle** check after the Werewolves and before the Seer, and the
   **Gravekeeper** after the Seer and before the Witch.)*
   *(The **pack** at the Werewolves step = only players whose **active/top card is a Werewolf**;
   a wolf card sitting in reserve does not join the pack until it flips up. The wolves **meet for
   the first time on night 1** — not at deal — and see each other's **active** identities only.)*
   *(**Night-1 opener — Double Villager meet [option]:** if the *Double Villagers know each other*
   setting is on, the first night opens **before the Guardian Angel** with a one-time meet — the GM
   wakes all Double Villagers to see one another, then they close their eyes. **Night 1 only**,
   never repeated; performed whenever the option is on, regardless of how many Double Villagers
   there are. See the Villager role note.)*
3. The night resolves: apply protection/saves, determine who was hit, remove the active card of
   each hit player (flipping up their reserve card), or fully eliminate them if it was their
   final card.

**Day**
4. At day-start the **GM announces the night's deaths** — **which players were hit** (each lost
   their active card: still in the game if a reserve card remains, fully out if it was their
   last card). But the **identity of each eliminated card is kept secret** — the group learns
   *that* a card was eliminated, **not** whether it was a Villager, a Werewolf, or any specific
   role. In the app, the hit player's active card is simply **removed** (reserve flips up); that
   player privately sees their **new** active card, while everyone else only knows the player
   lost a card. *(Dying shots owed from the night — a Hunter or Big Bad Wolf killed in the night
   on a firing cause — resolve **now**, immediately after the announcement and before discussion:
   the shooter picks a target (the GM enters it) and any chain plays out in sequence.)*
5. **Day discussion** runs in the game's chosen mode (see *Speaking rights*): either **free
   speech**, or the usual **Mayor-managed round-robin** (Mayor names a starting player → 60s
   each around the full circle → brief free discussion). The Priest may use its ability at any
   point during the day **except** the final voting phase. At the end, the Mayor may (optional)
   **make an accusation** before the vote. *(At any point in the day, a wolf whose Werewolf card
   is active may instead **declare a sacrifice**, which ends the day immediately with no vote and
   no on-death abilities — see* Wolf sacrifice*.)*
6. **Everyone votes simultaneously** (abstaining is allowed). A player is voted out only if
   **both** hold:
   - **(a)** they have the **most votes** of any player, **and**
   - **(b)** that vote total is **at least the one-third threshold** = **⌈living players ÷ 3⌉**
     (one-third of the living players, **rounded up**). E.g. **9 players → 3**; **8 players →
     also 3** (⌈8÷3⌉ = 3).

   Because abstaining is allowed, a minority of active voters can still eliminate someone —
   e.g. with **9 alive**, if 6 abstain and 3 all vote the same player, that's 3 ≥ 3, so that
   player is voted out. If no player clears both bars, **no one is eliminated** this day.

   **The Mayor's 1.5 vote counts here** (when an accusation stands, cast against the accused):
   it counts toward both "most votes" and the threshold. So 2 ordinary votes + the Mayor's 1.5
   = **3.5**, which clears a threshold of 3; whereas 2 or 2.5 would not. The voted-out player
   is hit — active card dies (reserve flips up), or full elimination if it was their final
   card. Village Recluse / Hunter effects resolve here.

   Only the **single** player with the most votes can be eliminated. So if **two or more
   players tie** for the most votes, there is no unique top vote-getter and **no one is
   eliminated** that day — **unless the Mayor's 1.5-weighted vote** (see Mayor) breaks the tie
   by giving one player the strict lead.
7. Check win conditions. If neither team has won, return to Night.

---

## Win conditions

Winning is about **which cards/roles have been eliminated**, not about reducing the group to
a headcount majority. (Allegiance still stays fixed all game — "once a werewolf, always a
werewolf" — but that governs *which team you play for*, not how the game is won.)

**Counting unit:** every win condition is counted by **cards eliminated**, not players. (The
one natural exception is Double Villagers, where the player *is* two Villager cards, so
"eliminating a Double Villager" means both of their Villager cards are gone — i.e. the player
is fully out.)

**"Special roles" defined:** a special role is any **powered Village-team card** — Seer,
Guardian Angel, Hunter, Witch, Priest, Village Recluse. Plain **Villager** cards and **Werewolf**
cards are *not* special roles.

### Village team wins
The Village wins if **either** condition is met:

1. **All Werewolf cards eliminated** — **every Werewolf card in the game has been eliminated.**
   This is about the **cards**, not the players: a Werewolf card sitting in reserve (under a
   Village card) only dies once it becomes the active card, so the Village may have to fully
   eliminate a player to remove their wolf card.
2. **Three quiet nights** — **three consecutive nights** pass in which **no card is eliminated at
   night** (the wolves' pack kill was prevented or not made, and no Witch kill potion landed).
   Any night that produces **at least one** night-elimination **resets the count to zero**.
   *(Rationale: if the wolves land no night kills for three straight nights, the Village has
   effectively contained them.)*

### Werewolf team wins
The wolves win the moment **either** objective is met (both are active at once):

1. **Eliminate all the Double Villagers** — every player dealt **two Villager cards** has had
   **both** of those cards eliminated (fully out). *(Every game is dealt with **at least one**
   Double Villager — see setup — so this condition always exists.)*
2. **Eliminate special-role cards down to one** — when only **one** special-role card remains
   in the game, the wolves win. Threshold = **(total special-role cards) − 1** eliminated.
   Since Werewolf cards are **not** special roles, the Village killing a wolf never counts
   toward this — killing a wolf is always purely good for the Village.

---

## Game setup (GM creates a game)

Rough flow for how a Game Master starts a game. The exact wizard — what's fixed vs. what the
GM can choose — will depend on how much we build into each app version (v1 vs. later). The
guiding axis is **how much of the game the web app manages vs. how much the GM runs on-site by
hand**; that split shifts by version, so treat the specifics as **[TBD by app version]**. The
shape is:

1. GM **creates a game** (gets a room code for players to join).
2. GM **sets the parameters**, stepping through them one at a time:
   - **Number of players**
   - **Number of Werewolves**
   - **Which special roles are in** (Seer, Guardian Angel, Hunter, Witch, Priest, Village
     Recluse, and future roles)
   - **The remainder is filled with Villager cards** automatically.
3. GM steps through any **remaining settings**:
   - **Day-discussion mode** — free speech vs. Mayor-managed round-robin (see *Speaking rights*).
   - **Timer durations** — the **per-player speaking time** (default ~60s) and the **overall
     round time** for the managed round-robin (plus the other 30s timers: Mayor-candidate
     speeches, accusation defence). These are indicators to help the GM, **not** hard cutoffs.
   - **Allowed [Wolf + X] card pairings** — which two-card combos pairing a Werewolf with
     another role are permitted this game (see *Forbidden pairings* below).
   - **Double Villagers know each other** (balance option) — when on, the first night opens with a
     one-time Double Villager meet (see *Turn structure*). **Off by default.**
   - Other per-role options. Some settings are **hardcoded defaults**, others **selectable**;
     which is which is a version-scope decision we'll make together.
4. **App deals** two cards to each player server-side — random within all constraints (right
   counts of Werewolves/specials, **≥1 Double Villager**, and no **forbidden pairing**). The GM
   may hit **Re-deal** to reshuffle before the game starts.
5. **Each player picks active vs. reserve** on their own phone. The GM sees only a **readiness
   counter** ("12 / 15 chosen"), never the choices.
6. **GM starts the game** → the first **night** begins (the wolves meet for the first time then
   — see *Turn structure*).

**Fixed dealing constraint:** every game must be dealt with **at least one Double Villager**
(a player holding two Villager cards), so the wolves' "eliminate all Double Villagers" win
condition always exists.

**Forbidden pairings (configurable):** some roles should not share a player with a Werewolf card
(holding a wolf card = being on the wolf team, so pairing role X with a Werewolf makes X a wolf).
Setup exposes a **per-game toggle** for which **[Wolf + X]** combos are allowed. **[Guardian
Angel + Werewolf] and [Seer + Werewolf] are forbidden by default** (the Village's key protection
and information roles should never secretly be on the wolf team); the GM may enable them, or
forbid other pairings, per game. The dealer never produces a forbidden pairing. *(These are balancing choices — see
BACKLOG → GM pre-game rule tweaks.)*

**Scenarios (themes).** Setup is a walk-through: the GM picks the **number of players** first,
then the app shows the **scenarios that fit that size** with a recommendation, the GM picks one
(it loads its deck + rules), and can still adjust anything. **Standard** is the game as played so
far; **Blood Moon** (7–10 players) is the first theme; more follow (Gravewatch, Clockwork, the
Nightmare / Black Bat add-ons). A later **Custom** option makes every role available to switch
in and out freely. Exactly which characters go into which size is decided per scenario.

**Card-mix recommendations:** the app should **suggest a balanced default** mix (how many
Werewolves / specials / villagers for a given player count) and let the **GM override** any of
it. *(The actual recommended numbers per player count are still TBD.)*

---

## How to add a new role (process)

There are many more roles to come, so roles are **data**, and adding one follows a repeatable
checklist. To add a role we must define:

1. **Identity** — name, team (Village / Werewolf / other), and whether it counts as a
   *special role* for win conditions.
2. **When it acts** — night, day, on-death, passive/always-on, one-time vs. repeatable.
   For any ability that **targets, affects, or kills another player**, this is stored as **two
   separate data fields** (see *Ability timing schema* below) so the whole role set is a
   consistent dataset rather than prose.
3. **Night behaviour & order** — if it acts at night, what it does and **where it slots into
   the night order** (currently: Guardian Angel → Werewolves → Seer → Witch).
4. **Targeting / selection** — who/what it can target, and any restrictions (e.g. Guardian
   Angel can't repeat a target on consecutive nights).
5. **Information shown** — what the app privately reveals to that player, and to whom (this
   must respect the secrecy rule — secrets go only to the entitled phone).
6. **Interactions & edge cases** — how it behaves under the two-card mechanic, protection,
   the Seer read, being in reserve vs. active, etc.
7. **Setup presets** — recommended counts / when it's included, and any dealing constraints.

### Ability timing schema (two fields per player-affecting ability)

Because "when does it activate" and "when does its effect land" are **different things**, every
ability that targets/affects/kills another player stores **both**:

1. **`trigger`** — the kind of event that activates the ability:
   - `on_death` — fires when the card-holder is killed; **exactly which deaths count is
     specified separately by `fires_on`** (below). This replaces the older
     `on_death_day` / `on_death_night` / `on_death_any` split, which was too coarse — whether a
     dying ability fires depends on the precise *cause* of death, not just day vs. night.
   - `night_action` — a chosen action taken during the night
   - `day_action` — a usable ability during the day
2. **`resolves`** — **when the effect actually lands** relative to the trigger:
   - `immediate` — same moment as the trigger
   - `night_resolution` — when the night is tallied server-side
   - `next_day` / `next_night` — deferred to the following phase
3. **`fires_on`** (for `on_death` abilities) — **the explicit list of death causes that make
   the ability fire.** A single yes/no flag isn't enough: whether a dying ability triggers
   depends on *exactly how* the card died. Every death therefore carries a **`cause`** from
   this set:

   | `cause` | How the card died |
   |---|---|
   | `day_vote` | voted out in the normal day vote |
   | `day_sacrifice` | a wolf ended the day by declaring self-death (no vote) |
   | `wolf_pack_night` | the pack's night kill (incl. the pack killing one of its own wolves) |
   | `witch_kill` | the Witch's kill potion at night |
   | `priest` | the Priest's daytime inquisition |
   | `hunter_shot` / `bbw_shot` | a Hunter's or Big Bad Wolf's dying shot |
   | `charm_link` | the Charming Wolf's linked death |
   | `demon_hunt` | the Demon Hunter hunted a wolf card (night) |
   | `demon_hunt_backfire` | the Demon Hunter hunted a non-wolf and lost its own card (night) |

   A death-triggered ability lists the causes it fires on; on any other cause it stays silent.

   **Death chaining:** the three shot/link causes (`hunter_shot`, `bbw_shot`, `charm_link`)
   **propagate** — if a dying shot kills another shooter, that shooter fires too, and so on.
   **All three** dying abilities fire when killed by any of these. *Example:* a Hunter is voted
   out and shoots a Big Bad Wolf → the Big Bad Wolf shoots a Charming Wolf → the Charming Wolf's
   linked death kills its charmed player. **Every death in the chain happens.**

   **Firing rules (current roles)** — the real differences are only among the five non-shot
   causes; every ability below **also** fires on the chained shot causes:
   - **Big Bad Wolf — dying shot:** `day_vote`, `witch_kill`, `priest`, `demon_hunt` (+ chained shots).
     **Not** `day_sacrifice` or `wolf_pack_night`. *(Its wolf side: the pack killing it, or its
     own sacrifice, stays silent.)*
   - **Charming Wolf — linked death:** `day_vote`, `priest` (+ chained shots). **Not**
     `day_sacrifice`, `wolf_pack_night`, or `witch_kill`. *(The Village's own daytime removal,
     plus chaining.)*
   - **Hunter — dying shot:** fires on **any** death that can reach it — `day_vote`,
     `wolf_pack_night`, `witch_kill` (+ chained shots). *(A plain Hunter, being Village, is
     never removed by `day_sacrifice` or `priest`.)*

   **Dying-shot timing (Hunter & Big Bad Wolf).** Both dying shots **always take effect during
   the day**, never at night. A shot triggered by a **day** death fires **immediately**; a shot
   triggered by a **night** death (e.g. the Witch poisoning a Big Bad Wolf) is held and fires
   **at day-start, the moment the night's deaths are announced** — before discussion. Any chain
   then resolves in sequence at that same point. *(This is the `immediate` (day) / `next_day`
   (night) split in the `resolves` column below.)*

   These specific values are how a group balances the game; making them GM-adjustable before a
   match is a deferred feature (see BACKLOG → *GM pre-game rule tweaks*).

**The consistent dataset (current roles):**

| Ability | `trigger` | `resolves` | `fires_on` (death causes) | Effect |
|---|---|---|---|---|
| Werewolf pack kill | `night_action` | `night_resolution` | — | victim loses active card |
| Charming Wolf — charm | `night_action` | (stored; used on wolf's death) | — | marks the charmed player |
| Charming Wolf — linked death | `on_death` | `immediate` | `day_vote`, `priest`, + shot causes | most-recently-charmed player loses active card; **unpreventable** |
| Guardian Angel — protect | `night_action` | `night_resolution` | — | blocks the pack kill (`wolf_pack_night`) on the target — nothing else |
| Seer — inspect | `night_action` | `night_resolution` | — | reveals good/evil of target's active card |
| Witch — save | `night_action` | `night_resolution` | — | prevents that night's kill |
| Witch — kill potion | `night_action` | `night_resolution` | — | target loses active card |
| Hunter — dying shot | `on_death` | `immediate` (day death) / `next_day` (night death) | `any` (every death that can reach it) | chosen target loses active card |
| Big Bad Wolf — dying shot | `on_death` | `immediate` (day death) / `next_day` (night death) | `day_vote`, `witch_kill`, `priest`, `demon_hunt`, + shot causes | chosen target loses active card |
| Demon Hunter — hunt | `night_action` (night ≥ 2) | `night_resolution` | — | wolf target loses active card (`demon_hunt`), else the Demon Hunter does (`demon_hunt_backfire`) |
| Blood Moon Apostle — seal | `on_death` | `next_night` | `day_sacrifice` only (not as last wolf) | all Village night actions blocked next night |
| Blood Moon Apostle — last-wolf curse | `on_death` | deferred to dawn | `day_vote`, only as the last wolf card | the card survives one night; the pack kills once more |

*(All death-triggered abilities use `trigger` = `on_death`; the differences live entirely in
their `fires_on` lists — from `any` (the Hunter fires on every death that can reach it) down to
a short explicit list (the wolves' abilities). There's no universal default; each ability names
its own causes.)*

*(This checklist + schema is the blueprint for the roles-as-data model — see DECISIONS D6.)*

---

## Open questions for the next pass

Still genuinely open:

1. **App vs. GM split (ongoing):** for each part of setup and play, how much the web app manages
   vs. how much the GM runs by hand on-site — decided per app version.
2. **Card-mix numbers:** the actual recommended default counts per player count (principle set:
   app recommends a default, GM can override).
3. **More Werewolf variants:** Big Bad Wolf and Charming Wolf are now defined; any further wolf
   types still to come. (Minor open item: is a charmed player told they're charmed? — assumed
   no.)
4. **The full future role list:** the many other roles, each run through the "add a role"
   checklist above.
