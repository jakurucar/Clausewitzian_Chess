# Session 7 — Test Expansion
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Items in scope:** T-01–T-09  
**Depends on:** Sessions 1, 4, 5, 6 (all features must be in place before testing them)

---

## Session 8a Carry-Over

Review `docs/research-testing-tooling.md` at the start of Session 7 and make the fog validation call before writing any tests:
- **Add programmatic fog validation now** (+4 hrs): assert DOM-visible pieces match `getVisibleGrid()` output — baselines trustworthy from day one
- **Defer**: ship baselines, track risk in bug-catalog, revisit later

This decision gates Action 3 (fog rendering baselines) — do not merge baselines without making this call.

---

## Known Broken Tests (fix before or during Session 7)

- **S-05** (`tests/e2e/setup.spec.ts:131`) — looks for a `'Pieces'` button that opened `PieceConfigModal`; that modal was deleted in Session 6 and merged into `GameSettingsModal`. Selector needs to be updated to open `GameSettingsModal` and navigate to the Pieces tab. Fails with timeout (browser closes before button is found).

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents | JK? |
|--------|------|----------------|-------------|----------|-----|
| 1 | Test gap audit | `/swarm` | Three agents independently audit unit tests, E2E specs, and integration coverage; synthesize a prioritized gap list (T-09). | 3 | |
| 2 | Game rules sync tests | `none` | Write E2E test: one player changes AdminConfig, verify opponent's UI reflects the change in real time (T-01). | 1 | |
| 3 | Full game — both win | `/hierarchy` | Lead scripts a full two-player game where both players achieve their victory conditions; subagents handle the game script and assertion logic (T-02). | 2 | |
| 4 | Full game — both lose | `/hierarchy` | Lead scripts a full game where both players run out of turns without meeting their VC; subagents handle script and assertions (T-03). | 2 | |
| 5 | Full game — one wins | `/hierarchy` | Lead scripts a full game where exactly one player meets their VC before the other; subagents handle script and assertions (T-04). | 2 | |
| 6 | VC counting tests | `/swarm` | Four parallel agents write tests for each victory condition (King Capture, Three Check, Most Material, Most Pieces) — verify score increments correctly per move (T-05). | 4 | |
| 7 | Piece config propagation test | `none` | Write E2E test: one player changes PieceConfig; verify both players' boards reflect the update; verify budget recalculates (T-06). | 1 | |
| 8 | Individual piece logic tests | `/swarm` | Parallel agents write targeted tests for each piece's threatening/threatened logic with non-default caps — fill the gap from "all-on only" current coverage (T-07). | 3 | |
| 9 | Drag-drop tests | `none` | Write E2E test for drag-and-drop piece movement in Play (T-08) — depends on F-02 being fixed in Session 1. | 1 | |
| 10 | Run complete test suite | `none` | Run `npm test` and `npm run test:e2e`; confirm all pass; record final counts. | 1 | |
| 11 | Commit test expansion | `none` | Stage and commit all Session 7 test files. | 1 | |

**Total agents:** 21 + 1 orchy = 22  
**Critical path:** `1 → 3 → 10 → 11` (gap audit first; full game tests are the hardest; everything else can run in parallel after step 1)

---

## Per-Item Context

### T-01 — Game Rules Sync
**What to test:** Player A opens AdminConfigModal, changes Max Turns from 20 to 15. Player B's UI should show the updated value without refreshing.  
**Socket event to look for:** `configupdate` — server handler exists in `app.js`. Verify it broadcasts to the opponent socket.  
**E2E pattern:** Use two browser contexts (already established in existing E2E tests). Change config in one, assert the other updates.

### T-02, T-03, T-04 — Full Game Flows
**Current E2E gap:** `game-play.spec.ts` only tests resign and pass moves — no actual piece moves, no VC resolution.  
**Challenge:** Full games require many moves. Use `VITE_TEST_VC` env var (already in `global-setup.ts`) to pin VC to a specific condition — easier to script "Three Check" (needs 3 checks) than "Most Material" (needs many captures).

**Recommended test game for T-02 (both win):**
- Not realistically achievable in a 2-player game if VCs are secret and different. "Both win" may only happen if both players achieve their individual VCs before turn limit — script this as two players with the same VC for test purposes (override via env var).
- May need to re-examine what "both win" means in the rules — check `docs/game-design.md`.

**For T-03 (both lose):** Set max turns to 5, place minimal pieces, pass until turn limit — both players' VCs go unmet.

**For T-04 (one wins):** Use Three Check VC (pinned via env var). Player A delivers 3 checks; game ends with Player A winning.

