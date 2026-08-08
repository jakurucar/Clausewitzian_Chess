# Matriarchy Brief — Session 10 Rescore

**Structure:** /matriarchy (Facilitator + Clan agents + Elder)
**Date:** 2026-05-16
**Source:** docs/code-review-session10.md

---

## Clan Round

---

**Craft** | _Implementation quality, technical correctness_

**Position:** The rescore shows real progress in the game logic layer — fog, friction, rectify, and victory moving to B territory is earned, not cosmetic. The problem is that the fixes introduced a regression. `userID` vs `userId` is a capitalization mismatch that slipped past review, and it's now causing false auth violations on every score update and king capture. That's a net-negative session in terms of correctness: we fixed old bugs and introduced a live one. The `_turn` flip in the catch block in clausewitzian-rules.ts is documented but unaddressed — documented debt is still debt, and `undo()` corruption is not a footnote. The broadcast scope bug on `move` (`socket.broadcast.emit` to ALL sockets) is architecturally wrong, not just a style issue.

**What must not be lost:** The game logic layer improvements are real and must not be rolled back or disrupted by patch work on the server layer.

**Gift to the group:** The `userID`/`userId` regression is a canary. It tells us the session 9→10 fix cycle had no regression test coverage for the events it touched. The fix is 5 minutes; the process gap it reveals is not.

---

**Boundary** | _Risk, security, what could go wrong_

**Position:** There are two security findings that are not equivalent. The `tolobby` session hijacking — calling `doLobbyRejoin(socket, msg.userId)` without verifying `msg.userId === socket.userId` — is an unauthenticated lobby takeover. Any connected socket can rejoin as any other user. The `settingsReadyUp`/`settingsReset`/`settingsResolve` missing auth checks are the same class: any socket can fire game-state-changing events for a game they're not in. The `userID`/`userId` regression is a live bug, but it's not a security bug — the game continues, auth errors are logged, nothing is exploitable. The broadcast scope bug on `move` is privacy-violating: moves from a fog-of-war game are visible to every connected socket. In a game whose entire design premise is information asymmetry, this is not a minor bug.

**What must not be lost:** The `tolobby` hijacking and `move` broadcast scope must be treated as blocking. They are not style issues or tech debt — they are functional violations of the game's security and design contract.

**Gift to the group:** The `move` broadcast bug undermines the entire fog-of-war premise. A player in a different game can see your moves in real time. The game is not playable in a multi-game server environment as currently implemented.

---

**Horizon** | _Long-term consequences, second-order effects_

**Position:** This is a teaching codebase. MIT LL EduCATE students submit PRs to JK and read this code to understand systems-of-systems reasoning. Every unfixed bug that gets documented-but-not-fixed teaches a lesson: debt accumulates, patches introduce regressions, and security is something you add later. The C+ grade holding across two sessions is not just a score — it's a signal that the fix strategy (patch individual findings, rescore, repeat) is not moving the baseline. The `activeGames` accumulation bug is the long-horizon version of this: game records that grow indefinitely will not manifest in a single session of testing but will surface in any sustained classroom deployment. The `_turn` flip in clausewitzian-rules.ts is the same pattern: documented, deferred, accumulating.

**What must not be lost:** Session 12 is the quality gate. If the grade doesn't move in Session 11, the quality gate is either a rubber stamp or a blocker. That decision needs to be made explicitly, not discovered at session 12.

**Gift to the group:** The regression introduced in session 10 suggests the fix cycle needs a different shape. Patching findings one at a time without a regression harness will keep producing regressions. Session 11 needs a different approach — not more fixes, but a stabilization strategy.

---

**Falsification** | _Challenges every finding_

**Challenges:**

1. The `userID`/`userId` mismatch — why might this NOT be a problem in practice? The game continues after the false auth error. If the server logs it but doesn't drop the event, players experience no visible disruption. Is this a live bug in the user-visible sense, or a log-noise bug that's been running undetected for multiple sessions?

2. The `move` broadcast scope — `socket.broadcast.emit` sends to all sockets _except_ the sender. In a classroom deployment where games are typically the only active session, how many multi-game concurrent scenarios actually occur? Is this a theoretical bug or an observed one?

3. The C+ grade holding — the composition shifted significantly (game logic to B, clausewitzian-rules.ts C→B-). Is a flat letter grade the right signal here, or is the directional improvement in the layers that matter most (game logic) the real story? Are we optimizing for the grade or for the code?

---

**The Elder** | _Long horizon, accumulated wisdom_

**What the past tells us:** The pattern here is familiar: a codebase that was written fast, reviewed hard, patched incrementally, and is now carrying the compounded interest of each of those phases. The C+ grade holding is not a failure of the patch cycle — it's an honest assessment that patching findings without addressing the underlying shape of the code produces lateral movement, not vertical improvement. The regression in Play.jsx is not a surprise; it's what happens when you fix in isolation without a full integration pass.

**What the future asks of us:** The deeper question this briefing is being asked to resolve is not "what do we fix in session 11" — it's "do we continue the patch cycle, or do we change the strategy?" A targeted sweep of the blocking bugs (the five-minute `userID` fix, the `move` broadcast scope, the `tolobby` hijack, the auth gaps on settings events) plus a regression harness for the events touched would move the grade. Continuing to document-and-defer the `_turn` flip and the `activeGames` accumulation will not.

**The thing no one has named yet:** The quality gate at session 12 is the real constraint. Work backward from it. Decide now what "not passing the quality gate" means. If the answer is "we'll pass it anyway," then the gate is not a gate and the grade is not a signal.

---

## Facilitator Synthesis — First Pass

