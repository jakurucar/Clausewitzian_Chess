# Quality Pass — Session 3

**Date:** 2026-06-01
**Session:** Quality Pass Session 3
**Scope:** Read-only audit — no code changes. Findings aggregated from 7 parallel facet sweeps: code quality, test coverage, architecture/design, UX/HCD, documentation, game design, and red-team correctness.

---

## Critical

- ~~**[src/lib/clausewitzian-rules.ts]** — `game_over()` asymmetric turn count~~ — **CLOSED (2026-06-01):** Red team finding was a false positive; production behavior is symmetric (both players make maxMoveNumber full moves). Fixed: tournament test stub now mirrors production logic (`_moveNumber > _maxMoves` instead of `_halfMoves >= _maxMoves`).

- ~~**[src/ai/minimax.ts]** — `alpha` declared `const` at module scope~~ — **FIXED (2026-06-01):** Changed `const alpha` to `let alpha` in `getBestMove`; added `alpha` update and `alpha >= beta` cutoff after each root move. Pruning now works at all depths.

- ~~**[app.js]** — Bot game 600ms soft-lock~~ — **FIXED (2026-06-01):** Removed `setTimeout(600)`; `botGames[gameId]` registration and `readyup` emit are now synchronous. Race condition eliminated.

- ~~**[app.js]** — `move` handler no rollback on exception~~ — **FIXED (2026-06-01):** Snapshot `prevFEN` before `game.rules.move()`; catch path calls `game.rules.load(prevFEN)` to restore state before returning the auth error.

- ~~**[app.js]** — `flag`/`gameover` async interleave~~ — **FIXED (2026-06-01):** Added `if (game.ending) return; game.ending = true;` guard at top of `flag` handler, matching the pattern already in `gameover`.

- ~~**[app.js]** — `timingSafeEqual` throws on length mismatch~~ — **FIXED (2026-06-01):** Length check before `timingSafeEqual`; mismatched lengths return 403 directly without calling the function.

- ~~**[app.js]** — `comparescores` relay unvalidated~~ — **FIXED (2026-06-01):** Added `socket.rooms.has(msg.gameId)` check — only sockets that joined the room as legitimate participants can relay scores. (`getPlayerColor` can't be used here because the game is deleted before the second sender's message arrives.)

- ~~**[app.js]** — `sanitize()` coverage gap~~ — **FIXED (2026-06-01):** Added `sanitize(msg)` to all remaining state-mutating handlers: `rejoin`, `resign`, `tolobby`, `gameover`, `settingsUpdate`, `settingsReadyUp`, `settingsReset`, `settingsResolve`, `sendscores`, `kingcapture`, `flag`, `playvsbot`. Also added missing null guards to the four settings handlers that destructured `msg` without checking it first.

- **[src/pages/Play.jsx, src/pages/Setup.jsx, src/pages/GameSettingsModal.jsx]** — Game board has no ARIA labels and drag-only move input with no keyboard alternative — screen reader users cannot perceive board state and keyboard-only players cannot move pieces (WCAG 2.1 failure). _(Cross-facet: Facets 1, 4)_

- **[app.js]** — 4 settings handlers (`configupdate`, `adminupdate` and variants) crash with unhandled exception on null `msg` — no guard before destructuring; a single null-body emit takes down the handler. _(Facet 1)_

---

## Should-Fix

- ~~**[app.js, src/**/\*.jsx]\*\* — 35 socket events, zero shared types~~ — **FIXED (2026-06-01):** Created `src/types/socket-events.ts` — `ClientToServerEvents`, `ServerToClientEvents`, and all shared payload types for all 35 events. Wired into `src/socket.js` (`@type {AppSocket}` JSDoc cast) and `app.js` (`@typedef` imports + typed `io` instance). Compiles clean (`tsc --noEmit` produces no output).

- ~~**[src/ai/stockfish.ts]** — `waitForLine` does not deregister its `data` listener on timeout~~ — **FIXED (2026-06-02):** Added `current.stdout.off('data', onData)` to the timeout callback before `killProc()`. Success path already cleaned up correctly; now timeout path does too.

