# Session 15H Plan — Match Summary + Replay

**Date:** 2026-05-26
**Sub-session:** 15H (C25, C26, C27, C8, C11, C28, C29)

---

## Context

15H ships the full post-game experience: a match summary modal (replacing GameOverModal) with embedded replay viewer, PGN/JSON export, rematch, and a last-game panel in the lobby. The replay viewer also powers a public shareable link (/replay/:gameId). All features include tests — no deferrals.

---

## Destination

Game ends → MatchSummaryModal opens over /play → player can step through replay with fog overlays, export PGN/JSON, rematch, or return to lobby. Lobby shows a collapsible "Last game" panel. /replay/:gameId works without auth.

---

## Definition of Done

- [ ] MatchSummaryModal replaces GameOverModal on /play — all existing E2E GameOverModal tests still pass
- [ ] C25: game ID displayed in modal
- [ ] C27: replay viewer works — prev/next/start/end, fog toggle (truth/white/black), move log highlights, captured pieces, friction flagged
- [ ] C8: PGN and JSON download buttons work from modal
- [ ] C28: Rematch button emits invite; toast shown if opponent gone
- [ ] C11: Last Game panel in Lobby visible after returning from game; replay viewer embedded
- [ ] C29: /replay/:gameId route works without auth; board steps through positions
- [ ] All new code has unit + E2E tests
- [ ] `npm test` green, `npm run test:e2e` green, `npm run lint` clean
- [ ] Single commit `feat: session 15H`

---

## Steps

### Step 1 — Verify + fix moveHistory completeness

**What:** Confirm that `gameStore.moveHistory` captures BOTH own and opponent moves (SAN). Check `useGameEvents.handlers.js` — does the opponent `move` event handler call `appendMove(san)` after applying the move? If not, add it.

**Why it matters:** ReplayViewer depends on moveHistory having the full game. If only own moves are stored, FEN reconstruction breaks.

**File:** `src/hooks/useGameEvents.handlers.js` — find `makeOnMove`, check if `appendMove` is called. Also check `Play.jsx` for own-move append.

**Agent:** none (verify + one-liner fix if needed)

---

### Step 2 — Create lastGameStore + snapshot capture

**New file:** `src/store/lastGameStore.js`

Fields to snapshot before gameStore clears:
```js
{
  gameId, playerName, opponentName, playerColor,
  moves,           // copy of gameStore.moveHistory (full SAN sequence)
  initialFEN,      // mergeFENs(setupFEN, theirStartFEN, playerColor) from fenUtils.js
  finalFEN,        // gameStore.actualFEN at game end
  pieceCapabilities, // gameStore.pieceCapabilities
  scores,          // gameStore.scores
  opponentScores,  // gameStore.opponentScores
  victoryConditions,
  gameEndReason,
  resignedByMe,
}
```

Persist to `sessionStorage` under `'lastGame'` for C11 (survives /lobby navigation).

**Modify:** `GameOverModal.jsx` `handleBackToLobby` — call `snapshotToLastGame()` BEFORE clearing gameStore and navigating.

**Unit tests:** Vitest — snapshot captures all fields; sessionStorage round-trip.

**Agent:** peer-review (snapshot logic + sessionStorage serialization)

---

### Step 3 — Add GET /api/game/:id REST endpoint

**File:** `app.js`

New route (before catch-all):
```js
app.get('/api/game/:id', async (req, res) => { ... })
```

Queries MongoDB `games` collection (where `gameover` event persists the full record). Returns sanitized subset:
```json
{
  "gameId", "players", "moves", "initialFEN", "finalFEN",
  "pgn", "settings", "gameEndReason", "startedAt", "endedAt"
}
```

**Security:** validate `req.params.id` is alphanumeric/hyphen (no injection). Return 404 for missing game, 400 for invalid ID. Do NOT return internal server fields (`vcMetrics`, `clientAsserted`).

**Note:** Server already calls `buildPGN()` and stores it in the record — return this directly, no client serializer needed for C29.

**Integration test:** `src/test/server-integration.test.ts` — GET /api/game/:id returns 404 for unknown ID, returns correct shape for known game.

**Agent:** peer-review (new public endpoint, security-sensitive)

---

### Step 4 — Build ReplayViewer component

**New file:** `src/components/ReplayViewer.jsx`

**Props:** `{ moves, initialFEN, pieceCapabilities, playerColor, showFogToggle = true }`

