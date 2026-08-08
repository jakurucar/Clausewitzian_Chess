# Clausewitzian Chess — Bug Catalog

**Generated:** 2026-05-06, Session 10  
**Method:** Adversarial static code review across all game phases (code-reviewer agents)  
**Browser sweep:** Blocked (Playwright MCP unavailable this session); re-run next session  
**Total bugs found:** 53

Severity: **P0** = game-breaking crash or broken core mechanic | **P1** = significant (breaks flow, wrong behavior, security) | **P2** = cosmetic/minor/latent  
Fix size: **S** = <1hr | **M** = 1–4hr | **L** = >4hr

---

## Phase 1 — Login + Lobby (18 bugs)

| ID   | File                                   | Line(s)                                                                                                                                                               | Issue                                                                                                                                                                                  | Severity  | Fix |
| ---- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --- |
| L-01 | `app.js`                               | 209, 216, 220, 224                                                                                                                                                    | `lobbyUsers[invitee].emit()` crashes if invitee disconnected since lobby rendered — no null guard on 4 handlers (`sendinvite`, `inviteaccepted`, `invitedenied`, `inviterescinded`)    | P0        | S   |
| L-02 | `app.js:223`, `Lobby.jsx:23`           | Rescind parameter named `inviter` but receives invitee userId — correct by accident, maintenance time-bomb                                                            | P0 latent                                                                                                                                                                              | S         |
| L-03 | `app.js`                               | 178                                                                                                                                                                   | `socket.gameId` only set on inviter's socket, never on invitee's — any future code reading it behaves differently per player                                                           | P1 latent | S   |
| L-04 | `app.js`                               | 252                                                                                                                                                                   | `const users = activeGames[...].users` inside `gameover` handler shadows the outer global `users` registry — silent data corruption if handler extended                                | P1 latent | S   |
| L-05 | `lobbyStore.js`, `useLobbyEvents.js`   | `inviteState`, `pendingInvite`, `sentInviteTo` not reset in `onJoinGame` or `tolobby` path — stale invite banner re-appears after returning to lobby                  | P1                                                                                                                                                                                     | S         |
| L-06 | `useLoginFlow.js`                      | 15                                                                                                                                                                    | `login` listener registered in both `useLoginFlow` and `useLobbyEvents` — safe as written (Login unmounts first) but if either hook moves to a layout component, double-navigate fires | P1 latent | S   |
| L-07 | `app.js`                               | 356, 363                                                                                                                                                              | `doLogin` trims for uniqueness check but stores untrimmed username — two users with same name after trim can both be admitted by a programmatic client                                 | P1        | S   |
| L-08 | `connectionStore.js`, `lobbyStore.js`  | Both stores are in-memory; F5 on any route resets all state and socket; lobby renders "Signed in as **null**" with no recovery except navigating to `/`               | P1 UX                                                                                                                                                                                  | M         |
| L-09 | `InviteModal.jsx`, `useLobbyEvents.js` | Race: rescind arrives after accept → invitee navigates to game then receives `inviterescinded`; reverse race causes invitee to join a game they thought they declined | P1                                                                                                                                                                                     | M         |
| L-10 | `app.js`                               | 114, 238                                                                                                                                                              | `socket.broadcast.emit('opponentdropped')` and `resign` go to ALL clients, not just game participants — requires Socket.io rooms to scope correctly                                    | P1        | M   |
| L-11 | `useLobbyEvents.js`                    | 20–26                                                                                                                                                                 | `onLeaveLobby` doesn't reset invite state when the invited player disconnects — rescind banner sticks; clicking Rescind then crashes server (L-01)                                     | P1        | S   |
| L-12 | `Login.jsx`, `app.js`                  | Username max length not validated — 10,000-char username accepted                                                                                                     | P2                                                                                                                                                                                     | S         |
| L-13 | `Login.jsx`                            | 9, 29                                                                                                                                                                 | `joining` state never reset on socket disconnect — button permanently disabled if network drops after submit                                                                           | P2        | S   |
| L-14 | `useLobbyEvents.js`, `lobbyStore.js`   | `gameadd` event never handled client-side — Active Games column always shows "No games in progress"                                                                   | P2                                                                                                                                                                                     | S         |
| L-15 | `app.js`                               | 185                                                                                                                                                                   | `persistToMongoDB('startgame', ...)` writes to undocumented collection — inconsistent with schema inventory                                                                            | P2        | S   |
| L-16 | `app.js`                               | 159                                                                                                                                                                   | `socket.userID` (capital D typo) in initiatinggame persist call — `inviter` field stored as `undefined`                                                                                | P2        | S   |
| L-17 | `useLoginFlow.js`, `useLobbyEvents.js` | Dual `login` handlers — safe now but fragile coupling; server should use a distinct `rejoinlobby` event                                                               | P2                                                                                                                                                                                     | S         |
| L-18 | `Lobby.jsx`                            | 32                                                                                                                                                                    | `playerName` renders as literal "null" on page refresh before store rehydrates                                                                                                         | P2        | S   |