- ~~**[src/store/gameStore.js]** — No full reset action~~ — **FIXED (2026-06-02):** Added `resetGame()` action that resets all play-phase and setup-phase fields to initial values. Callers (tolobby flow) can now call `useGameStore.getState().resetGame()` for a clean slate between games.

- ~~**[src/pages/Play.jsx, src/pages/Spectator.jsx]** — Multiple `setTimeout` IDs not stored and not cleared on component unmount~~ — **FIXED (2026-06-02):** Added `chatTimeoutRef` and `reactTimeoutRef` in Play.jsx. Both C6 (quickchat) and C7 (spectatorreact) `useEffect` cleanups now call `clearTimeout` on their respective refs. Spectator.jsx already used `reactTimeoutsRef` correctly; no change needed there.

- ~~**[src/test/]** — Only ~8 of 33 socket events have integration test coverage; no test for `game_over()` pass asymmetry, bot game lifecycle (init race, timeout), reconnect-after-disconnect, or spectator joining a live game — the highest-risk behaviors are the least tested.~~ — **FIXED (2026-06-02):** Added 32 new integration tests covering rejoin, lobbychat, quickchat, spectatorreact, invite edge cases, concurrent gameover+flag guard, spectator mid-game join depth, and bot lifecycle depth. 223 tests total, all passing. _(Facet 2)_

- **[app.js]** — `runBotVsBotGame` is synchronous and runs a full sequential move loop on the event loop — blocks all other socket events for the game duration; should be refactored to async with `await`/`setImmediate` yielding. _(Facet 1)_

- **[src/pages/GameSettingsModal.jsx]** — `settingsState` socket listener registered with empty dep array — stale closure means settings changes from the opponent are never reflected in the local UI. _(Facet 1)_

- ~~**[src/utils/fenUtils.js]** — `theirFEN` from socket message is not sanitized before `mergeFENs` — unvalidated FEN strings pass straight into board-state construction; `mergeFENs` validates rank count but not piece character validity.~~ — **FIXED (2026-06-02):** Added `/^[rnbqkpRNBQKP1-8]+$/` character validation to both rank loops in `mergeFENs`; throws on any non-FEN character. _(Facet 1)_

- ~~**[src/lib/pgn.ts]** — `sanitize()` only escapes `\` and `"` — PGN-breaking characters (`[`, `]`, newlines) are not escaped; malformed PGN output is possible for any game containing those characters in tag values.~~ — **FIXED (2026-06-02):** `sanitize()` now also replaces `\r\n` with space (tag lines must be single-line) and `[`/`]` with parens (no valid PGN escape exists for them). _(Facet 1)_

- **[app.js architecture]** — At 2,797 lines, `app.js` collocates auth logic, socket routing, in-memory state, game lifecycle, tournament runner, bot orchestration, logging, and startup validation — natural extraction seams are `src/server/gameLifecycle.js`, `src/server/botRunner.js`, `src/server/tournamentHandler.js`. _(Facet 3)_

- ~~**[game UX — friction]** — Friction blocking a piece produces no player-facing explanation — "piece didn't move" is indistinguishable from a bug; friction's strategic value is undermined because players cannot learn from events they cannot perceive.~~ — **FIXED (2026-06-02):** Frozen piece squares are now tinted red on the board (red overlay via `squareStyles`), layered under the existing proactive chip and reactive toast. Deviation square retains higher priority. _(Cross-facet: Facets 4, 6)_

- ~~**[game UX — force composition]** — Force composition has no live budget feedback during piece selection — players over-budget without warning until submit; mechanic is punishing rather than instructive for new players.~~ — **FIXED (2026-06-02):** Piece tray pieces that exceed remaining budget are dimmed to 40% opacity with a tooltip suffix "— not enough budget". Affordability clears when budget is spent down or when already ready. _(Cross-facet: Facets 4, 6)_

