<!-- Tokens (colour + type) are resolved and live in src/index.css. Components are NOT yet captured:
     re-run /impeccable document once the D14 redesign lands to document the real component set. -->
---
name: Seer
description: A confident co-pilot for game-mastering Double Werewolf — an instrument in the dark, an ember where it matters.
---

# Design System: Seer

## 0. The redesign (D26): one structure, a skin per scenario

**Status:** being designed; nothing below has been built yet. Sections 1–5 describe the **Signal Lamp** (D13), which is how the app looks today.
- **Kept from the Signal Lamp:** its discipline. One main action per screen; dark because of the room; large thumb targets; the Glance Rule; tabular numbers; flat surfaces; motion only reports state.
- **Overridden:** its look, by the per-scenario skins below. Where this section and §1–5 disagree, this section wins:
  - a display face is allowed, but only for chapter titles;
  - red is allowed, but only for a card dying;
  - each skin brings its own palette;
  - ornament is allowed on quiet screens.

The source is the private Claude Design canvas https://claude.ai/artifact/PDoCTKFGCfSmUmom79ahAK, with sources in `design/canvas/`. Rounds 0–1 were settled on 2026-11-02.

### The structure: the same in every skin

1. **Three zones.**
   - **Top:** where am I.
   - **Middle:** what is happening, meaning only what this step needs.
   - **Thumb:** what to do next.

   What sits where:
   - **Always on screen:** where you are, the line to say, the one main button, Back.
   - **Only when it matters:** an answer to signal, a timer, the Do/Why coaching, an owed-shot warning.
   - **Never on screen, one tap away in the menu:** every player's cards, the full history, settings, role explanations. A neighbour can glimpse the GM's screen.
2. **Top bar.**
   - The chapter ("Night II"), then one **moon per step**, waxing from a thin crescent to full at the last step. The current moon is ringed.
   - The current step is named with a count ("Seer · 4 of 8"). By day the moons are the day's steps (Mayor, News, Speaking, Accusation, Vote).
   - **No "next" in the top bar:** the main button says what comes next.
   - The menu (⋯) is the bar's only tap target.
3. **Seat circle.**
   - The table as it really sits, **numbers only, no names**.
   - Two small card marks outside each seat. A lost card is an outline with a red slash. A player who is out has a dimmed seat with a red slash.
   - The Mayor wears a crown. The role holder being called glows softly (since stage 3a; it was a dashed seat). The tapped seat has a bright ring.
   - It shows how many cards are left, never which roles, and only on the GM's screen.
   - After seating, the GM **turns the table** so the person opposite them at the real table is opposite them on screen. Seat numbers stay with the players; turning changes only the view. This is drawn in round 4.
   - **Small phones (Tim, 2026-11-15):** the circle protects its size and the rest gives way.
     1. The circle shrinks to fit the screen, but never below a floor where every seat stays a **44 px** thumb target (220 px wide for 8 players, a little more for bigger tables). Under 290 px the centre goes compact: the small lines drop and the big word shrinks.
     2. When the visible height is under **640 px** (an iPhone SE or mini in Safari), the rest tightens instead:
        - the line to read goes from 23 to 20 px;
        - the main button from 58 to 50 px tall;
        - the moons, the chapter title and the gaps get smaller.

        Medium phones (about 664 px visible) are unchanged.
     3. Only past that does the middle scroll. On an iPhone SE with Safari's bars showing, that is about 30 px: the card marks under the bottom seat.
4. **Say / Do / Why (style B).**
   - A **holder line** that **leads with whatever changes what you do** (Tim, round 2):
     - a live call leads with who to watch: "Seat 3 · Cleo holds the Seer";
     - an act-it-out call has no holder line: its fact is a tag in the top bar ("not active", "save potion used"; D31, superseding "Guardian Angel is out · Seat 7 · Gus held it").
   - The **line to say**, upright serif, larger, with a bar beside it.
   - **Do**, in plain body text.
   - **Why**, a folded question with a small "?" sign. The question alone; no "Why?" prefix.
   - No SAY / DO labels, no italic, **two text sizes**.
   - An **act-it-out** call is one quiet line with a closed-eye sign: "Act it out. Read it the same way… Nothing to tap." No box.
   - **Guide me**, in the menu and **off by default** (Tim, round 2: the coaching took too much room). Off, the screen shows only the holder line, the line to say, a bare "Act it out." where relevant, and the table. On, it adds Do and Why.
