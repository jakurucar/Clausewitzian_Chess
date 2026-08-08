# Matriarchy QA Synthesis Report

## Clausewitzian Chess Test Suite

### Date: 2026-05-17

---

## Facilitator's Opening

Three independent voices looked at the same test suite from different angles and arrived at the same diagnosis: the game logic unit tests are genuinely strong, and the E2E and infrastructure layers are not keeping pace. That convergence is not a coincidence — it reflects a structural imbalance in where testing effort has been concentrated. The game modules (`fog.ts`, `friction.ts`, `victory.ts`, `rectify.ts`, `clausewitzian-rules.ts`) now have near-complete unit coverage with meaningful mutation testing in the two most critical files. That is real, earned progress.

But the gaps that remain are load-bearing. The absence of server-side test coverage means that every auth guard, disconnect handler, and game lifecycle event written in sessions 10–11 exists on a foundation with no regression net. The vacuous and structurally broken tests — a handler clone masquerading as a hook test, E2E assertions that cannot logically fail, property tests that exercise a fixed set of three values — do not just leave gaps; they actively mislead. A suite that passes but cannot catch known regressions is more dangerous than a suite that honestly shows 60% coverage, because it suppresses urgency. Taken together, the three clans' findings paint a picture of a B-range suite that could reach A with targeted, disciplined work on a small number of high-leverage fixes.

---

## Points of Consensus

These findings were raised by two or more clans independently. They carry the highest signal.

### 1. Server-side (app.js) has zero test coverage — all clans

Clan A notes that `useGameEvents` tests a hand-rolled clone of the handler, not the real hook. Clan B identifies that real piece moves have never been executed through the full socket pipeline in an E2E test. Clan C is most explicit: all socket event handlers in `app.js` — resign, move, gameover, comparescores, kingcapture, readyup, tolobby, and the newly-added auth guards — have zero regression test coverage at any level. Every auth fix from sessions 10–11 is currently untestable without a live server and manual testing.

### 2. The E2E suite does not test the core game loop — Clans A and B

No E2E test fires a real piece move from one player and verifies the opponent's board state updates. The closest approximation is a test that confirms a `__onPieceDrop` hook exists — not that a move completes. This is the most important missing test in the entire suite.

### 3. Vacuous and structurally non-failing tests are present — Clans A and B

Clan A identifies that `useGameEvents.test.ts` tests a hand-written clone of the production handler, rendering its 10 tests structurally invisible to real regressions. Clan B identifies multiple E2E assertions that cannot logically fail: the rectify test that accepts two outcomes when one is the correct regression guard; the spectator "navigate away and back" assertion that is a logical tautology; the score panel test gated behind a `count() > 0` check that escapes via annotation if the selector matches nothing. These tests pass, but they do not test.

### 4. Property tests are parameterized tests in fast-check clothing — Clans A and C

Multiple "property" tests use `fc.constantFrom(...)` over three to six known inputs, or `fc.constant(null)` with `numRuns: 1`. These exercise fixed, pre-determined cases. They do not benefit from fast-check's shrinking, generative exploration, or failure-minimization. They are `it.each()` tests with extra runtime overhead.

### 5. Mutation testing is incomplete — Clans A and C

`victory.ts` has zero mutation survivors (confirmed by Stryker). `fog.ts` has 21 claimed-equivalent survivors — several of which are debatable. The remaining four modules (`friction.ts`, `rectify.ts`, `clausewitzian-rules.ts`, `piece-config.ts`) have never been subjected to mutation testing. Two tie-case mutations (Most Pieces `>` → `>=`, Most Material `>` → `>=`) are noted as surviving in findings from Clans A and C, though the independent audit (session 10+) shows victory.ts reaching 100% mutation score, suggesting these were fixed. Clans A and C flagged them as still at risk in their reviews — the exact session boundary matters for resolving this discrepancy; it is preserved here as raised.

### 6. No CI artifact or lcov coverage output — Clans A and C

