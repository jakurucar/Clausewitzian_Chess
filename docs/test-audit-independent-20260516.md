# Independent Test Suite Audit — Clausewitzian Chess

**Reviewer:** /tester (Senior QA, adversarial perspective)
**Date:** 2026-05-16
**Method:** Fresh read of all source and test files. No prior review documents consulted.
**Total tests found:** 895 unit/integration + 114 E2E (1 skip)

---

## Executive Summary

The suite has improved substantially in scope. Coverage numbers look excellent, test volume is high, and several genuinely good patterns exist. However, three issues prevent an A-level score:

1. **useGameEvents tests test a hand-rolled copy of the handler, not the actual hook.** Any divergence between the test's `makeOnMove` and the real `useGameEvents.js` is invisible.
2. **The score panel E2E test is functionally vacuous** — the selector never matches and the test escapes via `test.info().annotations.push()`.
3. **Property tests are mostly parameterized tests wearing a fast-check costume** — `fc.constant(null)` with `numRuns: 1` is not property-based testing.

**Overall grade: B+** (up from B− at session start; significant genuine improvement)

---

## Unit Tests — Per Module

### `game/fog.ts` — Grade: A−

**What's good:**

- 215 tests, 2,486 lines. Exhaustive boundary coverage.
- squareToGridIndex round-trip for all 64 squares.
- Castling-rights stripping documented and tested.
- Black player perspective, mixed-case grids, EP stripping all covered.
- 100% line/branch coverage (known v8 artifact at 97.5% funcs — anonymous arrow in getMoves).
- Mutation survivors argued as equivalent — plausible.

**Real gaps:**

- `getVisibleGrid` monotonicity property uses limited piece density — not realistic board coverage.
- No test for the Chebyshev vs. Euclidean viewRange distinction. A switch from `<=` to Euclidean distance would break fog without a test catching it.
- `getMoves` with castling: verifies castling moves absent, but doesn't verify downstream fog visibility differs when castling IS considered.

---

### `game/friction.ts` — Grade: A

**What's good:**

- 78 tests, seeded `_frictionRandom` for determinism, instance isolation confirmed across 3 simultaneous states.
- Source bug fixed (`toUpperCase` for black pieces) and verified at unit AND integration level.
- getFrictionPieceByVal invalid runtime value documents the non-null assertion risk.

**Real gaps:** None significant. Cleanest module in the suite.

---

### `game/victory.ts` — Grade: A

**What's good:**

- 116 tests. 100% mutation score (Stryker confirmed). Gold standard.
- Both branches of every ternary covered including previously-uncovered line 103.
- checkScores accumulation, simultaneous capture+check, checkScoresPass negative assertions solid.
- Zero vacuous tests found.

**Real gaps:**

- showVictories tie behavior documented in test names but not in behavior-specs.md. A student adding a tie-breaker could break the test without realizing they're changing a design decision.

---

### `game/rectify.ts` — Grade: A−

**What's good:**

- 75 tests, 100% all coverage metrics.
- Dead `pieceType` parameter documented via assertion test.
- Rook non-H/V console.error branch tested.
- Double-block scenario covered.

**Real gaps:**

- All tests use a mocked `game` adapter. If `rectifyIllegalMoves` is called in production with the real rules engine, behavior could differ — particularly around `game.move()` returning null vs. throwing.
- No integration test driving `rectifyIllegalMoves` through the actual Play.jsx code path.

---

### `game/piece-config.ts` — Grade: A

- 58 tests, explicit black piece values pinned, partial caps silent-undefined documented.
- No significant gaps.

---

### `lib/clausewitzian-rules.ts` — Grade: A−

**What's good:**

- 172 tests. Private API canary tests (`_epSquare`, `_halfMoves`, `_turn`, `_moves`, `_makeMove`).
- forceEnd(), load(), reset(), set_move_number() all tested.
- pass×check×move-counter interactions including catch-branch.
- EP square preservation via pass tested.

**Real gaps:**

- `moves({verbose: true})`: tests pass today, but this may exercise the standard chess.js `move()` path rather than the `_makeMove` pseudo-legal path. A regression where `_makeMove` stops updating history would not break this test.
- `move({promotion: 'k'})` returning null: fragile single-point canary — if chess.js changes validation, this is the only guard.

---

### `lib/perft.test.ts` — Grade: B+

**What's good:** Fast/slow split correct (3.5s fast suite). Near-promotion depth-2 anchor hardcoded. Kings-only symmetry test added. `perftNoPass` equality assertion genuine.

**Real gaps:**

