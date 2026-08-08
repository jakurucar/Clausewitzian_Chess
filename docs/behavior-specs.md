# Clausewitzian Chess — Behavior Specifications

**Version:** 1.0 — 2026-05-01  
**Status:** Source of truth for the `ClausewitzianRules` rewrite. All functions below must have passing unit tests before any new implementation is merged.  
**Sources read:** `public/default.js` (2,486 lines), `public/lib/chess.js` (1,811 lines fork), `docs/game-design.md`, `docs/chess-fork-diff.md`.

---

## Scope and Module Map

The rewrite extracts the game logic embedded in the chess.js fork and in `default.js` into four typed modules:

| Module                   | Responsibility                                                                         |
| ------------------------ | -------------------------------------------------------------------------------------- |
| `clausewitzian-rules.ts` | Wraps upstream chess.js 1.x; adds move-count ceiling, pass move, king-capture tracking |
| `fog.ts`                 | `getVisibleFEN`, `getVisibleGrid`, `runRangeTest`, helper FEN/grid converters          |
| `rectify.ts`             | `rectifyIllegalMoves` and all `relax*` functions                                       |
| `friction.ts`            | `getNextFP`, `setCurrentFrictionPiece`, `setNextFrictionPiece`, enforcement logic      |
| `victory.ts`             | `checkScores`, `showVictories`                                                         |

---

## Supporting Types

These types are referenced throughout the specs. Define them before implementing any module.

```typescript
type Color = 'white' | 'black';
type FenColor = 'w' | 'b';
type PieceChar = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P' | 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
type FrictionPieceValue = 'Pawn' | 'Rook' | 'Bishop' | 'Knight' | 'Queen' | 'King';
type FrictionPieceKey = 'p' | 'r' | 'b' | 'n' | 'q' | 'k';
type DiagonalDirection = 'ul' | 'ur' | 'dr' | 'dl';

interface PieceCapability {
  viewRange: number;
  sightStrength: number;
  jammingValue: number;
  showThreatening: boolean;
  showThreatened: boolean;
  friction: boolean;
  value: number;
}

type PieceCapabilities = Record<PieceChar, PieceCapability>;

interface MoveObject {
  color: FenColor;
  from: string; // algebraic square e.g. 'e4'
  to: string;
  flags: string; // chess.js flag chars e.g. 'n', 'b', 'c', 'e', 'p', 'k', 'q'
  piece: string; // lowercase piece char
  captured?: string; // lowercase piece char, present only on captures
  promotion?: string; // lowercase piece char, present only on promotions
  san?: string;
}

type MoveResult = MoveObject | null;

interface Scores {
  KINGCAPTURE: boolean;
  THREECHECK: number;
  MATERIAL: number;
  PIECES: number;
  Condition?: string; // present in comparescores payload only
}
```

---

## Group 1 — clausewitzian-rules.ts

### game_over(trigger?)

**Module:** `clausewitzian-rules.ts`

**Signature (current fork — DO NOT replicate):**

```typescript
game_over(trigger?: boolean): boolean
```

**Signature (rewrite — desired behavior):**

```typescript
// Pure query:
game_over(): boolean

// Separate imperative method for the dual-king-capture end signal:
forceEnd(): void
```

**Inputs (current):**

- `trigger` — optional boolean, default `false`. If `true`, permanently mutates `MAX_NUMBER_OF_MOVES` to `2` as a side effect, causing every subsequent `game_over()` call to return `true` (since `move_number` starts at 1 and `move_number > 2` is immediately true after turn 2).

**Inputs (rewrite):**

- `game_over()` — none.
- `forceEnd()` — none.

**Outputs:**

- `game_over()` → `boolean`. Returns `true` if and only if `move_number > MAX_NUMBER_OF_MOVES`. Returns `false` otherwise.
- `forceEnd()` → `void`. Advances the game to its terminal state cleanly without mutating the move ceiling.

**Behavior (current fork):**

1. If `trigger === true`, set `MAX_NUMBER_OF_MOVES = 2`. This is a permanent, non-reversible mutation.
2. Return `move_number > MAX_NUMBER_OF_MOVES`.
3. All standard chess termination conditions (checkmate, stalemate, 50-move rule, insufficient material, threefold repetition) are commented out and never evaluated.

**Behavior (rewrite):**

1. `game_over()` reads `move_number` and `MAX_NUMBER_OF_MOVES`. Returns `move_number > MAX_NUMBER_OF_MOVES`. No state mutation.
2. `forceEnd()` sets `MAX_NUMBER_OF_MOVES` to `move_number - 1`, which causes `game_over()` to return `true` immediately on the next call. This is equivalent to the fork's `trigger=true` effect but is reversible via `set_max_move_number()` and does not use the magic constant `2`.

**Edge cases:**

- `move_number = 1`, `MAX_NUMBER_OF_MOVES = 20` → `game_over()` returns `false`.
- `move_number = 21`, `MAX_NUMBER_OF_MOVES = 20` → `game_over()` returns `true`.
- `move_number = 1`, `MAX_NUMBER_OF_MOVES = 20`, then `forceEnd()` → `MAX_NUMBER_OF_MOVES` is now `0`, `game_over()` returns `true` (`1 > 0`).
- Calling `game_over()` multiple times with no intervening moves must return the same value (pure query invariant).
- `MAX_NUMBER_OF_MOVES = Infinity` (from dual king capture / "Inf" path) → `game_over()` returns `false` until `forceEnd()` is called.

**Invariants:**

- After `game_over()`, no state changes anywhere in the game object. It is a pure read.
- After `forceEnd()`, `game_over()` returns `true` on the very next call.
- `MAX_NUMBER_OF_MOVES` must be restored in `clear()` and `reset()` to the initial default (20).

**Test cases:**

1. New game, no moves → `game_over()` → `false`
2. After 20 full moves (move_number = 21) with `MAX_NUMBER_OF_MOVES = 20` → `game_over()` → `true`
3. After `set_max_move_number(5)`, 5 full moves → `game_over()` → `true`
4. After `set_max_move_number('Inf')`, 400 moves → `game_over()` → `false`
5. After `forceEnd()` on a fresh game → `game_over()` → `true`

**Rewrite notes:**

- The destructive side-effect in `game_over(trigger=true)` is the primary bug to fix. Never mutate state inside a query function.
- The call site in `checkScores()` — `game.game_over(true)` on dual king capture — must be replaced with `game.forceEnd()`.
- All standard chess game-over conditions remain disabled. This is intentional, not a bug.

---

### set_max_move_number(max_num)

**Module:** `clausewitzian-rules.ts`

**Signature:**

```typescript
set_max_move_number(max_num: number | 'Inf'): void
```

**Inputs:**

- `max_num` — integer ≥ 1, or the string literal `"Inf"`.

**Outputs:** `void`.

**Behavior:**

1. If `max_num === "Inf"` (strict string equality), set `MAX_NUMBER_OF_MOVES = 300`.
2. Otherwise, set `MAX_NUMBER_OF_MOVES = max_num` directly (no validation beyond the type constraint).

**Edge cases:**

- `set_max_move_number("Inf")` → `MAX_NUMBER_OF_MOVES = 300`. Note: `300` is a practical infinity for game purposes, not actual `Infinity`.
- `set_max_move_number(1)` → game ends after the very first full move (move_number = 2 > 1).
- `set_max_move_number(0)` → `game_over()` returns `true` immediately since `move_number` starts at `1` and `1 > 0`.

**Invariants:**

- After calling `set_max_move_number(n)`, the next call to `game_over()` reflects the new ceiling.
- Does not alter `move_number`.

**Test cases:**