5. **Buttons.**
   - One main button at the bottom that names the action and the seat ("Protect seat 5"). It changes as you tap.
   - **Red only for an action that kills a card** ("Cast out Eva").
   - Back is quiet, sits under the main button, and names where it goes.
   - Anything you can't undo takes **two taps**: the first arms it and says what will be lost. No pop-up dialogs.
   - Every seat and button is at least 44 px.
6. **Menu:** Rewind · Players and cards · What does this role do? · Guide me · Settings · End the game.
7. **Timers.**
   - The speaking round lives **inside the seat circle**. The speaker's countdown sits in the middle with a draining ring, already-spoken seats dim, and the speaker is ringed.
   - The whole-round time is one small line under the circle.
   - **Speaking direction** is set on the "who starts" screen (Tim, round 3):
     - **an arrow** shows the current direction:
       - it starts at the tapped first speaker's seat and curves the way the round goes;
       - it is animated with flowing dashes, and still when the phone asks for reduced motion;
       - before a first speaker is tapped it is a faint arrow over the top;
       - it disappears once the round starts;
     - a **"Change order"** button in the middle of the circle flips it;
     - the button never says "clockwise", because a label naming a direction is ambiguous: it could be the current setting or the new one;
     - a switch under the circle fell off the bottom of a real phone.
   - Buttons: "Next speaker: seat N" and Pause.
   - Short timers (30 s speeches, the defence) are a single bar.
   - Past zero the timer **counts on** ("+0:08"). It is not red, and it gives **one short buzz**.
   - Timers never decide anything; the GM does.

### The night (round 2, settled 2026-11-14)

Prototype: https://claude.ai/artifact/Fhh6bwrztLiTJ6L97wB6zA · source `design/prototypes/night.html`.

- **Night falls and Day breaks** are full-screen moments:
  - the chapter title;
  - an etched forest, with the wolf's eyes at night;
  - the line to say;
  - tap anywhere to go on.
- **A real call:**
  - the holder line and the line to say;
  - the seat circle, where the seats you can tap are the living ones that are not the holder;
  - the centre of the circle shows the choice or the answer;
  - the main button names the action ("Attack seat 1", "Poison no one"); a call without one just says **Next**, and the last call **Day breaks** (D36).
  - Attack and poison buttons turn **red** once a seat is chosen. With no seat chosen they read "Attack no one" or "Poison no one" in bone.
- **An act-it-out call:**
  - the fact is a small outlined tag in the top bar, no holder line (D31);
  - a bare "Act it out." line;
  - the circle is dimmed with nothing to tap;
  - the button reads **Next** (or **Day breaks** on the last call).
- **Private answers live in the circle's centre:**
  - **Seer:** "Seat 2 · Ben is **Evil**" (Evil in blood, Good in bone).
  - **Gargoyle:** the exact role, plus two choices:
    - **Show on my screen:** full screen, only the role, tap to hide;
    - **Send to their phone:** shown there for 5 s.
  - **Gravekeeper:** the answer is already there, with **Send to their phone**.
- **Fit:** a clear gap sits between the line to say and the circle, and the circle shrinks so the whole table fits above the thumb zone. Tim confirmed it is big enough to tap.
- **Dawn:** for now, a for-your-eyes-only summary of who loses a card and why. Tim finds it not very useful. It will be **reworked together with the morning announcement in round 3**, which matters more.

