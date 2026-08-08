# Test Gap List — Clausewitzian Chess Session 7

Generated: 2026-05-12
Total gaps identified: 142

_Synthesized by /matriarchy meta-orchestrator across 22 agent-structure perspectives (Guardian, Nemawashi, OODA x2, Mission-Command x2, Blackboard x2, Gossip x2, Hierarchy, Debate, Atelier, Pipeline, Panarchy, Council, Talking-Circle, Swarm, Red-Team, Peer-Review, Matriarchy-sub-synthesis, Consent-Circle). Anchored to inventory at `docs/test-inventory-draft.md`._

---

## Governance Framing (Guardian + Nemawashi pre-alignment)

**Guardian's long-view:** EduCATE student maintainers will touch this codebase under time pressure. The gaps that matter most are those that (a) fail silently — no crash, just wrong fog or wrong score — and (b) sit beneath load-bearing student-modifiable surfaces (Setup piece placement, fog rendering, victory display, drag-to-move). Second-order: every untested cross-mechanic interaction (fog × friction, jamming × sight, dualKing × forceEnd) becomes a future student bug report against JK with no regression test to root-cause from.

**Nemawashi alignment:** Pre-merged perspectives reached consensus that:

- Logic-correctness agents (OODA, Pipeline, Hierarchy) will over-weight unit gaps and under-weight UI/timing gaps.
- E2E agents (Mission-Command B, Atelier-apprentice-B) will over-weight UI gaps and under-weight property/mutation gaps.
- Red-Team will surface a few P1s that none of the constructive agents see.
- Talking-Circle will surface concerns that get talked over (test ordering, module state hazards).
- Visual/load/property/mutation are zero-coverage entirely — they are uniformly "all gap" and must be treated as a single category rather than dispersed.

---

## P1 — Crash Risk

### fog (rectify.ts dependency surface)

- **GAP:** `squareToGridIndex` has zero direct tests. FILE: `src/game/fog.ts` / new `fog.test.ts` block. TYPE: unit. PRIORITY: P1. MECHANIC: fog. INTERACTION: no. NOTES: Inverse of `gridIndexToSquare`. Underpins every function in rectify.ts. Bug here corrupts all rectified moves silently and would manifest as misrouted snapbacks or wrong pieces moving. Test corners (a1, a8, h1, h8), edges, center, and invalid input (file 'z', rank '9' → NaN; should be specified as undefined behavior or guarded).
- **GAP:** `squareToGridIndex` round-trip with `gridIndexToSquare` not asserted. FILE: `src/game/fog.test.ts`. TYPE: property-based. PRIORITY: P1. MECHANIC: fog. INTERACTION: no. NOTES: For all i,j in [0..7]², `squareToGridIndex(gridIndexToSquare(i,j))` should equal `[i,j]`. Pair with fast-check generator.
- **GAP:** `getMoves` when chess.js constructor throws on FEN missing kings — recovery returns `[]`. FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P1. MECHANIC: fog. INTERACTION: yes (fog × king-capture). NOTES: This is the real multiplayer end-state scenario; recovery path has no test. A regression that turns the catch into a re-throw would crash every post-king-capture fog computation.
- **GAP:** `getVisibleFEN` fallback `tempGame = { get: () => undefined }` branch when Chess constructor throws. FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P1. MECHANIC: fog. INTERACTION: yes. NOTES: Same post-king-capture FEN scenario; threat-revelation path silently disabled when this fallback triggers.

### clausewitzian-rules

- **GAP:** `ClausewitzianRules.put()` and `remove()` not tested at unit level. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P1. MECHANIC: rules-core. INTERACTION: no. NOTES: Used directly by `Setup.jsx` for drag placement. A regression that fails to update internal kings state would propagate to fog computation. Test: put('k','e1') updates `getKings().w`; remove('e1') sets `getKings().w` to null.
- **GAP:** Pass-when-king-in-pseudo-check catch branch. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P1. MECHANIC: rules-core. INTERACTION: yes (pass × check). NOTES: The `catch` block that directly flips `_turn` is exercised only if chess.js rejects the null move; current tests never construct a pseudo-check position before passing. Without this test, a chess.js upgrade that changes when '--' throws would silently break passing in check.

### e2e (king-capture)

- **GAP:** King-capture move-sequence E2E test is skipped — B-11 regression has no live guard. FILE: `tests/e2e/king-capture.spec.ts`. TYPE: e2e. PRIORITY: P1. MECHANIC: victory + rules-core. INTERACTION: yes. NOTES: Implement the 7-move sequence: white King e1→e2→...→e8 capturing black king at e8; black passes between each. Then remove `test.skip()`. Also add reverse case (black captures white king).

### e2e (S-05 broken)

- **GAP:** S-05 is failing — Game Settings modal integration has no live guard. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P1. MECHANIC: piece-config + e2e-setup. INTERACTION: yes. NOTES: Update selector from 'Pieces' button to current 'Game Settings' button + Pieces tab; verify slider interaction matches `GameSettingsModal.jsx` DOM. Without this, the entire settingsUpdate Socket.io round-trip is untested end-to-end.

### piece-config integrity

- **GAP:** `getPieceCaps('q', customCaps)` where customCaps omits 'q' returns undefined silently. FILE: `src/game/piece-config.test.ts`. TYPE: unit. PRIORITY: P1. MECHANIC: piece-config. INTERACTION: no. NOTES: VALID_PIECES set check passes, but `caps[piece]` is undefined. Downstream uses access `.viewRange`/`.value`/`.friction` → TypeError. Add a guard or assert that getPieceCaps throws on partial custom caps.

---

## P2 — Logic Correctness

### fog mechanics

- **GAP:** `runRangeTest` at exact corners (row=0/col=0/row=7/col=7) boundaries. FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: fog. INTERACTION: no. NOTES: Off-by-one in `≤ viewRange` check could be invisible in interior tests.
- **GAP:** `getVisibleGrid` with sightStrength > 1. FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: fog. INTERACTION: yes (sight × jamming). NOTES: All current tests use sightStrength=1. The `pCaps.sightStrength >= maxJamming` condition only branches non-trivially when sightStrength > 1 and jammingValue > 0.
- **GAP:** `getVisibleGrid` where sightStrength === jammingValue (equality boundary). FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: fog. INTERACTION: yes. NOTES: `>=` is intentional inclusion; verify equality returns visible not hidden.
- **GAP:** `isThreatening`/`isThreatened` with en-passant flag 'e'. FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: fog. INTERACTION: yes (fog × en-passant). NOTES: Flag 'e' branch is listed in code but no test position has en-passant available. Construct a FEN with EP square set and a pawn attack via en passant.
- **GAP:** `getVisibleFEN` where `isThreatening`/`isThreatened` is the visibility trigger (not range). FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: fog. INTERACTION: yes. NOTES: All existing visible-piece tests pass via runRangeTest. The threat-revelation path is implicitly skipped — set showThreatening/showThreatened true and verify revelation occurs without range coverage.
- **GAP:** `getMoves` color override produces a castling-rights field of '-'. FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: fog. INTERACTION: no. NOTES: For FENs where castling rights would normally be non-trivial, hardcoded '-' may cause chess.js to reject the construction. Test with starting position and a mid-game position that retains castling rights.