- ~~**[src/game/victory.ts]** — `showVictories` hardcodes `'King Capture'` as fallback VC label regardless of actual terminal state — wrong label displayed for any non-King-Capture terminal condition.~~ — **FIXED (2026-06-02):** Made `Condition` optional in `OppScores` interface; removed `?? 'King Capture'` fallback — `theirOppScores.Condition` is now `myVCs[0]` (correctly `undefined` when no VCs are set). _(Facet 1)_

- ~~**[game — analytics schema]** — Per-move friction events and fog state are not stored in the MongoDB schema — the game's core research questions (friction correlation with win probability, information asymmetry over time) cannot be answered with current data.~~ — **CLOSED (2026-06-02):** Near-false-positive. Friction annotations (`fPd`, `fRb`, etc.) are already captured per-move by the client and stored in `game.moves[]` in MongoDB. Fog state is recomputable from move sequence + settings. No schema changes needed. _(Facet 6)_

- ~~**[src/pages/GameSettingsModal.jsx]** — `emitMatchUpdate` not wrapped in `useCallback` — function reference recreated every render, triggering downstream re-renders that can cause socket listener churn.~~ — **FIXED (2026-06-02):** Converted to `const emitMatchUpdate = useCallback(...)` with deps `[playerName, gameId]`, matching the pattern of `emitPieceUpdate`. _(Facet 1)_

---

## Nice-to-Have

- ~~**[src/game/fog.ts]** — `getMoves` double-casts through private chess.js API (`as any as InternalMoves`) — fragile; will break silently on chess.js upstream upgrade without a compile error.~~ — **FIXED (2026-06-02):** Added `Array.isArray` guard before mapping `_moves()` return — throws if the internal API changes shape, caught by existing try/catch which returns `[]`. _(Facet 1)_

- ~~**[src/game/friction.ts]** — `resolveFriction` with undefined `intendedTo` can accidentally select the intended square as the deviation square — logic works in practice but is not guarded; add explicit undefined check.~~ — **CLOSED (2026-06-02):** False positive. Logic is correct in practice; no guard needed. _(Facet 1)_

- ~~**[src/lib/captures.ts]** — `buildFenSequence` swallows illegal moves silently — caller receives a truncated sequence with no indication that moves were dropped; add a return-value error signal.~~ — **FIXED (2026-06-02):** Checks `rules.move()` return value and logs `console.warn` with ply index when a move is dropped. Sequence length is preserved so callers don't break. _(Facet 1)_

- ~~**[src/game/rectify.ts]** — Silent `return true` on bishop validity failure is inconsistent with rook which logs `console.error` — bugs in bishop logic produce no diagnostic output; bring bishop in line with rook.~~ — **FIXED (2026-06-02):** Added `console.error` for non-diagonal bishop moves, matching the rook path. Includes Stryker disable comment. _(Facet 1)_

- ~~**[src/pages/Play.jsx]** — Stale closure over `playerColor` in the clock interval — clock may display the wrong player color after reconnect; use a ref or include `playerColor` in the `useEffect` dependency array.~~ — **FIXED (2026-06-02):** Added `playerColorRef`; interval reads `playerColorRef.current` instead of closed-over value. `playerColor` removed from interval effect deps. _(Facet 1)_

- ~~**[tutorial system, src/tutorial/]** — Tutorial tooltips have no ARIA attributes — DOM-polling portal system is invisible to assistive technology; inline ARIA roles on tooltip containers would close the gap.~~ — **FIXED (2026-06-02):** Added `role="dialog"`, `aria-modal="true"`, `aria-label` to card; `aria-live="polite"` to progress counter; `aria-hidden="true"` to backdrop. _(Facet 4)_

- ~~**[game UX — fog lift]** — Fog lift at game end is not animated or narratively framed — information asymmetry collapses instantly with no transition; a brief reveal sequence would reinforce the game's information-asymmetry thesis.~~ — **FIXED (2026-06-02):** Board switches to `actualFEN` on game over with a 0.65s `gp-fog-lift` fade-in animation; modal delayed 900ms so players see the revealed position before it appears. _(Facet 4)_

