# Session 1 — Bug Fix Pass
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Bugs in scope:** B-01, B-02, B-03, B-04, B-05, F-02, F-03

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents |
|--------|------|----------------|-------------|----------|
| 1 | Size board everywhere | `none` | Add responsive `boardWidth` prop to Chessboard in both Setup.jsx (line 229) and Play.jsx (line 349), sized to fit a normal screen. | 1 |
| 2 | Fix turn counter overflow | `none` | Cap the displayed turn number at `maxTurns` in Play.jsx line 298 so the counter never reads "21 of 20." | 1 |
| 3 | Fix spare pieces color | `none` | Trace `playerColor` assignment timing in Setup.jsx:109 — determine if B-03 is a real bug or a Unicode font rendering artifact, then fix or document. | 1 |
| 4 | Fix Play screen layout | `none` | Fix top-right element stacking and make the bottom VC drawer accessible (not hidden under resign) in Play.jsx and kit.css. | 1 |
| 5 | Investigate + fix fog bump | `/peer-review` | Maker traces the handleDrop → rectifyIllegalMoves chain (Play.jsx:191–200, rectify.ts) to find why piece snaps back instead of bumping one square; Critic verifies fix against behavior-specs.md. | 2 |
| 6 | Fix drag-drop in Play | `/peer-review` | Maker audits react-chessboard v5 drag API (`allowDragging` vs `arePiecesDraggable`) and applies correct props; Critic verifies drag behavior is live and responsive to `isMyTurn`. | 2 |
| 7 | Add board flip to Play | `none` | Add flip toggle button to Play.jsx mirroring the existing Setup.jsx implementation. | 1 |
| 8 | Run full test suite | `none` | Run `npm test` and `npm run test:e2e`; confirm all pass before committing. | 1 |
| 9 | Commit all fixes | `none` | Stage and commit all Session 1 changes with a human-sounding conventional commit message. | 1 |

**Total agents:** 11 subagents + 1 orchy = 12  
**Critical path:** `1 → 4 → 8 → 9` (steps 2, 3, 5, 6, 7 independent, run after step 1)

---

## Per-Bug Context

Everything needed to execute each step without re-exploring the codebase.

---

### B-01 — Turn Counter Overflow

**Symptom:** Turn counter displays "Turn 21 of 20" (one past the max).

**Root cause:** `game_over()` uses `>` (not `>=`) — intentional per behavior-specs.md and confirmed correct by E2E. The move number increments to 21 before the game-over fires. The *display* is the bug, not the logic.

**Fix:** `src/pages/Play.jsx` line 298  
Current: `Turn {currentMoveNum} of {maxTurns}`  
Fix: `Turn {Math.min(currentMoveNum, maxTurns)} of {maxTurns}`

Also check the progress pips at lines 301-303 — they use `i < currentMoveNum` which would mark an extra pip if `currentMoveNum > maxTurns`. Same cap needed there.

---

### B-02 — Fog Bump Snaps Back

**Symptom:** When a piece moves into a fog-obscured opponent piece, the piece snaps back to its origin square instead of bouncing one square short.

**Expected behavior:** Piece stops one square before the hidden blocker (per behavior-specs.md fog collision rules).

**Code chain:**
1. `src/pages/Play.jsx` line 185: `handleDrop` tries the move on `actualFEN` — fails (blocked)
2. Lines 191-200: tries move on `visibleFEN` using a temp `visRules = new ClausewitzianRules(visibleFEN)`
3. Line 194: if visible move succeeds, calls `rectifyIllegalMoves(from, to, visResult.piece, rulesRef.current, executeMove)`
4. `src/game/rectify.ts` lines 155-207: `rectifyIllegalMoves` routes to `relaxIllegalHorizontalMove`, `relaxIllegalVerticalMove`, or `relaxIllegalDiagonalMove`
5. Each relaxer walks back one square at a time until it finds a clear square, then calls `executeMove` with the bumped target

**Likely failure modes to investigate:**
- The move may also fail on the `visibleFEN` (if the fog-obscured piece IS visible in `visibleFEN`), meaning line 194 returns null and `rectifyIllegalMoves` is never called at all — piece just snaps back
- `rectifyIllegalMoves` may be called but the piece type doesn't match any relaxer case (routes to a no-op)
- `executeMove` callback may not update state correctly

**Key files:**
- `src/pages/Play.jsx` — handleDrop function lines 172-203
- `src/game/rectify.ts` — all relaxer functions
- `src/lib/clausewitzian-rules.ts` — ClausewitzianRules wrapper

**Note:** Do NOT change `game_over()` > to >= — that's intentional. Only fix the rectify chain.

---

### B-03 — Spare Pieces Wrong Color

**Symptom:** Both players see black pieces in the spare panel during setup.

**Code:** `src/pages/Setup.jsx`
- Line 109: `const colorPrefix = playerColor === 'white' ? 'w' : 'b'`
- Line 248: `const code = \`${colorPrefix}${type}\``
- Lines 12-15: `PIECE_SYMBOLS = { wK: '♔', wQ: '♕', ..., bK: '♚', bQ: '♛', ... }`

**Investigation priority:** Check if `playerColor` is null/undefined when the spare panel first renders. If so, `colorPrefix` defaults to `'b'` (the else branch) and both players see black. The fix is either a fallback (`playerColor === 'white' ? 'w' : playerColor === 'black' ? 'b' : null`) or ensuring `playerColor` is set before the panel renders.

