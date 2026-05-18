# Session 12 Test Suite Scorecard — 2026-05-18

**Run date:** 2026-05-18  
**Unit tests:** 1022 passing, 1 skipped, 1 vitest IPC timeout (not a failure)  
**E2E tests:** 111 passed, 19 definitively failed, 8 flaky (recovered on retry), 2 skipped — 31.7 min  
**Coverage:** 98.29% stmts / 92.23% branches / 100% funcs  
**Mutation scores:** fog 92.34% · friction 100% · rectify 88.1% (ceiling) · victory ~97% · rules ~96%

---

## Per-File Scorecard

### Unit Test Files

| File | Grade | Passing | Key Findings |
|------|-------|---------|--------------|
| `src/lib/clausewitzian-rules.test.ts` | **A** | 100% | Good mutation score (96%); missing `move()` null-return test; no delegation proxy tests (acceptable given pipeline coverage) |
| `src/game/fog.test.ts` + `fog-integration.test.ts` | **A** | 100% | 100% mutation; zeroCaps assertion only checks "non-empty string" not actual hidden-square count; jammering sight paths rely on integration |
| `src/game/friction.test.ts` + `friction-rectify.integration.test.ts` | **A+** | 100% | Perfect mutation score; FrictionState instance isolation verified; orthogonality with fog verified — no findings |
| `src/game/rectify.test.ts` | **A-** | 100% | 88.10% mutation ceiling (all 30 survivors confirmed equivalent); missing switch-default test for unknown piece type |
| `src/game/victory.test.ts` | **A** | 100% | ~97% mutation; `checkScoresPass` with `inCheck=false` case missing |
| `src/game/settings-resolve.test.ts` | **A** | 100% | All action types covered; 100% branch coverage; clean |
| `src/lib/perft.test.ts` | **A** | 100% | `perftDivide` untested as assertion; 61s run risks CI wall-clock limits before Session 19 |
| `src/test/property.test.ts` | **A-** | 100% | Real fast-check generators (not cosmetic); `showVictories` property only checks no-throw, not semantic correctness |
| `src/test/pipeline.integration.test.ts` | **A** | 100% | Two-instance FEN sync verified; no test for move on wrong player's turn |
| `src/test/server-integration.test.ts` | **B+** | 100% | Real socket.io server + stubbed Mongo; missing `sendscores` scope fix coverage (Session 12 critical fix); `resolveSettings` stub may diverge |
| `src/hooks/useGameEvents.test.ts` | **B+** | 100% | Real handler factories (no clones); missing `makeOnOpponentDropped` stale-event guard; `.js` handler file has no TypeScript safety |
| `src/utils/fenUtils.test.ts` | **A** | 100% | Clean; edge cases for mergeFENs (both identical, all-fog) not tested |

---

### E2E Test Files

| File | Grade | Passing | Key Findings |
|------|-------|---------|--------------|
| `tests/e2e/error-flows.spec.ts` | **D** | ~9/13 | 4 failures: empty/whitespace username 30s timeout (server not blocking pre-emission?), XSS rejection (selector or server validation), disconnect mid-game (opponentdropped not reaching UI) |
| `tests/e2e/game-mechanics.spec.ts` | **D+** | ~26/35 | 6 definitive failures: CDP drag broken, fog views not populating, `__onPieceDrop` returns false/unregistered at :1144/:1215/:1444; 5 flaky (timing/friction) |
| `tests/e2e/game-play.spec.ts` | **C+** | ~10/13 | 3 failures: `__frictionOverride` hook missing (:106), F17 maxTurns slider injection fragile (1.5min timeout, :389), `__onPieceDrop` failure (:694) |
| `tests/e2e/king-capture.spec.ts` | **C+** | ~4/5 | 1 definitive fail: black king captures white king (:243) — production bug candidate (reverse-capture path); 1 flaky (VC injection timing) |
| `tests/e2e/score-accumulation.spec.ts` | **D** | 0/1 | Single test definitively failing; `__onPieceDrop` root cause; zero E2E verification of score accumulation |
| `tests/e2e/spectator.spec.ts` | **D** | ~3/6 | 3 failures: `actualFEN` null for spectator (:101), gameover not broadcast (:140/:166) — Session 12 critical fix NOT verified by E2E |
| `tests/e2e/setup.spec.ts` | **B+** | ~90%+ | No definitive failures; budget selector `\d+ \/ \d+ pts` is brittle; `readBudget` silently returns NaN on parse failure |
| `tests/e2e/login-lobby.spec.ts` | **A-** | ~90%+ | No definitive failures; full invite flow, login validation, quick match, spectator nav all green |
| `tests/e2e/drag-headed.spec.ts` + `drag-approaches.spec.ts` | **B** | Flaky×2 | Capture drag and out-of-turn drag recovered on retry; drag-approaches is a diagnostic file mixed into the production suite |
| `tests/e2e/pgn-replay.spec.ts` | **B+** | 1 flaky | 163 half-moves, 0 FEN mismatches; passed on retry #2; no assertion on final position correctness |

---

## Overall Grades

| Dimension | Grade |
|-----------|-------|
| **Unit tests** | **A-** |
| **E2E tests** | **D+** |

---

## Session-Level Verdict

### ❌ Session 12 NOT READY — 4 Blockers

**Blocker 1 (Critical):** Spectator gameover tests `:140` and `:166` definitively failing. These directly test the Session 12 stated fix (`handleResign` emitting to spectator room before delete). Session 12 cannot close if its primary deliverable is unverified at E2E level.

**Blocker 2 (Critical):** `__onPieceDrop` hook cluster — 7 tests failing across 4 spec files. Root cause must be diagnosed: wrong build artifact vs. regression in VITE_TEST_MODE hook registration. "Might be the build" is not a sufficient close condition.

**Blocker 3 (High):** Reverse king-capture failure (`:243`). Black winning by king capture is untested and possibly broken in production. King Capture is the default victory condition.

**Blocker 4 (High):** `score-accumulation.spec.ts` has 0/1 passing tests. Score accumulation is an advertised game mechanic with zero E2E verification.

---

## Non-Blocking Risks for Session 13

- `error-flows` empty/whitespace username timeouts: likely production bugs but possibly environment-dependent
- F17 maxTurns slider injection technique (`HTMLInputElement.value` setter) is fragile — needs replacement with a React-aware approach
- 8 flaky tests: acceptable with retry, but retry budget may be too small for slower CI environments
- `app.js` branch coverage 79.62%: lines 1026, 1034-1036 uncovered (structurally hard to reach)
- `drag-approaches.spec.ts` is a diagnostic file mixed into the production suite — hygiene issue

---

## Recommended First Action Before Session 13

**Diagnose `__onPieceDrop` root cause first.** It is the highest-leverage fix and could unblock 7 tests in a single commit. Check: (1) confirm `npm run build:e2e` was used for the dist in use; (2) confirm `window.__onPieceDrop` registration in Play.jsx under `VITE_TEST_MODE`; (3) confirm test is not running against a stale build without the hook.