**Internals:**
- On mount: replay all moves through `ClausewitzianRules` to build `fenSequence[]` (array of FEN per position, length = moves.length + 1)
- Per position, precompute fog: `whiteFEN[i] = getVisibleFEN(fenSequence[i], 'white', pieceCapabilities)`, same for black. Use `useMemo` — expensive but one-time.
- State: `moveIdx` (0 = initial, n = after move n)
- Controls: Start (◀◀) / Prev (◀) / Next (▶) / End (▶▶) buttons
- Fog toggle: 3-way — `'truth'` / `'white'` / `'black'` — shows appropriate FEN
- Board: read-only `<Chessboard>` (reuse Spectator.jsx `BoardPanel` pattern: `allowDragging: false`)
- Move log: scrollable list, current move highlighted with `.rv-move--active` class
- Captured pieces: derive from moves (look for `.captured` field in move records, or parse from SAN)
- Friction events: if `move.friction` field present, show badge in move log

**CSS:** add `.rv-*` classes to `src/styles/kit.css`

**Unit tests (Vitest):**
- FEN sequence from 3-move game reconstructs correctly
- Fog toggle switches board FEN correctly
- Captured pieces tally is correct after N moves
- Controls wrap correctly at start/end

**Agent:** hierarchy (2 agents — lead owns architecture + fog logic; worker owns move log + captured pieces UI)

---

### Step 5 — PGN/JSON export utility

**New file:** `src/lib/pgn.ts`

Two functions:
- `toPgn(moves: MoveRecord[], meta: GameMeta): string` — builds standard PGN with Clausewitzian headers (FogMode, FrictionMode, VCs, TimeControl). Friction annotations as move comments `{ fNn }`.
- `toJson(moves: MoveRecord[], meta: GameMeta): string` — JSON.stringify of the full record.

**Note:** The server's `buildPGN()` is stored in the DB. For the MatchSummaryModal (client-side export), build the client serializer anyway so PGN export works without a server round-trip. The REST endpoint's stored PGN is used by C29 (ReplayPage).

**Unit tests:** PGN output is valid parseable PGN; headers include gameId; friction comments present when friction field set.

**Agent:** peer-review (format-critical)

---

### Step 6 — Build MatchSummaryModal (C25, C26, C27, C28)

**New file:** `src/pages/MatchSummaryModal.jsx` (replaces `GameOverModal.jsx`)

**Sections:**
1. **Header** — win/loss icon + label, reason string (same REASON_LABELS mapping as old modal), game ID badge (C25: `connectionStore.gameId`)
2. **Scores** — Your scores / Opponent scores grid (same as GameOverModal), VC progress bars
3. **Replay** — `<ReplayViewer>` (C27) wired with lastGameStore data; collapsible to save vertical space
4. **Export** — "Download PGN" / "Download JSON" buttons (C8) — use `toPgn()`/`toJson()` + `URL.createObjectURL(blob)`
5. **Actions** — Rematch (C28) + Back to Lobby

**CSS:** Keep `.mo-backdrop`, `.mo-card`, `.mo-card__title`, `.mo-card__actions` for E2E compat. New sections get `.ms-*` classes.

**Rematch (C28):** `socket.emit('sendinvite', opponentName)`. Listen for `invitereceived` on opponent or `loginfailure` equivalent to detect gone opponent. If no response in 4s → show `<Toast message="Opponent already left" />`.

**Agent:** hierarchy (lead + 2 workers: scores section, replay embed + export)

---

### Step 7 — Wire Play.jsx + preserve E2E compatibility

**File:** `src/pages/Play.jsx`

Replace:
```jsx
{gameOver && <GameOverModal />}
```
with:
```jsx
{gameOver && <MatchSummaryModal />}
```

Remove `GameOverModal` import. MatchSummaryModal reads from stores directly (same pattern).

Ensure all existing E2E selectors still work: `.mo-card`, `.mo-backdrop`, "Back to lobby" button, "You resigned." / "Opponent resigned." labels, "Your Scores" text.

**Agent:** none (one-liner swap + verify selectors)

---

### Step 8 — Add /replay/:gameId route + ReplayPage (C29)

**Files:**
- `src/App.jsx` — add `<Route path="/replay/:gameId" element={<ReplayPage />} />` (unprotected, no RequireAuth)
- `src/pages/ReplayPage.jsx` — fetches from `GET /api/game/:id`, renders `<ReplayViewer>`

ReplayPage behavior:
- Fetch game on mount via `useEffect` + `fetch('/api/game/' + gameId)`
- Loading state while fetching
- 404 state if game not found
- ReplayViewer rendered with full truth (fog toggle default = 'truth', all three options available)
- No auth required — standalone public page

