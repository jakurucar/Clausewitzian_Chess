# Clausewitzian Chess — Copy Handoff

**Date:** 2026-05-09
**Status:** Approved. Ready for design handoff.
**Scope:** All user-facing text across Login, Lobby, Invite Modal, Setup, Play, VC Drawer, Game Over, Admin Config, Piece Config.

---

## Voice & Themes

**Voice:** Social and warm. No military framing. Clear, honest, direct.

**Four core themes — must appear consistently:**

1. **Fog** — incomplete board information. Term: "fog" (never "fog of war").
2. **Friction** — one piece class refuses to move each turn. Random, disruptive.
3. **Victory conditions** — each player draws one secret objective at game start. Non-zero-sum. Term: "victory condition(s)" (never "fates", never "VC" in UI copy — spell it out).
4. **Force composition** — budget-based piece placement before play begins. Term: "point budget", "points used", "point value".

---

## Page 1 — Login

### Hero section

| Element   | Copy                                                                                                                                                                                                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eyebrow   | `Chess played with imperfect and uncertain information.`                                                                                                                                                                                                                                  |
| H1 line 1 | `You chose your pieces before the fog fell.`                                                                                                                                                                                                                                              |
| H1 line 2 | `Your pieces don't always cooperate.`                                                                                                                                                                                                                                                     |
| H1 line 3 | `Only you know what winning looks like.`                                                                                                                                                                                                                                                  |
| Sub       | `Before play begins, you compose your force within a point budget. Once the game starts, the board conceals what your pieces can't see, a random class of pieces refuses to move each turn, and each player is working toward a secret victory condition their opponent will never know.` |

### Rules quartet

| #   | Title                 | Body                                                                                                                                                                            |
| --- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| i   | `Fog.`                | `You see only the squares your pieces can see. The rest of the board is dark.`                                                                                                  |
| ii  | `Friction.`           | `Each turn, one class of piece refuses to move. Your bishops might be grounded, your knights frozen — you can't always act where you planned.`                                  |
| iii | `Victory conditions.` | `Each player draws a secret objective at game start. You don't know theirs. They don't know yours. You can both win, or neither of you can.`                                    |
| iv  | `Force composition.`  | `Before the fog descends, you build your army within a point budget. The pieces you choose shape what you can see, what you can threaten, and what friction can take from you.` |

### Login card

| Element          | Copy                                                 |
| ---------------- | ---------------------------------------------------- |
| Card title       | `Take a seat`                                        |
| Card sub         | `Choose a name. We'll pair you with another player.` |
| Label            | `Your name`                                          |
| Placeholder      | `what do we call you?`                               |
| Button (idle)    | `Enter the lobby →`                                  |
| Button (loading) | `Joining…`                                           |

### Footer

| Element | Copy                           |
| ------- | ------------------------------ |
| Left    | _(empty — removed)_            |
| Right   | `MIT / DARPA research variant` |

---

## Page 2 — Lobby

### Header bar

| Element         | Copy                |
| --------------- | ------------------- |
| Signed-in label | `Playing as {name}` |
| Sign out button | `Sign out`          |

### Quick match section _(disabled — coming soon)_

| Element | Copy                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Eyebrow | `Quick match`                                                                                                                  |
| Heading | `Find an opponent.`                                                                                                            |
| Sub     | `We'll pair you with another player looking for a quick match. Standard rules: 20 turns, random victory conditions, full fog.` |
| Button  | `Find a match`                                                                                                                 |

### Player list

| Element              | Copy                                                           |
| -------------------- | -------------------------------------------------------------- |
| Section heading      | `Challenge a player`                                           |
| Count pill           | `{n} online`                                                   |
| Empty state          | `Nobody else is here yet. Share the link to get a game going.` |
| Invite button        | `Invite`                                                       |
| Cancel invite button | `Cancel invite`                                                |

### Invite sent banner

| Element       | Copy                                                     |
| ------------- | -------------------------------------------------------- |
| Eyebrow       | `Waiting on {name}`                                      |
| Body          | `You've challenged {name}. Waiting for them to respond.` |
| Cancel button | `Cancel invite`                                          |

### Live games sidebar

| Element     | Copy                    |
| ----------- | ----------------------- |
| Heading     | `Games in progress`     |
| Count pill  | `{n} in progress`       |
| Empty state | `No games running yet.` |

---

## Page 3 — Invite Modal

| Element        | Copy                                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Eyebrow        | `Invitation`                                                                                                                           |
| Title          | `{name} has invited you to play`                                                                                                       |
| Body           | `Standard rules. Twenty turns, random victory conditions, full fog. You can propose rule changes during setup before the game begins.` |
| Decline button | `Decline`                                                                                                                              |
| Accept button  | `Accept`                                                                                                                               |

**Design note:** Multi-invite handling (queue rather than overwrite) is a planned feature — copy will be revisited when that's built.

---

## Page 4 — Setup

### Header / breadcrumb

| Element                | Copy                          |
| ---------------------- | ----------------------------- |
| Step 1                 | `Match`                       |
| Step 2                 | `Place your pieces`           |
| Step 3                 | `Play`                        |
| Color pill             | `You · White` / `You · Black` |
| Flip button            | `⟲ Flip`                      |
| Start button (idle)    | `Start game →`                |
| Start button (waiting) | `Waiting for opponent…`       |

