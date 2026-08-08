# chess.js Fork Diff — Clausewitzian Chess

## Summary

The fork is based on chess.js 0.10.3 (1,681 lines upstream) and extends it to 1,811 lines — an addition of approximately 130 lines. There are seven categories of modification: one new internal state variable (`kingCaptured`), one entirely new internal function (`make_move_pass`), two new public API methods (`get_move_number`, `set_max_move_number`), one completely rewritten public method (`game_over`), three significantly modified internal functions (`generate_moves`, `make_move`, `king_attacked`), and one modified public method (`move`). The overall character of the changes is: the game-over condition is replaced with a move-count ceiling, legal move filtering is fully disabled so all pseudo-legal moves are returned, king capture is explicitly permitted and tracked rather than prevented, and pass turns are supported. Fog-of-war and friction mechanics are not embedded in chess.js itself — they live in `default.js` on the client side. All modifications are functional changes to the game rules engine, not cosmetic or organizational.

**Castling note (confirmed 2026-05-01):** Castling is **intentionally disabled** in Clausewitzian Chess — the game design doc (`docs/game-design.md §6`) states explicitly: "No castling (intentional — too complex with custom setup)." The castling-related code in the fork (safety-check removal, `kingCaptured` gate, inner guard bugs) is dead code from the game's perspective. The castling bugs listed below are real logic errors but have zero gameplay impact. They do not need to be replicated or fixed in the rewrite — the castling block should simply be removed.

---

## Added Public APIs

### `get_move_number()`

- **Signature:** `get_move_number: function()`
- **Returns:** `move_number` (integer)
- **Line in fork:** ~1380
- **What it does:** Exposes the internal `move_number` counter. Not present in upstream. Used by the server (`app.js`) and/or client to determine how many full moves have elapsed, which drives the `game_over` replacement logic.

### `set_max_move_number(max_num)`

- **Signature:** `set_max_move_number: function(max_num)`
- **Parameters:** `max_num` — integer, or the string `"Inf"`
- **Line in fork:** ~1384
- **What it does:** Sets the internal `MAX_NUMBER_OF_MOVES` ceiling. Passing `"Inf"` sets it to 300 (a practical infinity). All other values set it directly. This is the control surface for the game's configurable time limit — callers can set how many moves a game runs before `game_over()` returns `true`.

---

## Modified Functions

### `game_over(trigger = false)`

**Upstream:**

```javascript
game_over: function() {
  return (
    half_moves >= 100 ||
    in_checkmate() ||
    in_stalemate() ||
    insufficient_material() ||
    in_threefold_repetition()
  );
}
```

**Fork:**

```javascript
game_over: function(trigger = false) {
  if (trigger) {
    MAX_NUMBER_OF_MOVES = 2;
  }
  return (move_number > MAX_NUMBER_OF_MOVES);
  // [upstream logic commented out]
}
```

**What changed:** The entire standard chess game-over condition (checkmate, stalemate, 50-move rule, insufficient material, threefold repetition) is replaced with a single move-count ceiling. The function now accepts an optional `trigger` boolean: if `true`, it forces `MAX_NUMBER_OF_MOVES` to 2, which causes `game_over()` to immediately return `true` on the very next call (since `move_number` starts at 1 and is already ≥ 1). The `MAX_NUMBER_OF_MOVES` variable is initialized to 20 at the top of the Chess closure.

**Why it matters for the rewrite:** Game-over is exclusively controlled by the move counter or by an explicit trigger signal from the server. None of the standard chess termination conditions apply. The upstream logic is entirely commented out, not conditionally branched — it is dead code.

---

### `generate_moves(options)` — legal move filtering disabled; castling safety checks removed; `kingCaptured` guard added

**Upstream castling block (king-side):**

```javascript
if (
  board[castling_from + 1] == null &&
  board[castling_to] == null &&
  !attacked(them, kings[us]) &&
  !attacked(them, castling_from + 1) &&
  !attacked(them, castling_to)
) {
  add_move(board, moves, kings[us], castling_to, BITS.KSIDE_CASTLE);
}
```

**Fork castling block (king-side):**

```javascript
if (
  board[castling_from + 1] == null &&
  board[castling_to] == null //&&  // we allow castling through attacks here
  //!attacked(them, kings[us]) &&
  //!attacked(them, castling_from + 1) &&
  //!attacked(them, castling_to)
) {
  // only submit it if the things are valid (don't know why sometimes post king capture ends here)
  if (board[kings[us] && board[castling_to]]) {
    add_move(board, moves, kings[us], castling_to, BITS.KSIDE_CASTLE);
  }
}
```

