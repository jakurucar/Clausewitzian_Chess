# Code Quality Scorecard — Session 9

Reviewer: adversarial code-reviewer subagent
Date: 2026-05-14
Files reviewed: fog.ts, friction.ts, piece-config.ts, rectify.ts, victory.ts,
clausewitzian-rules.ts, fenUtils.js, app.js, Play.jsx, Setup.jsx

---

## Executive Summary

Overall grade: **C+**

The game logic layer (fog, friction, piece-config, victory) is clean and purposeful.
clausewitzian-rules.ts has the most dangerous concentrations of risk: it leans hard on
chess.js private APIs (`_moves`, `_makeMove`, `_epSquare`, `_halfMoves`, `_turn`) with no
version pin and no abstraction layer, meaning any chess.js patch release can silently
break core gameplay without a test failure. Play.jsx carries the second-highest risk:
it uses a module-level singleton friction state that leaks between games, and has
stale-closure and missing-dependency patterns that are time bombs.

The server (app.js) has several security and correctness issues that are fixable but
not trivial: unauthenticated Socket.io events, missing userId validation on game events,
and a TOCTOU race in game creation.

Nothing here is catastrophic in isolation. The combination of a version-unpinned private
API, a leaking singleton, and an unauthenticated server creates a reliability profile
that is below acceptable for a live game.

---

## Per-File Grades and Findings

---

### 1. `src/game/fog.ts` — Grade: B

**Bugs**

- **Line 81–96 — `getMoves` strips castling and en-passant rights before generating moves.**
  `fields[2] = '-'` clears castling; `fields[3] = '-'` clears en-passant. The stated reason
  is to avoid chess.js validation errors on modified FENs, but the consequence is that
  pseudo-legal move sets computed for fog/visibility never include castling moves. A rook
  or king that grants castling-based visibility will not report it correctly. If castling
  is ever reachable in game play this silently undercuts visibility calculations.

- **Line 91 — `as any` on `_moves` raw return.** This is necessary given the private API,
  but `new Move(tempGame, raw as any)` will throw if chess.js changes the second
  constructor argument shape. There is no try/catch here, only the outer one that swallows
  ALL errors (line 93). A chess.js internal refactor will silently return an empty move
  list, making the entire board invisible to both players. No test would catch it.

- **Line 215 / 219 — `isThreatening` logic is inverted relative to its name.**
  The function iterates `allTheirMoves` but checks `m.from === currSquare`. `m.from`
  is the *source* square of a move by the opponent. This tests whether the opponent can
  move *from* the square being evaluated — which is only true if the opponent has a piece
  on that square. Combined with the capture flag check (`c` or `e`), this detects
  "opponent piece on currSquare is threatening to capture something". That is fine, but
  the name says `isThreatening` (a square is threatening), while what it actually computes
  is "an opponent piece *at* currSquare has a capture available". The visibility
  consequence is that a revealed square is one from which the opponent can capture, not
  one that is covered by an opponent piece. Whether this matches behavior-specs.md is
  worth confirming — the name mismatch is a maintenance landmine regardless.

**Landmines**

- **Line 123 — `viewRange` check uses Chebyshev distance but the check is `xDist <=
  viewRange && yDist <= viewRange`.**  This is already Chebyshev, which is fine — but it
  is not Euclidean or Manhattan. Any future designer who assumes a "circle" of visibility
  will be surprised. No comment explains the choice.

- **Line 196–199 — fallback `tempGame` returns `undefined` from `get`, not `null`.**
  Callers `isThreatening` and `isThreatened` do a truthiness check on `attackedPiece`
  (lines 142, 163), which handles `undefined` correctly. But the type annotation on
  `tempGame.get` says it can return `null | undefined`, so the contract is fine.
  The risk is: if chess.js's `get()` ever changes to throw on invalid squares (rather
  than returning null), this fallback does not protect the callers.

**Code smells**

- `getMoves` has a hardcoded `'0'` at fields[4] (halfmove clock). This is defensible but
  undocumented.
- The `runRangeTest` signature mixes `playerColor: 'white' | 'black'` (English) with the
  rest of the codebase's `'w' | 'b'` (chess.js convention). This inconsistency is
  pervasive and forces a repeated `playerColor[0].toLowerCase()` conversion everywhere.

---

### 2. `src/game/friction.ts` — Grade: A-