There is no `lcov` or JSON coverage reporter configured. No CI artifact is produced. Coverage numbers are visible locally but not tracked over time, not integrated with any tooling, and not verifiable in a PR review context.

### 7. Username collision risk in E2E from static "Alice"/"Bob" naming — Clans A and B

Error-flows, game-play, setup, spectator, and king-capture specs all use static usernames. Socket disconnect cleanup is asynchronous. On a CI runner that runs tests faster than server-side cleanup completes, these collide. `game-mechanics.spec.ts` uses unique suffixes — that pattern exists in the codebase but is not applied consistently.

---

## Clan A: Unit/Integration Voice

**Overall grade: B−**

Clan A's focus was the quality of unit and integration tests as regression instruments. Key findings:

1. **`useGameEvents.test.ts` tests a hand-written clone of the production handler, not the production handler itself.** The test file defines `makeOnMove()` — its own re-implementation of the handler logic. Any divergence between this copy and the real `useGameEvents.js` (a reordering of operations, a new null guard, a bug) is invisible to the test suite. The 10 tests are well-structured as unit tests of the copy; the copy-vs-reality gap is the fatal structural defect.

2. **Property tests use `fc.constantFrom` over fixed small sets.** Properties 2, 7, 8, 9, and 11 exhaust their input space immediately — they are `it.each()` tests. `fc.constant(null)` with `numRuns: 1` is a single unit test. Fast-check's shrinking value is unrealized.

3. **`fog-integration.test.ts` tests only static FEN positions.** No test drives fog computation through a real move sequence on a `ClausewitzianRules` instance. The fog module is tested at the snapshot level; the pipeline (move → updated FEN → fog recalculated) is not exercised.

4. **Friction-rectify integration loop is incomplete.** Tests confirm orthogonality but never close the loop: pawn friction-blocked → pawn rectify → commit to real board is untested as a full cycle.

5. **Interleaved pass+real-move undo ordering is absent.** `pass → real move → undo(real) → undo(pass)` is not tested. The inverse exists. This is a documented gap in `behavior-specs.md`.

6. **`getPieceCaps` returning `undefined` has no downstream crash test.** The behavior is documented and asserted as acceptable; what happens downstream when a consumer receives `undefined` is not tested.

7. **Victory tie mutations survive (at time of review).** `Most Pieces` and `Most Material` tie-case mutations (`>` → `>=`) were flagged as not caught by the suite at the time of Clan A's review.

8. **`rectify.ts`: pawn 1-square advance relaxing to rank 1 triggering spurious promotion is untested.**

9. **`useGameEvents.test.ts`: `move()` returning null (failed move) leaves store unchanged — untested path.**

10. **`pipeline.integration.test.ts` friction sync test has a manually-maintained counter reset.** Structurally fragile — if the reset convention drifts, the test becomes unreliable without warning.

**What Clan A acknowledges is working well:** The game logic modules individually are among the best-tested code in the project. `fog.ts` (215 tests), `victory.ts` (116 tests, 100% mutation score), `clausewitzian-rules.ts` (172 tests with private API canary tests) represent genuine, disciplined work. `pipeline.integration.test.ts` is called out as the best integration test in the suite.

---

## Clan B: E2E Voice

**Overall grade: B−**

Clan B's focus was the E2E suite as a regression guard for user-visible behavior. Key findings:

1. **Static username pollution creates real collision windows on CI.** Error-flows, game-play, setup, spectator, and king-capture all use "Alice"/"Bob". Server-side socket disconnect cleanup is asynchronous. `game-mechanics.spec.ts` uses unique suffixes — this pattern exists but is not applied consistently.

2. **The rectify E2E test accepts two outcomes (`snap-back OR d1`).** The `void` on line 719 means neither outcome is verified. A regression where rectify always snaps back (incorrect behavior) passes this test.

3. **`spectator.spec.ts` "navigate away and back" final assertion is a logical tautology.** `emptyState.isVisible() || liveGame.isVisible()` covers every possible state — this test cannot fail regardless of what the code does.