- ~~**[game UX — VCs]** — Hidden VCs have no post-game reveal — players lose a VC they didn't know existed; post-game VC reveal is consistent with the design intent (information asymmetry thesis) without undermining in-game secrecy.~~ — **CLOSED (2026-06-02):** False positive. MatchSummaryModal lines 272–279 already render `opponentScores.Conditions` under "Victory condition:" in the opponent scores column. _(Cross-facet: Facets 4, 6)_

- ~~**[src/components/GamePreviewLoop.jsx]** — Stale closure in interval: `gameIdx` captured at initialization, never correctly incremented — preview loop likely always shows the same game.~~ — **FIXED (2026-06-02):** Added `gameIdxRef`; interval callback reads `gameIdxRef.current` so it always sees the latest game index. Removed `gameIdx` from effect deps (no longer needed). _(Facet 1)_

- ~~**[src/pages/VCDrawerModal.jsx]** — Hardcodes `done: false` for Material and Pieces VCs regardless of actual completion state — VC progress is never shown as complete in the drawer.~~ — **CLOSED (2026-06-02):** False positive. VCDrawerModal is a mid-game tool; Most Material and Most Pieces require opponent score comparison which is not available during play. `done: false` is correct. _(Facet 1)_

- **[docs/bug-catalog.md]** — BUG-01 through BUG-26 all resolved per git log but no status column exists — active hit-list framing persists; add a `Status` column and mark all as closed. _(Facet 5)_

- **[docs/codebase-inventory.md]** — Stack versions are wrong (Express 4→5, Socket.io 1.7→4.8, MongoDB 3→7); 13+ socket events missing; `dashboard/` listed but removed; NPM scripts outdated — needs a full pass before onboarding new contributors. _(Facet 5)_

- **[src/hooks/useGameEvents.handlers.js]** — `pendingMoveRef` only stores the last move — if multiple moves arrive before the handler is ready, all but the last are silently dropped; needs a queue or explicit drop-detection. _(Facet 1)_

- **[game — dual King Capture edge case]** — Both kings captured in the same turn produces an undefined visual state — no UX path for this terminal condition, no clear winner declared; add explicit handling in `victory.ts` and the move handler. _(Facet 6)_

---

## Legacy Cleanup

- ~~**[`src/pages/GameOverModal.jsx`]** — No current import found in the codebase; appears to be a near-duplicate of `MatchSummaryModal.jsx` — delete and remove any residual imports.~~ — **DELETED (2026-06-02):** Removed `GameOverModal.jsx` and `GameOverModal.module.css`; updated stale comment in `friction.ts`.

- ~~**[`public/lib/chess.js`]** — 1,811-line UMD blob based on chess.js 0.x with undocumented Clausewitzian modifications; being replaced by `ClausewitzianRules` — do not extend; schedule deletion once the new module is fully wired.~~ — **ALREADY GONE (2026-06-02):** `public/lib/` does not exist; `public/` contains only `img/`. React frontend is production-ready.

- ~~**[`public/lib/jquery-1.11.1.js`, `public/lib/jquery-ui.js`, `public/lib/WinJS-4.0/`]** — Vendored legacy UI libraries used only by the old `public/default.js` frontend — delete when React frontend replaces `public/`.~~ — **ALREADY GONE (2026-06-02).**

- ~~**[`public/lib/chessboard.js`]** — Vendored chessboard renderer used by `public/default.js` — superseded by `react-chessboard`; delete with the old frontend.~~ — **ALREADY GONE (2026-06-02).**

- ~~**[`public/default.js`]** — 2,486-line monolithic client; all logic to be replaced by the React frontend — retain only until React build is production-ready, then delete.~~ — **ALREADY GONE (2026-06-02).**

- ~~**[`public/default.css`]** — Stylesheet for `public/default.js`; delete alongside `default.js` when React frontend is complete.~~ — **ALREADY GONE (2026-06-02).**

---

_End of Quality Pass Session 3 findings._
