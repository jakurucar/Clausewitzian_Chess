# Session 5 — Dashboard / Spectator Mode
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Items in scope:** N-01  
**Depends on:** Session 4 (lobby enhancements — live games list and "join random" button must exist)  
**JK required:** Yes — design approval before any code

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents | JK? |
|--------|------|----------------|-------------|----------|-----|
| 1 | Design spectator view | `/atelier` | JK as creative director; agents draft the 3-board layout (P1 view, P2 view, true board) and lobby-to-spectator flow for sign-off before any code is written. | 3 | ✓ |
| 2 | Add spectator route | `none` | Add `/spectate/:gameId` route to `src/App.jsx`; create `src/pages/Spectate.jsx` shell. | 1 | |
| 3 | Implement server spectator events | `none` | Add spectator join/leave socket events to `app.js`; broadcast game state (all three FENs: P1 visible, P2 visible, actual) to spectator sockets on move. | 1 | |
| 4 | Implement 3-board spectator view | `/hierarchy` | Lead designs the 3-board layout component; subagents implement each board (P1 view, P2 view, true board) and the game info panel (player names, turn count, score). | 4 | |
| 5 | Wire lobby → spectator flow | `none` | Clicking a live game in Lobby.jsx navigates to `/spectate/:gameId`; wire up the "join random game" button stub from Session 4. | 1 | |
| 6 | Handle spectator edge cases | `none` | Handle: game ends while spectating (show result), game not found (404 state), spectator joins mid-game (receives current state snapshot). | 1 | |
| 7 | Run full test suite | `none` | Run `npm test` and `npm run test:e2e`; confirm all pass. | 1 | |
| 8 | Commit spectator feature | `none` | Stage and commit all Session 5 changes. | 1 | |

**Total agents:** 13 + 1 orchy = 14  
**Critical path:** `1 → 2 → 3 → 4 → 5 → 6 → 7 → 8` (strict sequence — each step feeds the next)

---

## Design Context (for Step 1)

### What the spectator sees
Three boards, displayed simultaneously:
1. **P1's view** — the FEN as Player 1 sees it (fog applied for P1's color)
2. **P2's view** — the FEN as Player 2 sees it (fog applied for P2's color)
3. **True board** — the actual FEN with no fog, all pieces visible

Plus a game info panel showing:
- Both player names
- Current turn number / max turns
- Each player's VC (revealed to spectators — they see all)
- Current score for each VC condition

### How you get there
- From lobby: click a live game entry → `/spectate/:gameId`
- From lobby: click "Join random game" button (added in Session 4) → random active game's spectator view

### Server data available
`activeGames` in `app.js` holds in-memory game state — check what fields it contains. Each game should have:
- The actual FEN (full board state)
- Both players' Socket.io IDs and names
- Move history
- Game config (maxTurns, victory conditions, piece config)

The P1 and P2 visible FENs need to be computed on request using `getVisibleFEN` from `src/game/fog.ts` — or computed at move time and stored alongside the actual FEN.

### Socket event design
New events needed:
- `spectate` — client emits with `gameId`; server adds socket to a spectator room for that game
- `spectatorupdate` — server emits to spectator room on every move; payload: `{ actualFEN, p1FEN, p2FEN, gameInfo }`
- `spectatorleave` — client emits when leaving; server removes from room

Reuse the existing `activeGames` map and Socket.io rooms — don't invent new state.

### Layout options for design discussion
1. **Side-by-side 3-column** — all three boards at reduced size in a row
2. **Large center + two small** — true board large in center, P1/P2 views smaller on sides
3. **Tabbed** — one board at full size, tabs to switch between P1/P2/true

JK picks in step 1.

---

## Notes for Session Start

- Step 1 is a full design session with JK — don't skip it, don't guess the layout.
- `getVisibleFEN` is already implemented in `src/game/fog.ts`. Computing P1 and P2 views is cheap — just call it twice with different player colors.
- The spectator socket room should be `game-${gameId}-spectators` to avoid conflicts with the existing player rooms.
- Spectators are read-only — they emit nothing except join/leave. No move events from spectators.
- When a game ends, emit the game-over result to spectators and navigate them back to lobby or show the result screen.