**Fork castling block (queen-side):**

```javascript
if (
  board[castling_from - 1] == null &&
  board[castling_from - 2] == null &&
  board[castling_from - 3] == null //&&  // we allow castling through attacks here
  //!attacked(them, kings[us]) &&
  //!attacked(them, castling_from - 1) &&
  //!attacked(them, castling_to)
) {
  if (board[kings[us]] && board[castling_to]) {
    add_move(board, moves, kings[us], castling_to, BITS.QSIDE_CASTLE);
  }
}
```

**Upstream function return (legal filter):**

```javascript
if (!legal) {
  return moves;
}
var legal_moves = [];
for (var i = 0, len = moves.length; i < len; i++) {
  make_move(moves[i]);
  if (!king_attacked(us)) {
    legal_moves.push(moves[i]);
  }
  undo_move();
}
return legal_moves;
```

**Fork function return:**

```javascript
// we want to return all moves always, regardless of the legal option
return moves;
// if (!legal) {
//   return moves;
// }
// [legal filter block commented out]
```

**Fork outer castling guard (new):**

```javascript
if ((!single_square || last_sq === kings[us]) && !kingCaptured) {
```

Upstream has: `if (!single_square || last_sq === kings[us]) {`

**What changed:**

1. The three `attacked()` checks for castling through/into check are commented out on both king-side and queen-side. Castling is allowed through attacked squares.
2. The entire legal move filter (the loop that calls `make_move`/`king_attacked`/`undo_move`) is commented out. The function always returns all pseudo-legal moves regardless of the `legal` option passed by the caller.
3. A `!kingCaptured` guard is added to the castling block — if the king has been captured, castling generation is skipped entirely.
4. The inner castling guards (`if (board[kings[us] && board[castling_to]])` / `if (board[kings[us]] && board[castling_to])`) are defensive null-checks added by the fork author, apparently to prevent crashes after a king capture leaves `kings[us]` in an unexpected state.

**Why it matters for the rewrite:** The move legality model is completely different from standard chess. Any pseudo-legal move is valid. There is no check for moving into check. Kings can be captured because the filter that would prevent it is disabled. The game-over condition (king capture) is handled at the application layer in `app.js`, not in chess.js.

---

### `make_move(move)` — king capture detection; promotion side-effect; `targetPieceType` capture tracking

**Upstream:**

```javascript
function make_move(move) {
  var us = turn;
  var them = swap_color(us);
  push(move);

  board[move.to] = board[move.from];
  board[move.from] = null;
  // ... (no king capture detection, no promotion kingCaptured)
  if (move.flags & BITS.PROMOTION) {
    board[move.to] = { type: move.promotion, color: us };
  }
  // ... rest follows
```

**Fork additions:**

```javascript
var targetPieceType = get(move.to); // Added so we can know if the target was a king (if so it was captured)

board[move.to] = board[move.from];
board[move.from] = null;
// ...
if (move.flags & BITS.PROMOTION) {
  board[move.to] = { type: move.promotion, color: us };
  castling[us] = ''; // have to turn castling off or else it'll choke when trying to find moves
  kingCaptured = true;
}

// if we've captured the king, set the kings object to null
if (targetPieceType) {
  if (targetPieceType.type === KING) {
    kings[board[move.to].color] = null;
  }
}
```

**What changed:**

1. `targetPieceType` is captured via `get(move.to)` before the board is mutated, so the piece being captured can be inspected afterward.
2. If the captured piece is a `KING`, `kings[capturedColor]` is set to `null`. This disables king-attacked checks and castling generation for the captured side gracefully.
3. The `PROMOTION` branch additionally sets `castling[us] = ''` and `kingCaptured = true`. See "Possible Bugs" section — this `kingCaptured = true` in the promotion block is almost certainly a bug.

**Why it matters for the rewrite:** King capture is a valid game event. The new system sets `kings[color]` to `null` upon king capture, and `king_attacked()` handles the null check. The `kingCaptured` flag is a secondary signal used to gate castling generation, but it is set incorrectly (see bugs).

---

### `king_attacked(color)` — null guard for captured king

**Upstream:**

```javascript
function king_attacked(color) {
  return attacked(swap_color(color), kings[color]);
}
```

**Fork:**

