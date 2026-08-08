# Tech Stack Decision — Clausewitzian Chess

## Decision Date

2026-05-01

## Summary

The full-stack redesign replaces the jQuery/WinJS frontend with React 19 + Vite, upgrades Socket.io from 1.3.5 to 4.x on both server and client simultaneously, and modernizes the backend from Express 4.10.2 to Express 5. MongoDB stays on the raw driver but upgrades from 3.x to 6.x. The chess.js fork (`public/lib/chess.js`) is **replaced** — not kept — with a clean `ClausewitzianRules` module layered on top of upstream chess.js 1.x (TypeScript, BSD-2-Clause). See `docs/rebuild-analysis.md` for the full rationale. The application-level Socket.io event contract (all named events and payloads) is unchanged throughout.

**Architecture decision (2026-05-01):** Full rewrite, Option C. See `docs/rebuild-analysis.md`.

---

## Decisions

### Frontend

**Chosen:** React 19 + Vite + react-chessboard

**Rationale:** react-chessboard has no chess.js peer dependency — it is a pure render component that accepts FEN or piece maps and fires move callbacks. This means the chess.js fork owns all game logic and react-chessboard owns only the visual board with zero API surface tension between them. React 19 is required by react-chessboard's declared peer dependency (`react ^19.0.0, react-dom ^19.0.0`). Vite is the standard build tool for React projects and integrates cleanly with the chess.js fork via a minimal shim.

**Key constraint:** React 19 is a hard requirement — react-chessboard's `peerDependencies` specify `react ^19.0.0`. Do not downgrade.

**chess.js integration:** The fork is being replaced by a `ClausewitzianRules` module built on upstream chess.js 1.x (TypeScript, ESM-native). No shim needed. See `docs/rebuild-analysis.md` §Option C and §Proposed module structure for the full plan.

**State management:** Zustand. Game state for a real-time multiplayer app — board position, fog overlay, lobby player list, invite flow state, active timers — benefits from Zustand's flat store model and selector-based subscriptions. Context + useReducer works but produces boilerplate at this state surface area. Redux is overkill. Recommended store shape: `gameSlice`, `lobbySlice`, `connectionSlice`.

**Build tooling:** Standard Vite React plugin (`@vitejs/plugin-react`). No special Vite config needed for the chess.js shim if the two-line append approach is used. For dev, Vite runs on `localhost:5173`; configure CORS on Express and Socket.io server to allow that origin during development.

---

### Real-time Connection

**Chosen:** Socket.io 4.x (server upgrade from 1.3.5; new client via socket.io-client 4.x)

**Teaching context:** This project is used as a course tool in a systems engineering context — students are maintainers and feature-adders, not original builders. They need to read the codebase cold, understand the protocol layer quickly, and add new events without deep Socket.io or networking expertise. This context is a primary criterion in the protocol choice, not a secondary one.

**Rationale:** Socket.io 4.x wins on both teachability and capability for this use case, and the capability gap between alternatives does not favor switching.

On teachability: the named-event model maps directly to the application protocol. A student reading the codebase sees `socket.on('move', handler)` on the server and `socket.emit('move', payload)` on the client — the entire protocol is legible as a list of named events. Adding a new feature means adding a new named event pair: one `socket.on` on the server, one `socket.emit` on the client. No dispatch table, no message envelope, no schema registry required. The existing 20+ event names in `app.js` and `CLAUDE.md` serve as a readable map of the protocol surface. Raw WebSocket requires students to implement their own event routing (typically a `switch` on `message.type`), which buries the protocol inside infrastructure boilerplate. tRPC requires understanding RPC + subscription semantics and TypeScript integration before touching any application logic.

On capability: Connection State Recovery (4.6+) buffers missed events during disconnections — directly useful for mid-game reconnect. Rooms and broadcast are built in and match the existing multi-player fan-out pattern. These are real capabilities this game needs, not hypothetical ones.

The 1.x→4.x protocol break (EIO=3→EIO=4) means the old jQuery client stops working the moment the server upgrades — this is acceptable because the frontend is being fully replaced simultaneously.

**What "add a new feature" looks like:** A student adding, say, a `chatMessage` event adds one `socket.on('chatMessage', (data) => { ... })` block in `app.js` and one `socket.emit('chatMessage', { text })` call on the client. No changes to routing, no schema registration, no type generation step. This is the maintainer story Socket.io is purpose-built for.

