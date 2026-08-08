# Test Suite Adversarial Review — Session 9

**Reviewer:** /tester (Senior QA Engineer perspective)  
**Date:** 2026-05-15  
**Scope:** Full codebase + all unit and E2E tests  
**Ruling philosophy:** Low cost for false positives; high cost for missed tests. No padding. Every finding is actionable.

---

## Executive Summary

The unit test suite is genuinely impressive in breadth. The E2E suite is severely underweight for actual gameplay. Several tests added this session are vacuous and cannot fail. One known production bug (`isFrictionBlocked` color asymmetry) is documented but not fixed. The CI runtime is bloated by 56-second perft tests. Path to 100% coverage is achievable; path to confident correctness requires substantially more work.

**Overall grade: B−**

---

## Coverage Report (current)

```
All files          | 93.37% stmts | 99.66% branch | 98.43% funcs | 93.37% lines
 game/fog.ts       |   100%       |   100%        |  91.66%      |  100%
 game/friction.ts  |   100%       |   100%        |   100%       |  100%
 game/piece-config |   100%       |   100%        |   100%       |  100%
 game/rectify.ts   |   100%       |   100%        |   100%       |  100%
 game/victory.ts   |   100%       |  97.22%       |   100%       |  100%  (line 103)
 lib/clausewitzian |   100%       |   100%        |   100%       |  100%
 test/perft-oracle |     0%       |   100%        |   100%       |    0%  (by design)
```

**The 93.37% overall is misleading.** Strip out `perft-oracle.ts` (a dev tool, not a test target) and the game logic surface is essentially 100% lines/statements/branches. This looks great. Don't be fooled — coverage says lines were executed, not that bugs would be caught.

---

## Grades by Module

### 1. `game/fog.ts` — Unit Tests

**Grade: B+**

**What's good:**

- 151 tests, all boundary corners covered, jamming × sight interactions well-tested
- Round-trip property test for squareToGridIndex ↔ gridIndexToSquare is the right instinct
- No-king FEN recovery tested
- Black attacker branch (line 171) now covered

**Real gaps:**

- **91.66% function coverage**: One function is never invoked. Based on v8 internals this is the anonymous arrow `(raw) => new Move(tempGame, raw)` inside `getMoves` on the throw-recovery path. When `getMoves` throws, it returns `[]` and the `.map()` callback never fires. This callback IS executed in normal tests — so v8 is counting the specific callback instance inside the try block separately from the one that executes. Low practical value to fix, but `/* v8 ignore next */` on that arrow would clean it up.
- **`getMoves` strips castling rights** (`fields[2] = '-'`): No test verifies that a position with castling rights available produces the SAME fog visibility as one without (since the fog code loses castling moves in `allTheirMoves`). A king-side castling move could change threat visibility. This is a semantic gap, not a coverage gap.
- **`getVisibleGrid` for black player**: Most tests use `'white'`. The black-perspective computation is symmetric in theory but only partially exercised. Specifically: the `isOwn` check for black (`grid[i][j] === grid[i][j].toLowerCase()`) would treat a `-` dash character as "own" since `'-' === '-'.toLowerCase()`. The `if (grid[i][j] === '-') continue` guard fires first, so it's safe — but this is fragile and no test exercises a grid with mixed case pieces from black's perspective simultaneously.
- **`isThreatening` / `isThreatened` with en-passant**: Tests added, but they synthetic-construct the move object instead of deriving it from `getMoves`. If chess.js changes how ep flags are set, these tests remain green while the production path breaks.

---

### 2. `game/friction.ts` — Unit Tests

**Grade: B**

**What's good:**

- `resetFriction()` now tested
- Seeded `_frictionRandom` tests cover all 6 indices deterministically
- Module-level isolation test is exactly right — ordering dependency exposed

**Real gaps:**