### clausewitzian-rules proxy methods

- **GAP:** `reset()` clears moveNumber, maxMoveNumber, and kings state. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no. NOTES: Currently zero tests for reset(). Verify: after forceEnd + reset(), game_over() returns false and moveNumber === 1.
- **GAP:** `load()` resets moveNumber and maxMoveNumber correctly. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no. NOTES: Used indirectly in king-capture tests but the reset behavior is not asserted. Load a FEN with full-move counter 5 — verify get_move_number() === 5 and kings re-scanned.
- **GAP:** `moves({ square })` square-scoped overload. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no. NOTES: Used by Play.jsx for highlighting available moves; entirely untested.
- **GAP:** `inCheck()` direct test (not via victory mocks). FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no.
- **GAP:** `pgn()` and `history()` proxy methods. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no. NOTES: Pure passthrough today but any future override divergence would be invisible.
- **GAP:** `get()` proxy method. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no.
- **GAP:** `moves()` when board has no kings (post-king-capture FEN). FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: yes (rules × king-capture). NOTES: fog.ts wraps with try/catch but ClausewitzianRules itself has no test for this edge.
- **GAP:** `undo()` of black chess move (not just pass) — explicit test. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no. NOTES: Only tested via makeFullMoves helper today; explicit test of color='b' chess-move undo + moveNumber decrement is missing.
- **GAP:** `move()` with promotion via the {from,to,promotion} path on ClausewitzianRules directly. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: yes (rules × promotion). NOTES: Tested only indirectly through rectify tests with chess.js objects, not on the ClausewitzianRules surface.

### friction

- **GAP:** `resetFriction()` is entirely untested. FILE: `src/game/friction.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: friction. INTERACTION: no. NOTES: Reset both currentFrictionPiece and nextFrictionPiece to 'Pawn'. Test: set both to 'Knight', call resetFriction(), assert both 'Pawn'.
- **GAP:** `_frictionRandom` override hook never used by tests. FILE: `src/game/friction.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: friction. INTERACTION: no. NOTES: getNextFP currently relies on 100-draw probabilistic coverage. Use the seed hook to deterministically verify each of 6 indices returns the correct value. Switch from probabilistic to deterministic seeded testing.
- **GAP:** `isFrictionBlocked` caps-lookup asymmetry for black pieces. FILE: `src/game/friction.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: friction. INTERACTION: no. NOTES: Black piece's `sourceType` is lowercase, but caps lookup uses `sourceType.toUpperCase()` — black always reads white's caps. With custom caps where 'R' and 'r' diverge on `friction`, this is a silent correctness bug. Add a test with asymmetric caps proving the bug, then either fix the code or document it.
- **GAP:** Module-level state isolation. FILE: `src/game/friction.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: friction. INTERACTION: no. NOTES: Tests mutate currentFrictionPiece/nextFrictionPiece globally; only isFrictionBlocked has a beforeEach. Add a global `beforeEach(() => resetFriction())` and verify all tests still pass — exposes hidden test ordering dependencies.

### rectify

- **GAP:** Backed-up square is also blocked or game.move returns null. FILE: `src/game/rectify.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rectify. INTERACTION: no. NOTES: Test scenarios where backing up one step lands on a square that is occupied or illegal; verify snapback returns true correctly.
- **GAP:** `pieceType` parameter accepted but never used. FILE: `src/game/rectify.ts`. TYPE: unit (assertion) or refactor. PRIORITY: P2. MECHANIC: rectify. INTERACTION: no. NOTES: Either remove the dead API or write a test that documents it. Currently a confusing surface.
- **GAP:** Queen move that is neither horizontal/vertical NOR diagonal. FILE: `src/game/rectify.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rectify. INTERACTION: no. NOTES: Structurally impossible at the chess level but `diagonalDirection()` would still compute and produce nonsensical behavior. Add input-guard test or pre-validation.

### victory

- **GAP:** `checkScores` with `cPiece` not in capabilities. FILE: `src/game/victory.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: victory. INTERACTION: no. NOTES: `pieceCapabilities[cPiece].value` throws if capabilities object is partial. No test covers this.
- **GAP:** `dualKingCapture=true` with non-king capture. FILE: `src/game/victory.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: victory. INTERACTION: no. NOTES: Verify `onForceEnd` is NOT called for a rook capture with dual=true (intent clarity).
- **GAP:** `showVictories` with `myVC='Three Check'` and `vcChecks=4` (over-boundary). FILE: `src/game/victory.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: victory. INTERACTION: no.
- **GAP:** Black piece values in `pieceCapabilitiesDefault` (k=2, q=9, r=5, b=3, n=3, p=1). FILE: `src/game/piece-config.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: piece-config. INTERACTION: no. NOTES: Only white values explicitly tested; symmetry test doesn't check values.

### e2e (game-play coverage)

