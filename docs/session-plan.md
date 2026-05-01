# Clausewitzian Chess — Multi-Session Build Plan

**Goal:** First playable game — both players can log in, set up pieces, play a full game, and see a result.
**Target:** ~9 sessions × ~30 minutes each
**Approach:** Each session runs its own planning loop at the start. No pre-written implementation plans — scope is bounded here, execution is planned per-session.

## Prerequisites (complete)
- [x] Fork diff — `docs/chess-fork-diff.md`
- [x] Behavior specs — `docs/behavior-specs.md`
- [ ] Tests written against the fork (folded into Sessions 2–4 in-line)

---

## Session 1 — Backend Hardening
**Scope:** Express 4→5 + MongoDB driver 3→6
**Why first:** No dependencies on frontend or game logic. Safe to ship incrementally. Gives a modern stable server to build against.
**Key files:** `app.js`, `database/mongo.js`, `package.json`
**Done when:** Server boots on Express 5, MongoDB operations use updated driver method names, no regressions on existing routes.
**Documented breaking changes:** All in `docs/stack-decision.md` §Backend and §Database.

---

## Session 2 — ClausewitzianRules Module
**Scope:** chess.js 1.x wrapper with all four custom APIs; fix both real bugs from the fork diff
**Why here:** Foundation for Sessions 3–4. Nothing in the game logic track can start until this exists.
**Key files:** New `src/lib/clausewitzian-rules.ts`, `package.json` (add chess.js 1.x)
**Done when:** Module exports `game_over()`, `forceEnd()`, `set_max_move_number()`, `get_move_number()`, `move("pass")`; both bugs fixed (king capture color, pass undo_move guard); tests pass against fork behavior.
**Reference:** `docs/behavior-specs.md` §Group 1, `docs/chess-fork-diff.md` §Rewrite Risk Assessment

---

## Session 3 — Fog Pipeline
**Scope:** `fog.ts` + `piece-config.ts`
**Key files:** New `src/game/fog.ts`, `src/game/piece-config.ts`
**Done when:** `getVisibleFEN(actualFEN, playerColor, pieceCapabilities)` passes tests that replicate current fork behavior; `pieceCapabilities` default values match `pieceCapabilitiesDefault` in `default.js`; `isThreatening`/`isThreatened` behavior follows the code (not the game design doc — see behavior spec §Group 2 for the discrepancy).
**Reference:** `docs/behavior-specs.md` §Group 2

---

## Session 4 — Friction, Victory, Rectify
**Scope:** `friction.ts`, `victory.ts`, `rectify.ts`
**Key files:** New `src/game/friction.ts`, `src/game/victory.ts`, `src/game/rectify.ts`
**Done when:** All five `relax*` functions pass tests; friction cycle is correct (init vs. post-move sequencing); `checkScores` color inversion bug is fixed; `showVictories` non-zero-sum logic handles all four conditions including dual King Capture.
**Risk:** `rectify.ts` is the highest-risk module — cover all four piece-type paths and edge cases before moving on.
**Reference:** `docs/behavior-specs.md` §Group 3, §Group 4, §Group 5

---

## Session 5 — React Scaffold
**Scope:** Vite project setup, routing, socket singleton, Zustand store shells
**Key files:** New `src/` directory, `vite.config.js`, `src/lib/socket.js`, `src/hooks/useGameEvent.js`, `src/stores/` (gameSlice, lobbySlice, connectionSlice)
**Done when:** Vite dev server runs, routing structure is in place (Login → Lobby → Setup → Play), socket singleton connects to the Express server, Zustand stores are scaffolded (no logic yet — just shape).
**Note:** Backend must be running on Socket.io 1.x still at this stage — full Socket.io upgrade happens in Session 9.

---

## Session 6 — Login + Lobby
**Scope:** Login page, lobby page, full invite flow (all 3 states: awaiting, invited, active game)
**Socket events wired:** `login`, `loginfailure`, `joinlobby`, `updategames`, `gameadd`, `sendinvite`, `inviteaccepted`, `invitedenied`, `inviterescinded`, `leavelobby`
**Done when:** Two browser tabs can log in, see each other in the lobby, send/accept/deny invites, and land on the setup page together.

---

## Session 7 — Game Setup
**Scope:** Piece placement board, budget system, piece config panel, admin config panel, ready handshake
**Socket events wired:** `readyup`, `configupdate`, `adminupdate`
**Done when:** Both players can place pieces within budget, click Start, exchange FENs via `readyup`, and `initGame()` fires on both clients.

---

## Session 8 — Game Play
**Scope:** Game board with fog overlay, move handling (including rectification), friction display, score display, pass button, resign and game-over modals
**Socket events wired:** `move`, `gameover`, `comparescores`, `sendscores`, `kingcapture`, `resign`, `opponentdropped`
**Done when:** A full game can be played end-to-end — moves execute, fog updates per player, friction blocks moves, game ends at max turns with correct victory results shown.
**Note:** This session may run over 30 minutes — largest UI surface.

---

## Session 9 — Socket.io 4.x + Deploy
**Scope:** Upgrade Socket.io server to 4.x, wire new React client, configure Express to serve Vite `dist/`, remove legacy files
**Key files:** `app.js` (Socket.io 4.x breaking changes), `package.json`, Express static config
**Done when:** Full game playable end-to-end on the upgraded stack. `public/default.js`, `public/default.css`, `public/lib/` removed. Dashboard at `/dashboard/` untouched.
**Critical:** Socket.io server upgrade and new React client must deploy in the same session — old jQuery client stops working the moment server hits 4.x.

---

## Risk Notes
- **Session 4 (rectify.ts)** — highest regression risk in the whole project. If tests aren't covering the diagonal/horizontal/vertical edge cases, bugs here won't surface until Session 8.
- **Session 8** — may need to split into 8a (board + fog + moves) and 8b (friction + victory + modals) if it runs long.
- **Session 9** — the Socket.io protocol break is a hard gate. Don't upgrade the server until the React client is feature-complete and tested on the dev server.

---

## Post-MVP Roadmap

Work after first playable game. No session plans yet — scope here for tracking.

### State Persistence (pre-hosting requirement)
`lobbyUsers`, `users`, and `activeGames` are currently in-memory and lost on every restart. This is acceptable for a local classroom demo but not for public hosting — a deploy or crash mid-game loses all active sessions. Must be addressed before going public. Likely MongoDB-backed or Redis. Add to goals explicitly before starting this work.

### Settings and Game Flow Revamp
Admin config, piece config, and game setup are a known source of complexity and friction (noted by the original researchers too). Redesign before going public — first impressions from external testers are disproportionately shaped by onboarding friction.

### Dashboard Redesign + Spectator Mode
Allow people to watch live games. Open design question: spectators see the full board (actual positions), one player's fog view, or both fog views side-by-side? Likely "full board" — most useful as a teaching tool. Design before implementing.

### Design Iteration
Continue UI/UX iteration until satisfied. No fixed endpoint.

### Public Hosting + Feedback Loop
Deploy publicly, collect feedback from real users, iterate. State persistence and settings redesign should land before this stage to avoid noise feedback.
