# Session 4 — Quick Match + Lobby Enhancements
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Items in scope:** F-01, N-02  
**Depends on:** Session 1 (stable baseline)

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents | JK? |
|--------|------|----------------|-------------|----------|-----|
| 1 | Design quick-match logic | `/debate` | Debate random-pick vs longest-waiting-player as the matching algorithm; produce a concrete decision with rationale. | 2 | |
| 2 | Implement quick-match server side | `none` | Add `quickmatch` socket event handler to `app.js`; implement chosen algorithm against `lobbyUsers`; emit `sendinvite` to matched player. | 1 | |
| 3 | Implement quick-match client side | `none` | Wire up the disabled quick-match button in `Lobby.jsx` (lines 76-82); emit `quickmatch` on click; handle the "no one available" case. | 1 | |
| 4 | Design lobby search + filter | `/peer-review` | Maker designs the search/filter UI (find by name, filter by game state) and data model; Critic verifies it works against the live `lobbyUsers` + `activeGames` data from the server. | 2 | |
| 5 | Implement lobby search | `none` | Add name search input to Lobby.jsx player list; filter client-side against the current player array from lobbyStore. | 1 | |
| 6 | Implement live games filter | `none` | Add filter controls to the live games sidebar in Lobby.jsx; options: all games, games with friends, joinable (spectatable). | 1 | |
| 7 | Run full test suite | `none` | Run `npm test` and `npm run test:e2e`; confirm all pass. | 1 | |
| 8 | Commit lobby enhancements | `none` | Stage and commit all Session 4 changes. | 1 | |

**Total agents:** 10 + 1 orchy = 11  
**Critical path:** `1 → 2 → 3 → 7 → 8`

---

## Per-Item Context

### F-01 — Quick Match
**File (client):** `src/pages/Lobby.jsx` lines 67-87  
**Current state:**
```jsx
// Quick-match card — TODO: emit 'quickmatch' when backend supports it
<button disabled title="Quick match coming soon">Find a match</button>
```
Button is hardcoded `disabled` with a TODO comment. The feature is entirely unimplemented.

**Server side:** `app.js` — no `quickmatch` socket event handler exists. Need to add one.

**Algorithm options:**
1. **Random pick** — pick a random player from `lobbyUsers` who is not the requester and not already in a game. Simple, but could pick someone who just logged in.
2. **Longest waiting** — sort `lobbyUsers` by join timestamp, pick the oldest. Fairer but requires tracking join time.
3. **Hybrid** — pick oldest among the idle players (not in a game, not in setup). Most correct.

Check what data is available in `lobbyUsers` — does it track join time? See `app.js` login handler.

**Flow after match found:**
- Server emits `sendinvite` to the matched player (same as manual invite)
- If no players available: emit an error back to requester ("No opponents available right now")
- Server should NOT auto-accept — matched player still sees the invite modal and can decline

**Edge cases:**
- Requester is the only player in lobby → "No opponents available"
- Matched player declines → should requester get re-queued or just show a message?

### N-02 — Lobby Search + Filter
**File:** `src/pages/Lobby.jsx`  
**Current state:** Player list shows all online players as a flat list; live games sidebar shows all games with no filtering.

**Desired features:**
1. **Player name search:** Text input above the player list; filters visible players by name as you type. Client-side filter against `lobbyStore` — no server roundtrip needed.
2. **Live games filter:** Radio or dropdown — "All games" / "Friends' games" (by name, if you know them) / "Spectatable"
3. **"Join random game":** Button to enter spectator mode for a random active game — hooks into Session 5 (dashboard/spectator). Can be stubbed here and wired up in Session 5.

**Data model:** `lobbyStore` already holds the player list from `lobbyUsers`. Live games come from a separate store or event — check `lobbyStore.js` and what the server emits on `lobby` event.

---

## Notes for Session Start

- Step 1 (quick-match algorithm debate) is cheap — 5 minutes. Don't skip it; the algorithm choice affects server-side logic.
- The `quickmatch` flow reuses the existing invite machinery (`sendinvite` → `inviteaccepted` / `invitedenied`). Don't invent new events — just trigger existing ones from the server side.
- Session 5 (dashboard/spectator) adds the "join random game" destination. Session 4 adds the button stub; Session 5 wires it to the spectator view.
- Search is client-side only — no server changes needed for N-02.