**Alternative:** This could be a CSS/font rendering issue — Unicode ♔ vs ♚ both render dark in some fonts. Check in browser dev tools whether `colorPrefix` is actually `'w'` for white player before assuming it's a logic bug.

**If non-issue:** Document in a code comment and close B-03.

---

### B-04 — Play Screen Layout Stacking

**Symptom:** Top-right corner elements (player info, turn counter, settings buttons) are drawn on top of each other. Right-side content (if any) is inaccessible, possibly hidden under the resign button.

**Note from exploration:** There is NO persistent right sidebar in Play.jsx. The "dock" JK mentioned is actually the bottom VC drawer button (`.cw-drawer-btn` at lines 392-403). The issue may be that the bottom bar is overlapping the resign/settings buttons, not a hidden panel.

**Play.jsx structure:**
```
.gp-top         — top player info + turn counter
.gp-settings    — top-right settings buttons  ← stacking here
.gp-state       — turn pill + friction chip
.gp-main        — chessboard
.gp-captures    — score strip
.gp-pass        — Pass turn button
.gp-bottom      — VC drawer button + move history  ← possibly under resign
```

**CSS file:** `src/styles/kit.css`
- `.gp-*` classes start around line 523
- `.gp-settings` likely needs `position: relative; z-index` adjustments
- `.gp-bottom` may need `position: sticky; bottom: 0` instead of static

---

### B-05 — Board Too Large Everywhere

**Symptom:** Board overflows normal screen height/width on both Setup and Play pages.

**Root cause:** No `boardWidth` prop is set on either Chessboard instance. react-chessboard v5 defaults to a large fixed size.

**react-chessboard v5** (`5.10.0`) — `boardWidth` prop accepts a pixel number.

**Fix approach:** Use a responsive calculation. Suggested pattern:
```jsx
const boardWidth = Math.min(
  typeof window !== 'undefined' ? window.innerWidth * 0.42 : 480,
  520
);
```
Or use a `useRef` + `ResizeObserver` on the container div for true responsiveness. The simpler static calculation is probably fine for now.

**Files:**
- `src/pages/Setup.jsx` lines 229-236: add `boardWidth={boardWidth}` to `<Chessboard options={{...}}/>`
- `src/pages/Play.jsx` lines 349-354: same

**Verify:** Check react-chessboard v5 API — the prop may be `boardWidth` (inside `options`) or a top-level prop. Look at existing usage in the codebase first.

---

### F-02 — Drag-Drop Not Working in Play

**Symptom:** Pieces don't drag on the play screen (or drag behavior is unreliable).

**Current props on Play.jsx Chessboard (lines 349-354):**
```jsx
<Chessboard options={{
  position: visibleFEN,
  boardOrientation: playerColor || 'white',
  onPieceDrop: handleDrop,
  allowDragging: isMyTurn && !gameOver,
}} />
```

**Investigation:** `allowDragging` may not be the correct prop name for react-chessboard v5. The library may use `arePiecesDraggable` (boolean) instead. Check:
1. The installed version: `package.json` line 30 — `react-chessboard: 5.10.0`
2. The library's TypeScript types: look in `node_modules/react-chessboard/dist/` or check the library's README/changelog for v5 API
3. If `arePiecesDraggable` is correct, the fix is a prop rename

**handleDrop function** (Play.jsx lines 172-203): Already implemented — handles friction validation, legality check, promotion, and calls `executeMove`. The function is wired up correctly; it's likely just the prop name preventing the drag from starting.

**Setup.jsx** sets `allowDragging: false` explicitly — this is correct (click-to-place in setup), leave it alone.

---

### F-03 — No Board Flip in Play

**Symptom:** Board flip exists on Setup screen but not Play screen.

**Setup.jsx implementation (reference):**
- State: `const [boardOrientation, setBoardOrientation] = useState(playerColor || 'white')`
- Button: calls `setBoardOrientation(o => o === 'white' ? 'black' : 'white')`
- Prop: `boardOrientation` passed to Chessboard

**Play.jsx current state:**
- Line 349: `boardOrientation: playerColor || 'white'` — hardcoded, not stateful

**Fix:** Add `const [boardFlipped, setBoardFlipped] = useState(false)` and derive orientation as `boardFlipped ? (playerColor === 'white' ? 'black' : 'white') : playerColor`. Add a flip button near the settings buttons (`.gp-settings` area).

---

## Risks / Notes

- **B-02 time budget:** If fog bump investigation reveals the `executeMove` callback isn't receiving bumped coordinates at all (not just wrong logic), that's architectural. Flag to JK if investigation + fix exceeds ~90 min rather than pushing through.
- **F-02 API audit:** If the drag-drop fix is just a prop rename (`allowDragging` → `arePiecesDraggable`), downgrade step 6 from `/peer-review` to `none` — no adversarial pressure needed for a one-word change.
- **B-03 may be a non-bug:** The code looks correct. Verify in browser before writing any fix.
- **Test run (step 8):** E2E suite requires server on `:3000`. Run `npm run dev` first or let `global-setup.ts` handle it. Current suite: 19 tests, 3 spec files.

---

## Quick-Start Checklist for Next Session

1. Read this file + `docs/review-findings.md`
2. Run `npm test` and `npm run test:e2e` to confirm baseline (all green)
3. Start with step 1 (board sizing) — highest visual impact, lowest risk
4. Step 5 (fog bump) is the unknown — timebox to 90 min
5. Commit after step 8 passes