**Migration summary — server-side changes to `app.js`:**

- `socket.join(room, callback)` → `await socket.join(room)` (callback form removed; returns Promise)
- `socket.leave(room, callback)` → `await socket.leave(room)` (same)
- `socket.rooms` is now a `Set` → replace any `socket.rooms[roomName]` with `socket.rooms.has(roomName)`
- `io.to(roomId)` returns an immutable object — chaining `.emit()` still works; storing the return value and emitting later does not
- `io.sockets.in(room)` → `io.in(room)` (old form deprecated)
- `io.clients(callback)` → `await io.allSockets()` (returns Promise)
- All 20+ named event names and payloads are unchanged — application-level contract is stable

**Connection State Recovery:** Enable it. Configuration:

```js
const io = new Server(server, {
  connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000 },
  cors: { origin: 'http://localhost:5173', methods: ['GET', 'POST'] },
});
```

The client detects recovery via `socket.recovered` in the `connect` event. Uses in-memory buffer by default — consistent with the existing architecture (in-memory state loss on restart is accepted).

**React integration pattern:** Use a singleton socket instance to survive React re-renders, exposed via a custom hook:

```js
// src/lib/socket.js — module-level singleton
import { io } from 'socket.io-client';
export const socket = io({ autoConnect: false });

// src/hooks/useGameEvent.js
export function useGameEvent(event, handler) {
  useEffect(() => {
    socket.on(event, handler);
    return () => socket.off(event, handler);
  }, [event, handler]);
}
```

Register listeners in `useEffect` only, always clean up on unmount. This pattern keeps socket event registration localized to the component that needs it — students can find where an event is handled by searching for its name, not by tracing through a centralized dispatcher.

**Alternatives considered and why they lose on teachability:**

- **Raw WebSocket (ws/uWS):** Students must implement their own event dispatch (a `switch` on `message.type`) before writing any application logic. This buries the protocol inside infrastructure and makes the codebase harder to read cold. No capability gain at this event load.
- **tRPC + WebSockets:** Students must understand RPC semantics, TypeScript inference across the wire, and the difference between queries, mutations, and subscriptions before they can add a feature. Overkill and conceptually mismatched to a symmetric broadcast protocol.
- **SSE + REST:** Server-to-client only — fundamentally incompatible with bidirectional game events. Not a teachability tradeoff; a hard incompatibility.

---

### Backend

**Chosen:** Express 5 (upgrade from 4.10.2)

**Rationale:** Express 5 is a drop-in upgrade from Express 4 with minimal breaking changes to this codebase. The server has a thin HTTP surface (static file serving and Socket.io handoff) — Express 5's improvements (async error propagation, updated path-to-regexp) apply cleanly with under an hour of migration work. Fastify's advantages (schema validation, lifecycle hooks, native TypeScript types) are material only when the HTTP surface is large or when TypeScript is adopted on the backend — neither condition currently holds.

**Migration summary — changes to `app.js`:**

- `app.router` removed — not used in this codebase, no change needed
- Async route handlers now auto-propagate rejected Promises to error handlers — beneficial; no code changes required unless handlers relied on silent swallowing
- `req.query` parser defaults changed — verify if any route uses query params (current routes `GET /` and `GET /dashboard/` do not)
- Path-to-regexp 8.x: tighten any `app.use('/path/*')` wildcard patterns if present
- Root route fix: replace broken `app.get('/', ...)` that served `public/default.html` with:
  ```js
  app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
  ```
  In production (post-frontend-replacement), this becomes:
  ```js
  app.use(express.static(path.join(__dirname, 'dist')));
  ```
- Socket.io attaches to `http.Server`, not Express — no compatibility concern with the Express upgrade

**Revisit condition:** If/when TypeScript is adopted on the backend, reconsider Fastify. Fastify's native TypeScript types, schema-first validation, and lifecycle hooks become materially better than Express 5's bolted-on `@types/express`. The trigger is TypeScript added to the backend — not just the frontend.

**Alternatives considered:**

- **Fastify:** 4–8 hour rewrite with no operational benefit given the thin HTTP surface; becomes worth re-evaluating if TypeScript reaches the backend.
- **Hono:** Multi-runtime portability (Cloudflare Workers, Deno Deploy) is irrelevant for a persistent Node process with WebSockets and MongoDB.

