# Code Quality Rescore — Session 10

Reviewer: adversarial code-reviewer subagent (independent)
Date: 2026-05-16
Baseline: Session 9 adversarial review (grade C+)
Target: straight A's

---

## Grade Summary

| File                   | Previous | New    | Delta               |
| ---------------------- | -------- | ------ | ------------------- |
| fog.ts                 | B        | B+     | up                  |
| friction.ts            | A-       | A-     | same                |
| piece-config.ts        | A        | A      | same                |
| rectify.ts             | B-       | B+     | up 2                |
| victory.ts             | B+       | B+     | same                |
| clausewitzian-rules.ts | C        | B-     | up 2                |
| fenUtils.js            | B        | B+     | up                  |
| app.js                 | C-       | C+     | up                  |
| Play.jsx               | C+       | B-     | up (new regression) |
| Setup.jsx              | B-       | B      | up                  |
| **Overall**            | **C+**   | **C+** | same                |

---

## Per-File Detail

### fog.ts — Grade: B+

**What improved:** Castling strip comment added (line 84), isThreatening block comment explains counter-intuitive naming, Chebyshev comment at line 124.

**Remaining issues:** isThreatening is still a confusing name (comment helps, landmine remains). The `as any` on `_moves` return still swallows all errors in the outer catch.

**Verdict:** B -> B+.

---

### friction.ts — Grade: A-

**What improved:** `pieceCapabilities[sourceType]` fix is substantive — the old `toUpperCase()` was always looking up white caps for black pieces. Tests updated.

**Remaining issues:** Latent per-color cap risk remains if someone adds color-distinct caps. Not a bug with current data model.

**Verdict:** A- maintained.

---

### piece-config.ts — Grade: A

No changes. Still clean.

---

### rectify.ts — Grade: B+

**What improved:** Dead `pieceType` parameter removed from all three relaxation functions and all call sites. Bounds guard added before `gridIndexToSquare` calls. Stopper comment added.

**Remaining issues:** `relaxIllegalPawnMove` still does not guard against backwards pawn movement. Double `game.get(newTarget)` calls per iteration still present.

**Verdict:** B- -> B+.

---

### victory.ts — Grade: B+

**What improved:** Null guard on `pieceCapabilities[cPiece]` (logs warning, skips update). Tie behavior documented. Color key comment added.

**Remaining issues:** OppScores/ScoreState dual-schema maintenance trap remains. Tie behavior documented but not reconsidered.

**Verdict:** B+ maintained.

---

### clausewitzian-rules.ts — Grade: B-

**What improved:** Private API comment block at top names 1.4.0 and lists the four private fields. `load()` @remarks warns callers to call `set_move_number()`. Catch block comment is accurate. chess.js pinned to exact 1.4.0 confirmed. King-state bug (put/remove calling \_scanKings) fixed.

**Remaining issues:** `_turn` flip in catch block still corrupts undo() — documented but not fixed. `load()` footgun documented but not auto-fixed. Four `as unknown as` casts remain.

**Verdict:** C -> B-.

---

### fenUtils.js — Grade: B+

**What improved:** `mergeFENs` validates rank count for both FENs, throws descriptive error. `positionToFEN` JSDoc documents side-to-move footgun.

**Remaining issues:** Rank content not validated (illegal ranks pass). `theirFEN` comes from opponent payload — crafted FEN could create exploitable board state. File is .js not .ts.

**Verdict:** B -> B+.

---

### app.js — Grade: C+

**What improved:** Socket auth on resign, gameover, configupdate, adminupdate, move, sendscores, kingcapture, settingsUpdate. CORS env var. sendscores pColor derived server-side. Username sanitization regex. inviteaccepted race fix. handleGameCleanupWithDroppedPlayer uses deleteActiveAndUserGamesSafely. All inner functions at module level.

**Remaining issues:**

- [SECURITY] `tolobby` accepts untrusted `msg.userId` — calls `doLobbyRejoin(socket, msg.userId)` without checking `socket.userId`. Lobby session hijacking possible.
- [SECURITY] `settingsReadyUp`, `settingsReset`, `settingsResolve` have no auth check.
- [SECURITY] `sendchat` unauthenticated — content goes straight to MongoDB.
- [BUG] `move` broadcasts to ALL sockets — `socket.broadcast.emit('move', msg)` not scoped to game room.
- [BUG] `gameover` does not call `deleteActiveAndUserGamesSafely` — `activeGames` accumulates indefinitely.

**Verdict:** C- -> C+. Auth was added to the most critical events but five remaining holes keep it out of B territory.

---

### Play.jsx — Grade: B-

**What improved:** Double gameover emit fixed (early return after king capture). Friction singleton reset on mount unconditionally. `__onPieceDrop` in useEffect with cleanup.

**Remaining issues:**

- [NEW REGRESSION] `sendscores` sends `userID` (capital D), server auth checks `msg.userId` (lowercase d). Every `sendscores` and `kingcapture` triggers a false auth violation — server emits `autherror` for every score update.
- `handleResign` sets `gameOver: true` locally without server confirmation.
- `handlePass` not wrapped in `useCallback`.

**Verdict:** C+ -> B-. Critical bugs fixed but auth hardening introduced a cross-file regression.

---

### Setup.jsx — Grade: B

**What improved:** `pieceCapabilities` added as reactive dep in useMemo. Budget display now recomputes during settings negotiation. ESLint disable removed.

**Remaining issues:** `getPieceValueLive` is non-memoized, reads store non-reactively. handleDrop count limit asymmetric with handleSquareClick. `handleQuit` emits tolobby with unverified userId.

**Verdict:** B- -> B.

---

## Critical Remaining Issues (prioritized)

1. [REGRESSION — 5 min] `userID` vs `userId` in Play.jsx lines 157, 199 — capital D breaks auth on sendscores and kingcapture
2. [SECURITY] `tolobby` userId spoofing — `doLobbyRejoin(socket, msg.userId)` trusts payload without socket check
3. [BUG] `move` broadcasts to ALL — should be scoped to game room
4. [BUG] gameover memory leak — `activeGames` not cleaned on normal gameover
5. [SECURITY] settings events (settingsReadyUp, settingsReset, settingsResolve) unauthenticated
6. [BUG] clausewitzian-rules.ts `_turn` flip — catch-path pass corrupts undo() stack; documented not fixed

---

## Overall: C+

Game-logic modules (fog, friction, piece-config, rectify, victory) are genuinely in B territory now. clausewitzian-rules.ts jumped from C to B-. fenUtils.js at B+. What holds the overall back is app.js (five remaining security/bug holes) and Play.jsx (the userID/userId regression introduced by the auth hardening means every score update triggers a false auth violation). The codebase is cleaner and more correct than before the session, but not ready for production deployment. C+ stands.