---

## Phase 2 — Setup (19 bugs)

| ID   | File                                  | Line(s)       | Issue                                                                                                                                                                                                                  | Severity  | Fix |
| ---- | ------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | --- |
| S-01 | `Setup.jsx`                           | 36            | **Root cause of spare panel color inversion:** `colorPrefix` defaults to `'b'` when `playerColor` is null — entire spare panel, zone check, FEN generation, and board orientation run with wrong color until re-render | P0        | S   |
| S-02 | `app.js`                              | 228           | `socket.broadcast.emit('readyup', msg)` broadcasts to ALL clients — opponent's `startFEN` (piece placement) is visible to every connected socket                                                                       | P1        | M   |
| S-03 | `app.js`                              | 262, 269      | `configupdate` and `adminupdate` also broadcast to all — piece capability configs leak to all clients                                                                                                                  | P1        | M   |
| S-04 | `Setup.jsx`                           | 84–85         | Multiple kings allowed — `hasKing` only checks at least 1 exists; no cap at 1; placing 8 kings produces undefined behavior in fog, victory tracking                                                                    | P1        | S   |
| S-05 | `PieceConfigModal.jsx`, `fenUtils.js` | 85–86, line 2 | `value` field in PieceConfigModal is editable but `getPieceValue()` reads from static `PIECE_VALUES` constant, not the store — budget enforcement wrong for any non-default piece values                               | P1        | M   |
| S-06 | `AdminConfigModal.jsx`                | 10–11         | Modal initializes from store at open time; if opponent sends `adminupdate` while modal is open, local values are stale — submitting silently overwrites opponent's config                                              | P1        | M   |
| S-07 | `Setup.jsx`                           | 85            | If opponent lowers `maxBudget` via adminupdate after local player has placed pieces, Start button permanently disables with no explanation                                                                             | P1        | S   |
| S-08 | `useSetupEvents.js`                   | 13–24         | If player navigates away from `/setup` before opponent sends `readyup`, stale `navigate` fires from unmounted context                                                                                                  | P1        | S   |
| S-09 | `Setup.jsx`                           | 87–100        | `handleStart` doesn't guard on `socket.connected`; if socket is disconnected, emit drops silently, `meReady` stuck at true, button disabled forever                                                                    | P1        | S   |
| S-10 | `Setup.jsx`                           | 89            | `positionToFEN` called again in `handleStart` independently of `boardPosition` memo; if `playerColor` is null at that moment the two calls produce different FENs                                                      | P1 latent | S   |
| S-11 | `fenUtils.js`                         | 30–31         | `positionToFEN` embeds `playerColor` in FEN side-to-move field; `mergeFENs` discards it, but stored `setupFEN` has wrong side-to-move — latent trap for any future direct use                                          | P2        | S   |
| S-12 | `Setup.jsx`                           | 43            | `naturalOrientation` defaults to `'white'` when `playerColor` is null, creating a visual orientation/color flash for black players on mount                                                                            | P2        | S   |
| S-13 | `AdminConfigModal.jsx`                | 22–26         | Payload sends hardcoded phantom fields (`showScores`, `showCurrFP`, etc.) that are not tracked in any store and silently dropped by receiver                                                                           | P2        | S   |
| S-14 | `Setup.jsx`                           | 57–65         | Zone check absent on piece removal path — latent if `position` is ever seeded from outside `isMyZone`                                                                                                                  | P2        | S   |
| S-15 | `Setup.jsx`                           | 26–31         | `budget` and `pieceCount` are redundant derived state; any direct `position` mutation not through `handleSquareClick` leaves them stale                                                                                | P2        | S   |
| S-16 | `Setup.jsx`                           | 103–125       | No cursor indicator on occupied zone squares — player has no visual cue that clicking removes a piece                                                                                                                  | P2        | S   |
| S-17 | `PieceConfigModal.jsx`                | 22            | Truthy check on caps object (`stored?.[t.toLowerCase()] ?`) silently falls back to default if value is explicitly null                                                                                                 | P2        | S   |
| S-18 | `Setup.jsx`                           | 78            | Stale comment about react-chessboard v5 behavior left from development uncertainty                                                                                                                                     | P2        | S   |
| S-19 | `app.js`                              | 159           | (Same as L-16 above — `socket.userID` typo also in initiatinggame persist in invite handler)                                                                                                                           | P2        | S   |

