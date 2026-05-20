# Session 3 — UX Improvements
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Items in scope:** U-01–U-06  
**Depends on:** Session 1 (bug fixes — stable board sizing baseline)

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents | JK? |
|--------|------|----------------|-------------|----------|-----|
| 1 | Make breadcrumb bigger + bolder | `none` | Increase font size, weight, and spacing of the `.su-steps` breadcrumb in Setup.jsx and kit.css so the workflow bar reads clearly at a glance. | 1 | |
| 2 | Add turn alert animation | `none` | Add a visual pulse or highlight to the turn indicator when it becomes the player's turn — a CSS animation on `.cw-turn` in kit.css triggered by the `isMyTurn` state change. | 1 | |
| 3 | Rework setup board display | `/peer-review` | Replace fog overlay on opponent's back ranks with placement zone indicators (highlight legal squares, gray out opponent's zone) — Maker implements, Critic verifies against game-design.md rules. | 2 | |
| 4 | Improve live games list | `none` | Add player names and game details (turn count, time elapsed, VC labels if visible) to the live games entries in Lobby.jsx. | 1 | |
| 5 | Highlight active VC | `none` | In VCDrawerModal.jsx, make the player's single drawn VC clearly primary — larger highlight, explicit "YOUR VICTORY CONDITION" or equivalent label; keep all 4 visible for scouting. | 1 | |
| 6 | Add real-time opponent status | `/hierarchy` | Lead designs the status model (opponent is: placing pieces / ready / their turn / thinking); subagents implement socket events and UI indicator in Setup.jsx and Play.jsx. | 3 | |
| 7 | Run full test suite | `none` | Run `npm test` and `npm run test:e2e`; confirm all pass. | 1 | |
| 8 | Commit UX improvements | `none` | Stage and commit all Session 3 changes. | 1 | |

**Total agents:** 11 + 1 orchy = 12  
**Critical path:** `3 → 6 → 7 → 8` (setup board rework and opponent status are the most complex; run in parallel with 1, 2, 4, 5)

---

## Per-Item Context

### U-01 — Breadcrumb Bigger + Bolder
**File:** `src/pages/Setup.jsx` lines 191-203, `src/styles/kit.css` lines 444-457  
**Current state:**  
- `.su-steps`: `font-size: 12px`, `gap: 14px`  
- `.su-step--active`: `font-weight: 600`, `background: var(--violet-soft)`  
**Fix direction:** Bump font-size to 14-15px, increase gap, consider making the active step visually dominant enough to read from across the screen.

### U-02 — Turn Indicator Alert
**File:** `src/pages/Play.jsx` lines 330-332, `src/styles/kit.css`  
**Current state:** `.cw-turn` pill shows "Your move" (cream) or "{opponent}'s move" (red) — static, no animation  
**Fix direction:** On state change to `isMyTurn = true`, trigger a CSS pulse animation (e.g., `@keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.5 } }`) or a brief background flash. Keep it subtle — enough to catch the eye without being annoying.

### U-03 — Setup Board Placement Zones
**File:** `src/pages/Setup.jsx`, `src/game/fog.ts`  
**Current state:** Board shows fog on opponent's back 2 ranks (rank 7-8 for white, rank 1-2 for black)  
**Desired behavior:** 
- Show legal placement squares (player's back 2 ranks) with a highlight tint
- Show opponent's placement zone (their back 2 ranks) with a "they'll be placing here" indicator
- Remove fog from setup board entirely — fog is a play mechanic, not a setup mechanic  
**Note:** `squareStyles` prop on Chessboard is already in use (line 236) — extend it here. Look at how Setup.jsx currently builds `customSquareStylesAll`.

### U-04 — Live Games List Details
**File:** `src/pages/Lobby.jsx` lines ~140-175 (live games sidebar)  
**Current state:** Shows "Live games" header and game entries without player details  
**Desired state:** Each game entry shows: player 1 name vs player 2 name, current turn number, game age  
**Data available:** `activeGames` object from server state is emitted via Socket.io on lobby join. Check what fields are available in the game objects.

### U-05 — Highlight Active VC
**File:** `src/pages/VCDrawerModal.jsx` lines 56-104  
**Current state:** Active VC gets `vc.active` highlighting (violet background, "your VC" badge line 86-93) but shares visual weight with the other 3  
**Desired state:** Active VC is visually dominant — larger card, stronger border, explicit primary label. Other 3 are still visible (good for scouting) but clearly secondary.  
**Note:** The `vc.active` boolean is already in the data — this is purely a CSS/layout change, no logic work needed.  
**Coordinate with:** C-06 in Session 2 — "Your four paths to winning" copy is also wrong and needs updating here.

### U-06 — Real-Time Opponent Status
**Files:** `src/pages/Setup.jsx`, `src/pages/Play.jsx`, `app.js` (server), socket events  
**Current state:**
- Setup: shows "Waiting for opponent…" only when `meReady = true`; no live indicator when opponent is placing
- Play: shows opponent name and whose turn it is; no "opponent is thinking" state
**Desired states to show:**
- Setup: "Opponent is placing pieces" / "Opponent is ready" / "Waiting for opponent to ready up"
- Play: "Opponent's turn" is already shown, but no typing/thinking indicator  
**Implementation approach:** 
- May need a lightweight socket heartbeat or state event — check if server already emits anything useful when opponent readies up or starts their turn
- Look at `readyup` socket event in `app.js` — server already handles this; check if it broadcasts opponent's ready state back

---

## Notes for Session Start

- U-03 (setup board) is the most complex — it changes how the board looks fundamentally. `/peer-review` is assigned to verify against game-design.md rules.
- U-06 (opponent status) may need a new socket event if the server doesn't already broadcast ready state. Check `app.js` `readyup` handler before adding new server code.
- Copy for VC modal (C-06) and this UX change (U-05) should be done in the same file edit — coordinate if Sessions 2 and 3 run back-to-back.