4. **`game-play.spec.ts` T-02 "Both win" asserts `/Victory/i`.** This regex matches "Victory condition:" text in the score strip, not the game-over modal. Wrong element targeted.

5. **`game-play.spec.ts` `play page renders Friction panel` asserts `.cw-friction` is visible at mount.** `currentFrictionPiece` is null at mount; this element only renders when truthy. The test either always fails or is testing a different element than intended — both outcomes mean this test is unreliable.

6. **`setup.spec.ts` has 30+ tests all using "Alice"/"Bob" with no unique naming.** Server-side cleanup is the only guard against collisions.

7. **Black-captures-white-king is untested in `king-capture.spec.ts`.** Only the white-captures-black path is exercised.

8. **Pawn promotion end-to-end has never been exercised at E2E level.**

9. **`drag-approaches.spec.ts` has dead helper functions** (`runKingMarch`, `dragPieceKeyboard` defined but never called). Should be expanded or deleted.

10. **Multiple `game-play.spec.ts` tests with 50-iteration loops lack explicit `test.setTimeout`.** These tests are within 5 seconds of the default 30-second limit on slow CI runners.

**Additional critical finding from Clan B:** The single biggest gap in the entire E2E suite is that `game-play.spec.ts` has no test that moves a piece on a real board. Not one of its 23 tests fires a real piece move and verifies the opponent's view updates. The move-validation → fog-update → score-update pipeline — the core game loop — has zero E2E coverage. A complete regression in move validation would not be caught by any E2E test.

---

## Clan C: Infrastructure/Coverage Voice

**Overall grade: C**

Clan C's focus was the testing infrastructure, configuration, server-side coverage, and mutation resistance. Key findings:

1. **All server auth guards have zero regression test coverage.** `userId` mismatch checks on resign, move, gameover, comparescores, kingcapture, readyup, and tolobby have no tests at any level. Every security fix from sessions 10–11 could be silently reverted without detection.

2. **`settingsResolve` (`useTheirs`/`split`/`useStandard`) has zero tests at any level.** This is identified as the most complex server-side logic in the codebase — three-way branch resolution of conflicting game settings between two players.

3. **`vitest.config.ts`: `test:all` is identical to `test`.** Two scripts doing the same thing. The `test:slow` glob is broken on Windows (PowerShell does not expand shell globs passed to Vitest).

4. **No mutation testing infrastructure for four of six game logic modules.** Stryker is not installed or configured for `friction.ts`, `rectify.ts`, `clausewitzian-rules.ts`, or `piece-config.ts`.

5. **`perft-oracle.ts` is included in the coverage path.** It contributes 0% statement coverage, poisoning the aggregate metric. It should be excluded via `coverage.exclude`.

6. **No `lcov` or JSON coverage reporter.** No CI artifact is produced. Coverage is not tracked over time.

7. **`playwright.config.ts`: `expect.timeout 5s` is effectively dead.** All meaningful E2E assertions override it with longer timeouts.

8. **No `screenshot-on-failure` configured in Playwright.** CI failure investigation requires local reproduction.

9. **Most Pieces tie-case mutation survives (at time of Clan C review).** `>` → `>=` in `showVictories`.

10. **Most Material tie-case mutation survives (at time of Clan C review).** Same pattern.

11. **`diagonalDirection` default return `'dl'` branch is a silent wrong answer** for geometrically unreachable inputs (`rowDiff=0`, `colDiff≤0`). No test documents this as intentional dead code and no `/* v8 ignore */` annotation is present.

12. **`squareToGridIndex` mutations survive.** Confirmed gap from the session 7 gap list — no direct tests.

13. **`FrictionState` module-level default can be accidentally reset by `exportedresetFriction()`.** The contract between module-level and instance-level state is confusing; no test documents the distinction.

14. **At least 20+ `app.js` socket handlers have zero E2E or integration test coverage.**

