# Session 15E Plan — Play Page

**Date:** 2026-05-25  
**Status:** Approved  

---

## Destination

All 4 pre-existing E2E failures fixed. Seven Play page features shipped (C6, C16, C17, C18, C19, C20, C22). Full test suite green. Lint clean.

## Definition of Done

- [ ] 0 failing E2E tests (was 4 going in)
- [ ] All 1222+ unit/integration tests still passing
- [ ] C6, C16, C17, C18, C19, C20, C22 implemented with tests
- [ ] `npm run lint` clean
- [ ] Single commit tagged `feat: session 15E`

---

## Steps

### Step 0 — E2E Triage (4 pre-existing failures)

Fix before adding new features. All must pass before Step 1.

| Test | File | Suspected cause |
|------|------|-----------------|
| P-02: resign modal shows Bob's VC alongside Alice's VC | `game-play.spec.ts:144` | `handleResign` not emitting `comparescores` — opponent VC never delivered |
| King capture ends the game — both players see game-over modal | `king-capture.spec.ts:79` | Race: `sendscores` delivers before `vcKing` set to true |
| Black king captures white king — Bob wins, Alice loses | `king-capture.spec.ts:177` | Same race as above, reverse path |
| vcMaterial and vcPieces increase after White captures a Black pawn | `score-accumulation.spec.ts:69` | Score counters not incrementing correctly |

**Time-box / fallback:** If root cause of either king-capture failure requires server-side score state (P-12 territory — deferred), do not attempt the architectural fix here. Skip those two tests, carry them forward as known failures, and proceed to Step 1. The resign modal and score-accumulation failures are targeted patches and must pass regardless.

**Agent:** inline (diagnose with traces, then fix)

---

### Step 1 — C16: In-Game Read-Only Settings Summary

Collapsible panel in Play showing agreed game settings (fog mode, friction, VCs, time control, piece caps). Read-only — data already in gameStore.

- New E2E test required

**Agent:** solo

---

### Step 2 — C17: Browser Tab Title Update on Your Turn

`document.title` changes to `"Your turn — Clausewitzian Chess"` on turn change in Play.jsx. Reverts on move submission.

- No server involvement
- No test required (document.title not reliably testable in jsdom)

**Agent:** solo (one-liner)

---

### Step 3 — C18: Move History Log

Scrollable move history panel alongside board. Auto-scrolls to latest move. Move list from gameStore.

- Build in same pass as C20 (step 4) — shared move history data source
- New E2E test required

**Agent:** solo

---

### Step 4 — C20: Captured Pieces Display

Pieces captured by each player shown alongside board, updated on each move. Derive from move history in gameStore. Icon row per player.

- Build in same pass as C18 (step 3) — shared move history data source
- New unit tests required

**Agent:** solo

---

### Step 5 — C19: Opponent Thinking Indicator

Subtle animation or "Opponent is thinking…" label while waiting for opponent's move. Does not need to be accurate.

- CSS animation triggered on turn change; no server involvement
- No new test required

**Agent:** solo (one-liner)

---

### Step 6 — C22: Connection Indicator

Colored dot near opponent name showing whether opponent is still connected. Wire disconnect/reconnect events to gameStore.

- New E2E test required

**Agent:** peer-review (socket event wiring needs adversarial check)

---

### Step 7 — C6: Quick-Chat / Emoji Reactions

New `quickchat` Socket.io event — emits to game room + spectator room. Ephemeral (no persistence).

- Preset message palette UI in Play.jsx (player name shown with reaction)
- Visible to both players and spectators
- New E2E test required
- Confirm game room scoping is in place before building
- **Deferrable:** if Steps 0–6 run long, move C6 to 15F rather than compressing the test pass

**Agent:** peer-review (maker + critic)

---

### Step 8 — Full Test Suite + Lint Pass

- `npm test` — all passing
- `npm run test:e2e` — 0 failures
- `npm run lint` — clean
- Commit

**Agent:** none (mechanical)

---

## Critical Path

0 → 1 → 2 → 3+4 (same pass) → 5 → 6 → 7 → 8

## Risks

- **Step 0 king-capture:** if root cause is P-12 architectural debt, skip those 2 tests and carry forward — do not let them block the session
- **C6 (step 7):** deferrable to 15F if scope pressure; game room scoping must be verified before building
- **E2E race conditions:** king-capture failures may require server-side ordering fix, not just test timing

---

## Open Items Carrying into 15F

- B2 (sign-out button), C3, C4, C9, C10, C24 (lobby features)