---

### Database

**Chosen:** MongoDB raw driver, upgraded from 3.2.3 to 6.x

**Rationale:** `database/mongo.js` is the only file touching MongoDB and uses a small, bounded set of operations. There is no ODM (Mongoose) introduced — the raw driver is sufficient for this analytics/replay-logging use case, and adding an ODM is unnecessary complexity. The upgrade from driver 3.x to 6.x is required: driver 3.x is out of support and incompatible with current MongoDB server versions. Driver 6.x drops deprecated method aliases (`insert` → `insertOne`/`insertMany`, `update` → `updateOne`/`updateMany`, `remove` → `deleteOne`/`deleteMany`) — audit `database/mongo.js` for these before upgrading the package.

---

## chess.js Fork → ClausewitzianRules Module

**Decision (2026-05-01):** The chess.js fork (`public/lib/chess.js`) is being **replaced**, not kept. A new `ClausewitzianRules` module will layer Clausewitzian-specific mechanics on top of upstream chess.js 1.x. See `docs/rebuild-analysis.md` for the full rationale.

**What the fork added (to be reimplemented in `ClausewitzianRules`):**

- `game_over(trigger=false)` — move-limit checker; returns true when move count hits max, or when `trigger=true` forces the condition (dual King Capture). Does not detect checkmate.
- `set_max_move_number(max_num)` — sets the move-limit ceiling.
- `get_move_number()` — exposes the internal move counter.
- `move("pass")` — routes to `make_move_pass()` for pass turns. Not in upstream chess.js.
- Legal move filter disabled — fork always returns pseudo-legal moves (check/checkmate not enforced).
- `kingCaptured` flag on King capture, nulling out the kings registry. Also set on pawn promotion (possible bug — verify before replicating).

**Proposed replacement module structure:**

```
src/
  lib/
    clausewitzian-rules.ts   # Wraps chess.js 1.x; exposes game_over, pass, set_max_move_number
  game/
    fog.ts                   # getVisibleFEN, getVisibleGrid, runRangeTest
    friction.ts              # friction state, getNextFP, enforcement
    victory.ts               # VictoryCondition enum, checkScores, showVictories
    rectify.ts               # rectifyIllegalMoves and helpers (highest rewrite risk)
    piece-config.ts          # pieceCapabilities data model + defaults
```

**Execution prerequisites (before writing new logic):**

1. Diff the fork against upstream chess.js 0.x — enumerate every modification
2. Write a behavior spec for each custom API
3. Write tests against the fork first — use them as acceptance criteria for the new implementation

**react-chessboard compatibility:** Unchanged. react-chessboard is a pure render component with no chess.js peer dependency.

---

## Build Sequence

This is a **full rewrite**, not an incremental upgrade. The sequence below minimizes the window where old and new code are tangled.

### Prerequisites (before any new code)

1. **Diff the chess.js fork against upstream 0.x** — enumerate every modification. Written output required. This is the foundation of the new game logic module.
2. **Write behavior specs** — document expected inputs/outputs for `getVisibleFEN`, `game_over(trigger)`, `move("pass")`, `rectifyIllegalMoves`, and the full friction pipeline.
3. **Write tests against the fork** — use the behavior spec to produce a test suite that passes against the current fork. These become the acceptance criteria for the new implementation.

### Backend

4. **Upgrade Express 4 → 5** — drop-in upgrade; apply the breaking changes in `app.js` listed above. Root route fix (`GET /` → `public/index.html`) lands here.
5. **Upgrade MongoDB driver 3.x → 6.x** — replace deprecated method names (`insert` → `insertOne`, etc.) in `database/mongo.js`.
6. **Upgrade Socket.io server 1.3.5 → 4.x** — apply the 1.x→4.x breaking changes in `app.js`. **Do not deploy until the new React frontend is ready** — the old jQuery client stops working the moment the server reaches 4.x (EIO=3→EIO=4 protocol break).

### Game Logic

7. **Implement `ClausewitzianRules` module** — new TypeScript module on top of chess.js 1.x. Must pass the test suite from step 3 before being considered complete.
8. **Implement game submodules** — `fog.ts`, `friction.ts`, `victory.ts`, `rectify.ts`, `piece-config.ts`. Each must have its own tests.