- **`isFrictionBlocked` color asymmetry is a known bug that is documented but not fixed.** The code at line 69 reads white caps for both colors. Tests document this behavior. But the tests pass because they document the BROKEN behavior. A student who fixes this correctly will break the current tests. The tests should instead:
  1. Assert the correct behavior (black piece uses black caps)
  2. Have a failing test for the current bug state  
     This is currently backwards — we're cementing wrong behavior.
- **`getFrictionPieceByVal` non-null assertion (`!`)**: If `currentPiece` is somehow invalid (e.g., serialization round-trip, network payload), `find()` returns `undefined`, the `!` suppresses the type error, and `frictionKey` is `undefined`. Then `sourceType.toLowerCase() === undefined` is `false` → no friction. Silent incorrect behavior. No test for this path.
- **`setCurrentFrictionPiece(null)` / `setCurrentFrictionPiece(undefined)` path**: The method calls `getNextFP()` when fp is null/undefined. No test exercises the null-trigger path.
- **Concurrency / instance isolation**: `createFrictionState()` is tested, but there's no test that two simultaneous games with different friction states don't interfere. This is the whole point of the FrictionState class.

---

### 3. `game/victory.ts` — Unit Tests

**Grade: B−**

**What's good:**

- 81 tests, all 4 VCs tested
- `checkScores` multi-capture accumulation tested
- Default/exhaustiveness guards tested (socket bypass scenario)

**Real gaps:**