- Mid-game depth-3 anchor has `// TO BE FILLED` comment — it's a self-referential consistency check (two runs equal each other), not a true regression anchor. A 1000-node deviation passes.
- No depth-3 test from a position with active captures in the fast suite.

---

## Integration Tests — Grade: B

### `fog-integration.test.ts` — Grade: C+

**Structural issue:** Several assertions are `expect(result.length).toBeGreaterThan(0)`. A 1-character string passes regardless of correctness. The test `white cannot see black back rank at start` uses `not.toMatch(/[rnbqkp]/i)` — correct logic, but would also pass if getVisibleFEN returned an entirely empty FEN. No positive assertion that white DOES see their own pieces in those ranks.

**What's good:** "Different from start after move" test, 7-slash separator check, no-king FEN catch-path tests are genuinely valuable.

---

### `friction-rectify.integration.test.ts` — Grade: A−

Solid. Instance isolation across 3 simultaneous states, asymmetric caps validation at integration level, reset-flow confirmed. No vacuous assertions.

---

### `pipeline.integration.test.ts` — Grade: A

Best integration test in the suite. FEN parity after moves, Bob's visible FEN verified against `getVisibleFEN(alice.fen(), 'black', caps)`, turn flips confirmed, `getKings()` deep-equals across instances. Genuine end-to-end pipeline validation.

---

### `hooks/useGameEvents.test.ts` — Grade: D

**Critical structural defect:** The test file defines `makeOnMove()` — a hand-rolled re-implementation of the handler logic from `useGameEvents.js`. The tests validate this copy, not the real hook.

If `useGameEvents.js` changes (move application order, new guard added, bug introduced), these tests do not detect it because they never import or exercise the actual hook. This is the definition of a test that executes code without testing it.

The 10 tests are well-structured _as unit tests of the copy_ — the copy-vs-reality gap is the fatal flaw. Either mount the hook with React Testing Library, or export the handler factory from `useGameEvents.js` and import it directly.

---

## Property-Based Tests — Grade: B−

**Genuinely property-based (real generative exploration):**

- Property 1: squareToGridIndex ↔ gridIndexToSquare over all 64 (i,j) pairs. Real.
- Property 6b: move+undo over all 20 legal starting moves. Real.

**Parameterized tests wearing fast-check costume:**

- Property 6a: `fc.constant(null)` with `numRuns: 1`. One input, one run. This is a single unit test. `fc.constant(null)` produces one value.
- Properties 2, 7, 8, 9, 11: `fc.constantFrom(...)` over 5 known FENs / 6 piece pairs / 4 conditions. These exhaust the space immediately — no generative exploration.

**Real impact:** Properties 2, 7, 8, 9, 11 could be replaced by `it.each()` with identical coverage. The fast-check wrapper adds overhead without the shrinking/exploration benefit.

---

## Mutation Testing — Grade: B+

**victory.ts: A** — 100% mutation score. Every boundary condition has a catching test.

**fog.ts: B−** — 21 survivors argued as equivalent. Several are debatable:

- `jammingValue > maxJamming` vs `>=`: updating max with equal value is idempotent, but means no test exercises equal-jamming boundary behavior for a third piece's visibility.
- Flag conditions (`'c'` vs `""`): the null-attackedPiece guard is the "real" check — but if chess.js changes how it encodes capture flags, the `flags.includes('c')` path is silently dead with no coverage.

**clausewitzian-rules.ts, friction.ts, rectify.ts:** Not run. Three of six game logic modules have zero mutation coverage.

---

## E2E Tests — Per Spec

### `setup.spec.ts` — Grade: A− (38 tests)

Comprehensive. Budget enforcement, marks consensus, Game Settings modal tabs, Quit Setup, color detection all covered. Minor gap: no test that Game Settings changes actually enforce at game-end (e.g., changing maxTurns to 3 actually ends the game at turn 3).

### `login-lobby.spec.ts` — Grade: A− (26 tests)

Solid. Invite flow, rescind, quick match, duplicate name rejection all tested with real assertions.

### `game-mechanics.spec.ts` — Grade: B+ (17 tests)

Unique username suffix pattern is smart — prevents server state collisions. Friction seeding and PGN replay tests are strong.

### `king-capture.spec.ts` — Grade: C+ (2 tests)

Only white-captures-black tested. No reverse (black captures white king). No dual-king scenario. No scores-display verification. Core happy path passes but coverage is thin for a high-risk regression path.

### `spectator.spec.ts` — Grade: C (7 tests)

Game appears in rail, clicking card features it — these work. But no test verifies the spectator's board state is actually correct. A spectator seeing the wrong FEN would not be caught.