**Key E2E helpers already in place:**
- `loginAs(page, name)` helper in test helpers
- `global-setup.ts` handles server start
- `VITE_TEST_VC` env var pins VC to index 0–3
- Color assignment is random — detect via spare panel, not name order

### T-05 — VC Counting
**Current coverage:** `victory.test.ts` has 24 unit tests for `checkScores()` and `showVictories()` but all are isolated — no integration with actual game moves.  
**Gap:** "Play a checking move → verify check count increments" is not tested.  
**Approach:** Integration tests in Vitest (not E2E) — instantiate `ClausewitzianRules`, make moves, assert score outputs. Faster and more reliable than full E2E for this.

**Four VCs:**
- **King Capture** — `victory.test.ts` has 2 tests; verify `showVictories()` fires correctly when king is captured
- **Three Check** — verify check count increments on each checking move; VC fires at 3
- **Most Material** — verify material score updates on captures; VC fires at game end
- **Most Pieces** — verify piece count updates on captures; VC fires at game end

### T-06 — Piece Config Propagation
**What to test:** In Setup, Player A opens PieceConfigModal, increases pawn value from 1 to 3. Player B's PieceConfigModal should show value = 3. Budget display should recalculate.  
**Socket event:** `configupdate` — same as T-01, check if PieceConfig changes go through the same event.

### T-07 — Individual Piece Logic
**Current gap:** `piece-config.test.ts` only tests default caps. `fog.test.ts` has some threatening/threatened tests but they use custom caps that exercise only specific paths.  
**Gap:** No test confirms "a Rook with `showThreatening: true` correctly reveals squares it threatens in the fog output" for each of the 6 piece types.  
**Approach:** Unit tests in Vitest. One test per piece type per cap flag. ~30 new tests.

### T-08 — Drag-Drop Tests
**Depends on:** F-02 fixed in Session 1.  
**What to test:** Player can drag a piece from its square and drop it on a valid target. Piece moves. Dragging an invalid move snaps back.  
**E2E approach:** Playwright `dragAndDrop` or `drag` + `drop` on the board squares. Note: react-chessboard v5 renders `data-square` on the square div and `data-piece` on the piece div as separate elements (memory note from Session 11: use `[data-square="e2"] [data-piece]` not `[data-square="e2"][data-piece]`).

**Also unblocks king-capture test (Session 4 partial):** `tests/e2e/king-capture.spec.ts` was written in Session 4 — the skeleton, game-over assertions, and a smoke test are all complete, but the main king-capture test is `test.skip` because no drag infrastructure existed at the time. Once T-08 establishes the drag helper (`dragPiece(page, from, to)`), complete the skipped test by adding a 14-move interleaved sequence (7 white + 7 black) that walks the white king to e8 for capture. The `dragPiece` helper stub already exists in `king-capture.spec.ts`.

### T-09 — Gap Audit
**Purpose:** Step 1 of this session — audit ALL existing tests to find gaps before writing new ones. The list above (T-01–T-08) was derived from the manual review, but the audit may surface additional gaps.  
**How:** Three agents independently read all test files and the review findings; compare what's tested vs what the game actually does; produce a merged, prioritized gap list.  
**Test files to audit:**
- `src/lib/clausewitzian-rules.test.ts` (39 tests)
- `src/game/fog.test.ts` (63 tests)
- `src/game/friction.test.ts` (22 tests)
- `src/game/victory.test.ts` (24 tests)
- `src/game/rectify.test.ts` (34 tests)
- `src/game/piece-config.test.ts` (20 tests)
- `tests/e2e/login-lobby.spec.ts` (7 tests)
- `tests/e2e/setup.spec.ts` (5 tests)
- `tests/e2e/game-play.spec.ts` (7 tests)
- `tests/e2e/king-capture.spec.ts` (1 passing smoke test, 1 skipped — see T-08 note above)

---

## Notes for Session Start

- Run step 1 (T-09 gap audit) first — it may surface gaps not in the T-01–T-08 list above.
- Full game flow tests (T-02–T-04) are the most complex. Use `VITE_TEST_VC` to pin VC type and keep games short (3–5 moves). Don't try to script 20-move games.
- T-02 "both win" edge case: re-read `docs/game-design.md` to confirm if this is a valid game state or if VCs are always different between players.
- Steps 3–5 (full game flows) use `/hierarchy` — worth spawning sub-subagents for game scripting vs assertion logic, as they're distinct concerns.
- The session is large (11 steps). The gap audit (step 1) may reveal that some planned tests are lower priority — if session runs long, deprioritize T-07 (individual piece logic) before deprioritizing T-02–T-04.
- `tests/e2e/king-capture.spec.ts` already exists from Session 4 — don't re-write it. Just complete the `test.skip` once drag infra (T-08) is in place.