1. `set_max_move_number(5)`, then make 5 full moves → `game_over()` → `true`
2. `set_max_move_number('Inf')` → `MAX_NUMBER_OF_MOVES === 300`
3. `set_max_move_number(1)`, make one full move → `game_over()` → `true`
4. `set_max_move_number(20)` (default) on a mid-game state where 10 moves elapsed → `game_over()` → `false`
5. `set_max_move_number('Inf')` followed by `set_max_move_number(3)` → ceiling is `3`, not `300`

**Rewrite notes:**

- The `"Inf"` → `300` mapping should be replaced with `"Inf"` → `Number.MAX_SAFE_INTEGER` (or an exported constant `UNLIMITED_MOVES`). The `300` value is an arbitrary cap that could be exceeded in theory. The dual-king-capture path sets `maxTurns = "Inf"` in `default.js` line 2332; `set_max_move_number` must handle this correctly.
- The rewrite must also call this method when receiving an `adminupdate` socket event (see `default.js` lines 226 and 733), as that is the primary caller during gameplay.

---

### get_move_number()

**Module:** `clausewitzian-rules.ts`

**Signature:**

```typescript
get_move_number(): number
```

**Inputs:** None.

**Outputs:** `number` — the current value of the internal `move_number` counter.

**Behavior:**

1. Returns `move_number` directly. No computation.

**Invariant — move_number semantics (critical):**

- `move_number` starts at `1` when a new game is created or after `reset()` / `load()`.
- `move_number` is loaded from the FEN string field 6 on `load()`.
- `move_number` increments by 1 **only when Black completes a move** (i.e., after each full move pair — white then black). This is standard chess FEN convention.
- A pass move (`make_move_pass`) follows the same increment rule: `move_number++` only when `turn === BLACK` before swapping.
- After `undo_move()`, `move_number` is restored from the saved history entry.
- The display in `default.js` uses `getMoveNumberFEN(game.fen())` (FEN field 6) to show "Turn X of Y". For white's perspective, this equals the full-move count. For black's perspective, the display subtracts 1 (line 1392: `(playerColor === "black") ? getMoveNumberFEN(...) - 1 : getMoveNumberFEN(...)`).

**Edge cases:**

