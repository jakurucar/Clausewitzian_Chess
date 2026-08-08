# Testing Tooling Decision Brief

**Recommendation:** Keep Playwright as the sole test runner. Use `toHaveScreenshot()` for fog rendering regression. Do not add computer use to the test suite — use it exactly once, offline, to diagnose the king-capture drag event sequence, then encode that sequence as a Playwright helper and close the loop.

---

## Tool Allocation

| Test Category                         | Tool                                                | Notes                                  |
| ------------------------------------- | --------------------------------------------------- | -------------------------------------- |
| Login, lobby, invite, resign          | Playwright DOM assertions                           | Already working                        |
| Setup click-to-place                  | Playwright DOM assertions                           | Already working                        |
| Setup drag-cancel                     | Playwright `dispatchEvent` pointer events           | Fix the event model; don't add a tool  |
| King-capture drag (currently skipped) | Playwright `dispatchEvent` after one-off diagnosis  | See Action 1 below                     |
| Fog logic correctness                 | Vitest unit tests on `getVisibleGrid()`             | Logic layer is testable without pixels |
| Fog rendering regression (CSS)        | `toHaveScreenshot()` baselines, one per player view | Catches regressions; see Key Risk      |
| Fog semantic correctness              | `toHaveScreenshot()` + human review on nightly run  | Not computer use                       |
| Socket.io event timing                | Playwright two-context                              | Already working                        |
| Spectator view correctness            | Playwright two-context                              | Already working                        |

---

## Action Items

**1. Diagnose king-capture drag (est. 1–2 hours)**
Use computer use once, in a local session, to observe what mouse/pointer events a user actually fires during a successful king-capture drag on react-chessboard v5. Log the event sequence. Translate it to a `dragPiece(from, to)` Playwright helper using `dispatchEvent` with `pointerdown`/`pointermove`/`pointerup`. Unskip `tests/e2e/king-capture.spec.ts`. This is a one-time diagnostic — no computer use tooling enters the repo.

**2. Write `dragPiece` helper and audit all drag tests (est. 2–3 hours)**
Add `dragPiece(page, from, to)` to `tests/e2e/helpers.ts`. Refactor any existing drag-related tests (setup drag-off-to-remove, board rearrange) to use it. This ensures consistent pointer event sequencing across all drag tests and makes the helper the canonical drag interaction in the suite.

**3. Add fog rendering baselines (est. 1–2 hours)**
After a known-good game state is set up in a test, call `expect(page).toHaveScreenshot('fog-white-view.png')` and `fog-black-view.png` for each player context. Commit the baseline PNGs. Wire into CI. This catches CSS fog regressions immediately; see the risk section for what it does not catch.

Total estimate: 4–7 hours.

---

## Key Risk

`toHaveScreenshot()` catches regressions against a committed baseline — it does not validate that the baseline is correct. If fog rendering is wrong at the moment baselines are generated (e.g., a piece is visible that should be hidden), the baseline encodes the bug and the test passes forever. The only mitigation with real teeth is programmatic: generate expected fog states from `getVisibleGrid()` and assert that DOM-visible pieces match that output. That's roughly a half-day of additional engineering and is easy to skip under schedule pressure. The risk is real and should be tracked. A lighter mitigation: have a human manually review the baseline PNGs during the PR that commits them, not after.

---

## Decision Required from JK

One call to make: **whether to add the programmatic fog validation** (assert DOM-visible pieces match `getVisibleGrid()` output) as part of Action 3, or defer it to Session 7's test backlog.

- **Add now:** Baselines are trustworthy from day one. Adds ~4 hours to the estimate.
- **Defer:** Baseline PNGs ship without validation; risk is tracked in `docs/bug-catalog.md`. Revisit in Session 7.

The rest of this plan (Actions 1–3) can proceed without this decision — but Action 3 should not be merged without a clear call on it.