---

## Phase 3 — Play + Game-Over + Return-to-Lobby (16 bugs)

| ID   | File                     | Line(s) | Issue                                                                                                                                                                                                                                                     | Severity | Fix     |
| ---- | ------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| P-01 | `Play.jsx`               | 167     | **Root cause of fog bounce-back:** `return !rectifyIllegalMoves(...)` is correct but the `relax*` functions use `!== null` instead of truthy check — `game.move()` can return `undefined`, which passes the null check and calls `executeMove(undefined)` | P0       | S       |
| P-02 | `Play.jsx`               | 220–224 | **Root cause of resign VC missing:** `handleResign` never emits `comparescores`; opponent's modal shows "Waiting for opponent scores…" forever                                                                                                            | P0       | M       |
| P-03 | `clausewitzian-rules.ts` | 27      | `game_over()` uses `>` not `>=`; `moveNumber` only increments for black; game can only end on black's move — white can never trigger max-turns game over                                                                                                  | P1       | M       |
| P-04 | `Play.jsx`               | 111–114 | `kingcapture` event emitted on EVERY move when VC = King Capture, not only on actual capture — extends game to 300 turns on move 1 for King Capture players                                                                                               | P1       | S       |
| P-05 | `useGameEvents.js`       | 30      | `if (!rulesRef.current) return` silently drops opponent's move if ref not yet initialized — player stuck on "Opponent's turn" permanently                                                                                                                 | P1       | M       |
| P-06 | `useGameEvents.js`       | 46      | `setIsMyTurn(true)` called after opponent's move with no `game_over()` check — player can attempt moves after game should be over                                                                                                                         | P1       | S       |
| P-07 | `app.js`                 | 249     | `activeGames[msg.gameId].board = msg.board` crashes if game already deleted (e.g., simultaneous resign + gameover)                                                                                                                                        | P1       | S       |
| P-08 | `Play.jsx`               | 62–82   | `useEffect([actualFEN])` reconstructs `ClausewitzianRules` from FEN on every move — `this.moveNumber = this.chess.moveNumber()` in constructor re-syncs from chess.js full-move counter which diverges from half-move semantics after ~10 moves           | P1       | M       |
| P-09 | `Play.jsx`               | 36      | `colorPrefix` defaults to `'b'` when `playerColor` null (same root cause as S-01 but also affects Play page on remount)                                                                                                                                   | P2       | S       |
| P-10 | `useGameEvents.js`       | 57      | `msg.userID` vs `msg.userId` casing inconsistency across events — latent self-filter bug if `comparescores` ever emitted from resign path                                                                                                                 | P2       | S       |
| P-11 | `friction.ts`            | 9–10    | Module-level `currentFrictionPiece` / `nextFrictionPiece` not reset by `handleBackToLobby` — stale values between games                                                                                                                                   | P2       | S       |
| P-12 | `Play.jsx`               | 95      | Opponent scores are self-reported over network with no server-side validation — exploitable in competitive settings                                                                                                                                       | P2       | L       | **Deferred:** Requires server-side move tracking and score state redesign. Out of scope until post-MVP state persistence work. See post-MVP roadmap. |
| P-13 | `GameOverModal.jsx`      | 8       | `REASON_LABELS.resign = 'Opponent resigned.'` shown to the resigning player themselves                                                                                                                                                                    | P3       | S       |
| P-14 | `rectify.ts`             | 28      | `promotion: 'q'` always passed in `relaxIllegalPawnMove` even for non-promotion squares — silent auto-queen if bounce lands exactly on back rank                                                                                                          | P3       | S       |
| P-15 | `useGameEvents.js`       | 27–47   | No `game_over()` check in `onMove` after applying opponent's move — `isMyTurn = true` can fire in same tick as a game-ending opponent move                                                                                                                | P1       | S       |
| P-16 | `victory.ts`             | 25–51   | `checkScores` only called for local player's moves; opponent scores computed on opponent's client and transmitted — by design but undocumented                                                                                                            | P2       | S (doc) |

---

## Previously Known Bugs (Sessions 8–9, still open)

| ID   | File                     | Issue                                                           | Severity |
| ---- | ------------------------ | --------------------------------------------------------------- | -------- |
| K-01 | `Setup.jsx:36`           | Spare panel color icons inverted (root cause = S-01 above)      | P0       |
| K-02 | `rectify.ts`             | Fog bump-back snapping to origin (root cause = P-01 above)      | P0       |
| K-03 | `Play.jsx:220`           | Opponent VC missing on resign (root cause = P-02 above)         | P0       |
| K-04 | `clausewitzian-rules.ts` | Some valid moves spring back (multiple root causes: P-03, P-08) | P1       |