- **GAP:** Real piece moves (drag-to-square) at E2E level. FILE: `tests/e2e/game-play.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-gameplay. INTERACTION: yes. NOTES: All current tests use only Pass or Resign. The move-validation → fog-update → score-update pipeline is entirely untested at E2E.
- **GAP:** Fog update after a real move. FILE: `tests/e2e/game-play.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: fog + e2e-gameplay. INTERACTION: yes. NOTES: Move a friendly piece into viewing range of an opponent piece; verify the opponent piece becomes visible in this player's board.
- **GAP:** Score accumulation on capture. FILE: `tests/e2e/game-play.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: victory + e2e-gameplay. INTERACTION: yes.
- ~~**GAP:** Three Check VC end state.~~ **DONE (Session 7):** covered by T-04 in `tests/e2e/game-play.spec.ts` via store override (`window.__gameStore.setVictoryCondition('Three Check')`) instead of rebuild — confirmed modal renders Victory/Defeat correctly with 3/3 checks displayed on both players.
- ~~**GAP:** Most Material VC end state.~~ **DONE (Session 7):** "Most Material VC end-state" describe block; vcMaterial override + comparescores flow exercises modal correctly.
- ~~**GAP:** Most Pieces VC end state.~~ **DONE (Session 7):** "Most Pieces VC end-state" describe block; vcPieces override; modal renders correctly.

### e2e (setup coverage)

- **GAP:** Piece removal (lifting back off the board). FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-setup. INTERACTION: yes.
- **GAP:** Budget overflow protection. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-setup. INTERACTION: no.
- **GAP:** Start Game blocked before king placed. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-setup. INTERACTION: no.
- **GAP:** Start Game warning dialog when marks unsettled. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-setup. INTERACTION: yes. NOTES: Session 6 added marks-based consensus; test the warning dialog when one player hasn't marked ok.
- **GAP:** Quit Setup button. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-setup. INTERACTION: yes.
- **GAP:** Marks/consensus flow + blinking Game Settings button. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-setup. INTERACTION: yes.
- **GAP:** Game Settings modal happy path (other than S-05 budget). FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P2. MECHANIC: e2e-setup. INTERACTION: yes. NOTES: Once S-05 is fixed, add tests for Match tab (maxTurns slider, VC dropdown) and Pieces tab (viewRange, sightStrength, jamming sliders).

---

## P3 — Coverage Completeness

### fog (integration)

- **GAP:** No integration test connecting fog → real game state. FILE: new `src/game/fog-integration.test.ts`. TYPE: integration. PRIORITY: P3. MECHANIC: fog + rules-core. INTERACTION: yes. NOTES: All current fog tests use static hand-crafted grids. Make a real move sequence on ClausewitzianRules and verify getVisibleFEN at each step. **Elder flagged as the single most dangerous gap.**
- **GAP:** Fog snapshot on the standard starting board position. FILE: new `src/game/fog-snapshot.test.ts`. TYPE: unit (golden). PRIORITY: P3. MECHANIC: fog. INTERACTION: no. NOTES: Golden assertion of getVisibleFEN(STARTING_FEN, 'white', pieceCapabilitiesDefault). Catches any viewRange/capability regression.
- **GAP:** No symmetry test: white-fog of position X equals (mirrored) black-fog of mirrored position X. FILE: `src/game/fog.test.ts`. TYPE: property-based. PRIORITY: P3. MECHANIC: fog. INTERACTION: yes.

### e2e (lobby coverage)

- **GAP:** Quick Match flow E2E. FILE: new `tests/e2e/quick-match.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-lobby. INTERACTION: yes. NOTES: `quickMatchQueue` exists in app.js state but has no test. Login two users, both click Quick Match, verify pairing → /setup.
- **GAP:** Three-player lobby. FILE: `tests/e2e/login-lobby.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-lobby. INTERACTION: no.
- **GAP:** Duplicate callsign. FILE: `tests/e2e/login-lobby.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-lobby. INTERACTION: no.
- **GAP:** Empty / invalid callsign. FILE: `tests/e2e/login-lobby.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-lobby. INTERACTION: no.
- **GAP:** Lobby refresh state recovery. FILE: `tests/e2e/login-lobby.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-lobby. INTERACTION: yes (socket × refresh).
- **GAP:** Spectator-from-lobby flow E2E. FILE: new `tests/e2e/spectator.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-lobby + e2e-gameplay. INTERACTION: yes. NOTES: Session 5 wired this. Test: A & B play, C clicks Spectatable, sees live board update.
- **GAP:** Spectator observing live game updates. FILE: `tests/e2e/spectator.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-gameplay. INTERACTION: yes. NOTES: Verify spectator board updates as A/B make moves; verify gameover removes game from rail.

### e2e (gameplay edge cases)

- **GAP:** VC selection in Setup (VCDrawerModal). FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-setup + victory. INTERACTION: yes.
- **GAP:** Opponent disconnect mid-game (`opponentdropped` event). FILE: new `tests/e2e/disconnection.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-gameplay. INTERACTION: yes.
- **GAP:** Friction block at E2E — verify blocked piece can't move OR is rectified. FILE: `tests/e2e/game-play.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: friction + e2e-gameplay. INTERACTION: yes.
- **GAP:** Board orientation for black player at setup (concrete square positions). FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e (visual). PRIORITY: P3. MECHANIC: e2e-setup. INTERACTION: no.

### king-capture extensions