**Agent:** peer-review (public route, fetch error handling)

---

### Step 9 — Add Last Game Panel to Lobby (C11)

**File:** `src/pages/Lobby.jsx`

- On mount: read `lastGameStore` — if populated, show collapsible "Last game" panel above the player list
- Panel: game summary line (opponent, result, turns) + `<ReplayViewer>` embedded
- "Clear" button to dismiss
- Session-local only — gone on logout (clear lastGameStore on logout in connectionStore flow)

**Agent:** solo

---

### Step 10 — E2E tests

**New/updated test files:**

`tests/e2e/match-summary.spec.ts` (new):
- Match summary modal appears after game ends
- Game ID visible in modal (C25)
- Scores and VC breakdown displayed
- Back to lobby navigates to /lobby
- Replay viewer renders — next button advances position (C27)
- Fog toggle switches between truth/white/black views
- PGN download triggers file (C8)
- JSON download triggers file (C8)
- Rematch toast shown when opponent gone (C28)
- Existing resign labels still correct ("You resigned." / "Opponent resigned.")

`tests/e2e/login-lobby.spec.ts` (update):
- Last game panel visible after returning from completed game (C11)
- Replay steps work in last game panel

`tests/e2e/error-states.spec.ts` (update):
- /replay/:unknownId shows 404 state (C29)

`tests/e2e/pgn-replay.spec.ts` (new test):
- /replay/:gameId (public) shows board at move 0

**Agent:** tester (2 agents — match-summary spec + replay/lobby specs)

---

### Step 11 — Full test suite + lint + commit

- `npm test` — all passing
- `npm run test:e2e` — 0 failures
- `npm run lint` — clean
- Commit `feat: session 15H`

**Agent:** none (mechanical)

---

## Critical Path

1 → 2 → 3‖4 → 5 → 6 → 7 → 8‖9 → 10 → 11

(3 and 4 can run in parallel after 2; 8 and 9 can run in parallel after 7)

---

## Key Files

| File | Change |
|---|---|
| `src/store/lastGameStore.js` | NEW — snapshot store |
| `src/components/ReplayViewer.jsx` | NEW — replay board + fog + controls |
| `src/lib/pgn.ts` | NEW — PGN/JSON serializer |
| `src/pages/MatchSummaryModal.jsx` | NEW — replaces GameOverModal |
| `src/pages/ReplayPage.jsx` | NEW — public /replay/:id page |
| `src/pages/GameOverModal.jsx` | MODIFY — add snapshot before clear |
| `src/pages/Play.jsx` | MODIFY — swap GameOverModal → MatchSummaryModal |
| `src/pages/Lobby.jsx` | MODIFY — add last game panel |
| `src/App.jsx` | MODIFY — add /replay route |
| `src/styles/kit.css` | MODIFY — rv-* and ms-* classes |
| `app.js` | MODIFY — add GET /api/game/:id |
| `src/game/fog.ts` | READ-ONLY — reuse getVisibleFEN |
| `src/utils/fenUtils.js` | READ-ONLY — reuse mergeFENs for initialFEN |
| `src/lib/clausewitzian-rules.ts` | READ-ONLY — reuse for FEN stepping |
| `tests/e2e/match-summary.spec.ts` | NEW |

---

## Risks / Unknowns

- **moveHistory completeness:** If opponent moves aren't appended to `gameStore.moveHistory`, Step 1 must add this before Step 2 snapshots. Step 1 is explicitly a verify-and-fix.
- **PGN from server vs client:** Server stores `pgn` field in DB already (from `buildPGN()`). For C29 the REST endpoint returns it directly. For MatchSummaryModal export, the client serializer (Step 5) avoids a round-trip and handles in-memory state.
- **ReplayViewer performance:** Pre-computing fog for all moves (2 × N FEN computations) runs on modal open. Use `useMemo` + lazy init to avoid blocking the UI thread. If N > 100, consider progressive computation.
- **[falsification] ReplayViewer is the single point of failure:** C27, C11, and C29 all depend on it. If fog computation is wrong, three features are broken simultaneously. Peer-review on Step 4 is critical — do not skip.
- **[falsification] `gameStore.pieceCapabilities` may not be stored:** The exploration found `settings.pieceCapabilities` in the DB record but didn't confirm it's in gameStore. Step 1 should also verify `gameStore` has pieceCapabilities, or fall back to the DB record via REST.
- **Falsification: 2 findings (see above)**