```javascript
function king_attacked(color) {
  if (kings[color]) {
    return attacked(swap_color(color), kings[color]);
  } else {
    return false; // if the king is captured, it can't be attacked
  }
}
```

**What changed:** A null/falsy guard is added. If `kings[color]` is null (king has been captured), the function returns `false` instead of passing `null` to `attacked()`, which would crash or return garbage. This pairs with the `make_move` change that sets `kings[color] = null` on king capture.

**Why it matters for the rewrite:** `in_check()`, `in_checkmate()`, `in_stalemate()` all call `king_attacked()`. Since those functions are still wired up in the fork (even if `game_over` doesn't use them), this guard prevents crashes in post-king-capture states.

---

### `move(move, options)` — pass move handling

**Upstream:**

```javascript
move: function(move, options) {
  var sloppy = ...;
  var move_obj = null;

  if (typeof move === 'string') {
    move_obj = move_from_san(move, sloppy);
  } else if (typeof move === 'object') {
    // ...
  }
  // ...
}
```

**Fork — added before the string/object branch:**

```javascript
if (typeof move === 'string' && move === 'pass') {
  // pass move detected, skip the rest here
  make_move_pass();
  return 'passed';
}
```

**What changed:** The public `move()` method intercepts the string `"pass"` before attempting SAN parsing. When detected, it calls the new `make_move_pass()` function and returns the string `"passed"`. This is the entry point for friction/jamming mechanics — when a unit is jammed or a player passes, the caller sends `chess.move("pass")`.

**Why it matters for the rewrite:** The pass mechanism is invoked via the standard `move()` API. The return value is the string `"passed"` rather than a move object, which callers must handle distinctly. Any code that calls `chess.move(...)` and expects a move object must account for this string return.

---

## Removed / Disabled Logic

### Legal move filtering — fully disabled

The entire legal move filter in `generate_moves` is commented out (lines 657–671 in the fork). The `legal` option parameter is accepted but completely ignored. All callers that pass `{ legal: false }` (like `perft`) get the same behavior as callers that pass `{ legal: true }` — all pseudo-legal moves are returned.

### Castling safety checks — disabled

The three `attacked()` preconditions for castling (king not in check, king doesn't pass through attacked square, castling destination not attacked) are commented out for both king-side and queen-side. Castling is allowed freely as long as the path is physically clear.

### Standard game-over conditions — entirely replaced

`in_checkmate()`, `in_stalemate()`, `insufficient_material()`, `in_threefold_repetition()`, and the 50-move half-move counter check are all commented out of `game_over`. They remain as callable functions but are not used by `game_over`.

---

## Added Internal State

### `kingCaptured` (boolean, initialized `false`)

- **Declaration line in fork:** ~172
- **Comment:** `// jk adding to help make things easier`
- **Set to `true`:** In the `PROMOTION` branch of `make_move` (almost certainly a bug — see below)
- **Read in:** `generate_moves` — gates the entire castling generation block
- **Never reset to `false`:** Once set, it is never cleared. There is no reset in `undo_move`, `clear`, or `reset`.

### `MAX_NUMBER_OF_MOVES` (integer, initialized `20`)

- **Declaration line in fork:** ~56
- **Modified by:** `set_max_move_number()` public API and by `game_over(trigger=true)`
- **Read by:** `game_over()`
- **Not present in upstream** — upstream has no configurable move ceiling.

---

## Possible Bugs / Ambiguities

### 1. `kingCaptured = true` set on pawn promotion (bug — harmless in practice)

**Update:** Since castling is intentionally disabled, the gameplay impact of this bug is zero — castling was never supposed to work, so permanently disabling it via `kingCaptured` changes nothing a player would see. However it is still logically wrong and should not be replicated in the rewrite.

In `make_move`, when `move.flags & BITS.PROMOTION` is true (a pawn reaches the back rank), the fork sets `kingCaptured = true`. This is wrong — a pawn promotion is not a king capture. The intent was presumably to disable castling generation in some post-promotion edge case (the comment says "have to turn castling off or else it'll choke"), but using `kingCaptured` for this purpose is incorrect and has a cascading effect: once any pawn promotes, `generate_moves` will permanently skip all castling generation for the rest of the game, even for moves unrelated to the promoted pawn.

The `castling[us] = ''` line immediately before it is the correct fix for the castling issue — that line already disables castling for the side that just promoted. The `kingCaptured = true` line is redundant at best and globally damaging at worst.

### 2. `kingCaptured` is never reset

The `kingCaptured` flag has no reset path. `undo_move()` does not restore it. `clear()` does not reset it. If `game_over(trigger=true)` is called (which sets `MAX_NUMBER_OF_MOVES = 2` as a side effect), `kingCaptured` remains in whatever state it was. This means that if a game is replayed from an earlier position using `load()` or `reset()`, the flag may still be `true` from the previous game. In practice this may not matter if each game creates a new `Chess()` instance, but it is an invisible invariant violation.

### 3. Inner castling guard logic is suspicious — confirmed non-issue

**Update:** Castling is intentionally disabled (game design doc §6). This bug, and bug #2 (safety checks removed), are dead code. Remove the entire castling block in the rewrite rather than fixing it.

#### Original finding: Inner castling guard logic is suspicious (`board[kings[us] && board[castling_to]]`)

In the king-side castling block, the fork adds:

```javascript
if (board[kings[us] && board[castling_to]]) {
```

This condition evaluates `kings[us] && board[castling_to]` first (JavaScript short-circuit), which returns either `0`/`false`/`null` (falsy) or `board[castling_to]` (an object or null). It then indexes `board` with that result. This is almost certainly not what was intended — the likely intent was `if (board[kings[us]] && board[castling_to])` (note: queen-side has the correct form). The king-side version is a bug: if `board[castling_to]` is a piece object (truthy), `board[<object>]` will be `undefined` (falsy), so the castling move is never added. If `board[castling_to]` is null (square is empty — the normal case for castling), the expression short-circuits to null/falsy and the move is also never added. In practice, **king-side castling is always suppressed in the fork** due to this logic error.

### 4. `kings[board[move.to].color] = null` — color attribution after board mutation

In `make_move`, the king capture detection reads:

```javascript
if (targetPieceType.type === KING) {
  kings[board[move.to].color] = null;
}
```

At this point, `board[move.to]` has already been overwritten with the moving piece (`board[move.to] = board[move.from]` executed earlier). So `board[move.to].color` is the **attacking** piece's color, not the captured king's color. This means `kings[attackingColor] = null` instead of `kings[capturedKingColor] = null`. This nulls out the wrong side's king position. The correct fix would be to use `targetPieceType.color` (captured from `get(move.to)` before the board was mutated) rather than `board[move.to].color` after mutation.

This is a significant bug: after a king capture, the capturing side's king position is set to null instead of the captured side's king position, causing subsequent `king_attacked` calls to return `false` for the wrong side.

### 5. `MAX_NUMBER_OF_MOVES` mutation via `game_over(trigger=true)` is permanent

When `game_over(true)` is called, it sets `MAX_NUMBER_OF_MOVES = 2` and never restores it. This is a destructive side effect of a query function. Any subsequent call to `game_over()` will return `true` as long as `move_number > 2` (which is almost always). If the intent is to signal "end the game now," calling `set_max_move_number(move_number - 1)` would be cleaner and reversible.

---

## Diff Summary Table

| Item                                       | Type                    | Location (line in fork) | Description                                                                                   |
| ------------------------------------------ | ----------------------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| `kingCaptured`                             | Added state variable    | ~172                    | Boolean flag; initialized `false`; gates castling generation; incorrectly set on promotion    |
| `MAX_NUMBER_OF_MOVES`                      | Added state variable    | ~56                     | Move-count ceiling for `game_over`; initialized to 20                                         |
| `make_move_pass()`                         | Added internal function | ~896                    | Pushes a synthetic pass move to history and swaps turn without touching the board             |
| `get_move_number()`                        | Added public API        | ~1380                   | Returns current `move_number`                                                                 |
| `set_max_move_number(max_num)`             | Added public API        | ~1384                   | Sets `MAX_NUMBER_OF_MOVES`; accepts `"Inf"` → 300                                             |
| `game_over()`                              | Rewritten public API    | ~1392                   | Replaced chess end-conditions with `move_number > MAX_NUMBER_OF_MOVES`; added `trigger` param |
| `generate_moves()` — legal filter          | Disabled logic          | ~657                    | Legal move filter commented out; all pseudo-legal moves always returned                       |
| `generate_moves()` — castling attacks      | Disabled logic          | ~618                    | `attacked()` checks for castling commented out; castling through check allowed                |
| `generate_moves()` — `kingCaptured` guard  | Modified logic          | ~612                    | Castling block skipped entirely if `kingCaptured` is true                                     |
| `generate_moves()` — inner castling guards | Added logic (buggy)     | ~626, ~645              | Defensive null checks added; king-side version has operator precedence bug                    |
| `make_move()` — `targetPieceType`          | Added logic             | ~917                    | Captures target piece before board mutation to detect king capture                            |
| `make_move()` — king capture nulling       | Added logic (buggy)     | ~939                    | Sets `kings[color] = null` on king capture, but uses wrong color (attacker not victim)        |
| `make_move()` — promotion side-effect      | Added/buggy logic       | ~934                    | Sets `kingCaptured = true` and `castling[us] = ''` on pawn promotion                          |
| `king_attacked()` — null guard             | Modified function       | ~777                    | Returns `false` if `kings[color]` is falsy (king already captured)                            |
| `move()` — pass interception               | Modified public API     | ~1704                   | Intercepts `"pass"` string before SAN parsing; returns `"passed"`                             |

---

## Rewrite Risk Assessment

### Straightforward to reimplement

**`get_move_number()` / `set_max_move_number()`** — Pure getter/setter wrappers around a new state variable. Trivial to port. The `"Inf"` → 300 mapping should probably become `Infinity` or a named constant in the rewrite.

**`game_over(trigger)` rewrite** — Mechanically simple: replace the standard conditions with `move_number > MAX_NUMBER_OF_MOVES`. The `trigger` side effect (permanently mutating `MAX_NUMBER_OF_MOVES` to 2) should be redesigned — it is a query function with destructive state mutation. In the rewrite, consider `forceEnd()` as a separate method, or pass `move_number - 1` to `set_max_move_number` when signaling end.

**`move()` pass interception** — A two-line guard. Keep it, but document the return type change (`"passed"` vs. move object) clearly in the API contract.

**`king_attacked()` null guard** — One `if` block. Essential to keep in any rewrite that allows king capture. The only risk is ensuring `kings[color]` is consistently `null` (not `undefined`, not `EMPTY` = `-1`) after a king is captured, since the check is `if (kings[color])` which is falsy for both `null` and `0`. Note that `EMPTY = -1` is truthy, so if the king slot is ever set to `EMPTY` instead of `null`, the guard will pass through and call `attacked()` with `-1`, which is incorrect.

**`make_move_pass()`** — Straightforward: push a synthetic move to history and swap turn. The rewrite should ensure the pass move sentinel (`from: '', to: '', flags: '', piece: ''`) is consistent with however move history is serialized and replayed elsewhere in the stack.

**`generate_moves()` legal filter disable** — Straightforward to keep disabled, but test carefully: `perft()` still calls `generate_moves({ legal: false })` — since the filter is always disabled, perft results will be inflated by pseudo-legal moves. If perft is used for engine testing in the rewrite, this must be addressed.

### Requires careful testing / redesign

**King capture color attribution bug** — The `kings[board[move.to].color] = null` line nulls the wrong side's king. In the rewrite this must be fixed: capture the target's color from `targetPieceType.color` (the pre-mutation snapshot) and null `kings[targetPieceType.color]`. Until this is fixed in the rewrite, any test checking game state after a king capture will see corrupted `kings` state.

**`kingCaptured = true` on promotion** — Must be removed from the promotion block in the rewrite. The `castling[us] = ''` line in the same block is correct and should be kept. The `kingCaptured` flag in the rewrite should only be set when `targetPieceType.type === KING` — i.e., immediately after the king capture nulling logic, not in the promotion branch.

**`kingCaptured` never reset** — In the rewrite, `kingCaptured` must be reset in `clear()` and restored in `undo_move()` (alongside the other state fields saved in `push()`). If not, undo across a king capture will leave the flag permanently set.

**King-side castling guard bug** — The `if (board[kings[us] && board[castling_to]])` expression is broken. In practice this means king-side castling never generates a move. In the rewrite, if castling is to be retained, this should be either `if (board[kings[us]] && board[castling_to])` (matching queen-side form) or removed entirely — the outer empty-square checks already ensure squares are clear. Whether castling is intended at all in Clausewitzian Chess should be explicitly confirmed before investing in the fix.

**Pass move and `undo_move()` interaction** — `make_move_pass()` pushes a history entry with empty strings for all move fields. `undo_move()` reads `move.from` and `move.to` and does `board[move.from] = board[move.to]` — with empty string keys, this writes board entries at `board[""]` (JavaScript will silently create this property on the array object). The undo path should special-case pass moves, checking `if (move.from === '')` before attempting board manipulation.