This file is the cleanest in the project. The `FrictionState` class properly isolates
per-game state. The module-level singleton forwarding exports are a pragmatic migration
shim and the comment explains why. The `setFrictionRandom` escape hatch for tests is
correct.

**Bugs**

- **Line 70–71 — case comparison mismatch in `isFrictionBlocked`.**
  `sourceType` is built with casing relative to color (uppercase for white, lowercase for
  black). Then `frictionKey` is the raw key from `chessPieces` which is always lowercase
  (`p`, `r`, etc.). The comparison `sourceType.toLowerCase() === frictionKey` normalizes
  both to lowercase, so this works — but then line 72 does
  `pieceCapabilities[sourceType.toUpperCase()]` to look up the caps. For black pieces,
  `sourceType` was *already* lowercase, so `toUpperCase()` gives `'P'`, `'R'`, etc., which
  are the white-piece keys. `pieceCapabilitiesDefault` stores both cases separately
  (`P` and `p` with identical values), so this accidentally works with the default caps.
  If custom `pieceCapabilities` are passed that only define uppercase keys, this still
  works. If custom caps define per-color distinct values (hypothetically), this would
  silently apply the white piece cap to a black piece. This is a latent correctness bug
  waiting for a configuration that distinguishes by color.

**Simplification**

- `getNextFP` computes `Math.floor(_frictionRandom() * 6)` then clamps to 5 for the
  unlikely case where `Math.random()` returns exactly `1.0`. This is correct and the
  comment explains it. Minor: `Object.keys(chessPieces)` is evaluated fresh every call;
  since it's a module constant this could be a module-level constant array. Minor
  optimization, not a bug.

---

### 3. `src/game/piece-config.ts` — Grade: A

Tiny file, correct, no issues. The `VALID_PIECES` set check in `getPieceCaps` throws
rather than returning a default — that is the right behavior for an invalid piece key.

**Note**: `getPieceCaps` can return `undefined` at runtime if a valid piece key is in
`VALID_PIECES` but not in the caller's custom `caps` object — `caps[piece]` would be
`undefined`, and the return type is `PieceCapability`, not `PieceCapability | undefined`.
TypeScript would catch this in strict mode if callers type-check the return, but
callers blindly access `.friction`, `.value`, etc. on the result.  If custom
`pieceCapabilities` from the server omit a standard piece key, this is a crash.

---

### 4. `src/game/rectify.ts` — Grade: B-

**Bugs**

- **Lines 41–73 — `relaxIllegalHorizontalMove` and `relaxIllegalVerticalMove` share a
  structural bug: the stopper loop terminates at `stopper < 8` but `stopper` is only
  incremented when no blocker is found.**  If all 8 squares in a rank/file are empty
  (which is impossible in a real game but possible if the function is called incorrectly),
  the loop runs 8 iterations and returns `true` (no move executed). This is harmless in
  practice but the termination condition is misleading — it protects against infinite
  loops but the real bound is board geometry.

- **Lines 56–73 / 91–109 — double call to `game.get(newTarget)`.** Each iteration calls
  `game.get(newTarget)` twice: once in the while-condition check and once inside the
  block. If `game.get` is expensive (it is not in chess.js), this would matter. More
  importantly, the double-call pattern makes the code harder to read.

- **Line 23–38 — `relaxIllegalPawnMove` ignores the direction of movement entirely.**
  It moves one square toward the target row (line 23: `newTRowIdx`), but does not check
  whether the piece is a white pawn moving forward (rank increasing) or black pawn (rank
  decreasing). It infers direction from `targetIdx[0] > sourceIdx[0]`. This works if the
  caller only passes sensible source/target pairs, but the function provides no guard
  against a pawn being asked to move backwards.

- **Line 192–203 — Queen diagonal handling falls through to `diagonalDirection` even
  for non-diagonal queen moves that failed the row/col checks.** If a queen moves where
  both `rowDiff !== 0` and `colDiff !== 0`, `diagonalDirection` is called. But this can
  include cases where `rowDiff` and `colDiff` have the same absolute value (true diagonal)
  OR where they differ (illegal queen trajectory entirely). `diagonalDirection` does not
  validate that the move is actually diagonal — it just interprets signs. For a
  king-in-fog move where the queen is being rectified to an incorrect trajectory, this
  could produce a valid-looking but wrong diagonal move.

**Dead parameters**

- `pieceType` parameter in `relaxIllegalHorizontalMove` (line 42), `relaxIllegalVerticalMove`
  (line 77), and `relaxIllegalDiagonalMove` (line 112) is accepted but never read. These
  are dead parameters. TypeScript does not warn on this because the parameter is declared
  in the signature. Remove them or document why they are reserved.

