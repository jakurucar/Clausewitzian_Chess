# Session 15I Plan — Tech Debt Clearance

**Date:** 2026-05-26

---

## Items

1. Mark drag-and-drop resolved + add `test:slow` npm script (F15)
2. F13 — viewRange pinning unit tests
3. fenUtils unit tests
4. Setup logic unit tests (extract helpers + test)
5. P-12 — harden score validation in app.js
6. F16 — FrictionState per-game isolation in Play.jsx
7. F19 — fog E2E specific square assertions
8. Setup VC sidebar copy — clarify secret-VC intent
9. Update tech debt register
10. Full test suite + lint + commit

---

## Steps

### Step 1: Mark drag-and-drop resolved + add `test:slow` script
- `none`
- Add `"test:slow": "vitest run --reporter=verbose src/lib/perft.slow.test.ts"` to package.json scripts
- Update tech-debt.md: mark drag-and-drop as already implemented (tray buttons have `draggable` + `onDragStart`, board has `onDrop`)

### Step 2: F13 — viewRange pinning unit tests
- `none`
- New file: `src/test/fog-viewrange.test.ts`
- Assert each piece type's default viewRange value from `pieceCapabilitiesDefault`
- Assert `getVisibleFEN` output changes when viewRange is modified on a piece
- Pins current default behavior so future changes are explicit

### Step 3: fenUtils unit tests
- `none`
- New file: `src/test/fenUtils.test.ts`
- Test `mergeFENs`: happy path (white perspective), black perspective mirror, invalid playerColor throws, mismatched rank count throws, empty ranks handled

### Step 4: Setup logic unit tests
- `peer-review`, 2 agents
- Extract `isMyZone`, budget-check, king-count-check from `Setup.jsx` into `src/utils/setupUtils.js`
- Test in `src/test/setupUtils.test.ts`
- **Notes:** These are currently component-embedded closures. Extraction must not change behavior. Peer-review catches missed closure deps.

### Step 5: P-12 — harden score validation in app.js
- `peer-review`, 2 agents
- `app.js` sendscores handler: when `mismatches.length > 0`, emit `autherror` to the sender with mismatch detail (currently only `console.warn`)
- Add integration test in `src/test/server-integration.test.ts` for mismatch rejection
- **Notes:** Current code at app.js ~1520-1538. Change `console.warn` to emit + warn. Scores are NOT relayed when mismatch detected.

### Step 6: F16 — FrictionState per-game isolation in Play.jsx
- `peer-review`, 2 agents
- `Play.jsx`: add `frictionRef = useRef(createFrictionState())` on mount
- Replace all `fpSetCurrent/fpGetCurrent/fpSetNext/fpGetNext` calls with `frictionRef.current.*` instance methods
- Module-level `_default` and exported helpers remain unchanged (tests use them)
- **Notes:** Mount timing critical — ref is initialized synchronously, so it's safe before any useEffect fires. Current calls: lines 14-17 (imports), 233-234, 286-289, 322-323, 459-460, 480, 486-487.

### Step 7: F19 — fog E2E specific square assertions
- `none`
- Extend `game-mechanics.spec.ts` fog test (line 1181: "White rook a1→a7 brings Black rook on a8 into view range")
- After the move, assert that a specific square known to be outside white's view range (e.g. `b6`) is hidden (empty) in Alice's visibleFEN
- **Notes:** Use `window.__gameStore` to read visibleFEN, parse the FEN string and check specific square.

### Step 8: Setup VC sidebar copy
- `none`
- `Setup.jsx` sidebar: replace static "These are the four possibilities" text with copy that makes the secret-until-start intent explicit
- E.g.: "Your secret VC will be revealed at game start. Study all four — plan your placement for any."

### Step 9: Update tech debt register
- `none`
- Mark all resolved items in `tech-debt.md`:
  - Drag-and-drop spare pieces — already implemented
  - F13 viewRange pinning — fixed (Step 2)
  - F15 perft CI — fixed (Step 1)
  - F16 FrictionState isolation — fixed (Step 6)
  - F19 fog E2E squares — fixed (Step 7)
  - P-12 score validation — fixed (Step 5)
  - Setup unit tests — fixed (Step 4)
  - fenUtils unit tests — fixed (Step 3)
  - Setup VC sidebar — fixed (Step 8)
  - useEffect([actualFEN]) closure — already fixed, mark resolved

### Step 10: Full test suite + lint + commit
- `none`
- `npm test` — all passing
- `npm run test:e2e` (rebuild if needed)
- `npm run lint` — clean
- Commit: `feat: session 15I — tech debt clearance`

---

## Critical Path

Steps 1–8 are all independent and can run in parallel.
Step 9 follows all of them (summarizes what was done).
Step 10 is last.

---

## Key Files

| File | Change |
|---|---|
| `package.json` | Add `test:slow` script |
| `src/test/fog-viewrange.test.ts` | NEW |
| `src/test/fenUtils.test.ts` | NEW |
| `src/utils/setupUtils.js` | NEW — extracted from Setup.jsx |
| `src/test/setupUtils.test.ts` | NEW |
| `src/pages/Setup.jsx` | MODIFY — extract helpers, update VC sidebar copy |
| `app.js` | MODIFY — harden score validation |
| `src/test/server-integration.test.ts` | MODIFY — add mismatch rejection test |
| `src/pages/Play.jsx` | MODIFY — FrictionState per-game instance |
| `tests/e2e/game-mechanics.spec.ts` | MODIFY — F19 specific square assertion |
| `tech-debt.md` (memory) | MODIFY — mark resolved |

---

## Risks

- Step 4 extraction: if `isMyZone` or budget helpers reference component state via closure, extraction will require passing those values as params. Peer-review mitigates.
- Step 6 mount timing: `frictionRef` is a `useRef` initialized on mount — safe before any effect, but the reset effect at line 232 must use `frictionRef.current` too.
- Step 5 hardening: if the rules engine isn't loaded (`getClausewitzianRules()` returns null), validation is still skipped. That skip path should log a warning, not silently proceed.