- After game initialization: `get_move_number()` → `1`.
- After white makes one move: `get_move_number()` → `1` (still, because black hasn't moved yet).
- After white and black each make one move: `get_move_number()` → `2`.
- After `set_max_move_number(20)` and no moves: `get_move_number()` → `1`.

**Invariants:**

- `get_move_number()` is a pure getter. It never mutates state.
- `get_move_number() >= 1` at all times.

**Test cases:**

1. New game → `get_move_number()` → `1`
2. After white move only → `get_move_number()` → `1`
3. After one full round (white + black) → `get_move_number()` → `2`
4. After `load(fen_with_move_number_5)` → `get_move_number()` → `5`
5. After `undo_move()` that crossed the increment boundary → `get_move_number()` reverts correctly

---

### move("pass")

**Module:** `clausewitzian-rules.ts`

**Signature:**

```typescript
move(moveSpec: 'pass' | string | MoveSpec): MoveObject | 'passed' | null
```

**Inputs:**

- The string literal `"pass"` triggers the pass path. All other inputs follow the standard chess.js `move()` API.

**Outputs:**

- `"passed"` (the string) — returned when `move === "pass"`. Not a `MoveObject`. Callers must check for this explicitly.
- `MoveObject` — returned on a successful non-pass move.
- `null` — returned on an illegal non-pass move.

**Behavior (pass path only):**

1. Check `typeof move === 'string' && move === "pass"` before any SAN parsing.
2. Call `make_move_pass()` internally:
   a. Push a synthetic history entry: `{ color: turn, from: '', to: '', flags: '', piece: '' }`.
   b. If `turn === BLACK`, increment `move_number`.
   c. Swap `turn` to the other color.
3. Return the string `"passed"`.

**What pass does NOT do:**

- Does not alter any piece positions on the board.
- Does not set or clear `ep_square`.
- Does not increment `half_moves`.
- Does not check for friction — friction checking happens in `onDrop()` / `handlePass()` in the application layer, before `game.move()` is called.
- Does not update scores — score checking for pass moves is done via `checkScoresPass()` in the application layer after `move("pass")` returns.

**Edge cases:**

- `move("pass")` on a game where `game_over()` is `true`: the fork does not block this — pass moves can be issued after the game ceiling is reached. The rewrite should match this behavior (let application layer gate it).
- `undo_move()` after a pass: the current fork has a bug where `undo_move()` attempts `board[move.from] = board[move.to]` with empty string keys (see chess-fork-diff.md §5). The rewrite must special-case pass moves in `undo_move()`: if `move.from === ''`, skip all board manipulation and only restore turn/move_number from the history snapshot.
- Pass move on white's turn vs. black's turn: both are valid. `move_number` only increments when it was black's turn.
- **Undo ordering with interleaved catch-path pass and real move (known bug):** If a catch-path pass is made (chess.js rejects the null move → `_passUndoStack` is pushed) followed by a real move (pushed to chess.js history), calling `undo()` must reverse the real move first. The current implementation incorrectly drains `_passUndoStack` before chess.js history regardless of chronological order (`clausewitzian-rules.ts:127` checks `_passUndoStack.length > 0` unconditionally). Fix: check whether chess.js history is non-empty first; if so, call `chess.undo()` and return. Only pop `_passUndoStack` when chess.js history is empty.

**Invariants:**

- Board state (piece positions) is identical before and after `move("pass")`.
- `turn` is swapped after every pass.
- History length increases by 1 after every pass.

**Test cases:**

1. `move("pass")` → returns `"passed"` (not `null`, not an object)
2. `move("pass")` on white's turn → `game.turn()` is now `'b'`; `get_move_number()` still `1`
3. `move("pass")` on black's turn → `game.turn()` is now `'w'`; `get_move_number()` incremented by 1
4. `move("pass")` then `undo_move()` → board identical to before pass, turn restored, move_number restored
5. `game.fen()` before and after `move("pass")` differ only in the active color field (field 2) and move number (field 6 if black passed)

---

## Group 2 — fog.ts

### getVisibleFEN(actualFEN, playerColor, pieceCapabilities)

**Module:** `fog.ts`

**Signature:**

```typescript
getVisibleFEN(
  actualFEN: string,
  playerColor: Color,
  pieceCapabilities: PieceCapabilities
): string
```

**Inputs:**

- `actualFEN` — a valid FEN string representing the true game state (all pieces). Must have all 6 FEN fields separated by spaces.
- `playerColor` — `'white'` or `'black'`. The player for whom the board is being filtered.
- `pieceCapabilities` — the current `PieceCapabilities` configuration object (see Supporting Types). Defaults to `pieceCapabilitiesDefault` but may be overridden via the config panel.

**Note on current implementation:** The current `getVisibleFEN` in `default.js` (line 1625) does not take `playerColor` or `pieceCapabilities` as parameters — it reads them from closure variables (`playerColor` and `pieceCapabilities`). The rewrite must make these explicit parameters for testability.

**Outputs:**

- A FEN string. The position field (field 1) is replaced with a filtered version where hidden opponent pieces are replaced with `"-"` (empty squares). Fields 2–6 (active color, castling, en passant, half-moves, full-move number) are carried over unchanged from `actualFEN`.

**Behavior — the 4-step pipeline:**

**Step 1 — `fenToGrid(actualFEN)`:**  
Parse the position field of `actualFEN` into an 8×8 array of strings. Empty squares become `"-"`. Piece characters retain their FEN case (uppercase = white, lowercase = black). Index `[0][0]` = a8 (rank 8, file a). Index `[7][7]` = h1 (rank 1, file h). See coordinate system note below.

**Step 2 — `getVisibleGrid(grid, playerColor, pieceCapabilities)`:**  
Apply visibility rules to each opponent piece in the grid. Return a new 8×8 grid where opponent pieces that are not visible to `playerColor` are replaced with `"-"`. See `getVisibleGrid` spec for full details.

**Step 3 — `gridToFenPos(visibleGrid)`:**  
Serialize the 8×8 grid back to a FEN position string. Consecutive `"-"` entries in a rank are collapsed to a digit (e.g., `["-", "-", "-"]` → `"3"`). No trailing slash.

**Step 4 — `updateFenPos(visibleFENPos, actualFEN)`:**  
Replace field 1 of `actualFEN` with `visibleFENPos`. Fields 2–6 are preserved from `actualFEN` verbatim.

**Coordinate system (critical for all fog functions):**

- Grid index `[i][j]`: `i` is the row (0 = rank 8, 7 = rank 1), `j` is the column (0 = file a, 7 = file h).
- Conversion: `square = indMap[j+1] + (8-i).toString()` where `indMap = {1:'a', 2:'b', ..., 8:'h'}`.
- Reverse: given square `sq`, `j = fileIndex - 1`, `i = 8 - rankNumber`.

**Edge cases:**

- FEN with fewer than 8 slash-separated rank strings → `fenToGrid` throws `"Problem parsing FEN, not enough lines found."`.
- FEN rank that doesn't resolve to exactly 8 squares after expanding digits → `fenToGrid` throws `"Problem parsing FEN, failed to translate numbers correctly."`.
- All opponent pieces in range and all visible → output FEN position equals input FEN position (no change to opponent pieces).
- All opponent pieces hidden → output FEN position has all opponent pieces replaced with `"-"` (empty squares).
- Player's own pieces are never touched by the fog pipeline. They always appear in the output.

**Invariants:**

- The output is always a valid FEN string.
- Fields 2–6 of `actualFEN` appear unchanged in the output.
- The player's own pieces are never removed from the output.
- Hidden pieces appear as empty squares in the output FEN; they do not appear as `"-"` literally in FEN notation — they are collapsed with adjacent empty squares into a digit count.

**Test cases:**

1. White player, all opponent (black) pieces out of range and no threat overrides → all black pieces absent from output position, white pieces unchanged.
2. White player, one black piece at e5 within range of a white pawn at e3 (Chebyshev distance = 2, within viewRange = 2) → black piece at e5 present in output.
3. White player, black piece at e8 with no friendly pieces nearby and no threat overrides → black piece at e8 absent from output.
4. `getVisibleFEN(fen, 'white', caps)` → output FEN fields 2–6 identical to input FEN fields 2–6.
5. Empty board FEN → output equals input (no opponent pieces to hide).

---

### getVisibleGrid(grid, playerColor, pieceCapabilities)

**Module:** `fog.ts`

**Signature:**

```typescript
getVisibleGrid(
  grid: string[][],
  playerColor: Color,
  pieceCapabilities: PieceCapabilities,
  game: ChessInstance  // needed for isThreatening/isThreatened move generation
): string[][]
```

**Note:** The current implementation reads `game` (the chess.js game object) from closure to call `getMoves()` and `game.get()` inside `isThreatening`/`isThreatened`. The rewrite must pass `game` explicitly.

**Inputs:**

- `grid` — 8×8 array of strings. `"-"` for empty squares, piece FEN characters for pieces.
- `playerColor` — `'white'` or `'black'`.
- `pieceCapabilities` — current capability configuration.
- `game` — the chess.js game instance for move generation.

**Outputs:**

- A new 8×8 array (deep copy of input). Opponent pieces that are not visible are replaced with `"-"`. The original `grid` is not mutated.

**Behavior — per opponent piece:**

For every square `[i][j]` in the grid:

1. **Skip if empty:** if `grid[i][j] === "-"`, continue.
2. **Skip if own piece:** if `playerColor === 'white'` and `grid[i][j] === grid[i][j].toUpperCase()`, continue. If `playerColor === 'black'` and `grid[i][j] === grid[i][j].toLowerCase()`, continue.
3. **Get piece capabilities:** `pCaps = pieceCapabilities[grid[i][j]]`.
4. **Range test:** call `runRangeTest(grid, i, j, playerColor, pieceCapabilities)`. Returns `[inRange: boolean, maxJamming: number]`.
5. **Jamming check:** if `inRange === true`, check `pCaps.sightStrength >= maxJamming`. If `true`, the piece is visible — continue (leave in grid).  
   **Naming confusion (documented):** In the code, `pCaps.sightStrength` belongs to the **opponent** piece being observed, and `maxJamming` is the maximum `jammingValue` among all **friendly** (viewing player's) pieces within range. The comparison reads "the opponent piece's sight strength must be at least as high as the best jamming the friendly pieces can produce." In the default configuration, all pieces have `sightStrength = 1` and `jammingValue = 0`, so `1 >= 0` is always `true` and jamming never hides a piece in range. Jamming only matters when `jammingValue > sightStrength`.
6. **Threatening override:** call `isThreatening(allTheirMoves, gridIndexToSquare(i, j))`. If `true`, the piece is visible — continue.  
   `isThreatening` returns `true` if the opponent piece at `currSquare` has any capture move in `allTheirMoves` AND the **target** of that capture (a friendly piece) has `showThreatening === true` in `pieceCapabilities`. The logic is: "reveal the attacker if the piece being attacked has opted into `showThreatening`."
7. **Threatened override:** call `isThreatened(allMyMoves, gridIndexToSquare(i, j))`. If `true`, the piece is visible — continue.  
   `isThreatened` returns `true` if any of `allMyMoves` is a capture that lands on `currSquare` AND the **attacker** (the friendly piece making the capture) has `showThreatened === true` in `pieceCapabilities`. The logic is: "reveal the target if the piece attacking it has opted into `showThreatened`."
8. **Hidden:** if none of steps 5–7 revealed the piece, set `vGrid[i][j] = "-"`.

**Move generation detail:** `allTheirMoves` and `allMyMoves` are generated once per `getVisibleGrid` call (not per piece). `getMoves(game.fen(), color)` temporarily overrides the FEN's active color so all moves for a given color can be enumerated regardless of whose turn it is. Castling and en passant are cleared in this FEN override to avoid invalid FEN errors.

**Flag characters for capture detection:** `isThreatening` and `isThreatened` check `currFlags.includes("c")` (standard capture) or `currFlags.includes("e")` (en passant capture).

**Edge cases:**

- A piece that is both in range and threatening a friendly piece: visible by both criteria (continue at step 5).
- An opponent piece with `sightStrength = 0` when `maxJamming = 0`: `0 >= 0` is `true` → visible.
- An opponent piece with `sightStrength = 0` when `maxJamming = 1`: `0 >= 1` is `false` → jammed, not visible (unless threat overrides apply).
- `showThreatening` and `showThreatened` are both `false` by default for all pieces. With defaults, threat overrides never fire.
- Own king: never hidden — always passes the "skip if own piece" check at step 2.

**Invariants:**

- The returned grid is a deep copy. The input `grid` is never mutated.
- Own pieces (`playerColor`'s pieces) are never replaced with `"-"` in the output.
- Empty squares (`"-"`) in the input remain `"-"` in the output.

**Test cases:**

1. Single black pawn at e7, white pawn at e5 (Chebyshev distance 2, within pawn viewRange 2), no jamming → black pawn visible.
2. Single black pawn at e7, no white pieces → black pawn hidden.
3. Black rook at h8, white pawn at g6 (Chebyshev xDist=2, yDist=1; pawn viewRange=2; 2<=2 and 1<=2) → black rook visible.
4. Black rook at h8, white pawn at e5 (xDist=3, yDist=3; 3 > pawn viewRange 2) → black rook hidden (if no threat overrides).
5. Black piece with `jammingValue = 2` at a4, white piece with `sightStrength = 1` at a2 in range → `pCaps.sightStrength (1) >= maxJamming (2)` is `false` → hidden.

---

### runRangeTest(grid, row, col, playerColor, pieceCapabilities)

**Module:** `fog.ts`

**Signature:**

```typescript
runRangeTest(
  grid: string[][],
  row: number,
  col: number,
  playerColor: Color,
  pieceCapabilities: PieceCapabilities
): [inRange: boolean, maxJamming: number]
```

**Inputs:**

- `grid` — 8×8 board grid (same format as `getVisibleGrid`).
- `row` — grid row index (0–7) of the opponent piece being tested.
- `col` — grid column index (0–7) of the opponent piece being tested.
- `playerColor` — color of the observing player (the side trying to see the opponent piece).
- `pieceCapabilities` — current capability configuration.

**Outputs:**

- Tuple `[inRange, maxJamming]`:
  - `inRange: boolean` — `true` if at least one friendly piece is within Chebyshev distance ≤ `viewRange` of the piece at `(row, col)`.
  - `maxJamming: number` — the maximum `jammingValue` among all friendly pieces that are within range of `(row, col)`. If no friendly piece is in range, `maxJamming = 0`.

**Behavior:**

1. Initialize `inRange = false`, `maxJamming = 0`.
2. For every square `(x, y)` in the 8×8 grid:
   a. Skip if `grid[x][y] === "-"` (empty square).
   b. Determine if `grid[x][y]` is a friendly piece: uppercase for white, lowercase for black.
   c. If friendly: compute `xDist = |x - row|`, `yDist = |y - col|`.
   d. **Chebyshev range check:** if `xDist <= viewRange && yDist <= viewRange` (where `viewRange = pieceCapabilities[grid[x][y]].viewRange`):
   - Set `inRange = true`.
   - If `pieceCapabilities[grid[x][y]].jammingValue > maxJamming`, update `maxJamming`.
3. Return `[inRange, maxJamming]`.

**Chebyshev distance:**  
The Chebyshev distance between `(x, y)` and `(row, col)` is `max(|x - row|, |y - col|)`. However, the implementation checks `xDist <= viewRange && yDist <= viewRange` — this is equivalent to checking if the piece is within a `viewRange × viewRange` square (not a diamond). This is also Chebyshev distance ≤ `viewRange` because Chebyshev distance = `max(xDist, yDist)`, and `max(xDist, yDist) <= viewRange` iff both `xDist <= viewRange` and `yDist <= viewRange`. The two formulations are identical.

**What "in range" means precisely:** A friendly piece at `(x, y)` has the opponent piece at `(row, col)` in range if and only if `|x - row| <= viewRange` AND `|y - col| <= viewRange`. The `viewRange` used is the **friendly piece's own** `viewRange` from `pieceCapabilities`, not the opponent piece's.

**Edge cases:**

- Opponent piece at `(3, 3)`, friendly pawn at `(3, 3)` (same square): this cannot happen in a valid game state.
- Opponent piece at `(0, 0)`, friendly piece at `(7, 7)` with `viewRange = 8` → `xDist = 7 <= 8`, `yDist = 7 <= 8` → in range.
- No friendly pieces on board → returns `[false, 0]`.
- Multiple friendly pieces in range, only the one with the highest `jammingValue` contributes to `maxJamming`.
- A friendly piece at `(row, col)` exactly (same as the observed piece's position): valid by the check; would represent a friendly piece occupying the same square as an opponent — impossible in a valid game. No special-casing needed.

**Invariants:**

- If `inRange === false`, then `maxJamming === 0`.
- `maxJamming >= 0` always.
- `maxJamming` is the maximum `jammingValue` among all **in-range** friendly pieces, not all friendly pieces.

**Test cases:**

1. No friendly pieces → `[false, 0]`
2. One friendly pawn at `(5, 3)`, opponent piece at `(3, 3)` (xDist=2, yDist=0; pawn viewRange=2) → `[true, 0]` (pawn jammingValue=0)
3. One friendly piece with `viewRange=1, jammingValue=5` at `(3, 4)`, opponent at `(3, 3)` (xDist=0, yDist=1; 0<=1 and 1<=1) → `[true, 5]`
4. One friendly piece with `viewRange=1` at `(1, 1)`, opponent at `(4, 4)` (xDist=3, yDist=3; 3 > 1) → `[false, 0]`
5. Two friendly pieces in range, jammingValues 2 and 7 → `[true, 7]`

---

## Group 3 — rectify.ts

### rectifyIllegalMoves(source, target, pieceType)

**Module:** `rectify.ts`

**Signature:**

```typescript
rectifyIllegalMoves(
  source: string,
  target: string,
  pieceType: string,  // lowercase piece char: 'k', 'q', 'r', 'b', 'n', 'p'
  game: ChessInstance,
  executeMove: (move: MoveObject) => void
): boolean  // true = snapback; false = move was executed successfully
```

**Context:** This function is called only when a move is **legal on the visible board** (on `visibleFEN`) but **illegal on the actual board** (`actualFEN`). The condition is: player moved a sliding piece through fog that concealed a blocking opponent piece.

**Inputs:**

- `source` — algebraic square string of the moving piece (e.g., `'e2'`).
- `target` — algebraic square string of the intended destination (e.g., `'e6'`).
- `pieceType` — lowercase chess.js piece type character of the moving piece.
- `game` — the chess.js game instance (actual board state).
- `executeMove` — callback to the application layer `executeMove()` function. Called if rectification finds a valid shorter move.

**Outputs:**

- `true` — the move cannot be legally rectified; caller should return `'snapback'`.
- `false` — rectification succeeded; `executeMove()` was called internally with the rectified move.

**Routing logic by piece type:**

| pieceType | Action                                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `'p'`     | Call `relaxIllegalPawnMove(source, target, game, executeMove)`                                                                         |
| `'r'`     | Determine axis: if same row → `relaxIllegalHorizontalMove`; if same column → `relaxIllegalVerticalMove`; else log error, return `true` |
| `'b'`     | Determine diagonal direction → `relaxIllegalDiagonalMove(source, target, direction, game, executeMove)`                                |
| `'q'`     | Same axis detection as `'r'` for horizontal/vertical; same diagonal detection as `'b'` for diagonals                                   |
| `'k'`     | Log anomaly, return `true` (King moves one square and can't be blocked by a hidden piece — it would just capture)                      |
| `'n'`     | Log anomaly, return `true` (Knight jumps and can't be blocked — it would just capture)                                                 |

**Direction detection (for `'b'` and `'q'` diagonal moves):**  
Convert `source` and `target` to grid indices `[si, sj]` and `[ti, tj]`:

- `si > ti` and `sj > tj` → direction `"ul"` (up-left)
- `si > ti` and `sj < tj` → direction `"ur"` (up-right)
- `si < ti` and `sj < tj` → direction `"dr"` (down-right)
- `si < ti` and `sj > tj` → direction `"dl"` (down-left)

**Edge cases:**

- `pieceType === 'k'` or `'n'`: always returns `true`. These piece types should not reach `rectifyIllegalMoves` in valid gameplay because they cannot be blocked. Their presence indicates a code path error; log it.
- If the `relaxIllegal*` sub-function returns `true`, `rectifyIllegalMoves` propagates `true` to the caller.

**Invariants:**

- Exactly one of the routing branches executes for any given call.
- If `false` is returned, `executeMove()` has been called exactly once.
- If `true` is returned, `executeMove()` has not been called.

---

### relaxIllegalPawnMove(source, target)

**Module:** `rectify.ts`

**Signature:**

```typescript
relaxIllegalPawnMove(
  source: string,
  target: string,
  game: ChessInstance,
  executeMove: (move: MoveObject) => void
): boolean
```

**Context:** Called when a pawn's intended move is legal on the visible board but illegal on the actual board. This happens only for double-push pawn moves (the only pawn move that can be blocked by a hidden piece — a hidden piece on the intermediate square blocks the double push).

**Behavior:**

1. Convert `source` and `target` to grid indices `[si, sj]` and `[ti, tj]`.
2. Compute a new target index: `newTRowIdx = (ti > si) ? si + 1 : si - 1`.
   - If target is below source (row index higher, which means moving toward rank 1 from white's perspective), use `si + 1`.
   - If target is above source (row index lower, toward rank 8), use `si - 1`.
   - Column index stays `sj` (same file).
3. Convert `newTRowIdx, sj` back to a square string `newTarget`.
4. Attempt `game.move({ from: source, to: newTarget, promotion: 'q' })`.
5. If the move is legal (`!== null`): call `executeMove(move)` and return `false`.
6. If the move is illegal (`=== null`): return `true` (snapback).

**The "back up one rank" semantics:** The target is shortened from a double-push to a single-push. If the piece directly ahead is what's blocking, the single-push attempt will also fail (returning `null`), and the function returns `true` (snapback).

**Note on edge case (free information leak):** When this returns `true`, the player learns for free that a hidden piece is directly in front of their pawn. This is a known, intentional design quirk — the comment in the original code reads: "There is a weird edge case here when view range = 0, the user will learn for free a piece is directly ahead of it."

**Promotion:** All pawn moves always use `promotion: 'q'` regardless of the destination rank. This matches the original — promotion always goes to Queen.

**Edge cases:**

- Single-push pawn blocked by hidden piece: this cannot enter `relaxIllegalPawnMove` because a single-push is a non-sliding move and would be rejected entirely by the visible board check (single-push can only be blocked if the square is occupied, which the visible board would also show as occupied). Only double-push can be invisibly blocked.
- Pawn at rank 2 (white) attempting double push to rank 4, hidden piece at rank 3 → `newTarget` = rank 3 square → `game.move()` fails (piece is there) → snapback.
- Pawn at rank 2 (white), hidden piece at rank 4 only → the original move to rank 4 failed; `newTarget` = rank 3 → `game.move()` succeeds (rank 3 empty) → execute single-push.

**Invariants:**

- `newTarget` is always exactly one rank closer to the source than `target`.
- `newTarget` is always on the same file as `source`.

**Test cases:**

1. White pawn at e2, target e4, black piece hidden at e3 → `newTarget = e3` → `game.move()` returns `null` → returns `true` (snapback)
2. White pawn at e2, target e4, black piece hidden at e4 only → `newTarget = e3` → `game.move()` returns move object → `executeMove()` called, returns `false`
3. Black pawn at d7, target d5, white piece hidden at d6 → `newTarget = d6` → game.move fails → returns `true`
4. Pawn about to promote (rank 7→8 white): target is one square forward, not a double push → this function would not be called (single-push to rank 8 would only be blocked if the destination is occupied, visible on both boards)

---

### relaxIllegalHorizontalMove(source, target, pieceType)

**Module:** `rectify.ts`

**Signature:**

```typescript
relaxIllegalHorizontalMove(
  source: string,
  target: string,
  pieceType: string,
  game: ChessInstance,
  executeMove: (move: MoveObject) => void
): boolean
```

**Context:** Called for Rook and Queen moving along a rank (same row, different column). The piece tried to slide to `target` but was blocked by a hidden piece on the actual board.

**Behavior:**

1. Convert `source` and `target` to grid indices `[si, sj]` and `[ti, tj]`. Both have the same `i` (same row = same rank).
2. Start `newTColIdx = sj`. Initialize `newTarget = ""`, `blocked = false`, `stopper = 0`.
3. Walk column by column from `source` toward `target`:
   - Each iteration: if `tj > sj`, `newTColIdx++`; else `newTColIdx--`.
   - Convert `(si, newTColIdx)` → `newTarget` square string.
   - Call `game.get(newTarget)`. If the result is not `null` (a piece is present on the actual board), set `blocked = true` and break.
   - Increment `stopper`. Exit loop if `stopper >= 8` or `newTarget === target`.
4. If `blocked`:
   a. Reverse the last step: if `tj > sj`, `newTColIdx--`; else `newTColIdx++`.
   b. Convert back to `newTarget` (the square just before the blocking piece).
   c. Attempt `game.move({ from: source, to: newTarget, promotion: 'q' })`.
   d. If legal: call `executeMove(move)`, return `false`.
   e. If illegal: return `true` (snapback).
5. If `!blocked` (loop exited via `stopper >= 8` or reached `target` without finding a blocker): this is an anomalous state — the move should have been legal if the path is clear. Return `true` (snapback) and log the error.

**The "stopper" guard:** `stopper` provides last-resort infinite-loop protection. In normal gameplay it never triggers because there are only 8 squares on a rank. If it does trigger, return `true`.

**Edge cases:**

- Source at a-file, target at h-file (maximum horizontal distance = 7 steps): loop runs at most 7 iterations before reaching `target`. Stopper of 8 provides one extra guard step.
- The first square walked to is the blocking piece's square: `newTarget` backs up to `source`. `game.move({ from: source, to: source })` will return `null` → returns `true` (snapback). The piece doesn't move.
- The blocking piece is at the original `target`: `newTarget` backs up to the square before `target`. Attempt the move to that square.

**Invariants:**

- `newTarget` (after backup) is always between `source` (exclusive) and the blocking piece (exclusive) on the same rank.
- `executeMove()` is called at most once.

**Test cases:**

1. Rook at a4, target h4, black piece hidden at e4 → walks to e4, finds piece, backs up to d4 → `game.move(a4→d4)` called
2. Rook at h4, target a4, black piece hidden at d4 → walks to d4, finds piece, backs up to e4 → `game.move(h4→e4)` called
3. Rook at a4, target h4, blocking piece at b4 (adjacent) → backs up to a4 → `game.move(a4→a4)` = null → snapback
4. Path actually clear (anomalous): stopper triggers → snapback, error logged

---

### relaxIllegalVerticalMove(source, target, pieceType)

**Module:** `rectify.ts`

**Signature:**

```typescript
relaxIllegalVerticalMove(
  source: string,
  target: string,
  pieceType: string,
  game: ChessInstance,
  executeMove: (move: MoveObject) => void
): boolean
```

**Context:** Called for Rook and Queen moving along a file (same column, different row). Identical logic to `relaxIllegalHorizontalMove` but walks rows instead of columns.

**Behavior:** Same algorithm as `relaxIllegalHorizontalMove` with these substitutions:

- The varying index is the row index (`i`), not the column (`j`).
- Column index `sj` stays constant throughout.
- Direction: if `ti > si`, increment row; else decrement row.
- Backup: if `ti > si`, decrement row; else increment row.

**Edge cases and invariants:** Same as `relaxIllegalHorizontalMove`, applied to the file axis.

**Test cases:**

1. Rook at e1, target e8, hidden piece at e5 → walks to e5, backs up to e4 → `game.move(e1→e4)` called
2. Rook at e8, target e1, hidden piece at e4 → walks to e4, backs up to e5 → `game.move(e8→e5)` called
3. Rook at e1, blocking piece at e2 → backs up to e1 → `game.move(e1→e1)` = null → snapback
4. Path clear (anomalous) → stopper triggers → snapback

---

### relaxIllegalDiagonalMove(source, target, direction, pieceType)

**Module:** `rectify.ts`

**Signature:**

```typescript
relaxIllegalDiagonalMove(
  source: string,
  target: string,
  direction: DiagonalDirection,
  pieceType: string,
  game: ChessInstance,
  executeMove: (move: MoveObject) => void
): boolean
```

**Context:** Called for Bishop and Queen moving diagonally. Same walk-and-back algorithm, but both row and column change simultaneously.

**`direction` enum values and their meaning:**

All directions are expressed from White's perspective (board oriented with White at the bottom, rank 1 at the bottom):

| direction | Row index (`i`) change  | Column index (`j`) change | Board direction |
| --------- | ----------------------- | ------------------------- | --------------- |
| `"ul"`    | `i - 1` (toward rank 8) | `j - 1` (toward file a)   | Up-left         |
| `"ur"`    | `i - 1` (toward rank 8) | `j + 1` (toward file h)   | Up-right        |
| `"dr"`    | `i + 1` (toward rank 1) | `j + 1` (toward file h)   | Down-right      |
| `"dl"`    | `i + 1` (toward rank 1) | `j - 1` (toward file a)   | Down-left       |

**Note:** "Up" in grid index terms means decreasing `i` (toward row 0 = rank 8). This is consistent with the grid coordinate system where `i=0` is rank 8 (top of board from white's perspective).

**Behavior:**

1. Convert `source` and `target` to `[si, sj]` and `[ti, tj]`.
2. Start `newXIdx = si`, `newYIdx = sj`, `newTarget = ""`, `blocked = false`, `stopper = 0`.
3. Walk one diagonal step at a time per the `direction`:
   - Apply the row/column delta for the direction.
   - Convert `(newXIdx, newYIdx)` → `newTarget`.
   - Check `game.get(newTarget)`: if not null, `blocked = true`, break.
   - Increment `stopper`. Exit if `stopper >= 8` or `newTarget === target`.
4. If `blocked`:
   a. Reverse the last step (apply the opposite delta for the direction):
   - `"ul"` backup: `newTarget = gridIndexToSquare(newXIdx + 1, newYIdx + 1)`
   - `"ur"` backup: `newTarget = gridIndexToSquare(newXIdx + 1, newYIdx - 1)`
   - `"dr"` backup: `newTarget = gridIndexToSquare(newXIdx - 1, newYIdx - 1)`
   - `"dl"` backup: `newTarget = gridIndexToSquare(newXIdx - 1, newYIdx + 1)`
     b. Attempt `game.move({ from: source, to: newTarget, promotion: 'q' })`.
     c. If legal: `executeMove(move)`, return `false`.
     d. If illegal: return `true`.
5. If `!blocked`: return `true` (anomalous), log error.

**Edge cases:**

- First diagonal step is the blocking square → backup is the source square → `game.move(source→source)` = null → snapback.
- `direction` is not one of the four valid values → log error, return `true`.

**Invariants:**

- `newTarget` (after backup) is always strictly between `source` and the blocking piece along the diagonal.
- Row and column both step by exactly 1 on each iteration.

**Test cases:**

1. Bishop at a1, target h8, `direction = "ul"`, hidden piece at d4 (`ul` direction from white's perspective — but wait: a1 to h8 is `dr` not `ul`). Correct: Bishop at h8, target a1, `direction = "dl"`, hidden piece at d4 → walks h8→g7→f6→e5→d4, finds piece, backs to e5 → `game.move(h8→e5)` called
2. Bishop at a8, target h1, `direction = "dr"`, hidden piece at e4 → walks a8→b7→c6→d5→e4, backs to d5 → `game.move(a8→d5)` called
3. Bishop at a1, blocking piece at b2 (first step) → backs to a1 → null move → snapback
4. Invalid direction → error logged, snapback

---

## Group 4 — friction.ts

### getNextFP()

**Module:** `friction.ts`

**Signature:**

```typescript
getNextFP(): FrictionPieceValue
```

**Inputs:** None.

**Outputs:** One of the six friction piece name strings: `'Pawn'`, `'Rook'`, `'Bishop'`, `'Knight'`, `'Queen'`, `'King'`.

**Behavior:**

1. The source array is the values of the `chessPieces` object:
   ```
   chessPieces = { p: 'Pawn', r: 'Rook', b: 'Bishop', n: 'Knight', q: 'Queen', k: 'King' }
   ```
   The keys are iterated via `Object.keys(chessPieces)`, which gives `['p', 'r', 'b', 'n', 'q', 'k']` in insertion order.
2. Select a random integer index using `getRandomInt(0, 6)`, which returns an integer in `[0, 5]` inclusive (floor of `Math.random() * 6`).
3. Return `chessPieces[fpArray[index]]` — the string value (piece name), not the key.

**There is no constraint against repetition.** The same piece type can be drawn on consecutive turns. This is intentional: the design documentation explicitly notes that friction is fully random.

**Edge cases:**

- Cannot return `undefined`. The index is always in `[0, 5]` and the array has exactly 6 entries.
- Cannot return a key (e.g., `'p'`) — always returns a value (e.g., `'Pawn'`).

**Invariants:**

- Return value is always one of the 6 `FrictionPieceValue` strings.
- Result is statistically uniformly distributed over the 6 piece types.
- No state is modified.

**Test cases:**

1. Return value is always one of `['Pawn', 'Rook', 'Bishop', 'Knight', 'Queen', 'King']`
2. Over 1000 calls, all 6 values appear (probabilistic sanity check)
3. Two consecutive calls can return the same value (no deduplication)

---

### setCurrentFrictionPiece(fp?) and setNextFrictionPiece(fp?)

**Module:** `friction.ts`

**Signatures:**

```typescript
setCurrentFrictionPiece(fp?: FrictionPieceValue | null): void
setNextFrictionPiece(fp?: FrictionPieceValue | null): void
```

**Inputs:**

- `fp` — optional `FrictionPieceValue` string. If provided and not `null`, sets the friction piece to this value. If omitted or `null`, draws a new random piece via `getNextFP()`.

**Outputs:** `void`.

**Behavior:**

- `setCurrentFrictionPiece(fp)`: if `fp !== null`, set `currentFrictionPiece = fp` (copy the string value, not a reference). If `fp` is null/undefined, set `currentFrictionPiece = getNextFP()`.
- `setNextFrictionPiece(fp)`: same but sets `nextFrictionPiece`.

**Note on the string copy:** The original code uses `fp.repeat(1)` to copy the string value. This is unnecessary in TypeScript (strings are primitives and always copied by value), but must not accidentally create a reference. Use a direct assignment: `currentFrictionPiece = fp`.

**Friction cycle (when each is called):**

Both are called in `executeMove()` (after a successful move) and in `handlePass()` (after a successful pass):

```
executeMove(move):
  1. Emit move to server
  2. setCurrentFrictionPiece(nextFrictionPiece)  ← advance: next becomes current
  3. setNextFrictionPiece()                       ← draw a new next randomly
  4. updateFrictionPieces()                       ← update display
  5. checkScores(move)
  ...
```

At game initialization (`initGame()`):

```
  setCurrentFrictionPiece()  ← draw random (no argument)
  setNextFrictionPiece()     ← draw random (no argument)
```

**Why the cycle works this way:**

- At init: both current and next are randomly drawn. Neither takes the other's value.
- On each move: current advances to next's value (deterministic), then a new random next is drawn. This means current is always the pre-announced next from the previous turn.

**Edge cases:**

- `setCurrentFrictionPiece(null)` → draws random.
- `setCurrentFrictionPiece('Pawn')` → current = 'Pawn' regardless of what next is.
- Called during setup phase before `game` is initialized: the friction display is not updated until `updateFrictionPieces()` is called separately.

**Invariants:**

- After `setCurrentFrictionPiece(nextFrictionPiece)` followed by `setNextFrictionPiece()`, `currentFrictionPiece` equals what `nextFrictionPiece` was before the call, and `nextFrictionPiece` is a newly drawn random value.
- `currentFrictionPiece` and `nextFrictionPiece` are always one of the 6 `FrictionPieceValue` strings after initialization.

---

### Friction enforcement logic

**Module:** `friction.ts` (enforcement) / application layer in `onDrop()`

**Location in current code:** `default.js` lines 1316–1329, inside `onDrop()`.

**Signature of enforcement check:**

```typescript
isFrictionBlocked(
  source: string,
  playerColor: Color,
  currentFrictionPiece: FrictionPieceValue,
  game: ChessInstance,
  pieceCapabilities: PieceCapabilities
): boolean
```

**Behavior:**

1. Get the piece at `source` from the actual board: `game.get(source)`.
2. Get the piece's type character in the correct case: if `playerColor === 'white'`, uppercase; if `playerColor === 'black'`, lowercase. E.g., white rook → `'R'`, black rook → `'r'`.
3. Normalize to lowercase for comparison: `sourceType.toLowerCase()`.
4. Get the friction piece's key: `getFrictionPieceByVal(currentFrictionPiece)` — looks up the key (`'p'`, `'r'`, etc.) in `chessPieces` by value (`'Pawn'`, `'Rook'`, etc.).
5. If `sourceType.toLowerCase() === frictionKey`:
   a. Get `fpCap = pieceCapabilities[sourceType]` (case-sensitive lookup).
   b. If `fpCap.friction === true`: **blocked** — return `true`.
   c. If `fpCap.friction === false`: **immune** — return `false`.
6. If piece type does not match current friction piece: return `false`.

**Design note (documented):** Enforcement happens in `onDrop()` (at piece release), not `onDragStart()` (at piece pickup). This is intentional: players can drag friction pieces, discovering they cannot move only when they drop them. This maximizes cognitive disruption. The comment in the code: "Could move this to onDragStart but this is a design choice. It's a bit more frustrating imho to the player this way."

**The `friction` boolean in `pieceCapabilities`:** Acts as an immunity flag. Default is `true` for all 12 piece types (all pieces subject to friction). Setting it to `false` for a piece type makes those pieces immune to friction.

**Edge cases:**

- White player, rook at e4, current friction = `'Rook'`, `pieceCapabilities['R'].friction = true` → blocked.
- White player, rook at e4, current friction = `'Rook'`, `pieceCapabilities['R'].friction = false` → immune, move proceeds.
- White player, pawn at e2, current friction = `'Rook'` → piece type doesn't match friction piece → not blocked.
- Current friction = `'King'` and player has no king (captured): the type comparison would still occur if attempted, but `game.get(source)` would not return a King type. No crash.

**Invariants:**

- Friction check always happens before move validation against the actual board.
- A snapback from friction is never recorded in game history.
- `vcKing`, `vcChecks`, `vcMaterial`, `vcPieces` are never updated when friction causes a snapback.

---

## Group 5 — victory.ts

### checkScores(move)

**Module:** `victory.ts`

**Signature:**

```typescript
checkScores(
  move: MoveObject,
  scores: MutableScoreState,
  game: ChessInstance,
  pieceCapabilities: PieceCapabilities,
  dualKingCapture: boolean,
  onForceEnd: () => void    // callback to trigger game.forceEnd() in rewrite
): void
```

**Inputs:**

- `move` — the `MoveObject` returned by `game.move()` after a successful non-pass move. Has `move.captured` (lowercase piece char) if a capture occurred, and `move.color` (`'w'` or `'b'`).
- `scores` — mutable reference to `{ vcKing, vcChecks, vcMaterial, vcPieces }`.
- `game` — chess.js instance for calling `game.in_check()`.
- `pieceCapabilities` — for piece value lookup.
- `dualKingCapture` — if `true` and a king is captured, triggers game end.
- `onForceEnd` — callback called when `dualKingCapture === true` and the king is captured.

**Outputs:** `void`. Mutates `scores` in-place.

**Behavior:**

1. **Capture scoring:** if `move.captured` is truthy:
   a. Determine the correct case for `cPiece`:

   - `move.color === 'b'` → `cPiece = move.captured.toLowerCase()` (black captured a white piece, so the captured piece is white = uppercase in FEN, but the move object gives lowercase; look up uppercase in pieceCapabilities). Wait — **correction from code inspection:** `eMove.color` is the color of the **moving** piece. If `eMove.color === 'b'` (black moved), black captured a white piece. White pieces are uppercase. So the code does: `cPiece = (pColor === 'b') ? eMove.captured.toLowerCase() : eMove.captured.toUpperCase()`. Then `getPieceStats(cPiece)` uses case-sensitive lookup. If `color === 'b'`, captured piece was white, so its stat key is uppercase → `cPiece = eMove.captured.toUpperCase()`. But the code says `toLowerCase()`... Let me re-examine.

   **Actual code (line 2292):**

   ```javascript
   var pColor = eMove.color;
   var cPiece = pColor === 'b' ? eMove.captured.toLowerCase() : eMove.captured.toUpperCase();
   ```

   `eMove.color` is the color of the **moving** piece (the capturer). If `pColor === 'b'` (black captured), the captured piece is white. `pieceCapabilities` keys white pieces as uppercase (e.g., `'R'`). But the code uses `.toLowerCase()` here. This means it looks up a **lowercase** key in `pieceCapabilities` (the black piece's stats) when black captures a white piece. This is likely a bug — it returns black's piece stats instead of white's.

   **Bug documented:** When a black piece captures a white piece, `cPiece` is lowercased. `getPieceStats(cPiece)` returns the **black** piece type's stats (e.g., black rook's value) instead of the captured **white** piece type's stats. In the default configuration, piece values are identical for white and black equivalents, so this bug has no observable gameplay effect. However, if `pieceCapabilities` is edited to give different values to white vs. black pieces of the same type, the wrong value is used for material scoring when black makes a capture.

   b. `pVal = pieceCapabilities[cPiece].value`
   c. `vcPieces += 1`
   d. `vcMaterial += pVal`
   e. Append `chessPieces[cPiece.toLowerCase()]` + `", "` to `piecesCaptured` string.

2. **King capture check:** if `move.captured.toLowerCase() === 'k'`:
   a. Set `vcKing = true`.
   b. If `dualKingCapture === true`: call `onForceEnd()` (rewrite) / `game.game_over(true)` (current fork).

3. **Check detection:** call `game.in_check()`. The check is evaluated **after** the move has been applied (the game state has already advanced). If `game.in_check()` returns `true`:
   a. `vcChecks += 1`.
   b. **Note on semantics:** `game.in_check()` returns `true` if the player **to move** is in check (i.e., the player who just moved put the other player in check). This is called after the move, so the active turn has swapped. This correctly counts checks delivered against the opponent.

**Interaction with `checkScoresPass()`:** Pass moves call `checkScoresPass()` instead of `checkScores()`. `checkScoresPass()` only checks `game.in_check()` — no capture scoring, no king capture logic, because no pieces are moved on a pass.

**Edge cases:**

- `move.captured` is falsy (non-capture move) → skip all capture logic entirely; still check `game.in_check()`.
- `move.captured === 'k'` (king captured) → `vcKing = true` AND `vcMaterial` and `vcPieces` also increment (the king is a captured piece with `value = 2`). King capture counts toward both MATERIAL and PIECES scores simultaneously.
- `dualKingCapture === false` and king captured → `vcKing = true` but game does not immediately end.
- Multiple checks in one game → `vcChecks` accumulates; threshold for THREECHECK victory is `vcChecks >= 3`.

**Invariants:**

- `vcPieces` is always a non-negative integer, increments by exactly 1 per capture.
- `vcMaterial` is always non-negative, increments by the captured piece's `value`.
- `vcKing` can only change from `false` to `true`, never back to `false`.
- `vcChecks` only ever increases.

**Test cases:**

1. Non-capture move, no check after → `vcPieces` unchanged, `vcMaterial` unchanged, `vcChecks` unchanged
2. White captures black rook (value 5) → `vcPieces = 1`, `vcMaterial = 5`
3. Move puts opponent in check → `vcChecks` incremented by 1
4. King captured, `dualKingCapture = false` → `vcKing = true`, game continues
5. King captured, `dualKingCapture = true` → `vcKing = true`, `onForceEnd()` called

---

### showVictories(myScores, oppScores, myVC, oppVC)

**Module:** `victory.ts`

**Signature:**

```typescript
showVictories(
  myScores: Scores,
  oppScores: Scores,
  myVC: string,          // e.g. 'King Capture', 'Three Check', 'Most Material', 'Most Pieces'
  oppVC: string          // from oppScores.Condition
): VictoryResult

interface VictoryResult {
  myOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
  theirOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
}
```

**Note on current implementation:** The current `showVictories(oppScores)` in `default.js` reads `myVictoryCondition`, `vcKing`, `vcChecks`, `vcMaterial`, `vcPieces` from closure variables. The rewrite must take all inputs as parameters.

**Inputs:**

- `myScores` — local player's score object with `KINGCAPTURE`, `THREECHECK`, `MATERIAL`, `PIECES`.
- `oppScores` — opponent's score object received via `comparescores` socket event. Has `KINGCAPTURE`, `THREECHECK`, `MATERIAL`, `PIECES`, and `Condition` (the opponent's victory condition string).
- `myVC` — local player's victory condition string.
- `oppVC` — `oppScores.Condition`.

**Outputs:** `VictoryResult` with `myOutcome` and `theirOutcome`.

**Non-zero-sum logic:** Each player's outcome is computed independently. Both can win, both can lose, or outcomes can differ.

**Win conditions (verbatim from code):**

| VC                | Win condition                            | Outcome string       |
| ----------------- | ---------------------------------------- | -------------------- |
| `'King Capture'`  | `myScores.KINGCAPTURE === true`          | `'TOTAL VICTORY!!!'` |
| `'Three Check'`   | `myScores.THREECHECK >= 3`               | `'VICTORY!'`         |
| `'Most Material'` | `myScores.MATERIAL > oppScores.MATERIAL` | `'VICTORY!'`         |
| `'Most Pieces'`   | `myScores.PIECES > oppScores.PIECES`     | `'VICTORY!'`         |
| Any VC not met    | —                                        | `'NO Victory!'`      |

The opponent's outcome uses the same logic with `oppScores` and `oppVC`, with comparisons flipped (opponent's material vs. my material for MATERIAL condition).

**Important: comparisons are strict greater-than, not ≥ equal.** A tie in material or piece count results in `'NO Victory!'` for **both** players, even if they both have the MATERIAL condition.

**Edge cases:**

- Both players have `KINGCAPTURE` VC and both captured kings (dual king capture scenario): both get `'TOTAL VICTORY!!!'`. This is possible — the dual king capture game ends immediately when one king is captured, so at most one player can have `vcKing = true` at game end.
- MATERIAL tie (`myScores.MATERIAL === oppScores.MATERIAL`) and both have MATERIAL VC → both get `'NO Victory!'`.
- PIECES tie with PIECES VC → both get `'NO Victory!'`.
- THREECHECK with exactly 3 checks → `vcChecks >= 3` → `'VICTORY!'`.
- THREECHECK with 2 checks → `'NO Victory!'`.
- Invalid VC string: the `else` branch logs an error and sets outcome to `'Unknown?'` (the current code has a typo: `"Uknown?"`). The rewrite should use `'Unknown?'` (corrected).

**Invariants:**

- `myOutcome` is computed solely from `myScores` and `oppScores`. It does not depend on `theirOutcome`.
- `theirOutcome` is computed solely from `oppScores` and `myScores`. It does not depend on `myOutcome`.
- The game is non-zero-sum: `myOutcome === 'NO Victory!'` does not imply `theirOutcome !== 'NO Victory!'`.

**Test cases:**

1. Both players KINGCAPTURE, my `KINGCAPTURE = true`, opp `KINGCAPTURE = false` → my `'TOTAL VICTORY!!!'`, their `'NO Victory!'`
2. I have THREECHECK, `vcChecks = 3` → my `'VICTORY!'`
3. I have THREECHECK, `vcChecks = 2` → my `'NO Victory!'`
4. I have MATERIAL, `myMATERIAL = 10`, `oppMATERIAL = 10` (tie) → my `'NO Victory!'`
5. I have PIECES, `myPIECES = 5`, `oppPIECES = 3` → my `'VICTORY!'`; independently opp has MATERIAL, `oppMATERIAL = 20`, `myMATERIAL = 15` → their `'VICTORY!'` — both win simultaneously

---

## Conflicts Between game-design.md and default.js

The following places where the design doc and implementation diverge are documented for the record. Both behaviors are spec'd above.

| Topic                     | game-design.md says                                                                                                                            | default.js does                                                                                                                                                                                      | Resolution                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isThreatening` logic     | "this piece becomes visible if it is attacking one of their pieces" — implies the **attacking** piece's `showThreatening` attribute is checked | Code checks `apCaps.showThreatening` where `apCaps` is the **target** (the piece being attacked, a friendly) — the friendly piece must have `showThreatening = true` to reveal the attacker          | Code is correct source of truth. The design doc description is imprecise. The spec reflects the code's behavior.                                                                                                                                                                                                                                                                                                                                                              |
| `isThreatened` logic      | "this piece becomes visible if the opponent can capture it" — implies the **threatened** piece's `showThreatened` is checked                   | Code checks `agCaps.showThreatened` where `agCaps` is the **attacker** (the friendly piece making the capture) — the attacker must have `showThreatened = true` to reveal the target it is attacking | Code is correct source of truth.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `checkScores` color logic | No explicit spec                                                                                                                               | `cPiece = (pColor === 'b') ? eMove.captured.toLowerCase() : eMove.captured.toUpperCase()` — when black captures, uses lowercase key (looks up black piece's stats)                                   | Bug with no gameplay impact at default config. Rewrite should fix: `cPiece = (pColor === 'b') ? eMove.captured.toUpperCase() : eMove.captured.toUpperCase()` — captured piece is always the opponent's, always look up by the **captured piece**'s own case in pieceCapabilities. Simplest fix: `cPiece = eMove.captured.toUpperCase()` for white captured by black, `eMove.captured.toLowerCase()` for black captured by white — i.e., the captured piece's actual FEN case. |

---

## Known Bugs Preserved vs. Fixed in Rewrite

| Bug                                                                   | Current behavior                                                | Rewrite action                                                                                   |
| --------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `game_over(trigger=true)` permanent mutation                          | Sets `MAX_NUMBER_OF_MOVES = 2` permanently                      | Replace with `forceEnd()` — spec above                                                           |
| King capture color attribution (`kings[board[move.to].color] = null`) | Nulls the **attacker's** king position, not the captured king's | Fix: use `targetPieceType.color` captured before board mutation                                  |
| `kingCaptured = true` on pawn promotion                               | Permanently disables castling generation                        | Remove from promotion branch; castling block removed entirely in rewrite                         |
| `kingCaptured` never reset                                            | Not restored on `undo_move()`, `clear()`, `reset()`             | Reset in all three; no gameplay impact since castling is disabled, but state hygiene requires it |
| Pass move `undo_move()` crash                                         | `board[''] = board['']` on undo of pass                         | Check `if (move.from === '')` in `undo_move()`, skip board manipulation                          |
| `checkScores` color inversion                                         | Uses wrong piece's stats for material value when black captures | Fix to use captured piece's own case; no default config impact                                   |
| `showVictories` typo `"Uknown?"`                                      | Displayed as `"Uknown?"`                                        | Fix to `"Unknown?"`                                                                              |