**Landmines**

- `gridIndexToSquare` in fog.ts maps column `j+1` through a Record starting at `1`. If
  `newCol` or `newRow` goes out of bounds (0–7 range), the lookup returns `undefined`,
  and `newTarget` becomes `'undefinedN'` or similar. The while loop condition
  `newTarget !== target` would then never terminate on a real target. The `stopper < 8`
  guard saves this from being an infinite loop, but the resulting silent failure — no
  move executed — may be hard to diagnose. There is no bounds check before calling
  `gridIndexToSquare`.

---

### 5. `src/game/victory.ts` — Grade: B+

**Bugs**

- **Line 39 — `pieceCapabilities[cPiece].value` with no null guard.**
  `cPiece` is built from `move.captured.toLowerCase()` (black's captures) or
  `move.captured.toUpperCase()` (white's captures). If the server sends a malformed move
  where `captured` is a promotion piece letter that is not in `pieceCapabilities`, this
  throws `TypeError: Cannot read properties of undefined (reading 'value')`. No try/catch.
  The caller in Play.jsx does not catch this either. A crash here corrupts `scores`.

- **Line 35–36 — Capture color assignment is wrong for black captures.**
  When `move.color === 'w'` (white captures), the captured piece key becomes lowercase:
  `move.captured.toLowerCase()` → a black piece key (`p`, `r`, etc.). When black captures
  (`move.color === 'b'`), it becomes uppercase → white piece key. This inverts the color
  convention used in `pieceCapabilitiesDefault` where uppercase = white, lowercase =
  black. For default caps both sides have identical values, so this produces the correct
  material count by accident. If custom caps differ per color, this silently applies the
  wrong color's value to the captured piece.

- **`showVictories` — Lines 99–103: `Most Material` comparison is asymmetric.**
  For `theirOutcome` with `Most Material`, the comparison is `oppScores.MATERIAL >
  myScores.vcMaterial`. But `oppScores.MATERIAL` is the opponent's *captured* material
  total, not their net material advantage. The same comparison structure applies to
  `myOutcome` (line 77–78). If both players have `Most Material` as their VC, and the
  game ends exactly tied, neither wins (both get `NO Victory!`). This is a design
  decision, but it is not documented and may surprise players.

**Code smells**

- `OppScores` interface (lines 11–17) uses ALL_CAPS keys (`KINGCAPTURE`, `THREECHECK`,
  `MATERIAL`, `PIECES`) while `ScoreState` uses camelCase (`vcKing`, `vcChecks`,
  `vcMaterial`, `vcPieces`). These represent the same data in different shapes. Mapping
  between them happens in Play.jsx's `executeMove` socket emit and again in
  `useGameEvents.js`. This dual-schema approach is a maintenance trap — adding a new
  score category requires changes in at least 4 places.

---

### 6. `src/lib/clausewitzian-rules.ts` — Grade: C

This file is the fulcrum. Everything runs through it. The private API dependency is
acknowledged in the MEMORY.md, but the risk level has not been fully assessed.

**Critical bugs / landmines**

- **Lines 55–69 — Pass move depends on THREE private fields: `_epSquare`, `_halfMoves`,
  `_turn`.** These are chess.js internals with no guaranteed stability. The save/restore
  pattern is correct in intent but:
  1. If chess.js renames `_epSquare` to `_enPassantSquare` (plausible in a semver-minor),
     the save captures `undefined`, and the restore writes `undefined` back. No error is
     thrown. En-passant availability silently breaks for all moves following a pass.
  2. The catch block (lines 67–70) manually flips `_turn`. This bypasses ALL chess.js
     internal state updates that normally accompany a turn change (e.g. incrementing
     move counters, managing history). After a rejected null-move, the board is in a
     half-mutated state — chess.js `undo()` cannot recover from `_turn` being flipped
     manually since there is no history entry.

- **Lines 79–116 — `move()` via `_moves` + `_makeMove`.**
  `_makeMove` does not update the public `history()` or `pgn()` state — those are updated
  in chess.js's public `move()` which calls `_makeMove` internally along with other
  bookkeeping. As a result, `this.pgn()` and `this.history()` will be wrong/empty for
  pseudo-legal moves executed through `_makeMove`. The PGN replay test passing is
  suspicious — if it uses the standard chess.js move path for replays (not this one) it
  would not catch this.

  **Verify this immediately.** If `_makeMove` does call the history machinery in chess.js
  1.x, this is fine. If it does not, `pgn()` and `history()` are corrupted for all
  pseudo-legal moves.

- **Line 167 — `load(fen)` resets `moveNumber` from chess.js's `moveNumber()`.** The
  MEMORY.md explicitly says this diverges after promotions, en passant, and other edge
  cases. `load()` will desync the authoritative `moveNumber` maintained by
  `ClausewitzianRules` from the store's value. The workaround (`set_move_number()`) is
  documented in `set_move_number`'s comment, but `load()` does not call it — callers
  must remember to call `set_move_number` after every `load()`. This is a footgun: a
  caller who does `rules.load(fen)` without following up with `set_move_number()` silently
  desyncs turn accounting.

- **Lines 196–204 — `_updateKingsAfterMove` does not handle promotion to queen (or any
  piece other than king).** This is fine — promotions don't change king positions. But
  the `move.piece === 'k'` check trusts the move record's piece field. If `_makeMove`
  produces a Move object where `.piece` is wrong (e.g., after a promotion, where the
  piece that moved was a pawn but something about the Move constructor misreports),
  the king position cache would be silently wrong.

**`as any` / type unsafety**

- Line 55: `this.chess as unknown as { _epSquare: number; _halfMoves: number; _turn: Color }` —
  typed assumption with no runtime verification.
- Line 79: same pattern for `_moves` and `_makeMove`.
- Line 84: `m as ConstructorParameters<typeof Move>[1]` — the raw move internal is cast
  to the Move constructor's second parameter type with no runtime check.
- Line 141: same cast in `moves()`.

All four casts are points where chess.js internal changes produce silent runtime failures
with no type error.

**Version pinning**

`package.json` uses `^1.0.0` for chess.js per MEMORY.md. A patch release can break all
four private API surfaces simultaneously. This must be pinned to an exact version before
any deployment.

---

### 7. `src/utils/fenUtils.js` — Grade: B

**Bugs**

- **`mergeFENs` (line 42) — trusts caller that `myFEN` and `theirFEN` have valid FEN
  position strings.** `myFEN.split(' ')[0].split('/')` produces a length-8 array only
  if the FEN position field has 8 ranks. If either player's setup FEN is malformed or
  empty (e.g., `positionToFEN({}, 'white')` → valid but produces `'8/8/8/8/8/8/8/8 w - - 0 1'`),
  the split still produces 8 ranks of `'8'`. A `position = {}` with no pieces placed
  produces a valid empty-board FEN, which then gets merged as-is — opponent gets no
  pieces. No guard and no error.

- **`mergeFENs` (line 47–50) — picks ranks `[0]`, `[1]` from black's FEN and `[6]`, `[7]`
  from white's FEN.** This assumes each player places pieces only in their back two ranks.
  FEN rank 0 = rank 8 (back rank for black), rank 1 = rank 7 (second rank for black),
  rank 6 = rank 2 (second rank for white), rank 7 = rank 1 (back rank for white). This
  is correct IF the placement constraint enforced in Setup.jsx (isMyZone) is airtight.
  If a bug in Setup.jsx allows a white piece to be placed on rank 3, `mergeFENs` will
  silently discard it because it only copies ranks 6 and 7. No validation.

- **`getPieceValue` (line 5) — uses `??` operator.** If `PIECE_VALUES[pieceCode[1]]` is
  `0` (which is not possible with the current table, but King has `value: 2`), the `??`
  does not trigger (only triggers on `null`/`undefined`). Safe as written, but fragile
  if someone adds a piece type with value 0.

**Style**

- `positionToFEN` comment (lines 11–13) accurately documents the S-11 side-to-move
  caveat. Good. But the function still emits a misleading FEN with a per-player side
  field that is immediately discarded. The function should not accept `playerColor`
  if it's not the authoritative source — pass `'w'` always and document that.

---

### 8. `app.js` — Grade: C-

**Security — Critical**

- **Lines 150–153 / 362–400 / and every other `socket.on` handler — NO AUTHENTICATION.**
  Any connected socket can emit any event with any `userId` or `gameId`. There is no
  session token, no per-socket identity verification, and no check that the userId on
  an event matches the socket's `socket.userId`. Specific exploits:

  - `socket.on('move', msg)` (line 545): a player can emit a move with another player's
    `gameId` and their opponent's `userId` to inject moves on their behalf.
  - `socket.on('gameover', msg)` (line 310): any client can emit a fake gameover for any
    game, ending it prematurely.
  - `socket.on('settingsUpdate', msg)` (line 363): any client can change settings for any
    game they are not in.
  - `socket.on('resign', msg)` (line 296): any client can force any player to resign.

  The `getPlayerColor(gameId, userId)` helper (line 338) partially mitigates the settings
  events, but it trusts the `userId` from the message payload, not the socket's own
  `socket.userId`. An attacker who knows two players' usernames can manipulate their game.

- **Line 44 — CORS: `origin: '*'`.**
  `new Server(http, { cors: { origin: '*' } })` allows any origin to connect. In
  combination with the lack of authentication, this means any webpage on the internet
  can establish a socket and interact with any game. Acceptable for a demo; unacceptable
  for deployment.

- **Lines 704–709 — Username validation (L-12) only checks length.**
  No sanitization of characters. A username of `<script>alert(1)</script>` (30 chars)
  passes validation. This username is stored in `users`, broadcast to all connected
  clients via `joinlobby`, and rendered by the frontend. If the frontend ever renders
  it as HTML (not as text content), this is stored XSS.

**Bugs**

- **Lines 198–199 — Race condition: `users[game.users.white].games` accessed before
  confirming `users[game.users.white]` exists.**
  After the invite is received and before `activeGames` is populated, the opponent's
  socket might have disconnected. The check at lines 207–210 only fires AFTER the
  `users[...].games[game.id] = game.id` writes at lines 198–199. If `users[whiteId]`
  is undefined at line 198 (because white disconnected after the invite was sent but
  before the handler ran), this throws and the game object is left in `activeGames`
  without cleanup.

- **Lines 787–798 — `handleGameCleanupWithDroppedPlayer` duplicates the deletion logic
  from `deleteActiveAndUserGamesSafely` but does NOT use it.** The TODO on line 787
  acknowledges this. The duplicate deletes `activeGames[gameId]` directly without the
  safety guards in the utility function. If the game has already been deleted (e.g., both
  players disconnect simultaneously), this catches the error (line 796) but
  `deleteActiveAndUserGamesSafely` already handles the guard at line 657. Using the
  utility would eliminate the duplication and the raw try/catch.

- **Lines 569–597 — `sendscores` handler stores spectator views but uses
  `msg.pColor === 'white'` (line 584) to determine the view key.** `pColor` comes
  from the message payload, which is unvalidated. An adversarial client can claim to be
  white and overwrite the white spectator view with a falsified FEN.

- **Line 284–285 — `pendingInvites[matched] = userId`** in the quickmatch handler
  records the match as a pending invite. But if the matched player's `inviteaccepted`
  or `invitedenied` fires, it deletes `pendingInvites[socket.userId]` (line 241/249).
  For quickmatch, `socket.userId` is the *matchee*, not the person in the queue. The
  delete targets the correct key. This is correct but the asymmetry is subtle enough
  to be a maintenance risk.

- **Lines 129–130 — `lobbyUsers[socket.userId]` checked AFTER `users[socket.userId]`
  is already deleted at line 133.** The order in the disconnect handler: check
  `lobbyUsers`, then delete `users`. This means if `lobbyUsers` check at line 129 fails
  but the user IS in `lobbyUsers` (e.g., due to a different key), they are not cleaned
  up. The check and delete are on the same key so this is fine as written, but the
  guard at line 129 is redundant — the `delete` at line 130 is safe even if the key
  does not exist.

**Code smells**

- **`persistToMongoDB` is defined inside the `io.on('connection', ...)` callback
  (line 808).** Every socket connection creates a new closure for this function. It
  doesn't close over anything socket-specific (it only uses the outer `mongo`), so it
  is functionally equivalent to a module-level function but wastes a closure allocation
  per connection. Minor for low-concurrency use, but it's a sign of where the original
  code lost its structural discipline.

- **`doLogin`, `doLobbyRejoin`, `emitLoginAndJoinLobby`, `deleteActiveAndUserGamesSafely`,
  `handleGameCleanupWithDroppedPlayer`, `generateGameId`, `buildSettingsState`,
  `getPlayerColor`, and the `DEFAULT_MATCH_SETTINGS` / `MATCH_SETTINGS_NUMERIC` constants
  are ALL defined inside `io.on('connection', ...)`.** None of them close over the socket
  in a way that requires this. They should be module-level functions. As written, every
  new socket connection shadows the previous definitions, and any stack trace mentioning
  these functions will show them as anonymous inner functions.

- **Line 310–321 — `gameover` handler saves `msg.board` into `activeGames[msg.gameId]`
  BEFORE checking `if (!activeGames[msg.gameId]) return`.** The save happens at line 314
  before the guard at line 313. Reversed order — if the game does not exist, line 314
  crashes with `TypeError: Cannot set properties of undefined`. Wait — the guard at line
  313 is `if (!activeGames[msg.gameId]) return`, and line 314 is
  `activeGames[msg.gameId].board = msg.board`. Line 313 runs FIRST. This is actually
  fine. I misread the order. No bug here. But it is confusing that the emit (line 311)
  fires before the existence check (line 313) — the spectator broadcast happens even for
  nonexistent games.

---

### 9. `src/pages/Play.jsx` — Grade: C+

**Bugs**

- **Lines 33–38 — `advanceFriction` uses the module-level friction singleton, not a
  per-game instance.** When a game ends and a new game starts in the same browser session
  (without a page reload), the singleton `_default` FrictionState carries over the
  previous game's friction state. The friction is "reset" only when Play.jsx's mount
  effect runs (lines 130–133: `fpSetCurrent(null); fpSetNext(null)`). But this is inside
  the `useEffect` that depends on `[actualFEN, playerColor]` — if those values happen to
  not change between games (e.g., same FEN, same player color assignment), the reset
  never fires.

- **Line 104 — `rules.set_move_number(useGameStore.getState().moveNumber)` inside a
  `useEffect` that already has `actualFEN` and `playerColor` as deps.** If `moveNumber`
  in the store changes after this effect runs (which it can, since it's not a dep), the
  rules engine is not re-synced. The comment in the source acknowledges this is needed
  for FEN reconstruction mid-game, but using `useGameStore.getState().moveNumber` instead
  of the reactive `moveNumber` from `store` is intentional to avoid an effect dep cycle.
  However, this means the initial `rules.set_move_number()` call is frozen at the store
  value at mount time — if the game reconnects mid-game with a stale `moveNumber`, the
  rules counter is wrong from the start.

- **Lines 157–226 — `executeMove` callback.** The `useCallback` dep array includes
  `playerColor` but not `rulesRef`. This is intentional (refs are stable), but
  `rulesRef.current` is accessed inside the callback. If `rulesRef.current` is replaced
  between the callback's creation and its invocation (which can happen if the mount
  effect re-creates the rules engine), the callback holds the ref correctly — but the
  closure over `playerColor` from the dep array is stale if `playerColor` ever changes.
  In practice `playerColor` is assigned at game start and doesn't change, so this is
  low risk.

- **Lines 209–224 — `game_over()` check AFTER `executeMove` does not account for the
  king_capture branch above it (lines 187–205).** If `vcKing` is true (king capture),
  the code sets `gameOver(true)` and emits `comparescores`. Then execution falls through
  to line 209 where `rulesRef.current.game_over()` is also checked. Since a king capture
  forces `forceEnd()` inside `checkScores`, `game_over()` returns true here too. This
  emits a second `gameover` event and a second `comparescores`. The server relays both;
  the receiving client gets duplicate events. `onCompareScores` in `useGameEvents` has
  a `sentScores` guard that prevents double-sending, but the duplicate `gameover` emit
  is unguarded on the server side.

- **Line 232–236 — `window.__onPieceDrop` is assigned on every render.**
  This is inside the function body, not inside a `useEffect`. On every re-render,
  `window.__onPieceDrop` is reassigned. Since `handleDrop` is redefined each render
  (it's not memoized with `useCallback`), this is actually correct behavior — the hook
  always points to the latest closure. But it is an undeclared side effect in render,
  which is an anti-pattern. It also means the global is set even when the component
  unmounts and remounts, without cleanup.

**Stale closures / missing deps**

- **Lines 157–226 — `executeMove` closes over `playerColor` from `useConnectionStore`
  (line 52) via the component scope.** If `playerColor` ever changes (not expected in
  current design), the closure is stale. Same for `gameId` and `playerName`. These are
  in the dep array so they would be refreshed — this is actually correct.

- **Lines 266–311 — `handlePass` is not memoized.** It is recreated every render and
  passed to the Pass button's `onClick`. Not a correctness bug, just an unnecessary
  allocation.

**Security**

- `handleDrop` trusts `rulesRef.current.get(from)` to identify the piece. In production
  mode with VITE_TEST_MODE off, `__onPieceDrop` is not exposed. But in test mode (line
  232), any script can call `window.__onPieceDrop(from, to)` to execute a move. This
  bypasses friction, turn checks, and gameOver guards if the arguments are crafted
  carefully. However, `handleDrop` itself still checks `isMyTurn && !gameOver`, so it
  provides some defense. `isFrictionBlocked` is also called. The exposure is limited.

---

### 10. `src/pages/Setup.jsx` — Grade: B-

**Bugs**

- **Lines 55–63 — `getPieceValueLive` is called inside a `useMemo` (lines 71–80) but
  `getPieceValueLive` reads `useGameStore.getState()` which is NOT reactive.** If
  `pieceCapabilities` in the store changes (because the opponent proposed new settings
  and the player accepted), the `useMemo` that computes `budget` and `pieceCount` does
  not re-run because its dep array is `[position]` only. The budget display is stale
  until `position` changes. This can cause the budget bar to show the wrong number while
  `pieceCapabilities` are actively being negotiated.

- **Lines 71–80 — `getPieceValueLive` is used inside the `useMemo` but the ESLint
  disable on line 79 suppresses the warning about missing deps.** The correct fix is to
  include `pieceCapabilities` from the store in the dep array, or to move the budget
  calculation into a store selector. The ESLint disable is a red flag here: it hides a
  real staleness problem.

- **Lines 172–195 — `handleDrop(square, piece)` signature does not match `handleBoardDrop`
  calling convention.** `handleBoardDrop` (lines 197–205) extracts the square from the
  DOM and calls `handleDrop(squareEl.getAttribute('data-square'), piece)`. This is
  fine. But `handleDrop` is also the component-internal handler — it's not passed to
  `react-chessboard`. The `allowDragging: false` prop on the `Chessboard` (line 311)
  prevents native board drag events. The drag flow goes through HTML5 drag events
  (`onDragStart` / `onDrop`), not react-chessboard's built-in dnd. This is deliberate
  but the naming (`handleDrop`) is the same as the react-chessboard callback convention,
  which creates reader confusion.

- **Line 209 — `canStart = hasKing && budget <= maxBudget && !meReady`.**
  The condition `!meReady` prevents re-clicking Start after readying up, which is
  correct. But if `budget === maxBudget`, `budget <= maxBudget` is true — the player
  can start at exactly the budget limit. This is intended but subtle.

- **Lines 233–238 — `handleStart` race condition.**
  After emitting `readyup`, the code immediately checks `opponentReady` from the store
  (via `useGameStore.getState()`). If the opponent's `readyup` event arrives and is
  processed by `useSetupEvents` before the `handleStart` function runs this check, the
  game transitions immediately without waiting for the socket round-trip. This is the
  intended fast-path. But if `theirStartFEN` is set but the FEN was corrupted (e.g., an
  empty position), `mergeFENs` will produce a starting position with one side having no
  pieces. There is no FEN validity check before `setActualFEN(fullFEN)`.

**Code smells**

- `toggleTheme` is duplicated exactly between `Setup.jsx` and `Play.jsx`. This is a
  utility function that belongs in a shared module.

- The `showStartWarning` dialog (lines 445–461) has a "Dismiss" button that closes the
  warning without blocking start. The player can then click Start again (since `meReady`
  is still false) and it will bypass the warning the second time — `settingsPending`
  hasn't changed. This is arguably a UX bug: the warning is cosmetic-only.

---

## Top 10 Most Dangerous Issues

Ranked by potential for silent data corruption, security breach, or hard-to-reproduce
game breakage.

**1. [SECURITY] app.js — Unauthenticated event handling.**
Any socket can emit `resign`, `move`, `gameover`, or `settingsUpdate` for any game by
passing a crafted `gameId` and `userId`. The server does not verify the emitter is
a game participant. File: `app.js`, lines 296, 310, 363, 545.

**2. [LANDMINE] clausewitzian-rules.ts — Private API brittleness with no version pin.**
`_moves`, `_makeMove`, `_epSquare`, `_halfMoves`, `_turn` are accessed directly. `^1.0.0`
allows patch bumps. A chess.js release that renames or restructures any of these causes
silent failure: wrong FENs, wrong turn state, empty move history. Pin to an exact version
now. File: `clausewitzian-rules.ts`, lines 55–70, 79–116.

**3. [BUG] clausewitzian-rules.ts — Manual `_turn` flip after failed null-move breaks
undo().** After the catch block at line 67, `chess.undo()` has no history entry for this
state change. If the receiving player receives a pass move that triggered this path, their
undo stack is corrupted. File: `clausewitzian-rules.ts`, lines 67–70.

**4. [BUG] Play.jsx — Double gameover/comparescores emit after king capture.**
When a king is captured (`vcKing` becomes true), the code sets `gameOver(true)` and emits
`comparescores` in the king-capture branch (lines 187–204). It then falls through to the
`game_over()` check (line 209) which is also true (forceEnd was called), emitting a second
`gameover` and `comparescores`. Two `comparescores` events arrive at the opponent. File:
`Play.jsx`, lines 187–224.

**5. [BUG] victory.ts — Captured piece material lookup uses inverted color key.**
`move.captured.toLowerCase()` for white captures, `.toUpperCase()` for black captures.
This maps to the wrong color's piece entry in `pieceCapabilities`. Harmless with default
caps (values are identical per color), fatal if custom caps ever distinguish by color.
File: `victory.ts`, lines 35–39.

**6. [BUG] clausewitzian-rules.ts — `load()` resets `moveNumber` from chess.js without
caller contract enforcement.** Any call to `rules.load(fen)` silently desyncs the
authoritative move counter unless the caller immediately follows with `set_move_number()`.
No documentation or assertion enforces this. File: `clausewitzian-rules.ts`, line 167.

**7. [LANDMINE] rectify.ts — Out-of-bounds `gridIndexToSquare` calls have no guard.**
In `relaxIllegalHorizontalMove`, `relaxIllegalVerticalMove`, and
`relaxIllegalDiagonalMove`, the column/row index walks can go out of the 0–7 grid bounds
before the `stopper` terminates the loop. The resulting `newTarget` is a garbage string
that never matches any real target, silently returning `true` (no move executed) instead
of an error. File: `rectify.ts`, lines 52–154.

**8. [SECURITY] app.js — `sendscores` spectator view can be forged.**
A client claiming `pColor: 'white'` can overwrite the spectator's white-view FEN with an
arbitrary FEN string, allowing spectators to see a fabricated board position. File:
`app.js`, lines 579–597.

**9. [BUG] Setup.jsx — Budget and pieceCount stale when pieceCapabilities changes.**
`getPieceValueLive` reads store state non-reactively inside a `useMemo([position])`. If
settings negotiation changes piece values, the budget display does not update until the
player moves a piece. A player could exceed the real budget without seeing a warning.
File: `Setup.jsx`, lines 71–80.

**10. [LANDMINE] fog.ts — `getMoves` strips castling rights from the FEN.**
All fog visibility and threat calculations use a modified FEN with no castling rights
(`fields[2] = '-'`). Castling moves are never in the move set used for visibility. If
castling is a legal game action (it is, unless the variant intentionally disables it),
fog/threat calculations are systematically wrong for king and rook positions near their
starting squares. File: `fog.ts`, lines 83–84.

---

## Questions for JK

1. **Is castling an intentional part of Clausewitzian Chess, or is it disabled by the
   variant rules?** fog.ts strips castling rights for all FEN modifications. If castling
   is disabled, line 83 is correct and should be documented. If it's allowed, fog
   visibility for castling scenarios is wrong.

2. **Does `_makeMove` update chess.js's internal history in version 1.x?** The answer
   determines whether `pgn()` and `history()` are reliable after pseudo-legal moves. If
   not, the PGN replay test should be failing — or it is testing via a path that does not
   go through `_makeMove`.

3. **What is the intended behavior when both players have `Most Material` and end tied?**
   Currently both get `NO Victory!`. This should be documented in behavior-specs.md or
   a tie-breaking rule should be added.

4. **Are per-color distinct `pieceCapabilities` values ever expected to be used?**
   Several bugs (victory.ts color inversion, friction.ts `toUpperCase` for caps lookup)
   are harmless only because default caps have identical values for `P` and `p`. If
   future custom configs differ per color, these bugs activate simultaneously.

5. **Is there a plan to authenticate Socket.io events, or is the game intended to remain
   trust-based?** The current architecture trusts every message payload. For a classroom
   game with known participants this may be acceptable — but it should be an explicit
   decision, not an oversight. The answer affects the risk level of issues #1 and #8
   above.