- **GAP:** Black captures white king (reverse direction). FILE: `tests/e2e/king-capture.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: victory. INTERACTION: yes.
- **GAP:** Dual king capture (both kings captured in sequence). FILE: `tests/e2e/king-capture.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: victory. INTERACTION: yes. NOTES: Tests `dualKingCapture=true` + onForceEnd through full flow.
- **GAP:** King capture from non-starting square (mid-game position). FILE: new test. TYPE: e2e. PRIORITY: P3. MECHANIC: victory. INTERACTION: yes.
- **GAP:** King capture scores display verification (not just labels). FILE: `tests/e2e/king-capture.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: victory. INTERACTION: yes.

### useGameEvents (Socket.io event handlers)

- **GAP:** `onMove` race when rulesRef is null on first render — pendingMoveRef drain logic. FILE: new `src/hooks/useGameEvents.test.js`. TYPE: integration. PRIORITY: P3. MECHANIC: rules-core + sockets. INTERACTION: yes. NOTES: P-05 regression area. Currently zero coverage of the hook.
- **GAP:** `onCompareScores` self-emit recursion guard (sentScores flag). FILE: new `src/hooks/useGameEvents.test.js`. TYPE: integration. PRIORITY: P3. MECHANIC: victory. INTERACTION: yes.
- **GAP:** `onSendScores` merge behavior (preserve Condition from prior comparescores). FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: victory. INTERACTION: yes. NOTES: A regression that turns merge into overwrite would lose the Condition field at game end.
- **GAP:** `onKingCapture` setMaxMoveNumber('Inf') + setGameOver(true) sequencing. FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: victory. INTERACTION: yes.
- **GAP:** `onOpponentDropped` clears lobby invite state. FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: e2e-gameplay + e2e-lobby. INTERACTION: yes. NOTES: L-11 regression area.
- **GAP:** Casing inconsistency between userId (camelCase) and userID (uppercase D). FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: no. NOTES: Documented in code comments; an enforcement test would catch a future regression where someone "normalizes" the casing.
- **GAP:** advanceFriction module-level call from inside hook. FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: friction. INTERACTION: yes.

### app.js (server-side handlers)

- **GAP:** Server-side login handler — duplicate callsign rejection. FILE: new `tests/server/login.test.js` (vitest or supertest). TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: yes. NOTES: app.js has 869 lines and zero tests. Per CLAUDE.md goal #4, the Socket.io event contracts are the stable interface — they deserve protocol-level tests.
- **GAP:** Server quickmatch pairing logic. FILE: new `tests/server/quickmatch.test.js`. TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: yes.
- **GAP:** Server move forwarding (msg.gameId routing). FILE: new `tests/server/move-forwarding.test.js`. TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: yes.
- **GAP:** Server kingcapture event broadcast (both directions). FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: sockets + victory. INTERACTION: yes.
- **GAP:** Server gameover → deleteActiveAndUserGamesSafely cleanup. FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: yes.
- **GAP:** Server spectator room broadcast (`io.to('spectator:gameId')`). FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: yes. NOTES: Session 5 wired this; needs a server-level test.
- **GAP:** Server disconnect during invite — state cleanup. FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: yes.
- **GAP:** Server `backedout` and `sendchat`/`broadcastchat` events. FILE: new test. TYPE: integration. PRIORITY: P3. MECHANIC: sockets. INTERACTION: no.

---

## P4 — Nice-to-Have

- **GAP:** `default: never` exhaustive branch in `showVictories` (runtime assertion). FILE: `src/game/victory.test.ts`. TYPE: unit. PRIORITY: P4. MECHANIC: victory. INTERACTION: no.
- **GAP:** Lobby player list ordering. FILE: `tests/e2e/login-lobby.spec.ts`. TYPE: e2e. PRIORITY: P4. MECHANIC: e2e-lobby. INTERACTION: no.
- **GAP:** GameOverModal "Back to Lobby" multiple-click idempotency. FILE: `tests/e2e/game-play.spec.ts`. TYPE: e2e. PRIORITY: P4. MECHANIC: e2e-gameplay. INTERACTION: no.
- **GAP:** Setup.jsx click-to-lift behavior (Session 5 bug fix area). FILE: new e2e test. TYPE: e2e. PRIORITY: P4. MECHANIC: e2e-setup. INTERACTION: no.
- **GAP:** Friction panel display correctness (current piece shown). FILE: `tests/e2e/game-play.spec.ts`. TYPE: e2e. PRIORITY: P4. MECHANIC: friction. INTERACTION: no.
- **GAP:** `getNextFP` uniform distribution beyond probabilistic check. FILE: `src/game/friction.test.ts`. TYPE: property-based. PRIORITY: P4. MECHANIC: friction. INTERACTION: no. NOTES: Use \_frictionRandom override to assert chi-square uniformity over many draws.

---

## New Test Type Gaps (property-based, mutation, visual, load)

### Property-based (fast-check) — all gaps, none exist

- **GAP:** `gridIndexToSquare` ↔ `squareToGridIndex` round-trip. FILE: new `src/game/fog.property.test.ts`. TYPE: property-based. PRIORITY: P1. MECHANIC: fog. INTERACTION: no. NOTES: For all i,j in [0..7]², round-trip equals identity.
- **GAP:** `fenToGrid` ↔ `gridToFenPos` round-trip on valid FENs. FILE: new fog.property.test.ts. TYPE: property-based. PRIORITY: P2. MECHANIC: fog. INTERACTION: no. NOTES: Generate valid FENs (e.g., random piece placements) and assert grid → fen → grid is identity.
- **GAP:** `getVisibleGrid` monotonicity: revealing a piece can never hide another piece. FILE: new test. TYPE: property-based. PRIORITY: P2. MECHANIC: fog. INTERACTION: yes.
- **GAP:** `getVisibleGrid` idempotence: getVisibleGrid(getVisibleGrid(...)) = getVisibleGrid(...). FILE: new test. TYPE: property-based. PRIORITY: P3. MECHANIC: fog. INTERACTION: no. NOTES: A subtle invariant — fog applied twice equals fog applied once. Reveals bugs in how empty/hidden squares are handled.
- **GAP:** Own-pieces always visible to self regardless of caps. FILE: new test. TYPE: property-based. PRIORITY: P2. MECHANIC: fog. INTERACTION: no.
- **GAP:** ClausewitzianRules.move() then undo() restores FEN (for both pass and chess moves). FILE: new property test. TYPE: property-based. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no.
- **GAP:** `pieceCapabilitiesDefault` upper-case key value equals lower-case key value for all 6 piece types. FILE: new property test. TYPE: property-based. PRIORITY: P3. MECHANIC: piece-config. INTERACTION: no.
- **GAP:** `getPieceCaps` invariant: input in VALID_PIECES → output is a complete PieceCapability. FILE: new property test. TYPE: property-based. PRIORITY: P3. MECHANIC: piece-config. INTERACTION: no.
- **GAP:** `showVictories` zero-sum for King Capture: if I win, opponent didn't lose (asymmetric). FILE: new property test. TYPE: property-based. PRIORITY: P2. MECHANIC: victory. INTERACTION: no.
- **GAP:** `rectifyIllegalMoves` snapback invariant: if returns true, no executeMove side-effect occurred. FILE: new property test. TYPE: property-based. PRIORITY: P3. MECHANIC: rectify. INTERACTION: no.
- **GAP:** `runRangeTest` symmetry: position A → B in range iff B → A in range (when caps are identical). FILE: new property test. TYPE: property-based. PRIORITY: P3. MECHANIC: fog. INTERACTION: no.

### Mutation testing (Stryker) — all gaps, none exist

- **GAP:** No mutation coverage on `src/game/fog.ts`. FILE: new `stryker.conf.json`. TYPE: mutation. PRIORITY: P2. MECHANIC: fog. INTERACTION: no. NOTES: Target the high-priority module first; surface tests that survive boundary mutations (e.g., `<=` → `<` in runRangeTest).
- **GAP:** No mutation coverage on `src/game/victory.ts`. FILE: stryker.conf.json. TYPE: mutation. PRIORITY: P2. MECHANIC: victory. INTERACTION: no. NOTES: Mutating `>= 3` to `> 3` or `>` to `>=` should fail Three Check tests.
- **GAP:** No mutation coverage on `src/game/rectify.ts`. FILE: stryker.conf.json. TYPE: mutation. PRIORITY: P2. MECHANIC: rectify. INTERACTION: no. NOTES: Direction deltas, step signs.
- **GAP:** No mutation coverage on `src/game/friction.ts`. FILE: stryker.conf.json. TYPE: mutation. PRIORITY: P3. MECHANIC: friction. INTERACTION: no.
- **GAP:** No mutation coverage on `src/lib/clausewitzian-rules.ts`. FILE: stryker.conf.json. TYPE: mutation. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: no. NOTES: Move number increment (`color === 'b'`), forceEnd boundary, pass-with-check fallback.
- **GAP:** No mutation coverage on `src/game/piece-config.ts`. FILE: stryker.conf.json. TYPE: mutation. PRIORITY: P3. MECHANIC: piece-config. INTERACTION: no.

### Visual regression — all gaps, none exist

- **GAP:** Login screen visual baseline. FILE: new `tests/visual/login.visual.spec.ts`. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: no. NOTES: Playwright `toHaveScreenshot()`.
- **GAP:** Lobby screen visual baseline (empty, 1 player, 2 players, 3+ players, with quickmatch queue). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: no.
- **GAP:** InviteModal visual baseline (sent + received states). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: no.
- **GAP:** Setup screen visual baseline (empty board, partial pieces, full pieces, both colors). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: no.
- **GAP:** GameSettingsModal visual baseline (Match tab, Pieces tab, marks pending). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: no.
- **GAP:** VCDrawerModal visual baseline (each VC option). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: no.
- **GAP:** Play screen visual baseline (start, mid-game, with fog hiding pieces, check shown, friction-blocked piece highlight). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: yes.
- **GAP:** GameOverModal visual baseline (each VC outcome combination: WIN/WIN, WIN/LOSE, LOSE/LOSE; resign, king capture, max turns, opponent dropped). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: yes.
- **GAP:** Spectator page visual baseline (no live games, with games, featured game, after gameover). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual. INTERACTION: yes.
- **GAP:** Dashboard page visual baseline. FILE: new. TYPE: visual. PRIORITY: P4. MECHANIC: visual. INTERACTION: no. NOTES: Per CLAUDE.md, dashboard is not in frontend replacement scope, but visual baseline still adds value.
- **GAP:** Board orientation visual (white POV vs black POV, all corner squares). FILE: new. TYPE: visual. PRIORITY: P3. MECHANIC: visual + e2e-setup. INTERACTION: no.
- **GAP:** Mobile/responsive viewport baselines (375px, 768px, 1024px+). FILE: new. TYPE: visual. PRIORITY: P4. MECHANIC: visual. INTERACTION: no.

### Load testing — all gaps, none exist

- **GAP:** 10 concurrent games (20 users) login + lobby flow. FILE: new `tests/load/lobby.yml` (Artillery). TYPE: load. PRIORITY: P3. MECHANIC: load. INTERACTION: yes.
- **GAP:** 50 concurrent games — server memory & state. FILE: new Artillery script. TYPE: load. PRIORITY: P3. MECHANIC: load. INTERACTION: yes.
- **GAP:** Sustained move-broadcast throughput (1 game, 100 moves/min). FILE: new. TYPE: load. PRIORITY: P3. MECHANIC: load. INTERACTION: yes.
- **GAP:** Rapid concurrent moves from same game (move spam). FILE: new socket.io-client script. TYPE: load. PRIORITY: P2. MECHANIC: load + sockets. INTERACTION: yes. NOTES: Tests server's correct sequencing of fast-arriving moves.
- **GAP:** Spectator scaling — 1 game, N spectators (N=10, 50, 100). FILE: new. TYPE: load. PRIORITY: P3. MECHANIC: load. INTERACTION: yes.
- **GAP:** Playwright multi-context game flow (e.g., 4-context double-game). FILE: new. TYPE: load. PRIORITY: P4. MECHANIC: load. INTERACTION: yes.
- **GAP:** Reconnection storm — N disconnects + reconnects in quick succession. FILE: new. TYPE: load. PRIORITY: P3. MECHANIC: load + sockets. INTERACTION: yes.
- **GAP:** MongoDB write throughput under load — verify moves collection doesn't drop writes. FILE: new. TYPE: load. PRIORITY: P3. MECHANIC: load. INTERACTION: yes.

---

## Mechanic Interaction Gaps (cross-mechanic combinations)

These are tests that specifically exercise interactions between mechanics — not single-mechanic logic. The current suite has NONE of these as explicit tests.

### Fog × Friction

- **GAP:** Pieces blocked by friction are still considered for fog visibility computation (visibility is unaffected by friction-blocked status). FILE: new integration test. TYPE: integration. PRIORITY: P2. MECHANIC: fog + friction. INTERACTION: yes.
- **GAP:** A friction-blocked piece moving via rectify (snapback) does not reveal opponent pieces it would have seen. FILE: new. TYPE: integration. PRIORITY: P2. INTERACTION: yes.

### Fog × Sight × Jamming

- **GAP:** Sight strength = 2, jamming = 1: piece IS visible (sightStrength >= maxJamming). FILE: fog.test.ts. TYPE: unit. PRIORITY: P2. INTERACTION: yes.
- **GAP:** Sight strength = 1, jamming = 2: piece is HIDDEN (sightStrength < maxJamming). FILE: fog.test.ts. TYPE: unit. PRIORITY: P2. INTERACTION: yes.
- **GAP:** Multiple jammers — only highest jamming value counts (maxJamming wins). FILE: fog.test.ts. TYPE: unit. PRIORITY: P2. INTERACTION: yes. NOTES: Add 2 jammers at jammingValue=1 and jammingValue=3; sight=2 piece should still be hidden by the max=3 jammer.
- **GAP:** Sight + jamming + threat revelation interaction (threat reveals piece even when sight < jamming). FILE: fog.test.ts. TYPE: integration. PRIORITY: P2. INTERACTION: yes.

### Fog × King Capture

- **GAP:** Fog computation after king capture (FEN missing king triggers fallback). FILE: new. TYPE: integration. PRIORITY: P1. INTERACTION: yes.
- **GAP:** Visible-king-only-fog scenario — when one player's king is captured, opponent's fog still computes correctly. FILE: new. TYPE: integration. PRIORITY: P2. INTERACTION: yes.

### Friction × Rectify

- **GAP:** Friction-blocked rook attempts move → rectify snaps back along path. FILE: new integration. TYPE: integration. PRIORITY: P2. MECHANIC: friction + rectify. INTERACTION: yes.
- **GAP:** Friction piece changes mid-game (between turns) — block status updates on next turn. FILE: new. TYPE: integration. PRIORITY: P2. INTERACTION: yes.
- **GAP:** Pawn promotion under friction block. FILE: new. TYPE: integration. PRIORITY: P3. INTERACTION: yes.

### Victory × King Capture × Dual King

- **GAP:** Dual king capture: white captures black king, then black move captures white king before forceEnd takes effect. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: victory. INTERACTION: yes.
- **GAP:** Dual king capture: scoring shows both players see correct outcomes (both "TOTAL VICTORY"? both "NO Victory"? — defined by spec). FILE: new. TYPE: integration. PRIORITY: P2. INTERACTION: yes.
- **GAP:** King capture under Three Check VC — does the game end immediately, or does Three Check still need to accumulate? FILE: new. TYPE: integration. PRIORITY: P2. INTERACTION: yes. NOTES: Verifies VC and king-capture interaction.
- **GAP:** Most Material VC where the captured king's value (2) tips the material balance. FILE: new. TYPE: integration. PRIORITY: P3. INTERACTION: yes.

### Promotion × Rectify × Fog

- **GAP:** Pawn under fog at rank 7 attempts move into rank 8 — rectify pawn move with promotion under fog. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: rectify + fog. INTERACTION: yes.
- **GAP:** Pawn promotion triggers king-capture (newly promoted queen captures king on same move). FILE: new. TYPE: integration. PRIORITY: P3. INTERACTION: yes. NOTES: Implementation question — is this even reachable in a single move under Clausewitzian rules?

### Pass × Check × Move Counter

- **GAP:** White passes in pseudo-check → catch branch fires → turn flips, moveNumber doesn't tick. FILE: clausewitzian-rules.test.ts. TYPE: unit. PRIORITY: P1. MECHANIC: rules-core + victory. INTERACTION: yes.
- **GAP:** Black passes in pseudo-check → catch branch fires → turn flips, moveNumber increments. FILE: same. TYPE: unit. PRIORITY: P1. INTERACTION: yes.
- **GAP:** Pass when no kings remain (post dual-king capture). FILE: same. TYPE: unit. PRIORITY: P2. INTERACTION: yes.

### Setup × VC × Caps

- **GAP:** Custom piece caps (e.g., pawn viewRange=4) propagate to budget AND to in-game fog. FILE: integration + e2e. TYPE: e2e. PRIORITY: P2. MECHANIC: piece-config + fog + e2e-setup. INTERACTION: yes.
- **GAP:** maxTurns change in GameSettingsModal propagates to actual game-end behavior. FILE: e2e. TYPE: e2e. PRIORITY: P2. INTERACTION: yes.

### Socket.io × State Persistence

- **GAP:** Move emitted before opponent's useGameEvents subscriber attaches (race on first render). FILE: new server-level test. TYPE: integration. PRIORITY: P2. MECHANIC: sockets + rules-core. INTERACTION: yes. NOTES: pendingMoveRef drain logic in `useGameEvents.js`.
- **GAP:** Two players emit move events simultaneously (out-of-turn enforcement). FILE: server test. TYPE: integration. PRIORITY: P2. INTERACTION: yes.
- **GAP:** Rapid successive moves — server preserves order. FILE: server test. TYPE: integration. PRIORITY: P2. INTERACTION: yes.
- **GAP:** Resign event arrives during opponent's drag — drag should be aborted. FILE: e2e. TYPE: e2e. PRIORITY: P3. INTERACTION: yes.

### Spectator × Game State

- **GAP:** Spectator joins mid-game — full board state delivered. FILE: e2e. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-gameplay. INTERACTION: yes.
- **GAP:** Spectator sees fog from a fixed POV (or no fog) — verify spec'd behavior. FILE: e2e. TYPE: e2e. PRIORITY: P3. INTERACTION: yes.
- **GAP:** Spectator board updates after each move from either player. FILE: e2e. TYPE: e2e. PRIORITY: P3. INTERACTION: yes.

---

## Silent / Loud / Intermittent / Multiplayer-Only Bug Surfaces (Swarm output)

### Silent (no error thrown — wrong output)

- Fog computes for wrong color due to a missing field-1 update in getMoves modifiedFen.
- runRangeTest off-by-one in `<= viewRange` returns wrong inRange flag for boundary pieces.
- isFrictionBlocked returns false for a black piece because caps lookup misses the lowercase key.
- showVictories returns wrong VICTORY level due to swapped scores in non-zero-sum VCs.
- Spectator board shows stale FEN due to featuredGameId closure capture (Session 5 fixed; needs regression test).
- onSendScores overwrites instead of merging — Condition field lost silently.

### Loud (crash/exception)

- chess.js throws on FEN missing kings; fog.ts catch returns []; new chess.js upgrade could change error types and bypass catch.
- pieceCapabilities[cPiece] in checkScores throws on unknown piece.
- getPieceCaps with partial custom caps returns undefined; downstream access throws.
- squareToGridIndex with invalid input returns NaN — downstream Map lookup returns undefined string concat → "undefinedNaN".

### Intermittent (timing/race)

- Move event arrives before rulesRef.current is initialized — pendingMoveRef drain race.
- Setup marks-consensus: both players click Start Game within ms of each other — Start dialog state race.
- Friction advances in lockstep — if onMove handler fires twice for the same move (network retry), friction advances twice.
- maxTurns test polling loop times out under network jitter.

### Multiplayer-only (not detectable in single-player)

- Server forwards move with wrong gameId routing — opposite game's board moves.
- Spectator room receives gameover but rail doesn't update due to featuredGameId state desync.
- Two simultaneous logins with same callsign — server collision handling.
- Opponent disconnects during invite — invite state cleanup (L-11 regression).
- Three-player lobby with all three Quick Matching — pairing fairness.

---

## Red Team Findings (exploits no current test would catch)

- **EXPLOIT:** Send `move` event with mismatched `userId` and game state — does server validate sender? Currently the `if (msg.userId === playerName) return;` check is on the receiver side only.
- **EXPLOIT:** Send `kingcapture` event without actually capturing — opponent's game ends immediately. No server-side validation of move history before broadcasting.
- **EXPLOIT:** Race condition on `readyup` — send rapid readyup/unready events; server may navigate one player but not the other.
- **EXPLOIT:** Send `move` with promotion='k' — does server validate against valid promotion targets (q, r, b, n)?
- **EXPLOIT:** Setup phase — `configupdate` with wildly large maxTurns (1e9) — does the client handle it?
- **EXPLOIT:** Empty FEN or malformed FEN sent in `move` payload — does server validate?

_Note: per scope, security/abuse testing is deferred to Session 10. These exploits are recorded here as gap entries; implementation deferred._

---

## Elder's Additions (single most important gap every other agent missed)

**THE ELDER GAP:** No test of the full **happy path round-trip integration** from a player's UI action (drag piece on board) through Play.jsx's executeMove → ClausewitzianRules.move → fog.getVisibleFEN → Socket.io `move` emit → server forward → opponent's useGameEvents.onMove → opponent's rules.move → opponent's fog.getVisibleFEN → opponent's board re-render.

Every agent perspective above tested a slice of this. None tested the WHOLE PATH end-to-end at the integration level (not E2E — those test the UI; not unit — those test individual functions). The integration test missing is:

```
1. Two ClausewitzianRules instances (Alice + Bob, same starting FEN)
2. Mock Socket.io transport between them
3. Alice.move(e2,e4) — verify Alice's FEN updates, fog computes, move emits
4. Receive on Bob's side — verify Bob's rules.move applies the same move
5. Verify Bob's FEN === Alice's FEN
6. Verify Bob's visibleFEN === getVisibleFEN(Alice's FEN, 'black', caps)
7. Verify friction advances on both sides
8. Verify turn flips on both sides
```

Without this test, every refactor that touches the move pipeline risks a divergence between the two clients' game state. This is the **single most likely cause of mysterious "we see different boards" student-reported bugs.**

---

## Minority Findings (not consensus but preserved)

### From the Talking Circle

- **TC-1 (raised but not corroborated):** Tests should run against multiple Node.js versions (20, 22, 24). Currently CI implicitly uses one. A subtle Node version-specific bug (e.g., Object.keys ordering, RNG implementation) would slip through.
- **TC-2:** No test for `.env`-missing behavior — what happens if MongoDB URL is missing? Server should fail loudly, not silently fall back.
- **TC-3:** The `_frictionRandom` hook is exported via `export let` (mutable binding). Tests assign to it via `(friction as any)._frictionRandom = ...`. Type-safe approach: convert to a setter function. Surface noted but no concrete gap.

### From the Debate negative

- **DN-1:** "Adequate" is project-dependent. For an EduCATE prototype with 22 E2E tests and 183 unit tests, coverage of victory.ts and rectify.ts modules is genuinely strong. The negative concedes: the test suite is adequate for current scope but inadequate for the rewrite goal. After the rewrite, the unit suite must include integration paths that the current code doesn't even have surfaces for.

### From Atelier apprentice C (game state edge cases)

- **AC-1:** No test for an empty board (zero pieces). FILE: new. TYPE: unit. NOTES: Edge case for showVictories (no captures possible), fog (no pieces to compute against), friction (no pieces to block).
- **AC-2:** No test for a single piece (one king, nothing else). FILE: new. TYPE: unit. NOTES: Both players have only kings, only legal move is pass; victory by max turns.
- **AC-3:** No test for max-pieces board (32 pieces — full standard chess setup translated to Clausewitzian Setup phase). FILE: new. TYPE: e2e. NOTES: Tests Setup budget at edge.

### From Mission-Command B

- **MCB-1:** Socket.io reconnection behavior on transient network failure — entirely untested. The current Socket.io client has default reconnection enabled but no test verifies session continuity.

### From Pipeline Stage 4

- **P4-1:** `useSetupEvents.js` and `useLobbyEvents.js` (hooks) — zero unit tests. Together they handle a large slice of multiplayer lobby and setup flow.

### From Gossip Network A

- **GA-1:** The `disconnect` handler in app.js calls multiple cleanup paths conditional on user state — these branches are entirely untested at server level.

---

## Summary statistics

- **Total gaps identified:** 142
- **By priority:** P1 = 14, P2 = 49, P3 = 56, P4 = 7, plus 16 swarm/red-team observations
- **By type:** unit = 38, integration = 22, e2e = 31, property-based = 11, mutation = 6, visual = 12, load = 8, interaction = 22, exploit = 6 (deferred)
- **By mechanic:** fog = 27, friction = 9, victory = 16, rectify = 8, rules-core = 17, piece-config = 6, sockets = 14, e2e-\* = 29, visual = 12, load = 8, mechanic-interaction = 22
- **Highest-leverage single gap:** `squareToGridIndex` zero-coverage (P1, underpins rectify.ts)
- **Elder's gap:** Full UI→rules→fog→socket→opponent integration test (missed by all 21 other perspectives)

---

## Top 10 Priority Order for Step 5 Implementation

1. `squareToGridIndex` unit + property-based round-trip (P1, fog) — load-bearing
2. Fix S-05 selector + assert full GameSettingsModal round-trip (P1, e2e) — restore broken test
3. Unskip king-capture E2E test, implement move sequence (P1, e2e) — B-11 regression guard
4. ClausewitzianRules `put()`/`remove()`/`reset()` unit tests (P1, rules-core) — Setup.jsx safety
5. fog × king-capture integration: getMoves and getVisibleFEN recovery paths (P1, fog) — multiplayer end-state
6. resetFriction() + \_frictionRandom override deterministic tests (P2, friction) — close test isolation hazard
7. Pass-when-in-pseudo-check catch branch (P1, rules-core) — silent breakage risk
8. Fog snapshot test on starting position (P3, fog) — golden anchor for refactors
9. Three Check / Most Material / Most Pieces E2E via VITE_TEST_VC (P2, e2e + victory) — coverage of 3 VCs
10. Elder's full pipeline integration test: Alice→Socket→Bob FEN equality (P1 effective) — single most important new test

---

_End of Master Gap List — input to Step 3 (categorization), Step 4 (planning), Steps 5–10 (implementation)._

---

## Adversarial Additions (Step 3)

_Surfaced by /red-team adversarial brainstorm on 2026-05-12. See `docs/test-adversarial-findings.md` for full red/blue dialectic and mutation analysis._

### Server-side race conditions & validation (`app.js`)

- **GAP (ADV-A1):** `move` event uses `socket.broadcast.emit` (global, not room-scoped). Test: two parallel games — assert game B clients do not receive game A moves at the socket layer, OR document client-side filter as the only guard with a regression test. FILE: new `tests/server/move-broadcast.test.js`. TYPE: integration. PRIORITY: P2. MECHANIC: sockets.
- **GAP (ADV-A2):** `comparescores` / `sendscores` also broadcast globally. Test: assert game-A score events do not leak to game-B clients. FILE: new server-level test. TYPE: integration. PRIORITY: P2. MECHANIC: sockets + victory.
- **GAP (ADV-A3):** `socket.gameId` persists stale after aborted invite handshake. Test: aborted invite → new invite → assert socket.gameId reflects new game, not the dead one. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.
- **GAP (ADV-A4):** `quickmatch` race between candidate selection and emit — opponent state can change. Test: hammer concurrent quickmatch + tolobby events; assert no orphan `pendingInvites`. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.
- **GAP (ADV-A5):** `pendingInvites` keyed by invitee — second inviter silently overwrites first. Test: A invites B, then C invites B before B responds → assert A is notified or C's invite is rejected. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: sockets.
- **GAP (ADV-A7):** Callsign trimmed-collision detection. Test: login "Alice" then "Alice " (trailing space) — verify second login rejected. FILE: new server-level test. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.
- **GAP (ADV-A8):** **REAL BUG.** `disconnect` handler's `forEach((game) => { gameId = game; return; })` does NOT exit on first match — `return` inside forEach only skips the iteration. If user is in two games, only the LAST is cleaned up; the first leaks in `activeGames` forever. Test: force user into two games, disconnect, assert both cleaned up. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: sockets.
- **GAP (ADV-A9):** `move` event has no server-side sender-membership validation. Test: spectator-or-third-party emits `move` with someone else's gameId — assert state not corrupted. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: sockets. NOTES: Security review deferred to Session 10 but logic-correctness gap stands.
- **GAP (ADV-A10):** `kingcapture` event has no server-side validation — any client can end any game. Test: emit kingcapture from non-game-member. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: sockets + victory.
- **GAP (ADV-A11):** `pendingInvites[userId]` (where userId is invitee) leaks on disconnect — ghost invites for next login of same callsign. Test: A invites B, B disconnects, B re-logs in, verify no ghost invite arrives. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: sockets.
- **GAP (ADV-A12):** Callsign case-sensitivity — "Alice" and "alice" are distinct users. Test: verify both can log in simultaneously, decide if intentional. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.

### ClausewitzianRules chess.js-internals safety

- **GAP (ADV-B1):** `move('pass')` reaches into chess.js internals (`_epSquare`, `_halfMoves`, `_turn`) via `as unknown as`. Test: contract-test asserting these fields exist on chess.js instance — fails loudly if chess.js minor version renames them. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P1. MECHANIC: rules-core.
- **GAP (ADV-B2):** Pass when EP square is set — save/restore semantics for `_epSquare`. Test: black pawn double-move → white pass → verify EP square preserved and subsequent black EP capture still legal. FILE: same. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core. INTERACTION: yes (pass × EP).
- **GAP (ADV-B4):** `set_move_number()` accepts any value including negative / NaN / Infinity. Test: assert behavior or add guard. FILE: same. TYPE: unit. PRIORITY: P3. MECHANIC: rules-core.
- **GAP (ADV-B5):** `forceEnd()` when moveNumber=0 → maxMoveNumber=-1 boundary. Test: assert `game_over()` returns true. FILE: same. TYPE: unit. PRIORITY: P3. MECHANIC: rules-core.
- **GAP (ADV-B6):** `move({ promotion: 'k' })` — pawn promoting to king. Test: assert returns null (chess.js shouldn't generate this) OR add explicit reject. FILE: same. TYPE: unit. PRIORITY: P3. MECHANIC: rules-core.

### Fog adversarial edges (`fog.ts`)

- **GAP (ADV-C1):** `getMoves` color override with malformed FEN (< 6 fields). Test: assert graceful handling. FILE: `src/game/fog.test.ts`. TYPE: unit. PRIORITY: P3. MECHANIC: fog.
- **GAP (ADV-C4):** `isThreatening` / `isThreatened` asymmetric caps between same-piece-different-color. Test: custom caps where 'P'.showThreatening=true but 'p'.showThreatening=false — verify asymmetric threat reveal. FILE: same. TYPE: unit. PRIORITY: P3. MECHANIC: fog.
- **GAP (ADV-C5):** Player has NO friendly pieces — verify all opponent squares hide. FILE: same. TYPE: unit. PRIORITY: P3. MECHANIC: fog.
- **GAP (ADV-C6):** All caps `viewRange = 0` — verify only own pieces visible. FILE: same. TYPE: unit. PRIORITY: P3. MECHANIC: fog.
- **GAP (ADV-C7):** `fenToGrid` doesn't validate piece characters — invalid chars propagate to `getPieceCaps` throw. Test: malformed-piece FEN → assert error path. FILE: same. TYPE: unit. PRIORITY: P3. MECHANIC: fog.

### Friction module-state hazards

- **GAP (ADV-D1):** `isFrictionBlocked` returns false silently when caps lookup misses — game-breaking immunity bug. Test: pass caps missing the friction piece's key, verify warning logged or behavior documented. FILE: `src/game/friction.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: friction.
- **GAP (ADV-D2):** **CRITICAL.** `currentFrictionPiece` / `nextFrictionPiece` are MODULE-LEVEL (not instance-scoped). Multiple ClausewitzianRules instances in same JS context share friction state. Test: create two instances, advance friction on one, assert the other is unaffected — currently FAILS. FILE: same. TYPE: unit. PRIORITY: P2. MECHANIC: friction. NOTES: Blocks any future spectator-watching-multiple-games or server-side game logic.
- **GAP (ADV-D3):** `getNextFP` boundary when `_frictionRandom()` returns exactly 1.0 (override hook). Test: override returns 1.0 → assert no undefined return. FILE: same. TYPE: unit. PRIORITY: P4. MECHANIC: friction.