### Frontend

9. **Scaffold React 19 + Vite** — new `src/` directory, Zustand stores, socket.io-client 4.x singleton+hook pattern, routing.
10. **Implement UI surfaces** — all pages per `docs/frontend-design.md` mockups: index, login, lobby, game setup, game play.

### Deploy

11. **Ship steps 6 + 9–10 together** — Socket.io 4.x server and new React client must go out in the same deployment. Old `public/` frontend removed at the same time.
12. **Remove legacy files** — `public/default.js`, `public/default.css`, `public/lib/` (including the chess.js fork), `public/index.html` (replaced by Vite `dist/`). Dashboard at `/dashboard/` is untouched.

**Critical gate:** Steps 1–3 are prerequisites for step 7 and may not be skipped. A new game logic module written without a test suite covering the fork's behavior has no correctness guarantee.

---

## Closed Decisions (2026-05-01)

- [x] **TypeScript on the backend:** **No.** `app.js` stays CommonJS JavaScript. The backend is thin socket handlers with no complex data flows — TS overhead is not justified for this audience. Game logic modules (`src/lib/clausewitzian-rules.ts`, `src/game/`) are TypeScript. The type boundary is managed via JSDoc imports or a lightweight `src/types/` package.
- [x] **Primary reader audience:** **Top high school students and freshman–junior college engineers.** Abstraction in `ClausewitzianRules` should be clear and explicit — TypeScript types are fine, but avoid generics and abstract/injected patterns that require advanced background to read.
- [x] **Scenario 3 extensibility:** **Extend by forking.** No `RulesPlugin` interface. Design clean module seams so a targeted change (e.g., modifying fog range) stays local to one file, but don't add injection machinery. Forking is the intended path for student variants.
- [x] **Mongoose ODM:** **Raw driver stays.** Revisit only if schema validation or model-level logic grows beyond what the raw driver handles.
- [x] **In-memory state persistence:** **Out of scope** unless explicitly added to goals.

---

## Rejected Alternatives

| Option                                  | Rejected Because                                                                                                                                                                                         |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| chessboard.jsx (board component)        | Unmaintained                                                                                                                                                                                             |
| react-chess                             | Lacks customization surface for fog-of-war piece/overlay rendering                                                                                                                                       |
| cm-chessboard                           | Vanilla JS — no React integration                                                                                                                                                                        |
| Redux (state management)                | Overkill for this state surface area; Zustand is sufficient                                                                                                                                              |
| Context + useReducer (state management) | Produces excessive boilerplate at this scale                                                                                                                                                             |
| Raw WebSocket (ws/uWS)                  | Students must implement their own event dispatch before writing any application logic; no named events, rooms, or reconnection built in; teachability penalty with no capability gain at this event load |
| tRPC + WebSockets                       | RPC+subscription model mismatches symmetric broadcast; requires TypeScript backend for core value; students must understand three call types before adding a feature                                     |
| SSE + REST                              | Server-to-client only; hard incompatibility with bidirectional game events                                                                                                                               |
| Fastify                                 | Advantages (schema validation, TypeScript types) don't apply to this thin HTTP surface; revisit if TypeScript reaches backend                                                                            |
| Hono                                    | Multi-runtime portability is irrelevant for a persistent Node/MongoDB/WebSocket process                                                                                                                  |
| Mongoose ODM                            | Unnecessary complexity for a bounded analytics/logging use case                                                                                                                                          |
| MongoDB driver 3.x (keep current)       | Out of support; incompatible with current MongoDB server versions                                                                                                                                        |
| Option A — upgrade in place (keep fork) | Pays down technical debt but not pedagogical debt; chess.js fork stays opaque and untestable; fails the teaching mission (see `docs/rebuild-analysis.md`)                                                |
| Option B — rewrite, keep fork           | Clean architecture but fork opacity survives unchanged; the game logic — the most important part for students — stays illegible                                                                          |
| chessops                                | GPL-3.0 license incompatible with BSD-3-Clause; overbuilt for this use case; still requires a custom Clausewitzian layer                                                                                 |
| Fairy-Stockfish / ffish.js              | AI engine, not a rules library; WASM overhead; no concept of information hiding                                                                                                                          |
| node-chess                              | Stale; extensibility model targets piece-movement variants, not fog/friction semantics                                                                                                                   |