**What I hear across all voices:**
Craft sees real progress and a process gap (no regression coverage on touched events). Boundary identifies two blocking security/design violations — `tolobby` hijacking and `move` broadcast scope — and correctly separates them from the `userID` log-noise bug. Horizon reads the flat grade as a strategy signal, not a scoring artifact, and surfaces session 12 as the real forcing function. Falsification asks whether the grade is the right optimization target and whether multi-game concurrency is a real scenario. Elder names the pattern: incremental patching produces lateral movement; the question is whether to change the strategy.

**Where the tension lives:**
Between Falsification's "is this actually a problem in deployment?" and Boundary's "this violates the design contract regardless of deployment frequency." Between Horizon's "change the strategy" and Craft's "the game logic improvements are real, don't disrupt them." Sharpest tension: the C+ grade holding could mean the patch cycle is failing, or it could mean the grade is measuring the wrong things.

**Draft synthesis:**
Session 11 has two distinct categories. Category 1 (blocking): `userID`/`userId` fix (5 min), `move` broadcast scope corrected to opponent-only, `tolobby` auth check, `settingsReadyUp`/`settingsReset`/`settingsResolve` auth gaps. These are not negotiable — they violate the design contract of a fog-of-war game. Category 2 (debt decision): `_turn` flip and `activeGames` accumulation — fix in session 11 or formally defer with documented rationale. Session 11 also adds targeted regression tests for the events touched in sessions 10 and 11. Session 12 quality gate treated as a real gate.

**What each clan releases:**

- Craft releases the implicit assumption that process gaps are someone else's problem — the regression harness is a craft concern
- Boundary releases the equivalence framing: `userID`/`userId` is not the same class as `tolobby` hijacking
- Horizon releases the "change the whole strategy" framing — the category 1 sweep IS the strategy change
- Falsification releases the deployment-frequency escape hatch for `move` broadcast — design-contract violations are blocking regardless of observed frequency

---

## Clan Response

- **Craft:** honored
- **Boundary:** partial — synthesis should make explicit that `move` broadcast scope is the highest-severity item, above the auth gaps on settings events
- **Horizon:** honored — explicit debt decisions before session 12 is the key ask
- **Falsification:** partial — the synthesis accepts Boundary's blocking framing for `move` broadcast without fully resolving whether multi-game concurrency is a realistic scenario in classroom deployment
- **Elder:** honored — quality gate as a real gate is the right forcing function

---

## Facilitator Synthesis — Final

**The consensus:** Session 11 executes a targeted category 1 sweep in this order: (1) `userID`/`userId` fix, (2) `move` broadcast scope corrected to opponent-only, (3) `tolobby` auth check, (4) `settingsReadyUp`/`settingsReset`/`settingsResolve` auth gaps. Each fix gets a targeted regression test. Session 11 also produces an explicit written decision on category 2 debt. Session 12 quality gate is a real gate — define what "not passing" means before session 11 begins.

**What this carries:** The `move` broadcast scope fix is the highest-severity item and goes first after the trivial `userID` fix. It has a direct integration test (opponent cannot see moves in a separate game). The regression harness is a craft responsibility, not a bonus.

**What was released:**

- "Change the whole strategy" framing — the category 1 sweep is the strategy change
- Deployment-frequency escape hatch for `move` broadcast — design-contract violations are blocking regardless of observed frequency
- Equivalence between `userID`/`userId` log noise and `tolobby` session hijacking — different severity classes, triaged separately

**Minority view on record:** Falsification notes the multi-game concurrency question for `move` broadcast was not empirically resolved — decided by principle. In a classroom deployment running one or two simultaneous games, this bug may never surface. The fix is still correct. But in deployment terms, `tolobby` session hijacking — where any student can take over any other student's lobby session — may be the more practically exploitable finding.

**Long-horizon note (Elder):** The quality gate at session 12 is only meaningful if it has teeth. Decide now, before session 11 begins, what "not passing the quality gate" means. Does it block feature work? Extend the session count? Require a structural review pass? If the answer is "we'll pass it anyway," the gate is not a gate and the grade is not a signal. The codebase is a teaching artifact. What it models about how to handle debt is as important as whether the game runs.

---

## Action Items

| #   | Action                                                                                      | Domain                        | Why it matters                                                                              |
| --- | ------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | Fix `userID` → `userId` in Play.jsx sendscores and kingcapture payloads                     | Bug / Play.jsx                | 5-min fix; stops false auth violations and log noise on every score update and king capture |
| 2   | Change `socket.broadcast.emit('move', msg)` to emit only to opponent socket                 | Bug / app.js                  | Fog-of-war design contract: moves visible to all sockets breaks information asymmetry       |
| 3   | Add `msg.userId === socket.userId` check in `tolobby` handler before `doLobbyRejoin`        | Security / app.js             | Any connected socket can rejoin as any other user; practical classroom exploit              |
| 4   | Add auth checks to `settingsReadyUp`, `settingsReset`, `settingsResolve` handlers           | Security / app.js             | Any socket can fire game-state-changing settings events for a game they're not in           |
| 5   | Add targeted regression tests for events touched in sessions 10 and 11                      | Testing                       | Prevents session-10-style regressions from slipping through rescore                         |
| 6   | Write explicit decision on `_turn` flip: fix in session 11 or formally defer with rationale | Debt / clausewitzian-rules.ts | Documented-but-deferred debt must be decided before session 12 quality gate                 |
| 7   | Write explicit decision on `activeGames` accumulation: fix or formally defer                | Debt / app.js                 | Records accumulate indefinitely; fine in dev, problematic in sustained classroom deployment |
| 8   | Define session 12 quality gate criteria before session 11 begins                            | Process                       | Gate is only meaningful if "not passing" has defined consequences                           |
