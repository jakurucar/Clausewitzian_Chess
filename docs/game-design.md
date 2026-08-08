# Clausewitzian Chess — Game Design Reference

Canonical design reference for the codebase. Synthesized from `Clausewitzian_Chess_v6.pdf` (MIT Lincoln Laboratory, May 2019) and `public/default.js` (2,486 lines of client implementation).

---

## 1. Game Concept and Origin

### What it is

Clausewitzian Chess is a two-player, real-time, browser-based chess variant built for the DARPA CASCADE program (Complex Adaptive System Composition and Design Environment). It is not a polished game — it is an engineering research prototype designed to demonstrate that complex military/systems-of-systems concepts can be modeled inside a familiar game structure.

The core thesis: if you can make these concepts tangible in chess, you can make them tangible in broader modeling and simulation contexts.

### The Clausewitz concepts it models

Named after Carl Von Clausewitz (_On War_, 1832), the game models four principles from military theory:

| Concept             | Clausewitz definition                                              | Game implementation                                                                      |
| ------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| **Fog of war**      | Hidden or uncertain information about friendly and adversary units | Per-piece visibility range; opponent pieces outside range are hidden                     |
| **Friction**        | The inability to receive or execute an order as desired            | One piece class per turn is blocked from moving at random                                |
| **Chance**          | The unpredictable element in all conflict                          | Friction pieces are random; victory conditions are randomly assigned                     |
| **Asymmetric ends** | Limited vs. total warfare; actors with different goals and stakes  | Each player gets a secret, randomly assigned victory condition; the game is non-zero-sum |

### MIT/DARPA context

Built at MIT Lincoln Laboratory under Air Force Contract No. FA8702-15-D-0001. Approved for public release (DISTRIBUTION STATEMENT A). BSD-3-Clause licensed. The CASCADE program context: earlier CASCADE wargames assumed perfect communications, instantaneous order execution, and complete world-state knowledge. Clausewitzian Chess was built specifically to remove those assumptions and make the resulting complications playable and researchable.

---

## 2. Core Game Mechanics

### 2.1 Fog of War

**Concept:** Each player has only partial visibility of the board. Opponent pieces outside a visibility radius are hidden — they do not appear on the board at all.

**Intent:** Force players to reason under uncertainty, change their risk calculus, and model behavior consistent with real-world operations under limited information. Playtesting confirmed that players held capable pieces in reserve when uncertain, mirroring how military operations hold critical assets until an area is secured.

**Implementation — piece attributes:**

Each of the 12 piece types (K, Q, R, B, N, P, k, q, r, b, n, p) has these fog-related attributes in `pieceCapabilitiesDefault`:

```js
P: { viewRange: 2, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, ... }
// All non-pawn pieces default to viewRange: 1
```

- `viewRange` — how many squares away (in any direction including diagonals, i.e. Chebyshev distance) a piece can observe. Default: 2 for pawns, 1 for everything else.
- `sightStrength` — resistance to jamming. Default: 1.
- `jammingValue` — the piece's ability to block enemy observation. Default: 0.
- `showThreatening` — if true, this piece becomes visible to the opponent if it is attacking one of their pieces (regardless of range). Default: false.
- `showThreatened` — if true, this piece becomes visible to the opponent if the opponent can capture it (regardless of range). Default: false.

**Implementation — `getVisibleFEN()`:**

The central fog-of-war function. Called every time the board needs to refresh (`refreshVisibleBoard`). It produces a modified FEN string with opponent pieces removed where they are not visible.

```
getVisibleFEN(actualFEN)
  → fenToGrid()           // parse FEN into 8×8 array
  → getVisibleGrid()      // apply visibility rules to each opponent piece
  → gridToFenPos()        // serialize back to FEN position string
  → updateFenPos()        // splice into original FEN (preserving turn, castling, etc.)
```

**Inside `getVisibleGrid()`**, for each opponent piece at grid position `(i, j)`:

1. **Range test** — `runRangeTest(grid, i, j, playerColor)`: iterates every friendly piece on the board, checks if the opponent piece is within that friendly piece's `viewRange` using Chebyshev distance (`xDist <= viewRange && yDist <= viewRange`). Tracks the maximum `jammingValue` encountered among all in-range friendlies.

2. **Jamming check** — if in range, the piece is visible only if the opponent piece's `sightStrength` (belonging to the _viewing_ friendly piece) is `>= maxJamming` of the _observed_ opponent piece. Note: the variable naming in the code uses the opponent piece's `sightStrength` vs the friendly's `jammingValue` — the comparison is `pCaps.sightStrength >= maxJamming`.