15. **Cross-mechanic interaction tests (fog×friction, friction×rectify in a real game context) are fully absent.** These are the defining mechanics of Clausewitzian Chess. Their interaction in a live game has never been tested end-to-end.

---

## Minority Views (Preserved)

These findings were raised by a single clan and were not echoed by others. They are preserved on record.

**Clan A only:**

- `fog.ts` Chebyshev vs. Euclidean viewRange distinction: a switch from `<=` to Euclidean distance would silently break fog. No test guards this invariant.
- `getMoves` with castling rights: the test verifies castling moves are absent (stripped) but does not verify whether castling-rights presence would have changed threat visibility — a semantic gap, not a coverage gap.
- `fog.ts` `getVisibleGrid` for black player: the `isOwn` check `grid[i][j] === grid[i][j].toLowerCase()` would treat `-` as "own" — safe because the `'-'` guard fires first, but fragile. No test exercises a mixed-case grid from black's perspective simultaneously.
- `clausewitzian-rules.ts` `moves({verbose: true})`: the test may exercise the standard chess.js `move()` path rather than the `_makeMove` pseudo-legal path. A regression where `_makeMove` stops updating history would not break this test.
- `clausewitzian-rules.ts` `move({promotion: 'k'})` returning null: fragile single-point canary — if chess.js changes validation this is the only guard.
- `rectify.ts` mock adapter gap: all `rectifyIllegalMoves` tests use a mocked `game` adapter, not the real rules engine. Behavior could differ around `game.move()` returning null vs. throwing.
- `perft.test.ts` mid-game depth-3 anchor has `// TO BE FILLED` — it is a self-referential consistency check, not a true regression anchor.

**Clan B only:**

- `drag-approaches.spec.ts` dead helpers are a maintenance hazard — `runKingMarch` and `dragPieceKeyboard` are defined but never called.
- `game-play.spec.ts` 50-iteration loops without `test.setTimeout` — flakiness risk on slow CI runners.
- Promotion end-to-end is entirely unexercised at E2E level.

**Clan C only:**

- `test:slow` glob broken on Windows — this is a platform-specific infrastructure failure that affects JK's local environment.
- `playwright.config.ts` `expect.timeout 5s` is effectively dead — purely cosmetic config.
- No screenshot-on-failure in Playwright — CI debugging friction.
- Visual regression tests, load tests, and reconnection tests are entirely absent (noted as out of scope for this session but flagged for completeness).

---

## Elder's Long View

_Spoken as the Elder — the voice of long-term consequence and unrepresented stakeholders._

Six months from now, the people who will encounter these gaps most painfully will not be the reviewers who wrote these reports. They will be the students.

A student maintainer submitting a PR to add a new victory condition will find a test for the same-named function in `useGameEvents.test.ts` — and they will trust it. They will assume that if the tests pass, their change is safe. They will not know, unless they read the source carefully, that the test validates a hand-rolled copy of the function they just changed. Their PR merges. The behavior they changed is invisible to the suite. Six months later, someone notices that moves are occasionally not being applied correctly. No one remembers the PR. The test still passes.

That is the second-order consequence of the `useGameEvents` clone: it creates false confidence precisely where the highest-traffic code path lives. The move handler is the core loop of the game. Testing a copy of it is not a minor gap — it is the most structurally important fix in this entire report.

The second thing I want to name is the server-side coverage vacuum. Thirty or more socket handlers have no tests. The auth guards added in sessions 10 and 11 are security properties — they prevent a player from resigning someone else's game, from forging a move on behalf of their opponent. These are exactly the properties that students will accidentally remove when they refactor a handler for a new feature. Auth guards look like dead code to someone who doesn't know the threat model. Without a test that says "if user A tries to resign user B's game, the server must reject it," that guard disappears quietly. This is not a theoretical risk. It is a pattern that repeats in student codebases with no regression coverage.