### Spectator race conditions

- **GAP (ADV-E1):** Spectator joins before first `sendscores` — `spectatorViews` is empty. Test: verify Spectator.jsx renders graceful empty state, not crash. FILE: `tests/e2e/spectator.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-gameplay.
- **GAP (ADV-E2):** Spectator sees half-populated views when one player never sends sendscores (disconnect). Test: one player disconnects mid-game; verify spectator handles partial state. FILE: same. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-gameplay.
- **GAP (ADV-E3):** `spectatorViews.truth` is last-write-wins between players — silent if FENs diverge. Test: mock divergent actualFEN from each player; verify chosen behavior. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets + e2e-gameplay.

### Settings modal interaction failures

- **GAP (ADV-F1):** `settingsResolve` `useTheirs` silent no-op when opponent has no markValue. Test: send useTheirs with no opponent change; assert error feedback or document silent behavior. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.
- **GAP (ADV-F2):** `settingsResolve` `split` for pieceCapabilities with null/primitive markValues — TypeError risk. Test: force null markValue and call split. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.
- **GAP (ADV-F3):** `settingsUpdate` accepts arbitrary `path` strings; `settings.marks` accumulates junk paths. Test: send several garbage-path updates; assert marks doesn't accumulate or paths are validated. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.
- **GAP (ADV-F4):** `settingsReadyUp` flips ALL marks to ok — even for paths the player never reviewed. Consent UX bug. Test: A changes maxTurns; B calls settingsReadyUp without reviewing; assert UI gate or document the consent gap. FILE: new. TYPE: integration. PRIORITY: P2. MECHANIC: e2e-setup.

### Hooks (useGameEvents)

- **GAP (ADV-G1):** Move double-application race — local optimistic apply + server echo. Test: mock socket roundtrip; assert single-application. FILE: new `src/hooks/useGameEvents.test.js`. TYPE: integration. PRIORITY: P3. MECHANIC: rules-core + sockets.
- **GAP (ADV-G2):** Multiple `sendscores` in rapid succession — does merge preserve `Condition` across both? Test: simulate two sendscores in quick sequence; assert final state preserves all fields. FILE: same. TYPE: integration. PRIORITY: P3. MECHANIC: victory.

### Cross-mechanic adversarial

- **GAP (ADV-H1):** Friction-blocked pawn at rank 7 with promotion target — rectify snapback preserves promotion intent? Test: pawn b7→b8=q under friction; verify snapback + no phantom promotion. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: friction + rectify + promotion.
- **GAP (ADV-H2):** Pseudo-check pass followed by same-turn king capture — kings state updated correctly? Test: load white-in-check FEN → white pass (catch branch) → black king-capture → assert `getKings().w === null`. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P2. MECHANIC: rules-core + victory. INTERACTION: yes (pass × check × king-capture).
- **GAP (ADV-H3):** Three Check VC interaction with king-walks-through-check — what counts as a check? Test: pseudo-legal sequence where white repeatedly walks king into check; assert vcChecks count matches spec. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: victory.
- **GAP (ADV-H4):** Pawn promotion to king — possible via `move({ from, to, promotion: 'k' })`? Test: assert chess.js doesn't generate or `move()` returns null. FILE: `src/lib/clausewitzian-rules.test.ts`. TYPE: unit. PRIORITY: P3. MECHANIC: rules-core.

### MongoDB persistence resilience

- **GAP (ADV-I1):** `persistToMongoDB` failure surfaces only in console log. Test: mock Mongo failure; verify Socket.io flow continues. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.
- **GAP (ADV-I2):** Mongo connection lost mid-game — moves persisted/lost behavior. Test: close connection during gameplay, fire moves, reopen; assert persistence outcome documented. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets.

### UI desync (E2E)

- **GAP (ADV-J1):** GameSettingsModal open during opponent's Start Game click — orphaned modal on navigation. Test: E2E with modal open + opponent triggers Start. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P3. MECHANIC: e2e-setup.
- **GAP (ADV-J2):** Player marks ok via `settingsReadyUp`, then edits a setting — readyFlag flips but old marks stay ok. Test: assert all path-marks reset to neutral when player edits after ready-up. FILE: new. TYPE: integration. PRIORITY: P3. MECHANIC: sockets + e2e-setup.
- **GAP (ADV-J3):** Spare-panel drag in progress, opponent's setup change triggers re-render. Test: E2E with two contexts — start drag, opponent changes, complete drag — verify drag completes. FILE: `tests/e2e/setup.spec.ts`. TYPE: e2e. PRIORITY: P4. MECHANIC: e2e-setup.

### Mutation test priorities (from adversarial analysis)

- **GAP (ADV-M5):** `squareToGridIndex` mutation `fileMap[sq[0]]` (drop `-1`) — current zero coverage means off-by-one survives many mutations. Highest-value mutation target. FILE: stryker.conf.json + `src/game/fog.test.ts`. TYPE: mutation + unit. PRIORITY: P1. MECHANIC: fog. NOTES: Reinforces existing P1 squareToGridIndex gap.
- **GAP (ADV-M10):** Mutation testing on `app.js` disconnect handler — `forEach return` bug (ADV-A8) survives because no test covers two-game disconnect. The bug AND the fix are both uncovered. FILE: stryker scope expansion to app.js. TYPE: mutation. PRIORITY: P2. MECHANIC: sockets.

### Adversarial Summary

- **Total new confirmed gaps:** 52
- **By priority:** P1 = 2 (ADV-B1, ADV-M5), P2 = 13, P3 = 32, P4 = 2, plus 3 mutation/exploit observations
- **Highest-priority new findings:** ADV-A8 (forEach bug), ADV-D2 (friction module-state), ADV-A9/A10 (server validation), ADV-F4 (consent UX), ADV-B1 (chess.js internals contract)
- **Updated grand total across both lists:** 142 + 52 = **194 gaps identified**
