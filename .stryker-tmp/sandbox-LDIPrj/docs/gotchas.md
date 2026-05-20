# Gotchas — Clausewitzian Chess Dev

## MongoDB / Docker

**Check before starting:** MongoDB may already be running (e.g. from a prior session). Always verify first:

```bash
# Check if mongo7 container is already running
docker ps --filter name=mongo7 --format "{{.Status}}"
# If output starts with "Up", skip docker start.

# Or check port directly:
# netstat -an | grep 27017
```

Only run `docker start mongo7` if the container is not already running. Running it against an already-running container is harmless but noisy.

---

## Keyboard drag — not supported in tests

react-chessboard v5 uses @dnd-kit with a KeyboardSensor registered, and piece elements have `tabIndex=0`. Despite this, keyboard drag does not work in automated tests: Space is accepted, but arrow key presses do not move the piece. Likely cause: react-chessboard's internal keyboard handlers intercept arrow keys before @dnd-kit's coordinate getter sees them.

**Decision (2026-05-12):** Keyboard drag is not tested. If it works in a user's browser that's fine — we won't break it — but we won't write automated tests for it. Drag gesture testing uses headed-browser mode (`npm run test:e2e:headed`) with standard pointer events instead.

---

## Capture-move drag — headed mode only

Dragging a piece onto an **occupied square** (captures) cannot be tested in headless Chromium via any pointer-event approach. dnd-kit's `pointerWithin` collision detection returns `null` when an opponent piece element sits on top of the destination square — so `event.over` is null and `onPieceDrop` receives `targetSquare: null`.

In **headed mode** (`npm run test:e2e:headed`), standard `page.mouse` drag works for all cases including captures. Capture gesture tests live in `tests/e2e/drag-headed.spec.ts`.

**Headless tests** cover the move pipeline (game logic, FEN sync, VC, game-over) via the `__onPieceDrop` test hook in `Play.jsx` (gated by `VITE_TEST_MODE`). To use the hook, build with `npm run build:e2e` before running `npm run test:e2e`.

---

## onDragEnd hook bypass — not testable

The `onPieceDragEnd` callback in react-chessboard fires when a drag ends on an invalid square (no drop). There is no equivalent window hook — the `__onPieceDrop` hook only covers successful drops (valid `targetSquare`). Testing the drag-rejection path (onDragEnd snap-back) from headless tests is not possible via any reliable method; the friction snap-back is verified indirectly by asserting the piece remains on its source square after a blocked drag.