`settingsResolve` deserves a separate mention. It is the most complex server logic in the project. It has no tests. It is not decomposed into testable units. A student adding a fourth resolution strategy will be writing code with no floor beneath them.

What will be embarrassing in a live demo: the rectify E2E that accepts snap-back-OR-d1 as equivalent outcomes. If rectify regresses to always snap back, the demo runs, the pieces move, nothing crashes — and the critical Clausewitzian mechanic is silently broken. The demo looks fine. The game is wrong.

What will be confusing to a student: the `FrictionState` module-level default and the instance-level state living side by side with no documented contract. `exportedresetFriction()` touching the module-level default while instances are live is the kind of subtle statefulness that causes intermittent test failures that disappear on re-run. Students learn the wrong lesson: "tests are flaky, that's just how it is."

What the suite gets right that should be honored: the pipeline integration test is genuinely excellent. It tests two in-process rules instances communicating move state, verifies FEN parity across both sides, checks turn flips, and deep-equals king state across instances. That is the right model for what integration tests should do. The mutation testing on `victory.ts` — 100% mutation score — is the right standard for what correctness means. These two things should be treated as the template for what gets built next, not as exceptions.

The one thing I ask be honored going forward: every new socket handler must arrive with at least one test that verifies its rejection path, not just its happy path. The codebase is a teaching artifact. What it teaches about security properties should be something a student can read in a test file, not just in a comments thread.

---

## Prioritized Action List

| Priority | Finding                                                                         | Clan(s) | Fix Complexity                                                        | Why it matters                                                                 |
| -------- | ------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| P1       | `useGameEvents.test.ts` tests a clone, not the real hook                        | A, C    | Medium — export handler factory, rewrite 10 tests                     | Most-trafficked code path. Tests pass while real regressions are invisible.    |
| P2       | No E2E test exercises a real piece move through the full socket pipeline        | A, B, C | High — 2–3h, requires `hookDrop` + opponent state assertion           | Core game loop has zero E2E regression guard.                                  |
| P3       | All socket auth guards have zero regression coverage                            | C       | High — requires either integration harness or E2E scripts             | Every session 10–11 security fix can be silently reverted.                     |
| P4       | `settingsResolve` has zero tests                                                | C       | High — complex server logic, needs unit decomposition                 | Most complex server function, no floor beneath student contributions.          |
| P5       | Rectify E2E accepts snap-back OR d1 as equivalent outcomes                      | B       | Low — 30 min, remove second branch from assertion                     | Core Clausewitzian mechanic can regress silently through demo.                 |
| P6       | Spectator and error-flows assertions are logical tautologies                    | B       | Low — 30 min each, rewrite assertions                                 | These tests cannot fail under any code state.                                  |
| P7       | Static username collision risk across 5+ spec files                             | A, B    | Low — 30 min, apply unique-suffix pattern from game-mechanics.spec.ts | Real CI flakiness window; masks other failures.                                |
| P8       | Property tests are parameterized tests in fast-check costume                    | A, C    | Low-Medium — 2h, convert to `it.each()` or add real generators        | False confidence in property-based coverage; fast-check shrinking never fires. |
| P9       | `perft-oracle.ts` poisons coverage aggregate                                    | C       | Low — 5 min, add to `coverage.exclude`                                | 93.37% overall is misleading; true game logic coverage is ~100%.               |
| P10      | No lcov/JSON coverage reporter; no CI artifact                                  | C       | Low — 15 min config change                                            | Coverage not trackable over time; PR reviews blind to regression.              |
| P11      | `fog-integration.test.ts` uses only static FEN positions                        | A       | Medium — 2h, add move-sequence driven tests                           | Fog pipeline is untested; `getMoves` context never exercised in integration.   |
| P12      | `test:all` identical to `test`; `test:slow` glob broken on Windows              | C       | Low — 20 min config fix                                               | Developer ergonomics; broken scripts teach wrong habits.                       |
| P13      | Black-captures-white-king path untested in king-capture E2E                     | B       | Low — 1h                                                              | High-risk regression path with thin coverage; asymmetry in test cases.         |
| P14      | `game-play.spec.ts` T-02 asserts wrong element for "Both win"                   | B       | Low — 15 min, find correct selector                                   | Test passes for wrong reason; real game-over display can break silently.       |
| P15      | Dead helpers in `drag-approaches.spec.ts`                                       | B       | Low — 30 min, delete or implement                                     | Maintenance noise; confuses students reading the spec.                         |
| P16      | No screenshot-on-failure in Playwright                                          | C       | Low — 10 min config                                                   | CI investigation requires local reproduction.                                  |
| P17      | Cross-mechanic interaction tests (fog×friction, friction×rectify) absent        | C       | High — multiple days                                                  | Defining Clausewitzian mechanics never tested together in a live game context. |
| P18      | `squareToGridIndex` mutations survive (no direct tests)                         | C       | Low — 30 min                                                          | Known gap from session 7; coordinate mapping bug would corrupt fog.            |
| P19      | Mid-game perft depth-3 anchor is self-referential, not a true regression anchor | A       | Low — 30 min, run slow suite and pin count                            | Move generation bug at non-starting positions would not be caught.             |
| P20      | `FrictionState` module-level vs. instance-level contract undocumented           | C       | Low — 30 min, add clarifying test                                     | Source of potential intermittent test flakiness; confusing to students.        |