**Note:** Admin and Pieces buttons are flagged for full redesign in Session 6. Copy for those modals is covered separately below.

### Placement instruction

| Element     | Copy                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------ |
| Instruction | `Place your pieces in the back two rows. Select a piece below, then click a square to place it.` |

**Note:** Drag and drop is a planned feature — instruction copy will be updated when it's working.

### Spare panel

| Element      | Copy                                       |
| ------------ | ------------------------------------------ |
| Eyebrow      | `Your pieces · click to select`            |
| Budget label | `Points used`                              |
| Budget error | `Over budget — remove pieces to continue.` |
| King warning | `You need a King to start.`                |
| Config strip | `{n} turns · {max} point budget`           |

### Victory conditions sidebar

| Element  | Copy                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heading  | `Victory conditions`                                                                                                                                    |
| Sub      | `Each player draws one secret victory condition when the game begins. These are the four possibilities — plan your placement with all of them in mind.` |
| VC items | All 4 listed with existing titles and descriptions (no highlight — VC not yet assigned)                                                                 |

---

## Page 5 — Play Screen

### Header

| Element       | Copy                  |
| ------------- | --------------------- |
| Your meta     | `{color} · your side` |
| Opponent meta | `their side`          |
| Turn counter  | `Turn {N} of {max}`   |
| Resign button | `Resign`              |

### State bar

| Element                 | Copy                                       |
| ----------------------- | ------------------------------------------ |
| State pill (your turn)  | `Your move`                                |
| State pill (their turn) | `{Opponent}'s move`                        |
| Friction label          | `Friction`                                 |
| Friction body           | `Your {Piece}s won't cooperate this turn.` |

### Score strip

| Element  | Copy                 |
| -------- | -------------------- |
| Checks   | `Checks {n}/3`       |
| VC label | `Victory condition:` |
| Material | `Material {n}`       |

### Bottom drawer

| Element          | Copy                     |
| ---------------- | ------------------------ |
| VC drawer button | `Your victory condition` |
| VC drawer badge  | _(removed)_              |
| Pass button      | `Pass turn`              |
| Board loading    | `Setting up board…`      |

---

## Page 5a — Victory Condition Drawer (modal)

| Element                | Copy                                                                            |
| ---------------------- | ------------------------------------------------------------------------------- |
| Eyebrow                | `Victory conditions · secret`                                                   |
| Title                  | `Four paths. Yours is one of them.`                                             |
| Active VC badge        | `your VC`                                                                       |
| Footer                 | `Your VC is secret — your opponent cannot see which condition you're pursuing.` |
| VC titles/descriptions | Keep existing                                                                   |

---

## Page 6 — Game Over Modal

| Element                | Copy                                     |
| ---------------------- | ---------------------------------------- |
| Eyebrow (win)          | `Victory`                                |
| Eyebrow (loss)         | `Defeat`                                 |
| Eyebrow (no result)    | `Game Over`                              |
| Title — you resigned   | `You resigned.`                          |
| Title — they resigned  | `Opponent resigned.`                     |
| Title — you won        | `{VC name}` _(your outcome, keep as-is)_ |
| Title — you lost       | `Your opponent reached their objective.` |
| Title — waiting        | `Waiting for opponent scores…`           |
| Reason — disconnected  | `Opponent disconnected.`                 |
| Reason — max turns     | `Maximum turns reached.`                 |
| Reason — king captured | `King captured.`                         |
| Score grid — you       | `Your scores`                            |
| Score grid — them      | `Opponent scores`                        |
| VC label               | `Victory condition: {name}`              |
| Back button            | `Back to lobby`                          |

---

## Page 7 — Game Settings Modal _(formerly Admin Config)_

| Element        | Copy            |
| -------------- | --------------- |
| Title          | `Game settings` |
| Field — turns  | `Turn limit`    |
| Field — budget | `Point budget`  |
| Cancel         | `Cancel`        |
| Apply          | `Apply`         |

**Design note:** Full modal redesign planned for Session 6, including rule negotiation workflow. See open-decisions.md for the rule change negotiation design question.

---

## Page 8 — Piece Capabilities Modal _(formerly Piece Config)_

| Element          | Copy                                           |
| ---------------- | ---------------------------------------------- |
| Title            | `Piece capabilities`                           |
| Column: Piece    | `Piece`                                        |
| Column: View     | `View range`                                   |
| Column: Sight    | `Sight strength`                               |
| Column: Jam      | `Jamming`                                      |
| Column: Threat↑  | `Reveals attackers`                            |
| Column: Threat↓  | `Reveals targets`                              |
| Column: Friction | `Friction`                                     |
| Column: Value    | `Point value`                                  |
| Footer note      | `Settings apply to both colors symmetrically.` |
| Cancel           | `Cancel`                                       |
| Apply            | `Apply`                                        |

**Design note:** Full modal redesign planned for Session 6.

---

## Global Find-and-Replace

These changes apply everywhere in the codebase, not just specific pages:

| Find                    | Replace                       | Reason                        |
| ----------------------- | ----------------------------- | ----------------------------- |
| `fog of war`            | `fog`                         | Established term throughout   |
| `Fates` / `fates`       | `victory conditions`          | Dropped concept               |
| `VC` (in UI copy)       | `Victory condition`           | Spell out in user-facing text |
| `fates` (rule iii text) | see Login rules quartet above | Rewritten                     |