- **As built (stage 3a, 2026-11-15):**
  - **Night falls** shows at the start of every night, night 1 included ("the first night · Night I"). It is remembered on the GM's phone, so a reload mid-night doesn't show it again. "The blood moon rises." appears on it for a sealed night.
  - **The player being called glows** with a soft, slowly breathing light (Tim chose option c to try, replacing the dashed outline). The tapped seat keeps its bright ring. With reduced motion the glow stays still.
  - **Who can be tapped follows the rules, not the prototype:** the Guardian may protect themselves, so the holder's seat isn't greyed out. Only "protected last night", the Gargoyle itself and the Demon Hunter itself are blocked. A line under the circle says which seat was protected last night.
  - **Act-it-out holder lines** lead with the fact: "Guardian Angel is out · Seat 7 · Gus held it", "Guardian Angel is not on top · Seat 7 · Gus", "Save potion is used · Seat 8 · Hana holds the Witch", "Sealed by the Blood Moon: give the blocked sign · …".
  - **The Gargoyle's and Gravekeeper's buttons** ("Show on my screen", "Send to Dan's phone") sit in the thumb zone above the main button, not under the circle. They are actions, and under the circle they slid off a medium phone.
  - **The Seer's answer stays a hand sign** (Tim, 2026-11-15: "the Seer only sees good or bad, so the hand signal is fine"). No "send to phone" for the Seer.
  - **Dawn** is kept as the last step for now ("For your eyes only. This is how Night I ends", who loses a card, then **Day breaks**). Stage 4's news screen replaces it, and brings the Day breaks moment. Until then, after the night the day uses the old screens.
  - **The menu:** Players and cards, What does this role do?, Guide me, Rewind, House rules, Leave for now. "Settings" became House rules; **End the game** came with stage 5a.
  - The Gargoyle's answer is the role's name ("Hunter"), not "a Hunter". The Gravekeeper's centre doesn't name whose card it was.

### The day (round 3, settled 2026-11-14)

Prototype: https://claude.ai/artifact/H3pRJ3UrLFLNpFesSKVXXd · source `design/prototypes/day.html`.

- **The news** follows Tim's table wording:
  - seat numbers only, never names, never which card;
  - "In the night, the first card of player 1 was killed. The second card of player 6 was killed, therefore player 6 is out.";
  - the circle marks those seats in red.
- **Votes are counted, not attributed** (Tim picked option C, 2026-11-14):
  - tap a seat that got votes, then count its hands with **− / +**;
  - the counter sits **in the centre of the circle** (+ above, the count, − below), so the circle keeps its size. Tim compared it with a row above the circle and chose the centre;
  - **hands are capped** at the number of people who may vote: everyone alive in the day vote, everyone not running in the Mayor election. The top line shows "4 of 6 hands left", and + greys out at zero. The Mayor's +½ is extra weight, not a hand;
  - each counted seat carries a small badge with its total;
  - when the Mayor's accusation stood and you are counting the accused, a toggle **"The Mayor is among them · +½"** appears;
  - the Mayor election works the same way, with only the candidates tappable;
  - the result line ("Seat 5 is cast out · 2½ votes, bar 2") sits in the thumb zone above the button.
  - Not chosen: who-got-votes-then-hands (A), going voter by voter (B), and dragging (D).
- **Timer screens** have no circle: the 30-second speeches, the defence, free discussion, and "does it stand?" show a big timer instead.
- **Mayor election (Day I):**
  - tap the candidates;
  - 30-second speeches;
  - count the votes of the non-candidates;
  - a tie gives the tied candidates 30 s again and a second vote; a second tie means no Mayor;
  - then the crown appears on the circle.
- **Accusation:** tap the accused, then a 30-second defence, then "It stands" or "It doesn't stand".
- **Cast out:** uses the same wording as the news ("The first card of player 5 was killed"), then the win check, then Night falls.
- **The night's dawn summary** (round 2) is superseded by the news screen. The night ends at Day breaks, and the news is read from the day's first screen.

- **As built (stage 4a, 2026-11-15):**
  - **The night ends on its last call:** "Done · day breaks", "Poison no one · day breaks". Then **Day breaks** (the forest by daylight, "the first day · Day I", "The village wakes. Open your eyes."), remembered on the GM's phone like Night falls.
  - **The Mayor election** follows the prototype:
    - candidates;
    - the 30 s speeches, with Pause;
    - the vote, counted with + / − in the centre and a badge per seat;
    - "Tie: 30 s again for seats 2 and 5", then "Still tied: no Mayor this game";
    - the result, with the crown.

    One candidate gets "Make seat N Mayor" straight away; nobody running gets "No one runs · no Mayor". Where you are in the election is kept on the GM's phone, so a reload doesn't lose the count.
  - **On a small phone** (under 640 px tall) the Mayor vote's result line ("Seat 2 has the most votes") gives way, so the bottom seats stay clear of the buttons. The main button already says the same thing.
  - **The news** uses Tim's wording, with the hit seats ringed red. The main button names what comes next: the dying shot when one is owed, otherwise the speaking round or the discussion.
  - **The day's powers** are the first item of the ⋯ menu on every day screen, e.g. "Priest · Wolf sacrifice" (D36, replacing D28's button beside Back). It opens a list of only the players who could act.
  - **Players' phones:**
    - a quiet day shows the news as a spoken line under "Day I";
    - a player who lost a card gets one paragraph: the news, then "Your second card is now on top…";
    - Day I's "Dawn is breaking…" wait still lasts until the Mayor is elected.
