# Test Inventory — Clausewitzian Chess

Generated: 2026-05-12
Session 7 expansion: 202 → 587 tests (478 unit/integration + 109 E2E)
_(fenUtils.test.ts added at session close — 20 new unit tests, 7th unit file)_

This document is the human-readable complement to `coverage-report.md`. It explains **what** each test file covers and **why** that coverage matters. Test counts reflect declared `it()` / `test()` blocks; the rectify suite uses `it.each()` to fan out two declarations across 16 piece configurations (adds ~30 effective test cases at runtime).

## Summary Table

| File                                  | Type         | Tests | What it covers                                                                                                                                                                                                                                                      |
| ------------------------------------- | ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/clausewitzian-rules.test.ts` | Unit         | 98    | The `ClausewitzianRules` class — move-number tracking, max-turns enforcement, pseudo-legal move list, pass move, king-capture tracking, forceEnd, FEN load/reset, chess.js private-API canary                                                                       |
| `src/game/fog.test.ts`                | Unit         | 119   | Fog-of-war module — FEN↔grid conversion, range tests, sight × jamming arithmetic, threat-revelation flags, viewRange variations, edge/corner boundaries, missing-king FEN recovery                                                                                 |
| `src/game/friction.test.ts`           | Unit         | 46    | Friction RNG — current/next piece state, `isFrictionBlocked` per piece type, deterministic random override, white/black caps asymmetry, friction × rectify gate, instance isolation (ADV-D2)                                                                        |
| `src/game/rectify.test.ts`            | Unit         | 70\*  | Illegal-move rectification — relax horizontal/vertical/diagonal/pawn, piece-type routing, snapback invariant, backup-square-blocked path, edge-of-board math, promotion edges (\*two `it.each` blocks fan out across 16 piece configs)                              |
| `src/game/victory.test.ts`            | Unit         | 70    | Victory conditions — score accumulation, `checkScores` / `checkScoresPass`, `showVictories` outputs across all VC × king-capture interactions, three-check accumulation, ties, custom caps, both-win / both-lose scenarios                                          |
| `src/game/piece-config.test.ts`       | Unit         | 55    | Default piece capabilities table — value/sight/jamming fields for all 12 pieces, `getPieceCaps` validation, custom caps propagation, budget calculation, caps × fog cross-module integration                                                                        |
| `tests/e2e/login-lobby.spec.ts`       | E2E          | 26    | Login flow, lobby player list, invite send/accept/decline/rescind, disconnect-clears-invite (L-11), validation (duplicate names, whitespace, max-length, special chars), quick match, spectator nav                                                                 |
| `tests/e2e/setup.spec.ts`             | E2E          | 36    | Setup page — board orientation, piece placement (zones, click-to-lift, king cap), budget enforcement, GameSettingsModal (Match + Pieces tabs, presets), marks-based consensus, Quit Setup, both-ready → /play                                                       |
| `tests/e2e/game-play.spec.ts`         | E2E          | 19    | Gameplay smoke — fog isolation, Pass button, maxTurns game-over, resign labels (P-02, P-13), Back-to-Lobby (L-05), VC end-state via store overrides (Three Check, Most Material, Most Pieces), socket turn-gating                                                   |
| `tests/e2e/king-capture.spec.ts`      | E2E          | 2     | B-11 regression — king walks e1→e8, both players see game-over modal with King Captured reason and Your Scores grid. Smoke: King Capture VC active on /play.                                                                                                        |
| `tests/e2e/drag-approaches.spec.ts`   | E2E          | 1     | Diagnostic — MouseSensor dispatchEvent single-move drag (e1→e2 to empty square). Documents headless-Chromium drag-pipeline findings vs CDP.                                                                                                                         |
| `tests/e2e/drag-headed.spec.ts`       | E2E (headed) | 5     | Real drag gestures via OS pointer events — non-capture, capture-onto-occupied-square, full king march, invalid drag, out-of-turn drag. Headed-only — `@dnd-kit` pointer collision needs real OS events for occupied destinations.                                   |
| `tests/e2e/game-mechanics.spec.ts`    | E2E          | 17    | Full move pipeline — CDP and MouseSensor drag, FEN sync across players, captures + material tracking, fog updates, friction snap-back, rectify behavior, out-of-turn rejection, move-number increment, Back-to-Lobby after king capture                             |
| `tests/e2e/pgn-replay.spec.ts`        | E2E          | 3     | TCEC Stockfish vs Lc0 game replay — 163 half-moves driven through `__onPieceDrop` (headless) or `page.mouse` (headed). Asserts Alice ↔ Bob `actualFEN` sync across the entire game. Includes "perfect replay" variant that injects FEN when engine rejects a move. |

**Total: 587 declared tests** (478 unit + 109 E2E). One pgn-replay test is gated to the `headed-drag` project and skipped in the headless run. The drag-headed.spec.ts file is loaded only when running `npm run test:e2e:headed`.

| `src/utils/fenUtils.test.ts` | Unit | 20 | FEN utilities — PIECE_VALUES table, `getPieceValue` (all 12 piece codes + unknown), `positionToFEN` (empty board, single pieces, full ranks, side-to-move), `mergeFENs` (standard opening round-trip, white/black merge symmetry) |

---

## Unit / Integration Tests

### `src/lib/clausewitzian-rules.test.ts` (98 tests)

**Covers:** the TypeScript `ClausewitzianRules` wrapper around chess.js 1.x — turn-counter semantics, max-move-number enforcement, pseudo-legal move generation, the `move("pass")` extension, king-tracking, and the chess.js private-API contract that pass-mode depends on.

**Key test groups:**

- **`get_move_number()` (5)** — initial value, white-only advance does not increment, full round increments, FEN load with explicit move counter, undo across boundary.
- **`set_max_move_number()` (5)** — numeric ceiling enforcement, `'Inf'` maps to 300, numeric call overrides prior `'Inf'`, ceiling vs elapsed moves.
- **`game_over()` (5)** — strict `>` comparison, multiple-call idempotence, default MAX=20 behavior.
- **`forceEnd()` (5)** — sets `maxMoveNumber = moveNumber - 1`, idempotent, reversible via `set_max_move_number`, works mid-game.
- **`set_move_number()` (3)** — direct setter, strict `>` semantics at boundary.
- **King-capture color tracking (3)** — fix verification: white capturing black king nulls only `kings.b`, not `kings.w` (the fork bug that motivated the rewrite).
- **Pseudo-legal `moves()` (3)** — returns moves in checkmate position, SAN array vs verbose objects.
- **`move("pass")` and `undo()` (11)** — return value `"passed"`, turn flips without incrementing on white, increments on black, board unchanged, FEN field-by-field semantics, undo correctness, interaction with chess moves.
- **Section A — Untested public API (21)** — `reset()`, `put()`, `remove()`, `get()`, `pgn()`, `history()`, `inCheck()` coverage.
- **Section B — Pass branch coverage (10)** — pass in pseudo-check (catch branch fires), `_epSquare` preservation, `_halfMoves` preservation, max-move interaction.
- **Section C — Pseudo-legal surface (7)** — moves available in check, FEN with both kings only, missing king throws, walking into check accepted (pseudo-legal), `moves({square})` scoping.
- **Section D — King-state detection (5)** — starting position both kings tracked, missing-king load throws (documented contract), null-on-capture, `forceEnd` unconditional, `set_move_number` round-trip.
- **Section E — Edge cases (6)** — two-king board behavior, `maxMoveNumber=1` and `0`, FEN reset restores 32 pieces, both-kings-missing documented behavior.
- **Section F — chess.js private API canary (4)** — `_moves`, `_epSquare`, `_halfMoves`, `_turn`, `_makeMove` exist and have expected types. **This is the version-pin canary** — if a chess.js minor bump removes these, pass-in-check breaks and these tests fail loudly.
- **Section G — Interaction tests (6)** — rook move generation on mostly-clear board, opponent move list after pass, SAN vs verbose consistency, undo of black move, explicit promotion, chess.js refuses promotion=k.

**Notable:**

- Section F is the **canary suite** for chess.js version pinning. The fork-removal hinges on `_moves`, `_makeMove`, `_epSquare`, `_halfMoves`, `_turn` being accessible.
- King-capture color-tracking tests directly guard the fork bug — the original chess.js fork nulled the wrong king on capture.

### `src/game/fog.test.ts` (119 tests)

**Covers:** the fog-of-war module — every utility that converts FEN ↔ grid, computes per-piece sight, runs jamming arithmetic, applies threat-revelation flags, and produces the per-player visible FEN.

**Key test groups:**

- **`fenToGrid` (5)** — starting position, digit-run expansion, error paths for malformed FEN.
- **`gridToFenPos` (4)** — round-trip with starting position, dash-run collapsing, no trailing slash, non-8x8 grid throws.
- **`updateFenPos` (2)** — replaces field 0, preserves fields 1–5.
- **`gridIndexToSquare` (7)** — corners (a1, a8, h1, h8), center squares, middle of board, full coordinate mapping.
- **`getMoves` (6)** — pseudo-legal moves for both colors from starting position, moves available in checkmate, color-vs-turn handling, flags property, capture-flag detection.
- **`runRangeTest` (14)** — empty grid, only opponent piece, viewRange boundary inclusion, jamming `max()` aggregation across multiple friendly jammers, boundary equality, diagonal Chebyshev distance, color asymmetry (white reads uppercase, black reads lowercase).
- **`isThreatening` (5)** — `showThreatening` flag read from attacked piece (not attacker), empty move lists, capture-move detection.
- **`isThreatened` (5)** — mirror of above; flag read from attacker (not target).
- **`getVisibleGrid` (8)** — in-range visible, out-of-range hidden, own pieces never hidden, empty squares preserved, immutability (input not mutated, output is deep copy).
- **`getVisibleFEN` (6)** — starting position visibility for both colors, fields 2–6 unchanged, empty FEN, single-piece in range, output FEN shape validation.
- **`squareToGridIndex` (P1 — 11)** — exhaustive 64-square round-trip, every file/rank mapping. **Underpins every function in rectify.ts; a bug here would silently corrupt rectified moves.**
- **Sight × jamming interactions (7)** — sight beats jam (`>=` boundary), jam beats sight, equality (>= inclusive), multiple jammers (max wins), `jammingValue=0` no-op, threat revelation overrides jam.
- **Edge-of-board boundaries (8)** — all four corners, full a-file / h-file / rank-1 / rank-8 sweep with adjacent viewer.
- **Degenerate FENs (chess.js throws — 3)** — empty board, missing white king, missing both kings — `try/catch` swallows the throw, returns sensible fallback.
- **`getMoves` throw recovery (3)** — missing kings → empty array.
- **`getVisibleFEN` throw recovery (1)** — missing king → valid 6-field FEN.
- **En-passant flag in isThreatening/isThreatened (3)** — documents the EP quirk (`game.get(m.to)` is empty for EP because captured pawn is on a different square).
- **`showThreatening` / `showThreatened` combinations (7)** — flag combinations across attacker/attacked, ensures threat-reveal path only fires when an actual capture relationship exists.
- **`viewRange` variations (5)** — `vr=0`, `vr=1`, `vr=2`, `vr=8` (sees entire board), mixed per-piece-type variations.
- **`showSightStrength` baseline (1)** — guardrail: field NOT in current spec; if added, this fails to force deliberate coverage.
- **Fog × friction interaction (2)** — fog is chebyshev-only, no line-of-sight blocking; pin behavior so a future "friction blocks sight" change is intentional.
- **runRangeTest exact corner boundaries (4)** — pin corner adjacency math.

**Notable:**

- The 64-square `squareToGridIndex` round-trip is a foundation test — every rectify path uses these coordinates.
- The "FEN missing king" tests verify the documented try/catch contract that wraps chess.js's strict FEN validation.

### `src/game/friction.test.ts` (46 tests)

**Covers:** the friction RNG module — module-level current/next piece state, deterministic randomness override for testing, per-piece-type blocking decisions, and the per-instance state isolation introduced in ADV-D2.

**Key test groups:**

- **`getNextFP` (3)** — returns one of 6 valid piece names, returns string name (not key letter), uniform distribution across many calls.
- **`getFrictionPieceByVal` (6)** — Pawn→p, Rook→r, Bishop→b, Knight→n, Queen→q, King→k.
- **`setCurrentFrictionPiece` / `getCurrentFrictionPiece` (4)** — explicit set, null randomizes, undefined randomizes, round-trip from `next`.
- **`setNextFrictionPiece` / `getNextFrictionPiece` (2)** — explicit set, null randomizes.
- **`isFrictionBlocked` (7)** — blocked when type matches and `friction:true`, immune when `friction:false`, type mismatch returns false, color handling, null piece returns false.
- **`resetFriction` (4)** — clears both to Pawn, idempotent, isFrictionBlocked treats current as Pawn after reset, mid-game reset.
- **`_frictionRandom` override (7)** — `() => 0` → "Pawn", `() => 0.99` → "King", `() => 1.0` boundary clamps to King, exact bucket mapping for all 6 indices, reset returns to non-deterministic, integration with setCurrent/setNext.
- **All 6 piece types × friction flag (13)** — `Pawn|Rook|Bishop|Knight|Queen|King` × `friction:true` blocked + `friction:false` never-blocked, plus mismatch never-blocks.
- **Caps asymmetry — white/black (3)** — documents the **silent bug**: `isFrictionBlocked` reads caps from `sourceType.toUpperCase()`, so black pieces always read white's caps. Asymmetric overrides silently fail.
- **Friction × rectify gate (3)** — Play.jsx integration shape: if blocked → rectify invoked; if mismatch → normal move path; if friction:false → never blocked.
- **ADV-D2: `createFrictionState()` isolation (4)** — two instances are independent, mutation does not cross, reset on one does not affect other, module-level default is its own instance.

**Notable:**

- "Caps asymmetry" tests explicitly pin a known bug (ADV-D1 / test-gap-list lines 69-70) — they document the wrong behavior so a fix is loud.
- ADV-D2 isolation tests verify the architectural fix for the previously-shared module-level state.

### `src/game/rectify.test.ts` (70 tests, ~100 effective via `it.each`)

**Covers:** the move-rectification module — when chess.js rejects a sliding move because of a blocker, rectify walks the path, finds the blocker, retreats one square, and re-attempts. Tests cover every piece-type code path, every direction, and every failure mode.

**Key test groups:**

- **`relaxIllegalPawnMove` (8)** — white pawn moves with blocker at target/intermediate, black pawn mirror, promotion field added at back rank, snapback when game.move returns null.
- **`relaxIllegalHorizontalMove` (5)** — left-right walks, blocker-at-first-step → self-move guard, path-clear stopper exit.
- **`relaxIllegalVerticalMove` (4)** — up-down walks (e1→e8 and reverse), self-move guard, path-clear.
- **`relaxIllegalDiagonalMove` (7)** — all four directions (ur, dr, ul, dl), self-move guard, path-clear.
- **`rectifyIllegalMoves` routing (10)** — `k`/`n` short-circuit (snapback), `p`/`r`/`b`/`q` delegate to relax helpers, queen routes by row/col/diagonal, rook with diagonal anomaly.
- **Backup-square-also-blocked sub-path (5)** — when computed backup is itself unusable, game.move returns null, snapback fires across all directions.
- **Per-piece-type routing matrix (10)** — explicit assertions for every piece type, uppercase normalization (toLowerCase), unknown piece type, fallthrough behavior.
- **Edge-of-board coordinate math (7)** — a-file, h-file, rank 1, rank 8 walks; corner-to-corner diagonal; center pieces with adjacent blockers.
- **Pawn promotion edges (5)** — a7→a8 with blocker (returns true with `promotion:q` in call), promotion success returns false + executeMove fires, black h2→h1 mirror, mid-board no-promotion, own-piece blocking.
- **Snapback invariant via `it.each(16 pieces)` (2)** — across 16 (piece, from, to) tuples: returns true ⇒ executeMove never called; all-backups-blocked → snapback.
- **Empty-board defensiveness (5)** — all four relax helpers + rectifyIllegalMoves entry handle empty board without throws.
- **pieceType parameter inertness (2)** — pin that `pieceType` is currently unused by horizontal/diagonal helpers; future refactor must be intentional.

**Notable:**

- The `it.each` snapback invariant is **property-style** — a property that should hold across the entire piece × direction space.
- King/knight short-circuit tests pin that those pieces never rectify (knight is non-sliding, king is one-square — both reject moves outright).

### `src/game/victory.test.ts` (70 tests)

**Covers:** victory-condition scoring — score accumulation across moves/passes, the `checkScores` mutator, the `checkScoresPass` mutator, and the `showVictories` outcome computer for all 4 victory conditions.

**Key test groups:**

- **`checkScores` basics (7)** — non-capture / no-check no-op, check increments vcChecks, capture adds value + count, king capture sets vcKing, dualKingCapture triggers onForceEnd, capture+check on same move.
- **`checkScoresPass` (3)** — check increments, no-check no-op, never touches non-check fields.
- **`showVictories` basics (15)** — King Capture (TOTAL VICTORY / NO Victory), Three Check (≥3), Most Material (strict >), Most Pieces (strict >), ties produce NO Victory, both-win and both-lose scenarios, their-outcome computed independently.
- **VC × King Capture interactions (7)** — vcKing+King Capture → TOTAL VICTORY, dualKingCapture flag, dualKingCapture with non-king capture (no forceEnd), mutual king-capture both win, asymmetric VCs (Three Check + King Capture), king value tipping Most Material balance, Most Pieces counts king.
- **Three Check accumulation (7)** — boundary behavior (`vcChecks=2,3,4,0`), check-only-on-checking-moves, `checkScoresPass` contributes, mixed sources, reset behavior.
- **Both-win / both-lose / asymmetric (6)** — mutual 3-check VICTORY both, tied Most Pieces both NO, mixed VCs both win on their own condition, both-no, asymmetric outcomes.
- **VC × custom piece capabilities (5)** — custom pawn value, unusual queen value, Most Pieces is value-independent, custom king value, partial caps throws (P2 gap documented).
- **`checkScores` color/side symmetry (4)** — white-captures-black-queen and reverse give same scoring, multiple captures accumulate, vcKing never resets to false.
- **`showVictories` output validation (7)** — all 16 VC combinations produce valid outcome strings, King Capture only produces TOTAL VICTORY or NO Victory (never plain VICTORY), other VCs never produce TOTAL VICTORY, ties give NO Victory, mine/theirs independent.
- **Score accumulation tracking (5)** — fresh state, no-op moves, `checkScoresPass` field isolation, mutation in place, empty captured string.
- **Turn-limit / game-end scenarios (4)** — asymmetric Three Check, realistic full-game Most Material, zero captures, one-sided captures.

**Notable:**

- The boundary tests at `vcChecks=2,3,4` are **mutation-hardening**: they guard against `>=` flipped to `===` or `>` to `>=`.
- The "partial caps throws" test documents a P2 gap — a silent crash risk if caps are incomplete.

### `src/game/piece-config.test.ts` (55 tests)

**Covers:** the default piece-capabilities table and the `getPieceCaps` accessor, plus the cross-module integration with fog visibility.

**Key test groups:**

- **`pieceCapabilitiesDefault` (14)** — viewRange (pawn=2, others=1), sightStrength=1, jammingValue=0, showThreatening=false, showThreatened=false, friction=true, individual piece values (K=2, Q=9, R=5, B=N=3, P=1), uppercase/lowercase symmetry, all 12 piece keys present.
- **`getPieceCaps` (5)** — returns correct caps for each piece, uses passed object (not hardcoded default), throws on invalid piece, throws on empty string, throws on "x".
- **Black piece values (6)** — explicit p=1, n=3, b=3, r=5, q=9, k=2.
- **Black piece per-field defaults (6)** — viewRange, sightStrength, jammingValue, showThreatening, showThreatened, friction across all 6 black pieces.
- **`PieceCapability` interface completeness (3)** — every piece has all 7 fields, numeric/boolean types, no extra fields.
- **`getPieceCaps` edge cases (7)** — two-char input, invalid uppercase letter, whitespace, digit, null, undefined, valid-piece-but-missing-from-custom-caps (P1 gap documented as silent `undefined` return).
- **Custom caps propagation (4)** — custom caps return, partial override leaves other fields, white override doesn't affect black, no mutation of default.
- **Budget calculation (7)** — single pawn cost 1, single queen cost 9, custom values, standard 16-piece army sum = 41, mixed colors, mixed custom values, empty list = 0.
- **Caps × fog visibility cross-module (6)** — facing rooks scenario; viewRange=0 hides opponent, jamming > sight hides, sight ≥ jamming visible (boundary), all-zero-viewRange hides all opponents.

**Notable:**

- The "valid piece but missing from custom caps" test documents the P1 gap: `getPieceCaps` returns `undefined` silently rather than throwing.
- The cross-module fog integration tests verify that piece capabilities actually influence what each player sees on the board.

---

## E2E Tests

### `tests/e2e/login-lobby.spec.ts` (26 tests)

**Covers:** lobby flow — login, presence updates, invite send/accept/decline/rescind/disconnect, validation edge cases, quick match queueing, spectator entry points.

**Key test groups:**

- **Single & two-player login (2)** — solo login to lobby, mutual presence visibility.
- **Invite send/accept/decline/rescind (4)** — full invite happy paths, declines clear state, rescinds close opponent's modal.
- **L-11 disconnect-mid-invite (1)** — closing inviter's page clears invitee's modal (regression: orphaned invite state).
- **Login validation (7)** — empty/whitespace submit disabled, name trim on success, maxLength=30 truncation, special characters accepted, duplicate-name rejection, trimmed-collision detected.
- **Lobby player list (5)** — "0 others" empty state, count updates on join, player disappears on logout, on disconnect, "No games in progress" empty state.
- **Invite flow edge cases (2)** — third-player invites a busy invitee (overrides previous), re-invite after rescind.
- **Quick Match (3)** — button visibility, two-player auto-match into /setup, cancel quick match (client-side state clear).
- **Spectator navigation (2)** — Spectatable filter navigates to /spectator, active-game-card click navigates with gameId query.

**Notable:**

- The third-player-invites test documents that Alice is NOT notified when Carol overrides her invite (known gap ADV-A5).
- Quick-match cancel is client-side only — server only clears queue on disconnect/tolobby.

### `tests/e2e/setup.spec.ts` (36 tests)

**Covers:** the Setup page — board orientation, piece placement mechanics, budget enforcement, the unified `GameSettingsModal` (Session 6), marks-based consensus, Quit Setup, edge cases.

**Key test groups:**

- **S-01: board orientation (1)** — white sees rank 1 at bottom, black sees rank 8 at bottom.
- **Piece placement (7)** — all 6 piece types placeable in own zone, multiple pawns, opponent-zone placement rejected, click-to-lift, budget cap enforcement, budget at exact limit, min army (just King) enables Start, missing king disables Start.
- **Budget tracking (1)** — placing piece decrements budget.
- **S-04: second king rejected (1)** — placing second King is rejected with hint.
- **S-05: piece-capabilities budget propagation (1)** — custom pawn value via Pieces tab reflected in budget after placement.
- **GameSettingsModal open/close (4)** — Game Settings button, × button, Escape key, overlay click, tab switching between Match and Pieces.
- **GameSettingsModal — Match tab (5)** — Turn limit slider, Point budget slider, Lightning preset (10/20), Marathon preset (40/80), Bob sees Alice's preset changes.
- **GameSettingsModal — Pieces tab (6)** — roster click-through (K, Q, R, B, N, P), sight-range slider, Full fog toggle, Long-range preset, boolean toggle aria-checked, Knight point-cost slider affects budget.
- **Marks-based consensus (4)** — Game Settings button pulses when marks pending, Ready Up flips to ok, Start Game warning dialog when settings unsettled, Review settings reopens modal.
- **Quit Setup (1)** — returns quitter to /lobby with Quick Match panel.
- **Both ready → /play (1)** — happy path: both place army + click Start → both arrive at /play.
- **Edge cases (3)** — Flip button toggles orientation, Pieces-tab settings propagate Alice→Bob mid-setup, "Use Standard" footer resets to defaults.

**Notable:**

- S-05 was previously a known failure after Session 6's modal merge; the updated test opens GameSettingsModal Pieces tab instead of the deprecated split modal.
- Color detection (white vs black) is done via spare-panel piece glyphs because server color assignment is random.

### `tests/e2e/game-play.spec.ts` (19 tests)

**Covers:** the Play page — fog isolation, pass move, maxTurns end, resign labels, return-to-lobby cleanup, victory-condition end-states (via store overrides), socket turn-gating.

**Key test groups:**

- **Fog isolation (2)** — each player sees their own pieces (own king present), Play page renders Friction panel + Scores panel + Pass + Resign.
- **Pass move (1)** — Pass turn transfers, button enablement toggles.
- **maxTurns → game-over (1)** — alternating passes until maxTurns reached → game-over modal with Your Scores.
- **Resign labels P-13/P-02 (2)** — resign shows "resigned" text on both sides, VC label visible alongside opponent's.
- **L-05: Back to Lobby cleanup (1)** — clean invite state after returning to lobby from end-game.
- **T-01: maxTurns sync (1)** — Alice changes Turn limit slider → Bob's `maxTurns` store reflects change.
- **Elder's FEN sync (1)** — after each pass, `alice.actualFEN === bob.actualFEN` (4 rounds verified). This is the load-bearing test that both players share authoritative truth.
- **T-03: both lose on turn limit (1)** — maxTurns reached with no VC met → both Defeat eyebrow with "Maximum turns reached" reason.
- **T-04: Three Check VC (1)** — Alice has `vcChecks=3` under Three Check VC → Alice VICTORY, Bob NO Victory.
- **T-02: both win simultaneously (1)** — both have `vcChecks=3` under Three Check → both VICTORY.
- **Most Material end-state (1)** — Alice `vcMaterial=10`, Bob 3 → Alice VICTORY shown.
- **Most Pieces end-state (1)** — Alice `vcPieces=5`, Bob 2 → modal reflects counts.
- **Game-over modal content (3)** — Your scores section, Back to Lobby button, Opponent scores section after `comparescores` round-trip.
- **Socket timing: turn-gated controls (2)** — Pass enabled only on active player, no-op on waiting player.

**Notable:**

- Tests use `__gameStore` window hook to override `victoryCondition`, `scores`, `maxTurns` directly — avoids driving full move sequences for every VC.
- The Elder's FEN sync test guards against silent server-replication divergence between clients.

### `tests/e2e/king-capture.spec.ts` (2 tests)

**Covers:** the B-11 regression — capturing the opposing king ends the game cleanly with both players reaching the game-over modal.

**Key tests:**

- **King capture → game-over (B-11) (1)** — white king walks e1→e8 via `__onPieceDrop` hook (not drag UI), capturing the black king on the final step. Black passes between moves. Asserts: both players see the game-over modal, modal contains "King captured." reason, Your scores grid present.
- **Game starts under King Capture VC (1)** — smoke: board renders, Pass + Resign buttons visible, Alice (white, pinned by TEST_COLOR=inviter) has first turn.

**Notable:**

- Uses `__onPieceDrop` window hook instead of drag UI because headless CDP fails on captures-onto-occupied-squares. The hook calls the same `handleDrop` so the post-drop flow is fully exercised — only the gesture is short-circuited.
- Friction-on-king is handled by passing and retrying.

### `tests/e2e/drag-approaches.spec.ts` (1 test)

**Covers:** diagnostic — alternative drag approaches to compare against CDP `Input.dispatchMouseEvent`.

**Key tests:**

- **DIAGNOSTIC: MouseSensor single-move drag (1)** — dispatches mousedown/mousemove/mouseup events directly on DOM elements (JS event system, no CDP); verifies single e1→e2 drag to empty square succeeds.

**Notable:**

- Documents drag-pipeline findings: MouseSensor works for empty destinations but fails on captures onto occupied squares in headless mode. KeyboardSensor doesn't work at all (Space accepted, arrows ignored). Headed-only capture tests live in `drag-headed.spec.ts`.

### `tests/e2e/drag-headed.spec.ts` (5 tests) — **HEADED ONLY**

**Covers:** real drag gestures via OS-level pointer events through a visible browser window. Verifies the drag UI itself, not just `handleDrop`. Required when headless dnd-kit mis-resolves drop targets on occupied squares.

**Key tests:**

- **Non-capture drag (1)** — white rook a1 → a4 to empty square.
- **Capture drag (1)** — white rook captures black pawn on a5 (the case that fails headless).
- **King march e1 → e8 (1)** — full drag-driven king-capture flow with friction-passes; both players see game-over modal with King captured reason.
- **Invalid drag (1)** — pawn a2 → a1 (backward, illegal); turn does NOT flip, rook stays. Load-bearing assertion is turn state because react-chessboard's snap-back animation makes piece position racy.
- **Out-of-turn drag (1)** — Alice passes to Bob; Alice then tries to drag — `handleDrop`'s `!isMyTurn` short-circuit fires.

**Notable:**

- Test file is tagged `@headed` and includes a 1.5s `beforeEach` pause to give in-memory server state time to clean up between tests in headed mode.
- Includes a `dragPieceCDP` fallback export in case standard pointer events misbehave even in headed mode.

### `tests/e2e/game-mechanics.spec.ts` (17 tests)

**Covers:** the full move pipeline end-to-end — drag → server validation → FEN update → fog recalculation → cross-player sync → VC accumulation. Both CDP and MouseSensor drag paths get coverage.

**Key test groups:**

- **Move execution and board sync (CDP) (3)** — white rook a1→a4 (both players see), black rook a8→a5 after white passes (both players see), three consecutive moves (alternating), FEN stays in sync.
- **Captures and material tracking (2)** — white rook captures black rook (material increments by 5), multiple captures accumulate.
- **Fog updates after moves (2)** — Alice and Bob have independent fog views (`visibleFEN != actualFEN` on opponent), Alice's `visibleFEN` updates after her own move.
- **Friction and move rejection (3)** — friction-blocked piece snap-back (turn does not advance), rectify lands rook before the king (does not jump), out-of-turn drag rejected (no movement, no turn flip).
- **King capture VC move-driven (1)** — three consecutive e1→e4 king pushes; FEN evolves, turn flips, no game-over yet.
- **Game-over modal Back to lobby (1)** — full king-capture via `__onPieceDrop`, both players click Back to Lobby, both arrive at /lobby.
- **Pass vs move: move number (3)** — `moveNumber` increments per full round, stays in sync between players, real black move bumps counter same as black pass.
- **MouseSensor overlapping coverage (2)** — same scenarios via `dispatchEvent` drag instead of CDP — rook a1→a4 sync, capture material increments.

**Notable:**

- Uses per-test unique usernames (`Alice${counter}`, `Bob${counter}`) to avoid stale-state collisions between tests.
- The `dragWithFrictionRetries` helper handles random friction blocking by retrying the move after pass-cycles.
- Rectify test asserts that the a1 rook never appears past e1 (would mean it jumped the king) — verifies anti-jump invariant rather than asserting a specific landing square.

### `tests/e2e/pgn-replay.spec.ts` (3 tests)

**Covers:** real-game endurance test — replays a 163-half-move TCEC Stockfish vs Lc0 superfinal game through the Clausewitzian engine while both players' boards stay in sync.

**Key tests:**

- **Headless replay via `__onPieceDrop` (1)** — 163 plies via the window hook. Friction blocks become passes, castling rejections become passes (engine doesn't support castling), promotion to queen is auto-detected. Asserts `fenMismatches === 0` and `completed > 10`.
- **Perfect replay (FEN injection) (1)** — when the engine rejects a move (friction, castling, transcription error), passes to advance turn and force-injects the chess.js-tracked "true" FEN into both clients' Zustand stores. UI always reflects the real PGN regardless of engine acceptance. Asserts both clients receive identical injections.
- **Headed replay via `page.mouse` (1)** — same PGN, but driven through real OS-level drag gestures. Gated on `testInfo.project.name === 'headed-drag'` — skipped silently in default headless runs.

**Notable:**

- Standard chess starting position (32 pieces) fits the default 41-pt budget (16 pieces per side = K(2)+Q(9)+2R(10)+2B(6)+2N(6)+8P(8) = 41).
- `maxTurns` is injected to 200 via `__gameStore.setMaxTurns` after /play mounts — the slider caps at 60.
- The PGN has a transcription error at move 30 (Rb7 with own pawn on b7); `parsePgn` falls back to move-by-move chess.js replay and skips the broken SAN, but every subsequent SAN that depended on the rook being on b7 is also dropped. The test runs against whatever `parsePgn` yields.
- Castling moves (`O-O`, `O-O-O`) are expected-skipped since the engine's pseudo-legal rules don't support castling.

---

## Coverage Notes

### What unit tests cover

- **`src/lib/clausewitzian-rules.ts`** — full public API surface plus chess.js private-API canary tests.
- **`src/game/fog.ts`** — every exported function, plus boundary conditions, threat-flag interactions, missing-king FEN recovery, and cross-module integration with piece-config.
- **`src/game/friction.ts`** — RNG and state machine, deterministic override, all 6 piece types, white/black caps asymmetry pinned, ADV-D2 instance isolation.
- **`src/game/rectify.ts`** — every relax helper, full routing matrix, snapback invariant property test, edge-of-board coordinate math, promotion edge cases.
- **`src/game/victory.ts`** — all 4 victory conditions, both-win/both-lose scenarios, custom piece capabilities, king-capture × VC interaction matrix, mutation-hardening boundary tests.
- **`src/game/piece-config.ts`** — defaults table, accessor, custom caps propagation, budget arithmetic, integration with fog visibility.

### What E2E tests cover

- **Lobby flow:** login, presence, invite send/accept/decline/rescind, disconnect-cleanup, validation, quick match, spectator nav.
- **Setup flow:** placement, budget, GameSettingsModal (Match + Pieces tabs), marks-based consensus, Quit Setup, both-ready → /play.
- **Game-play flow:** fog isolation, pass move, maxTurns end, resign, Back-to-Lobby, all 4 VC end-states, socket turn-gating.
- **Move pipeline:** drag (CDP + MouseSensor + headed `page.mouse`), board sync, captures, material tracking, fog updates, friction snap-back, rectify, out-of-turn rejection, move-number progression.
- **Endurance:** 163-ply PGN replay with FEN sync assertion.

### Known gaps (not covered by any test)

- **Castling** — engine doesn't support it; PGN replay treats castling moves as expected-skipped.
- **En passant in actual gameplay** — `isThreatening`/`isThreatened` EP branches are covered with synthetic move objects, but no E2E test drives an EP capture through the live engine.
- **Drag gesture testing in headless mode for capture-onto-occupied-square** — proven unreliable across pointer-event, dispatchEvent, and CDP paths. Headed-only tests cover this.
- **Server-side persistence** — in-memory `lobbyUsers` / `users` / `activeGames` is lost on server restart; persistence is out-of-scope and not tested.
- **Configupdate / adminupdate Socket.io events** — appear to be dashboard-only, not exercised by main game frontend tests.
- **Spectator gameplay views** — Lobby → Spectator navigation is covered; live spectator broadcasts (`gameupdate`, `gameover` to `spectator:gameId` rooms) are not E2E tested.
- **Quick-match cancel server-side** — no server cancel handler exists; only client-side state clearing is tested.
- **Friction caps asymmetry (ADV-D1)** — the silent bug where black pieces always read white's friction caps is _pinned_ (tests document current behavior) but not fixed.
- **Partial pieceCapabilities handling** — passing partial caps to `getPieceCaps` returns `undefined` silently rather than throwing (P1 gap documented).

### Tests requiring headed browser

- **`tests/e2e/drag-headed.spec.ts`** — all 5 tests require headed mode (real OS pointer events).
- **`tests/e2e/pgn-replay.spec.ts`** — the third test (`headed: replays 163 half-moves via real mouse drag`) is gated to the `headed-drag` project and skipped silently in headless runs.
- Run all headed tests with: `npm run test:e2e:headed`

### How to run

- **Unit tests:** `npm test`
- **E2E tests (headless):** `npm run build:e2e && npm run test:e2e` (Express serves `dist/`; MongoDB must be running — `docker ps --filter name=mongo7`)
- **E2E tests (headed):** `npm run test:e2e:headed`
- **Coverage report:** `npm run test:coverage`