3. **Threat override** — even if out of range/jammed, a piece is revealed if:

   - `showThreatening` is true on the piece AND it has a legal capture move against a friendly piece (`isThreatening`)
   - `showThreatened` is true on the attacking friendly piece AND a friendly piece can legally capture it (`isThreatened`)

   **Note (2026-05-01):** The `isThreatening`/`isThreatened` conditions as implemented in `default.js` do not exactly match this description. The code checks the _target_ piece's `showThreatening` attribute rather than the attacker's. See `docs/behavior-specs.md §Group 2 — getVisibleGrid` for the authoritative spec derived from the actual implementation. When in doubt, the behavior spec takes precedence over this document.

4. **Hidden pieces** — if none of the above make it visible, the grid cell is set to `"-"` (empty).

**`actualFEN` vs `visibleFEN`:**

- `actualFEN` — the true game state, maintained by the chess.js `game` object. All move legality is computed against this.
- `visibleFEN` — the filtered version shown to the player. Used to render the board and to test whether a player's intended move is plausible given what they can see.

### 2.2 Friction

**Concept:** Each turn, one piece class (e.g., "Pawn", "Rook") is randomly selected as the "friction piece." All pieces of that type belonging to the active player are blocked from moving that turn. The next turn's friction piece is pre-selected and can optionally be shown to the player.

**Intent:** Model the inability to execute an order — lost communications, coordination failures, unexpected contingencies. The design deliberately allows players to drag friction pieces as if moving them, only snapping back on drop. This maximizes cognitive disruption: the player commits to a plan and then discovers they cannot execute it. The researchers noted this was "frustrating" but that the frustration was intentional and produced realistic adaptive behavior.

**Implementation:**

```js
var currentFrictionPiece; // e.g., "Pawn", "Rook"
var nextFrictionPiece; // pre-selected for next turn
```

Both are drawn from `chessPieces` (`{p: "Pawn", r: "Rook", b: "Bishop", n: "Knight", q: "Queen", k: "King"}`) using `getNextFP()`, which calls `getRandomInt(0, 6)` — fully random with no constraint against repetition.

**Friction cycle:** On each successfully executed move (in `executeMove()`):

```js
setCurrentFrictionPiece(nextFrictionPiece); // advance: next becomes current
setNextFrictionPiece(); // draw a new next randomly
```

**Enforcement** — in `onDrop()`, before the move is validated:

```js
var sourceType =
  playerColor[0] === 'w'
    ? game.get(source).type.toUpperCase()
    : game.get(source).type.toLowerCase();

if (sourceType.toLowerCase() === getFrictionPieceByVal(currentFrictionPiece)) {
  var fpCap = getPieceStats(sourceType);
  if (fpCap.friction) {
    // friction: true/false per piece type
    return 'snapback';
  }
}
```

The `friction` attribute in `pieceCapabilities` per piece type acts as an immunity flag. Setting it to `false` for a piece type makes those pieces immune to friction effects entirely.

**Display:** `updateFrictionPieces()` shows current and next friction pieces below the board, with "(Active)" or "(Immune)" status. Both can be hidden via admin config (`showCurrentFP`, `showNextFP`).

### 2.3 Force Composition (Piece Setup)

**Concept:** Before the game starts, each player places their own pieces on their back two ranks within a point budget. This replaces the fixed starting position of standard chess.

**Intent:** Models "composition" from the CASCADE program — players compose their force, then orchestrate it during play. The setup also means pieces can be arranged tactically before the fog descends.

**Implementation:**

Budget defaults: `maxBudget = 42`, `maxTurns = 20`. These live in `const maxBudgetDefault = 42` and `const maxTurnsDefault = 20`.

Piece values (default):

| Piece  | Value |
| ------ | ----- |
| Pawn   | 1     |
| Knight | 3     |
| Bishop | 3     |
| Rook   | 5     |
| Queen  | 9     |
| King   | 2     |

**Setup board** is a separate `ChessBoard` instance (`setupBoard`) with `sparePieces: true`. Drag-drop rules enforced in `onDragStartSetup()` and `onDropSetup()`:

- White pieces: ranks 1 and 2 only
- Black pieces: ranks 7 and 8 only
- If placing a piece from spare would exceed `maxBudget`, the drag is rejected before it starts
- Maximum 16 pieces per player
- If a player clicks Start with a blank board, the default chess layout is used

**FEN merge:** Each player stores their setup as a FEN (`myStartFen` captured from `setupBoard.fen()` on Start click). When both players are ready, `getStartPos(myStartFen, theirStartFEN)` merges them:

```js
// Black's rows 0-1 (ranks 8-7) from the black player's FEN
fenLines[0] = blackLines[0];
fenLines[1] = blackLines[1];
// White's rows 6-7 (ranks 2-1) from the white player's FEN
fenLines[6] = whiteLines[6];
fenLines[7] = whiteLines[7];
```

Middle ranks (3–6) are always empty at game start.

**Ready handshake:** Both players click Start, emitting `readyup` with their FEN. When both `meReady` and `themReady` are true, `initGame()` fires.

### 2.4 Asymmetric Victory Conditions

**Concept:** Each player is randomly assigned one of four secret victory conditions at game start. Players do not know each other's conditions. The game is non-zero-sum: both players can win simultaneously, both can lose simultaneously, or outcomes can differ.

**Intent:** Model limited vs. total warfare — actors with different stakes and goals competing on the same field. This produced the most strategically interesting emergent behavior in playtesting: players tried to deduce and counter their opponent's condition while hiding their own.

**The four conditions:**

| Condition     | Code key      | Win criteria                                                | Difficulty |
| ------------- | ------------- | ----------------------------------------------------------- | ---------- |
| King Capture  | `KINGCAPTURE` | Physically capture opponent's King                          | Hardest    |
| Three Check   | `THREECHECK`  | Put opponent's King in check 3+ times                       | Easiest    |
| Most Material | `MATERIAL`    | Capture more total material value than opponent at game end | Moderate   |
| Most Pieces   | `PIECES`      | Capture more total pieces (count) than opponent at game end | Moderate   |

Note: this game does **not** enforce check or checkmate. The King is captured like any other piece. There is no notification of check, and players are not required to move out of check. This is intentional — it simplifies rules and prevents the check status from leaking information about board state.

**Special case — Dual King Capture:** If both players randomly draw `KINGCAPTURE`, `dualKingCapture = true` is set after the `kingcapture` socket exchange, and `maxTurns` is set to `"Inf"` (unlimited). The game ends the instant either King is physically captured, triggering `game.game_over(true)`.

**Score tracking (client-side only):**

```js
var vcKing = false; // became true when opponent's King was captured
var vcChecks = 0; // count of checks delivered
var vcMaterial = 0; // total material value captured
var vcPieces = 0; // total number of pieces captured
```

Updated in `checkScores(eMove)` after every move:

- Capture detected via `eMove.captured`
- Check detected via `game.in_check()` after the move
- King capture sets `vcKing = true` when `eMove.captured.toLowerCase() === "k"`

**Score exchange at game end:** Both players emit `comparescores` with their full score object plus their victory condition. `showVictories(oppScores)` computes win/loss for each player independently and displays results.

**Score broadcast during play:** After each move, `sendscores` is emitted so the opponent can optionally display your scores (if `showAdversaryScores` is enabled). This reveals score values but never reveals the victory condition.

### 2.5 Piece Collision Rectification (Fog + Movement)

**Why this exists:** When a player moves a sliding piece (Rook, Bishop, Queen, or Pawn on a double-push) through squares that appear empty on the visible board but contain hidden opponent pieces, the move is legal on the visible board but illegal on the actual board. The game resolves this rather than snapping back.

**Logic in `onDrop()`:**

```
1. Try move on actual board (game.move())
2. If legal → execute normally
3. If illegal → try same move on visible board (visibleGame.move())
4. If legal on visible but illegal on actual → call rectifyIllegalMoves()
5. If illegal on both → snapback
```

**`rectifyIllegalMoves(source, target, pieceType)`** routes by piece type:

- **Pawn** (`relaxIllegalPawnMove`): back up target one rank; try the shorter move. If still blocked, snapback.
- **Rook horizontal** (`relaxIllegalHorizontalMove`): walk squares from source toward target until a blocking piece is found on the actual board; move to the square just before it.
- **Rook vertical** (`relaxIllegalVerticalMove`): same, along a file.
- **Bishop diagonal** (`relaxIllegalDiagonalMove`): same, along a diagonal (direction: "ul", "ur", "dr", "dl").
- **Queen**: same logic as Rook (horizontal/vertical) or Bishop (diagonal) depending on move direction.
- **King / Knight**: these never block — they either capture the hidden piece directly or the move is outright illegal. Logged as an anomaly if hit.