- **LINE 103 UNCOVERED BRANCH**: `theirOutcome = oppScores.PIECES > myScores.vcPieces ? 'VICTORY!' : 'NO Victory!'`. The `'NO Victory!'` branch (opponent has fewer or equal pieces) is never executed. Every Most Pieces `theirOutcome` test sets `oppScores.PIECES` to a value greater than `myScores.vcPieces`. There is no test where `oppScores.PIECES ≤ myScores.vcPieces` with `oppScores.Condition = 'Most Pieces'`. Fix: add `showVictories(myScores, oppScores({ Condition: 'Most Pieces', PIECES: 0 }), 'King Capture')` and assert `result.theirOutcome === 'NO Victory!'`.
- **`checkScores` accumulation across multiple captures**: No test makes 3+ sequential captures and verifies cumulative `vcMaterial`. What if there's an off-by-one in the accumulation? The code is a simple `+=` but this isn't tested.
- **`checkScores` with simultaneous capture + check**: No test covers a move that both captures a piece AND puts the opponent in check. Both `vcPieces`, `vcMaterial`, AND `vcChecks` should increment. This is a real multiplayer scenario.
- **`checkScoresPass` is barely tested**: Only that `inCheck()` increments `vcChecks`. No test that `checkScoresPass` does NOT touch `vcKing`, `vcMaterial`, or `vcPieces`.
- **`showVictories` Most Material tie**: `myScores.vcMaterial === oppScores.MATERIAL` → both get 'NO Victory!'. No tie test for Most Material (Most Pieces has tie tests but Most Material doesn't).
- **`showVictories` `myOutcome` and `theirOutcome` never return the same value for Most Pieces/Material**: Not an invariant we've asserted — should both players get 'VICTORY!' if scores are equal? They can't per the `>` operator, but this isn't documented as a test.

---

### 4. `game/rectify.ts` — Unit Tests

**Grade: A−**

**What's good:**

- 100% coverage across all metrics
- Boundary cases well-covered
- `v8 ignore` on dead code correctly applied
- Fog×rectify integration test added

**Real gaps:**

- **`rectifyIllegalMoves` rook non-H/V branch**: Line 186 `console.error(...)` path fires when a rook move is neither horizontal nor vertical. This is geometrically impossible for valid chess moves, but the code handles it. No test for this defensive path. Low priority but it emits an error; a student debugging might see it and panic.
- **`diagonalDirection` when `rowDiff === 0` and `colDiff` is any sign**: The function returns `'dl'` by default when none of the first 3 conditions match. This default is only reached when `rowDiff >= 0 && colDiff <= 0` — but `rowDiff = 0, colDiff = 0` would be a no-move, geometrically impossible when called from `rectifyIllegalMoves`. Still, the `'dl'` default is a silent wrong answer for an impossible input. No test.
- **Double-block scenario**: No test where the blocker's backup square is ALSO occupied, making both `game.move()` calls fail. The code handles this (returns `true` when `game.move()` returns null), but only the single-block case is tested.

---

### 5. `lib/clausewitzian-rules.ts` — Unit Tests

**Grade: A−**

**What's good:**

- 100% coverage after this session's additions
- `put()`/`remove()` bug fixed AND tested
- `undo()` null path tested
- Pass-in-check catch branch tested
- Friction-at-app-layer architecture documented in test

**Real gaps:**

- **`forceEnd()` direct behavior**: We test `game_over()` after `set_max_move_number(n)` + moves, but `forceEnd()` sets `maxMoveNumber = moveNumber - 1`. No test verifies `game_over()` returns `true` IMMEDIATELY after `forceEnd()` without any further moves.
- **`set_move_number()` public API**: Exists (used by fog/victory modules). No test.
- **`moves({ verbose: true })` overload**: The verbose overload returns `Move[]` instead of `string[]`. No test that the returned objects are actually `Move` instances with `.from`, `.to`, `.san` properties.
- **`_scanKings()` after `put()` of a non-king piece**: We test `put(king)` updates kings. We don't test that `put(pawn)` does NOT change kings state.
- **`_updateKingsAfterMove()` when king moves (not captures)**: The `move.piece === 'k'` branch updates `kings[color]`. No explicit test that moving the king (not capturing) updates `getKings()` to the new square.
- **`undo()` of a pass move**: Returns `'passed'` string, not a `Move` object. No test for this specific return value (only chess move undos are tested).
- **`game_over()` when `moveNumber === maxMoveNumber`**: Correctly returns `false` (using `>`). We have this test. But `moveNumber === maxMoveNumber + 1` (one over) returning `true` — also tested. Good. The boundary is solid.

---

### 6. `src/lib/perft.test.ts` — Performance Regression

**Grade: C**

**What's good:**

- Baseline locked in for depths 1-3 from starting position
- 5-run determinism checks confirm no randomness
- Standard chess cross-check at depths 1-2 verified

**Problems:**

- **CRITICAL: Test suite takes 56 seconds.** The depth-3 perft runs 25 seconds alone. Five 5-run determinism checks at depth 2 add another ~20 seconds. This is unacceptable for a unit test suite. CI will hate this. Fix: move depth-3 tests and 5-run depth-2 tests to a separate `perft.slow.test.ts` or `test:perft` script. The fast suite should run in <5 seconds.
- **Mid-game position depth 2 determinism takes 18 seconds**: Same issue. Move to slow suite.
- **No depth-3 regression anchor for mid-game position**: We check determinism but don't lock in the absolute count. If a move generation bug only manifests from non-starting positions, we won't catch it.
- **`perftNoPass` is identical to `perft`** (confirmed): This is correct behavior and documented, but the `perftNoPass` function is dead code that adds runtime without value. Remove it or have it assert `perft(game, depth) === perftNoPass(game, depth)` only — don't run them separately.
- **Symmetry test was removed**: The original design included a symmetry check. Its removal was correct (mirrored FEN was broken) but no replacement exists. The invariant that move counts are symmetric for symmetric positions is worth testing — just needs a correct FEN.

---

### 7. E2E Test Suite Overall

**Grade: C+**

**Score by file:**

| File                    | Tests | Grade | Key Issue                                   |
| ----------------------- | ----- | ----- | ------------------------------------------- |
| login-lobby.spec.ts     | 26    | B     | Good coverage of lobby flows                |
| setup.spec.ts           | 38    | B     | Good, king validation added                 |
| game-play.spec.ts       | 19    | D     | **Zero real moves. All Pass/Resign only.**  |
| game-mechanics.spec.ts  | 17    | B−    | Good but friction test is non-deterministic |
| drag-approaches.spec.ts | 1     | D     | Single test, headless only, no captures     |
| drag-headed.spec.ts     | 5     | B     | Headed tests cover capture drag             |
| king-capture.spec.ts    | 2     | F     | **Both tests skipped or trivial**           |
| pgn-replay.spec.ts      | 3     | A−    | Excellent — 163-move replay with FEN checks |
| spectator.spec.ts       | 7     | D     | **Written this session but never run**      |
| error-flows.spec.ts     | 9     | D     | **Several tests are vacuous (see below)**   |

**The single biggest gap in the entire test suite:** `game-play.spec.ts` has 19 tests and not one of them moves a piece on a real board. The move-validation → fog-update → score-update pipeline — the core game loop — is **completely untested at E2E level**. Every game-play E2E test uses Pass or Resign only. A complete regression in move validation would not be caught by any E2E test.

---

### 8. Vacuous Tests (Must Fix)

**Grade: F — these tests cannot fail**

The following tests added this session are worthless. They will pass regardless of what the code does. JK's rule: "each test should add value."

**`error-flows.spec.ts` — vacuous tests:**

```ts
// ALWAYS PASSES — asserts (url includes '/login') OR (url includes '/lobby')
// These are the only two possible outcomes. The test is a tautology.
test('very long username (500 chars) — does not crash the server or UI', async ({ alice }) => {
  // ...
  const url = alice.url();
  expect(url.includes('/login') || url.includes('/lobby')).toBe(true);
});
```

```ts
// ALWAYS PASSES — `somethingHappened || bobUrl.includes('/lobby')`
// simplifies to `true` because if somethingHappened is false,
// then bobUrl.includes('/lobby') must be true (the only other state).
test('duplicate username — second login as same name is rejected or warned', async ({
  alice,
  bob,
}) => {
  // ...
  const somethingHappened = !bobUrl.includes('/lobby') || !aliceUrl.includes('/lobby');
  expect(somethingHappened || bobUrl.includes('/lobby')).toBe(true);
});
```

```ts
// XSS test: only runs the XSS assertion IF the login succeeded.
// If login fails (stays on /login), xssExecuted is never checked.
// A broken XSS guard that also breaks login would pass this test.
test('XSS name — script tag is rendered as text, not executed', async ({ alice, bob }) => {
  // ...
  if (alice.url().includes('/lobby')) {
    const xssExecuted = await alice.evaluate(() => window.__xss);
    expect(xssExecuted).toBeFalsy();
  }
  // If NOT in lobby, test passes silently. XSS was never checked.
});
```

**What these tests should do instead:**

- Long name: assert a specific max-length cap is enforced (e.g., name is truncated to N chars in the lobby player list, or the server rejects names > N chars with a specific error)
- Duplicate name: implement server-side duplicate detection, assert the second user sees a specific error message, assert the first user is NOT affected
- XSS: assert the test always reaches the assertion — either login fails with a validation error (preferred) or login succeeds and the DOM contains the string as literal text (use `textContent` not `innerHTML`)

---

### 9. Missing Tests — High Value, Not Yet Written

**Priority 1 — These guard against real production bugs:**

1. **E2E: Real piece move** — drag white pawn from e2 to e4, assert board updates for both players, assert move appears in score panel. This is the most important missing test.

2. **E2E: Fog update after real move** — move a rook into range of an opponent piece; assert opponent piece becomes visible in the moving player's fog view. Core Clausewitzian mechanic, entirely untested.

3. **E2E: Score accumulation on capture** — make a capture, assert vcMaterial/vcPieces incremented in the UI.

4. **E2E: King capture ending game** — the king-capture.spec.ts is skipped. This is a P1 bug with no live regression guard. Fix S-05 first (selector broken), then un-skip king-capture.

5. **Unit: `victory.ts` line 103** — `oppScores.PIECES ≤ myScores.vcPieces` with Most Pieces VC → `theirOutcome = 'NO Victory!'`. One-line fix.

6. **Unit: Most Material tie test** — `vcMaterial === oppScores.MATERIAL` → 'NO Victory!'. Not tested.

7. **Unit: `checkScores` capture + check simultaneously** — both `vcPieces` and `vcChecks` must increment.

8. **Unit: `forceEnd()` immediate effect** — `game_over()` returns `true` immediately after `forceEnd()` with no additional moves.

9. **Unit: `undo()` of a pass move returns `'passed'`**.

10. **Unit: `moves({ verbose: true })` returns `Move` objects with correct structure**.

**Priority 2 — Correctness gaps that could cause silent bugs:**

11. **Unit: `isFrictionBlocked` bug fix** — Fix the color asymmetry, update tests to assert correct behavior. Do not cement wrong behavior with passing tests.

12. **Unit: `getFrictionPieceByVal` with invalid value** — should throw or return undefined predictably. Document and test.

13. **Unit: `getMoves` with castling-rights FEN** — assert that castling moves (O-O, O-O-O) are NOT in the returned move list (because `fields[2] = '-'` strips castling rights). Document this as intentional limitation with a test.

14. **Unit: `checkScores` with missing caps key** — currently throws. Add a guard in the source and test graceful degradation, not crash.

15. **E2E: Game Settings changes persist to gameplay** — change maxTurns to 3, play 3 rounds, assert game ends. Currently we test that the modal shows the right value but never that the game actually terminates at the configured limit.

16. **E2E: Player 2 turn counter regression** — regression test for the `useGameEvents setMoveNumber` bug. Both players' turn counters must show the same value after each move.

17. **E2E: Spectator real-time board update** — verify the spectator's board actually reflects move state, not just that the page doesn't crash.

**Priority 3 — Exhaustiveness:**

18. **Property-based tests using fast-check**: `squareToGridIndex`, `gridIndexToSquare`, `getPieceCaps`, `checkScores` cumulative invariants (vcMaterial always non-negative, vcPieces always non-negative, vcChecks always ≥ 0). The round-trip test we have is good but not exhaustive.

19. **Game settings combinatorial tests**: We've never tested `viewRange=0` (blind pieces), `viewRange=8` (full-board visibility), `sightStrength=0` (always jammed), `jammingValue=0` (never jams) in combination.

20. **Random-play E2E (5 seeds)**: Designed, never implemented.

21. **Friction integration at the socket layer**: Friction is "documented as app-layer" — but no E2E test verifies that a friction-blocked piece actually can't move in a live game. If the socket handler stops calling `isFrictionBlocked`, we wouldn't know.

---

### 10. Tool Assessment

| Tool                      | Status      | Grade | Notes                                                                                                                                                              |
| ------------------------- | ----------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vitest                    | Configured  | A     | Good. Correct tool.                                                                                                                                                |
| Playwright                | Configured  | B+    | Well-set-up, workers=1 is right                                                                                                                                    |
| v8 coverage               | Configured  | B     | Works. `term-missing` recommended for CI                                                                                                                           |
| fast-check                | **Missing** | —     | Property-based testing not installed. Should be.                                                                                                                   |
| mutmut / stryker          | **Missing** | —     | No mutation testing. Unknown if tests catch bugs vs just execute code.                                                                                             |
| Fairy-Stockfish           | Wired up    | B−    | Binary not installed. Perft oracle can't run.                                                                                                                      |
| MSW (Mock Service Worker) | **Missing** | —     | No way to test socket events in isolation without a live server. Consider for unit-testing React hooks that consume socket events (useGameEvents, useSetupEvents). |

**Recommended additions:**

- `vitest-stryker` or standalone Stryker for mutation testing — run targeted on `victory.ts`, `fog.ts`, `clausewitzian-rules.ts`
- `fast-check` for property-based tests — install now, add to piece-config, squareToGridIndex, checkScores
- MSW or socket.io mock for testing React hooks in isolation without spinning up the full server

---

## Path to 100% Coverage

### Unit coverage (already near 100%):

| Gap                   | Fix                                                                                                    | Effort |
| --------------------- | ------------------------------------------------------------------------------------------------------ | ------ |
| `victory.ts` line 103 | One `it()` with PIECES ≤ vcPieces                                                                      | 5 min  |
| `fog.ts` 91.66% funcs | `/* v8 ignore next */` on map callback arrow                                                           | 2 min  |
| `perft-oracle.ts` 0%  | Add unit test for `isEngineAvailable()` returning false; mock the spawn call for a one-happy-path test | 30 min |
| `utils/fenUtils.js`   | Check if it appears in coverage — may be excluded                                                      | 10 min |

**After these fixes: >99% across all tracked files.**

### E2E coverage — what "100%" would mean here:

E2E doesn't have a line-coverage metric. Instead, user-flow coverage. These flows have zero coverage:

| Flow                                     | File to create/update                         | Effort                   |
| ---------------------------------------- | --------------------------------------------- | ------------------------ |
| Real piece move (drag)                   | game-play.spec.ts                             | 2h                       |
| Fog update after move                    | game-play.spec.ts                             | 1h                       |
| Score accumulation                       | game-play.spec.ts                             | 1h                       |
| King capture end                         | king-capture.spec.ts (un-skip after S-05 fix) | 4h (need S-05 fix first) |
| Friction blocks move (live game)         | game-mechanics.spec.ts                        | 2h                       |
| Turn counter regression (player 2)       | game-play.spec.ts                             | 1h                       |
| Settings → game-ends at configured turns | game-play.spec.ts                             | 1h                       |
| Spectator real-time updates              | spectator.spec.ts (fix assertions)            | 2h                       |
| Random play 5 seeds                      | random-play.spec.ts (write + baseline)        | 3h                       |
| Name validation (actually enforced)      | error-flows.spec.ts (rewrite)                 | 1h                       |

**Estimated total to reach comprehensive E2E coverage: ~18 hours of implementation.**

---

## Immediate Action Items (next session plan)

**Fix now (< 30 min total):**

1. Add `victory.ts` line 103 test (Most Pieces, theirOutcome = 'NO Victory!')
2. Add `/* v8 ignore next */` to fog.ts map callback to clear function coverage
3. Delete or rewrite the 3 vacuous error-flows tests
4. Move perft depth-3 and 5-run depth-2 tests to `test:perft:slow` — CI shouldn't wait 56 seconds

**Fix this session:** 5. Fix `isFrictionBlocked` color asymmetry — update the code, update the tests to assert correct behavior 6. Add `checkScores` capture-plus-check simultaneous test 7. Add Most Material tie test 8. Add `undo()` of pass → `'passed'` test 9. Add real piece move E2E (highest value missing test)

**Plan for next two sessions:** 10. Install fast-check, add property-based tests for pure functions 11. Fix S-05 selector, un-skip king-capture E2E 12. Random-play E2E baseline (5 seeds) 13. Stryker mutation audit on victory.ts and fog.ts

---

## Questions for JK

1. **`isFrictionBlocked` color asymmetry** — is this a known design choice ("black pieces use white caps") or a bug? If design choice, add a comment. If bug, fix it now before tests cement wrong behavior.

2. **`checkScores` crash on missing caps** — the test documents it throws. Should there be a guard in the source? What's the correct behavior when a piece type isn't in `pieceCapabilities`?

3. **E2E real moves** — drag in headless mode requires `window.__onPieceDrop`. Are there positions in the current E2E setup where `__onPieceDrop` is wired correctly to test a real capture? Or do we need headed mode for all capture tests?

4. **Perft slow tests** — should perft.test.ts be excluded from the default `npm test` run and only run in a separate `npm run test:perft`? 56 seconds is too slow for a default watch loop.

5. **S-05 fix** — is this scheduled or deferred? King-capture E2E and Game Settings E2E both block on it.

---

_Report written to: `docs/test-review-session9.md`_  
_Next step: use this as the plan input for Session 10 (security review) and Session 11 (manual + auto bug hunt)._