---

## Attack Order — P0 bugs first, then highest-leverage P1s

### P0 — Fix before next demo

1. **L-01** — Server crash on invite to disconnected player (4 handlers, S fix each)
2. **S-01 / K-01** — Setup spare panel color inversion: guard render until `playerColor !== null`
3. **P-01 / K-02** — Fog bounce-back: change `!== null` to truthy in all 4 `relax*` functions
4. **P-02 / K-03** — Resign VC: emit `comparescores` in `handleResign` and `onResign`

### High-leverage P1 batch (S fixes, can be done in one pass)

5. **L-11** — Reset invite state when invited player disconnects
6. **L-05** — Reset lobby invite state on `onJoinGame` / `tolobby`
7. **S-04** — Cap kings at 1 per player
8. **P-04** — `kingcapture` emit: move inside actual-capture branch
9. **P-06** — Add `game_over()` check in `onMove` before `setIsMyTurn(true)`
10. **P-07** — Guard `activeGames[msg.gameId]` before accessing `.board`
11. **P-15** — Same as P-06 (move-end guard)

### P1 batch (M fixes, need planning)

12. **P-03** — `game_over()` `>` → `>=` + move-number semantics audit
13. **P-05** — Queue opponent move if `rulesRef.current` null
14. **P-08** — Fix `moveNumber` re-sync from FEN in `useEffect`
15. **S-02/03** — Socket.io rooms for game-scoped events (readyup, configupdate, adminupdate)
16. **S-05** — Unify budget lookups to read from `pieceCapabilities` store
17. **L-09** — Server-side pending-invite map for rescind/accept race

### P2 cosmetic batch (whenever)

18. L-13, L-14, L-18, S-07, S-12, P-10, P-11, P-13 — assorted small cleanups

---

## Browser Sweep Status

Dynamic browser testing was blocked (Playwright MCP unavailable this session).
Re-run `npm run test:e2e` once test suite is written, and re-run manual sweep to catch
any visual/interaction bugs not visible in static analysis.

---

_Generated by Session 10 code-reviewer agents. Last updated: 2026-05-06._

---

## Session 3 Playtest Findings (2026-05-10)

Manual playtest with two local browsers (Player A + Player B, then Player C added).

### Copy / Branding

- **B-06** — Login screen: text too large, content overflows off-screen (typography/layout)
- **B-07** — Footer copy: "MIT / DARPA" → "MIT LL / DARPA"; add GitHub link (placeholder — repo going public post-MVP)
- **B-08** — App header: "Clausewitian" → "Clausewitzian Chess"; link text to Carl von Clausewitz Wikipedia page

### UI / Interaction

- **B-09** — Admin settings modal has no close/dismiss button; players can get permanently stuck in it, blocking piece placement — reproducible after both players ready up
- **B-10** — Back button from Setup/Play bypasses socket cleanup; navigating back as Player B re-identifies the session as Player C (next player who logged in), corrupting lobby identity

### Game Logic / Stability

- **B-11** — King capture crashes both clients: entire screen goes blank, no game-over state shown, no recovery path — P0, needs E2E coverage
- **B-12** — Modal lock (B-09) makes board non-interactive — piece placement impossible while admin modal is open with no escape

### Test Gap

- **T-01** — No E2E test for king capture → game-over flow (both players). Add to Session 7 scope.

_Playtest by JK, 2026-05-10._

---

## Session 5 Manual Testing — New Bugs (2026-05-10)

Severity: **P0** = game-breaking | **P1** = significant wrong behavior | **P2** = minor

| ID   | Area       | Issue                                                                                                                    | Severity | Notes                                                                                                                      |
| ---- | ---------- | ------------------------------------------------------------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| B-13 | Game logic | King capture: captured king not removed from board visually; capturing player's VC points not credited                   | P1       | King is on a pseudo-legal square in FEN — chess.js can't remove it; checkScores may not be detecting the capture correctly |
| B-14 | Game logic | MaxTurns not enforced: tested with maxTurns=4, white played past turn 4 without game ending; black stayed at turn 1 of 4 | P0       | Likely turn counting or game_over() check broken                                                                           |
| B-15 | Spectator  | Game list doesn't auto-update when games end (resign or gameover) — stale entries persist                                | P2       | Workaround: ↻ refresh button added. Root cause: resign flow doesn't emit gameover to spectator rooms                       |
| B-16 | Setup      | Drag board piece off board snaps back instead of removing it                                                             | P2       | react-chessboard onPieceDragEnd fired before onPieceDrop — workaround: click piece to lift it, don't place it              |