The net effect: a piece moving through hidden opposition "bounces" to the square in front of the blocking piece instead of snapping back. This is both realistic (you run into something you didn't know was there) and preserves turn flow.

---

## 3. Game Flow

### Complete lifecycle

**1. Login**

- Player enters a username and clicks Login
- `socket.emit('login', username)` → server associates socket with username
- Player lands in the lobby with a list of online players and active games
- No authentication — usernames are trust-based

**2. Lobby and invite**

- Player clicks another user's name → `socket.emit('sendinvite', user)`
- Inviting player sees "Awaiting invitation response" with a Rescind option
- Invited player sees a Yes/No dialog
- Accept: `socket.emit('inviteaccepted', fromUser)` → initiator emits `invite` → server creates game, **randomly assigns white/black** (50/50 coin flip, independent of who invited whom), and emits `joingame` to both players
- Deny: `socket.emit('invitedenied', fromUser)` → initiator's dialog closes

**3. Piece setup**

- Both players land on the setup view (`setupBoard` rendered, `#set-board` visible)
- Players optionally open Piece Configuration or Admin Configuration panels (chat is available for coordination)
- Players drag pieces from the spare row onto their back two ranks within budget
- Player clicks Start → `isValidSetup()` checks for a King → `socket.emit('readyup', { startFEN, readyup: true })`
- When both players have emitted `readyup`, both receive the other's FEN → `initGame()` fires

**4. Active play**

- `initGame()`: merges the two start FENs, creates chess.js `game` object, sets `actualFEN`, computes `visibleFEN`, renders board, initializes friction pieces and scores
- White moves first
- Each player's turn:
  - `onDragStart()` blocks: wrong color, not player's turn, game over
  - `onDrop()`: checks friction → validates on actual board → if illegal, validates on visible board → rectify or snapback
  - Successful move calls `executeMove()`: emits `move` to server (which broadcasts to opponent), advances friction cycle, updates scores, disables Pass button
  - Opponent receives `move` event → `game.move()` → `refreshVisibleBoard()` → enables Pass button
- Pass: available when it is the player's turn and enabled. Emits a `"pass"` move. Advances friction, checks for check, disables Pass button.
- The board always displays `visibleFEN`, never `actualFEN` directly

**5. Game end**

- **Normal end**: `game.game_over()` returns true (max turns reached) → `socket.emit('gameover')` + `socket.emit('comparescores')` → both players display victory outcomes
- **Dual King Capture**: `game.game_over(true)` called directly when the King is captured with `dualKingCapture = true`
- **Resign**: `socket.emit('resign')` → opponent receives resign event → both shown game-over popup → both return to lobby
- **Opponent dropped**: `opponentdropped` event (server detects disconnect) → local player shown game-over popup
- No draws, no stalemates, no checkmate enforcement — the game runs to max turns or resignation regardless of board state

---

## 4. Admin Configuration

Opened via the "Admin Configuration" button. Both players share all settings except Victory Condition (which is player-local and never synced).

| Setting               | Variable              | Default | Notes                                                        |
| --------------------- | --------------------- | ------- | ------------------------------------------------------------ |
| Maximum Turns         | `maxTurns`            | 20      | A "turn" = one move by each player; white always goes first  |
| Maximum Budget        | `maxBudget`           | 42      | Applied during setup only                                    |
| Victory Condition     | `myVictoryCondition`  | random  | Player-local, not synced via `adminupdate`                   |
| Show Scores           | `showScores`          | true    | Displays player's own vcKing, vcChecks, vcMaterial, vcPieces |
| Show Current Friction | `showCurrentFP`       | true    | Shows friction piece for this turn                           |
| Show Next Friction    | `showNextFP`          | true    | Shows friction piece for next turn                           |
| Show Captured Pieces  | `showPiecesCaptured`  | true    | Running list of captured piece names                         |
| Show Adversary Scores | `showAdversaryScores` | false   | Shows opponent's score values (not their VC)                 |

Config changes are broadcast immediately via `socket.emit('adminupdate', {...})`. The receiving player's `adminupdate` handler applies all values and refreshes the display.

---

## 5. Research Findings

From the PDF, based on internal playtesting: 12+ unique individuals, 25+ games. All findings are anecdotal (no controlled experiments were run).

### Finding 1: Fog of war worked

Fog of war was described as "reasonable" and significantly changed how players played. Specific observation: players held high-value pieces in reserve under uncertainty rather than advancing them, mirroring real-world military doctrine (holding critical assets until air/maritime superiority is established). The fog model successfully induced uncertainty-consistent behavior.

### Finding 2: Friction was frustrating — by design

Friction was "frustrating." This was considered a success: the design goal was to interrupt a player's cognitive commitment to a plan at the moment of execution, not before. If friction pieces were highlighted on the board, players would simply avoid planning around them. By keeping the indication minimal (text only, not visual board markup), the disruption was preserved. Researchers recommended experimenting with hidden friction indicators entirely.

The implementation deliberately rejects the move at the drop point rather than the drag-start point — a conscious design choice documented in `default.js`:

```js
// Outright reject attempted moves by friction pieces
// Could move this to onDragStart but this is a design choice
// It's a bit more frustating imho to the player this way
```

Future suggestion from the PDF: add move perturbation (move 1–2 squares off the intended destination) rather than full rejection, making friction feel more like imperfect execution than complete failure.

### Finding 3: Asymmetric victory conditions worked

Non-zero-sum outcomes and secret victory conditions produced emergent strategic behaviors not seen in standard chess:

- Players attempted to deduce opponent's condition from move patterns
- Players used deceptive maneuvers to obscure their own condition
- Both players winning or losing simultaneously led to genuinely novel game states

Condition difficulty balance as observed:

- **Three Check** — easiest to achieve, but also easiest for the opponent to detect and disrupt once suspected
- **Most Pieces / Most Material** — moderate difficulty, harder to detect and defend against
- **King Capture** — significantly harder; players with this condition felt the game was unfair when their opponent had an easier condition. The researchers noted this mirrors how nations have differing stakes in real conflicts.

### Researchers' conclusion

> "We have successfully modeled fog of war, friction, and asymmetric ends within the game of chess. Additionally, we hypothesize that incorporating concepts into known games reduces some barriers for players to learn, exercise, or experience these concepts."

---

## 6. Design Constraints for Modernization

### Must preserve

These are load-bearing. Changing them changes the game, not just the presentation.

**Fog-of-war visibility algorithm**
The `getVisibleFEN()` / `getVisibleGrid()` / `runRangeTest()` pipeline is the core of the game experience. Any frontend rewrite must reimplement this logic client-side (or equivalent server-side with visibility computed per-player before sending state). The Chebyshev-distance range model, jamming interaction, and threat-override reveal logic must all be preserved.

**Move rectification for hidden pieces**
The `rectifyIllegalMoves()` family (`relaxIllegalPawnMove`, `relaxIllegalHorizontalMove`, `relaxIllegalVerticalMove`, `relaxIllegalDiagonalMove`) is essential for fog-consistent gameplay. Without it, sliding pieces cannot move into fog — they would always snap back when crossing a hidden piece. This behavior must be preserved in any reimplementation.

**Socket.io event contracts**
All events must remain stable. Server-side handlers (events the server listens for):

`error`, `disconnecting`, `disconnect`, `login`, `lobby`, `invite`, `sendinvite`, `inviteaccepted`, `invitedenied`, `inviterescinded`, `readyup`, `resign`, `tolobby`, `gameover`, `move`, `configupdate`, `adminupdate`, `comparescores`, `sendscores`, `kingcapture`

Server emissions to clients:

`leavelobby`, `opponentdropped`, `logout`, `login`, `joinlobby`, `updategames`, `gameadd`, `resign`, `joingame`, `loginfailure`, `configupdate`, `adminupdate`, `move`, `gameover`, `comparescores`, `sendscores`, `kingcapture`, `readyup`

**Piece capability configuration system**
The `pieceCapabilities` object structure (indexed by FEN piece character, per-piece attributes: `viewRange`, `sightStrength`, `jammingValue`, `showThreatening`, `showThreatened`, `friction`, `value`) must be preserved as the data model. The new UI needs to render and edit this same structure.

**Asymmetric victory condition mechanic**
Victory conditions must remain: randomized at game start, secret from the opponent, non-zero-sum, with the four conditions (KINGCAPTURE, THREECHECK, MATERIAL, PIECES). The dual King Capture special case (unlimited turns until one King is captured) must also be preserved.

**Budget-based piece setup**
The two-rank placement zone, per-piece value system, budget cap, and King requirement are load-bearing game rules, not UI choices.

**Special pawn and castling rules**

- No castling (intentional — too complex with custom setup)
- Pawns on rank 1/8 (back rank) get only a single-square move, not the double push
- Pawns on rank 2/7 get the standard double push and en passant
- Pawn promotion always goes to Queen (hardcoded)

### Open for redesign

These are implementation choices, not game design. Replace freely.

- Frontend framework and rendering library (React, Vue, vanilla)
- The chess board renderer (chessboard.js is old; any standard library works)
- jQuery and WinJS (both can be dropped entirely)
- UI layout, visual design, CSS
- Socket.io client version (must be upgraded together with the server — see CLAUDE.md)
- The multi-page-as-CSS-show/hide pattern in `index.html` (replace with proper routing)
- Dashboard (`/dashboard/`) — admin monitoring view, separate from the game frontend