### `game-play.spec.ts` — Grade: C+ (23 tests)

Improvement from D but still incomplete.

The 4 new "real piece moves" tests:

- Test 1 (`hook exposed`): calls hookDrop on empty square `h4→h5`, asserts returns false. Verifies hook exists. Does not test a real move.
- Test 2 (`waiting player blocked`): good.
- Test 3 (`turn counter via Pass`): uses Pass button, not hookDrop. Valuable P-05 regression guard, not a real piece move.
- Test 4 (`score panel`): **vacuous** — entire assertion gated behind `if (await scorePanel.count() > 0)`. The selector is documented as needing updating. If none match, test passes via `annotations.push()`. A bug breaking score display entirely passes this test.

**Single biggest remaining gap:** No test fires `hookDrop` with an actual piece and verifies the opponent's board updates.

### `error-flows.spec.ts` — Grade: B− (9 tests)

The 3 previously-vacuous tests improved:

- Duplicate name: real assertion (Bob blocked, Alice unaffected). ✓
- XSS: always evaluates `window.__xss`, always checks innerHTML if login succeeds. ✓
- Long name: still conditional escape path. If server accepts 500-char name and `getByText(/^A+$/).first()` matches nothing, `displayedName?.length ?? 0 === 0 < 500` passes. Better than before but still has an escape.

---

## What's Missing Entirely

1. **Server-side tests (app.js — 869 lines, 0 tests).** All socket event handlers, duplicate-name logic, disconnect cleanup, quickmatch pairing, spectator broadcast — completely untested.
2. **Visual regression tests.** Any CSS change, board orientation change, or fog rendering change is invisible.
3. **Load tests.** 10+ concurrent games, reconnection handling, move-spam — none tested.
4. **E2E real piece move through full pipeline.** The Elder's pipeline integration test covers two in-process rules instances — but not two browser clients communicating via actual socket.io.

---

## DoD Verification

| Criterion                                                             | Status  | Evidence                                                                                                     |
| --------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| ~360 new tests, count ≥ 1,090                                         | Partial | 895 unit + 114 E2E = 1,009. Short of 1,095 target.                                                           |
| All unit modules ≥ 99% coverage                                       | Met     | game/ and lib/ both 100% branch.                                                                             |
| E2E real piece move + fog + king-capture + spectator passing, 0 skips | Partial | king-capture passes (2), spectator passes (7). Real piece move: hook-exists test only. 1 skip (headed-only). |
| Integration layer exists and passes                                   | Met     | 4 integration files, 55 tests, all passing.                                                                  |
| Stryker 0 survivors in victory.ts + fog.ts                            | Partial | victory.ts: 0 ✓. fog.ts: 21 claimed-equivalent survivors.                                                    |

---

## Priority Fixes (in order)

1. **[10 min] Score panel E2E — remove conditional escape.** Find the actual selector in Play.jsx and hardcode it.
2. **[30 min] useGameEvents — test the real hook.** Export the handler factory from `useGameEvents.js`, import it in the test.
3. **[2h] One real piece move E2E.** `hookDrop(activePage, from, to)` → wait → read opponent `__gameStore.getState().visibleFEN` → assert it changed.
4. **[1h] King-capture reverse + scores display.**
5. **[2h] Fix fog-integration assertions.** Add positive assertions — white player's own pieces appear in correct rank positions.
6. **[30 min] Fix property test labels.** Property 6a: use `numRuns: 20` minimum with real input variation. Properties 2, 7-9: convert to `it.each()` or use real generators.
7. **[30 min] Hardcode mid-game depth-3 perft anchor.** Run slow suite, record count, pin it.

---

## Final Grade Summary

| Layer                       | Grade                              |
| --------------------------- | ---------------------------------- |
| fog.ts unit                 | A−                                 |
| friction.ts unit            | A                                  |
| victory.ts unit             | A                                  |
| rectify.ts unit             | A−                                 |
| piece-config.ts unit        | A                                  |
| clausewitzian-rules.ts unit | A−                                 |
| perft.test.ts               | B+                                 |
| Property-based              | B−                                 |
| Integration layer           | B (useGameEvents dragging it down) |
| E2E overall                 | B−                                 |
| Mutation testing            | B+                                 |
| **Overall**                 | **B+**                             |

The jump from B− to B+ is real and earned. The suite now has genuine integration coverage, real property tests (at least some), mutation testing on the two most critical modules, and the isFrictionBlocked source bug fixed and verified. The remaining issues are all fixable — finishing work, not architectural rework.