---

## What the Suite Gets Right

The following genuine strengths are noted and should be preserved as the template going forward:

- **`pipeline.integration.test.ts` is the best test in the suite.** Two in-process rules instances, FEN parity verified, turn flip confirmed, `getKings()` deep-equality. This is what integration tests should look like. It is the model for server-side integration work.

- **`victory.ts` with 100% Stryker mutation score is the correctness gold standard.** Every boundary condition has a catching test. The tie cases, the `NO Victory!` paths, the accumulation invariants — all covered. This is what mutation-grade testing looks like and every module should aspire to it.

- **`game-mechanics.spec.ts` unique-suffix username pattern prevents CI collisions.** Smart pattern that other specs should adopt wholesale.

- **Private API canary tests in `clausewitzian-rules.ts`** — `_epSquare`, `_halfMoves`, `_turn`, `_moves`, `_makeMove` are pinned. If chess.js 1.5+ changes these internals, a test fails immediately. This is exactly the right defense for depending on private APIs.

- **`pgn-replay.spec.ts` — 163-move Stockfish vs. Lc0 game, 0 FEN mismatches.** This is the most rigorous behavioral test in the E2E suite. It exercises the full move pipeline across a real game and locks in the result.

- **Fast/slow test split for perft** — moving the 56-second depth-3 tests to a separate suite was the right architectural call. The principle (slow tests should not block the default watch loop) should be applied everywhere it is relevant.

- **`friction.ts` source bug fix and dual verification** — the `isFrictionBlocked` color asymmetry was fixed in source and verified at both unit and integration level. That is the right workflow: fix, test the fix, test at the integration layer that the system uses the fixed behavior.

---

## Facilitator's Closing

The suite is a solid B overall — higher in game logic, lower in infrastructure and server-side coverage. The gap between "lines executed" and "bugs caught" is the central tension every finding in this report is pointing at, and it is most acute in the three places that matter most: the socket layer, the E2E core game loop, and the tests that appear to test something but cannot fail. Reaching an A across the board requires resolving the `useGameEvents` clone (one afternoon of work), adding one real end-to-end piece-move test (a half day), and building at least a minimal integration harness for socket auth guards (the hardest thing on this list, and also the most important for the codebase's long-term safety as a teaching artifact). Everything else on the priority list is important, but those three are the gate. The Elder asks that whatever else is deferred, the suite's vocabulary of what counts as a real test — not a tautology, not a clone, not a parameterized example wearing a property-based costume — be established clearly and honored consistently before new complexity is built on top of what exists.