- **As built (stage 4b, 2026-11-28, D30):**
  - **Who starts** with the arrow and Change order; **the speaking round** in the circle (draining ring, spoken seats dimmed, "Whole round: … left" under it, Pause); **free discussion** as a big timer; **the accusation**, the 30 s defence and "It stands" / "It doesn't stand"; **the counted vote** with "Bar: 3 votes · 5 of 8 hands left", badges, "The Mayor is among them · +½" and the result line; **cast out** in the news's wording, red and two taps, then **Night falls**.
  - Free speech goes from the news straight to the discussion; no living Mayor skips the accusation.
  - **After Tim's test (D31):** a standing accusation puts the Mayor's vote on the accused (one hand, worth 1½, can't be removed; no toggle). The Mayor vote shows candidates outlined and the other seats faded. At night, a call that can't act carries a small outlined tag in the top bar ("not active", "save potion used") instead of a holder line.
  - An owed dying shot and the win banner still use the old screens until stage 5; the win banner shows inside the day from the news on.

### The setup (round 4, settled 2026-11-14)

Prototype: https://claude.ai/artifact/YBfyz42MFfEKAqwH2hbGTe · source `design/prototypes/setup.html`. Deck comparison: https://claude.ai/artifact/8YkwcPs3DT4aCMvXUVxjVk.

- **One question per screen:** Players → Tale → Wolves → Special roles → House rules → First time? → Gather → Seats → Turn → **Introduce the tale** → Deal (with ready). Eleven steps since 2026-11-15, when the ready screen merged into the deal.
- **Introduce the tale (Tim, round 4):**
  - after everyone has joined and been seated, just before the deal, the GM reads a generated line: "In this village hide 3 wolves: 2 Werewolves and a Gargoyle. Watching over the village: the Seer, … Everyone else is a Villager.";
  - the deck is shown as read-only mini cards, with a tap showing what each one does;
  - players' phones show the same cards, and players can look them up all game through "Roles in this game" (round 5).
  - **Secrecy:** the deck list is public, because the night calls already name every role and Tim wants the wolf count known. It is shown exactly as dealt, and **never** shows who holds what or which cards have died.
- **The look:** the neutral house look lasts until the tale is **confirmed with Next**; choosing a tale does not restyle the screen.
- **The deck is a grid of mini cards** (option A, chosen over shelves, a fan and chips):
  - two screens, wolves and then special roles, with Villagers filling the rest;
  - name and emblem only, no descriptions; press and hold a card to see what it does;
  - the tale's recommended deck arrives selected and marked ★, with every other role available to add;
  - plain Werewolves have a − n + counter;
  - you can't add a card when no villagers are left to swap;
  - "Reset to the recommended deck" puts everything back.
- **House rules** start as a three-line summary with **Use the usual rules**; **Go through them** walks one topic per screen (the day's talk, the night, the deal, winning, how the powers work), each with a sentence on what it means (D37). The night reveal (screen or phone) is **not** a house rule, because the GM chooses it each time (D24).
  - **As built (stage 2a, 2026-11-15):**
    - **Folded:** the view lists the rules most groups talk about: day discussion, time per speaker, Double Villagers meet, the Gargoyle (when in the deck), Double Villager win.
    - **"Change the rules":** opens **every** setting the old lobby had, grouped The day / The night / The deal / Winning. A card's own rules show only while that card is in the deck.
    - **Day discussion:** shown as two numbers, time per speaker and time for the whole round. That is how the app has always worked; the prototype's "then 2:00 free" was never a real setting.
  - **What each card does** (the press-and-hold sheet) comes from a `description` column on the roles table (migration 0037), since roles are data (D6).
- **As built (stage 2b, 2026-11-15): what phones learn, and when** (migration 0038, all public):
  - **The tale:** when the GM confirms it. Phones wear its look from then on.
  - **Their seat and neighbours:** when the GM confirms the seats.
  - **The deck's counts:** when the GM moves on to "Introduce the tale". The server only accepts a deck that adds up to two cards a player.
  - Players' join screens stay in the house look, because a phone doesn't know the tale until it has joined.
  - Seating instructions in the circle ("Tap a name or a seat") stay visible on a compact circle, unlike the night's small lines.
- **As built (stage 2c, 2026-11-15): the deal and "I'm ready"** (migration 0039):
  - Players see their cards **as soon as the GM deals** (Tim chose this over a "Begin" gate). **Redeal** replaces them.
  - **"Deal and check"** lists every hand by seat, top card first in bold, updating live as players swap.
  - **After the deal there is no Back:** Redeal is the one way to change the deal.
  - **"I'm ready" is a mark on the player's own row.** Only their own phone can set it, and only while cards are being chosen. A redeal clears everyone's mark.
  - ~~The ready screen~~ (merged into the deal, see 2d below).
  - **While players choose, the GM's phone re-checks every 3 seconds**, as well as listening for live updates, because live updates can arrive late when many phones are busy. A player's phone fetches its own fresh state after every tap.
- **"First time running a game?"** — Yes switches on Guide me.
- **Seats work both ways round** (Tim, round 4):
  - tap a name and then the seat; or
  - tap an empty seat and then the name (the seat lights up, and the centre says "Seat 2 · tap a name");
  - tapping a filled seat frees it.
- **Turning the table** is kept as its own step: drag the circle (it snaps to a seat) or use ↺ ↻ in the centre. Seat numbers stay with the players.
- **I'm ready (new):** players tap "I'm ready" after choosing their top card and can un-ready until the night starts. The GM sees "5 of 8 ready" and can **Start anyway**.

- **Changed after Tim's test (stage 2d, 2026-11-15)** (migration 0040):
  - **Gather:**
    - "6 of 8 joined" in large type under the room code;
    - the players as a two-column list, with empty "waiting…" slots and each player's picked seat;
    - when a different number turns up (6–10), a one-tap **"make it N players"**. It reloads that size's recommended deck and goes back to the wolves to check it.
  - **Players pick their own seat** (at the table the numbers are laid out in front of everyone):
    - from Gather on, each phone shows "Pick your seat": the numbers 1–N, with taken ones greyed out and the holder's name;
    - first come, first served (the server refuses doubles), and a player can change or clear their pick;
    - the GM's Seats screen fills live from the picks. The GM can still place anyone (name then seat, or seat then name) or free a seat, and confirms the seats as before.
  - **While players wait:** from Gather on, phones show the tale's cards and the house rules (the menu gains **House rules**). "Introduce the tale" stays the GM's read-aloud moment. Public, as before: counts and settings only, never who holds what.
  - **Deal and check + ready are one screen:**
    - every hand by seat, with a ✓ for each player who is ready and "5 of 8 ready" on top;
    - **Night falls** once all are ready, otherwise **Start anyway**;
    - **Redeal** underneath.

- **Changed after Tim's second test (stage 2e, 2026-11-15)** (no server change):
  - **No Seats step: seating is checked on Gather** (10 steps now). Once everyone is in, the QR shrinks to a "Room code" line and the list becomes the seats 1–N, each with who picked it or "open". Players with no seat yet show as chips above.
    - **To fix a seat:** tap two seats and they swap (or the player moves into an open seat). Tap a chip, then a seat; or an open seat, then a chip. The instruction line says what to tap next.
    - **"Seats are right: turn the table"** confirms the seats once all of them are filled.
  - **The player's own seat** on "Pick your seat" is filled in ember with "you", so it can't be mistaken for an open one. Open seats stay outlined, taken ones greyed out.
  - **The gap is at the bottom:** the GM sits between two players, so every seat circle puts a gap at the bottom, never a seat. With an even count, everything shifts by half a seat.
  - **"Change my top card"** replaces "Change my card": the cards stay, only their order changes.

### The player's phone and the end of the game (round 5, settled 2026-11-14)

Prototype: https://claude.ai/artifact/1Kk8m86UmhHDwHwsybyKUL · source `design/prototypes/player.html`.

- **Joining:** room code (or QR) → name → "You're in" → "You sit in seat 3, between Ben in seat 2 and Dan in seat 4. If that's wrong, tell the Game Master."
- **The tale:** the same read-only deck grid the GM introduces; tap a card to see what it does.
- **Your two cards:** fanned, the front card on top, with a line on what it does. Tap the back card to swap. "I'm ready · Seer on top" can be undone with "Change my top card" until the night starts.
- **Once the game has started, your cards are locked** (Tim, round 5), so nobody reveals theirs by accident:
  1. the screen shows two card backs and a **"My cards"** button;
  2. tapping it doesn't show anything. It becomes **"Press and hold to show"**, with Cancel, and closes again after 5 s;
  3. the cards show only while held, and letting go locks them again.
  - This applies on every in-game screen: night (dimmed, names only), day, "your card was killed" and "you are out". Text never names your roles either. "Your first card was killed" says "your second card is now on top", not "your Villager".
- **Night:** a black, dim screen: "Lay your phone face down. Open your eyes only when you're called."
- **Private reveals:** "Seat 2 · Ben is **Evil**", with one short buzz on arrival. Hides itself after 5 s.
- **Day:** the GM's news in the same wording, plus your locked cards. **No public seat circle on players' phones** (Tim, round 5: "no need to look at the phones").
- **The end:** the winner banner ("The village wins · Every wolf card is dead"), then every card by seat, with cards that died struck through. The GM's phone adds **Play again with the same table** and **New game**.
- **The ⋯ menu:** Roles in this game (the fixed deck list, with no holders and no dead cards), House rules, Leave the game.
- **As built (stage 5a, 2026-11-29, D33):** the win leads the GM's day from the news on (banner + **End the game**, two taps); **End the game** is also in the GM's menu. The end screen shows the winner large, the reason, then every player by seat with both cards, dead ones struck through in red. The GM gets **New game**; **Play again with the same table** waits for a server addition (BACKLOG).
- **As built (stage 5b, 2026-11-29, D34):** the dying shot is a kit screen (seat only, target in the circle, red two-tap Shoot, No shot); Rewind uses the kit's screen with Back to now and a two-tap Restore.
- **As built (stage 3b, 2026-11-15):**
  - **Night:** black, with a dim moon, "Night I" and the line to lay the phone down. A faint "My cards" circle takes the same two steps; while held it shows only the names, dimly ("Villager", "Priest underneath"). A player who is out reads "You are out. Keep your eyes closed and give nothing away."
  - **Day:** "Day I" and "Listen to the Game Master", or "Your first card was killed · Your second card is now on top", or "You are out". Then the locked cards: two card backs and **My cards**, then a **Press and hold to show** circle with Cancel, closing by itself after 5 s. A struck card shows behind the top card with a red slash. Day 1's "Dawn is breaking…" wait is kept until the Mayor is elected.
  - The hold button stays the same element while armed and while held, so a phone doesn't cancel the touch when the cards appear.
  - **The reveal:** black, "From the Game Master, for your eyes only", the answer large, "Hides in 5 s · tap to hide now", and one short buzz. Its wording still comes from the server ("Player 1 — Priest", "Yesterday's vote: a Werewolf card"), not the prototype's "Seat 2 · Ben is …".
  - The day's news line ("In the night, the first card of player 1 was killed…") comes with stage 4. **Mayor** shows in the top line ("Seat 3 · Day I · Mayor").
  - The menu: Roles in this game, House rules, **Leave for now** (leaving the game for good stays pre-game only, D22).

### The Grimm skin: the first skin, for Gravewatch

Later intended mapping: Blood Moon → "Blood Moon Rite", Standard → "Silver Vigil", Gravewatch → Grimm or Folk Tale.

- **Palette:**

  | Name | Hex | Use |
  |---|---|---|
  | Pitch | `#0A0908` | ground |
  | Soot | `#16130F` | surfaces |
  | Raised | `#1F1A15` | selected |
  | Thorn | `#2E2924` | lines, hatching |
  | Dim | `#5D564D` | not yet / not available |
  | Lichen | `#9F9A8F` | secondary text |
  | Frost | `#C9C6BC` | body |
  | Cold bone | `#E4E2DA` | text and the main action |
  | Blood | `#C2342B` | **only** a card dying and the button that kills |

- **Type:**
  - Pirata One (blackletter), for chapter titles only.
  - Alegreya (upright), for the line to say: 23 px.
  - Alegreya Sans, for everything else: 17 px body.
- **Ornament:** etched cross-hatching, pine forest, thorns and a wolf's eyes, on quiet and full-screen moments only. Tap areas stay plain.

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
