# Tech Stack Decision — Clausewitzian Chess

## Decision Date
2026-05-01

## Summary
The full-stack redesign replaces the jQuery/WinJS frontend with React 19 + Vite, upgrades Socket.io from 1.3.5 to 4.x on both server and client simultaneously, and modernizes the backend from Express 4.10.2 to Express 5. MongoDB stays on the raw driver but upgrades from 3.x to 6.x with a bounded audit of deprecated method calls. The chess.js fork is fully compatible with this stack and requires no changes — only a two-line ES module shim is needed for Vite integration. The application-level Socket.io event contract (all named events and payloads) is unchanged throughout.

---

## Decisions

### Frontend
**Chosen:** React 19 + Vite + react-chessboard

**Rationale:** react-chessboard has no chess.js peer dependency — it is a pure render component that accepts FEN or piece maps and fires move callbacks. This means the chess.js fork owns all game logic and react-chessboard owns only the visual board with zero API surface tension between them. React 19 is required by react-chessboard's declared peer dependency (`react ^19.0.0, react-dom ^19.0.0`). Vite is the standard build tool for React projects and integrates cleanly with the chess.js fork via a minimal shim.

**Key constraint:** React 19 is a hard requirement — react-chessboard's `peerDependencies` specify `react ^19.0.0`. Do not downgrade.

**chess.js integration:** The fork is UMD-style (`var Chess = function(...)`) and does not export via ESM. Add two lines to the bottom of `public/lib/chess.js` (or a copy at `src/lib/chess.js`):
```js
// Added for Vite/ESM compatibility — do not remove
export { Chess };
export default Chess;
```
Then import normally: `import Chess from './lib/chess.js'`. If the fork file must remain unmodified (e.g., to preserve diff clarity against the original), create a thin adapter instead:
```js
// src/lib/chess-adapter.js
import chessUrl from './chess.js?url';
// side-effect script load, then re-export the global
export { Chess } from './chess.js';
```
In practice the two-line append is the least complex path.

**State management:** Zustand. Game state for a real-time multiplayer app — board position, fog overlay, lobby player list, invite flow state, active timers — benefits from Zustand's flat store model and selector-based subscriptions. Context + useReducer works but produces boilerplate at this state surface area. Redux is overkill. Recommended store shape: `gameSlice`, `lobbySlice`, `connectionSlice`.

**Build tooling:** Standard Vite React plugin (`@vitejs/plugin-react`). No special Vite config needed for the chess.js shim if the two-line append approach is used. For dev, Vite runs on `localhost:5173`; configure CORS on Express and Socket.io server to allow that origin during development.

---

### Real-time Connection
**Chosen:** Socket.io 4.x (server upgrade from 1.3.5; new client via socket.io-client 4.x)

**Rationale:** Socket.io 4.x provides native named events, rooms, and broadcast — a direct match for the existing 20+ event contract with zero payload changes needed. Connection State Recovery (4.6+) buffers missed events during disconnections, which is directly useful for a mid-game reconnect scenario. The 1.x→4.x protocol break (EIO=3→EIO=4) means the old jQuery client stops working the moment the server upgrades — this is acceptable because the frontend is being fully replaced simultaneously.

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
  cors: { origin: 'http://localhost:5173', methods: ['GET', 'POST'] }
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
Register listeners in `useEffect` only, always clean up on unmount.

**Alternatives considered:**
- **Raw WebSocket (ws/uWS):** No named events, rooms, or reconnection built in — would require rebuilding the entire dispatch layer. No benefit for this event load.
- **tRPC + WebSockets:** RPC+subscription model mismatches the symmetric broadcast pattern; requires TypeScript on the backend to deliver its core value proposition.
- **SSE + REST:** Server-to-client only — fundamentally incompatible with bidirectional game events.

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

## chess.js Fork Audit
**File:** `public/lib/chess.js`
**Status:** Compatible — no changes required to the fork itself

**Custom APIs (relative to upstream chess.js 0.x):**
- `game_over(trigger=false)` — rewritten as a move-limit checker; does not detect checkmate. Returns true when the move counter reaches the configured maximum (or when `trigger=true` is passed to force the condition). This is the core Clausewitzian rule enforcement.
- `set_max_move_number(max_num)` — sets the move limit ceiling that `game_over()` checks against. Called during game configuration/setup.
- `get_move_number()` — returns the current move count. Used by the frontend to display game progress and by `game_over()` internally.
- `move("pass")` — routes to internal `make_move_pass()` to execute a pass turn. The upstream chess.js does not support passing; this is a Clausewitzian variant rule.

**react-chessboard compatibility:** react-chessboard declares no chess.js peer dependency — it is a pure visual component. It accepts position as FEN string or piece square map and fires callbacks on move attempts; the calling code passes those attempts to the chess.js fork for validation. There is no version coupling.

**Integration note:** The fork is UMD-style and does not export via ESM. Append `export { Chess }; export default Chess;` to the fork file (or a copy at `src/lib/chess.js`) to enable standard Vite imports. Two lines; non-breaking; no logic changes.

---

## Migration Sequence

1. **Audit `database/mongo.js` for deprecated method calls** — identify all `insert`, `update`, `remove` usages before touching any packages. This is a read-only audit step.
2. **Upgrade Express 4 → 5** — drop-in upgrade; patch the handful of breaking changes in `app.js` (root route fix lands here). Verify the server boots and dashboard route works.
3. **Upgrade MongoDB driver 3.x → 6.x** — apply the method name fixes identified in step 1. The server must remain functional throughout.
4. **Upgrade Socket.io server 1.3.5 → 4.x** — patch `app.js` for the breaking changes listed above (async join/leave, Set-based rooms, immutable io.to() return, allSockets). **Do not deploy this upgrade without the frontend replacement ready** — the 1.x client breaks the moment the server goes to 4.x (protocol incompatibility).
5. **Build React 19 + Vite frontend** — scaffold the new `src/` directory, add the chess.js shim, implement socket.io-client 4.x with the singleton+hook pattern, implement Zustand stores, build all UI surfaces.
6. **Deploy steps 4 + 5 together** — Socket.io server upgrade and new React client land in the same deployment. The old jQuery frontend is removed. Configure Express to serve Vite's `dist/` output as static files.
7. **Remove `public/` legacy files** — after confirming the new frontend is stable. Dashboard at `/dashboard/` is untouched throughout.

**Rationale for this order:** Backend hardening (steps 1–3) is safe to ship incrementally and gives a stable modern server to develop the frontend against. Steps 4 and 6 are coupled by the Socket.io protocol break and must land together. Frontend development (step 5) can proceed in parallel with step 3 once step 2 is complete.

---

## Open Decisions (not resolved by this document)

- [ ] **Mongoose ODM:** Stay on raw MongoDB driver or add Mongoose? Current position: raw driver is sufficient and no ODM is added. Revisit only if schema validation or model-level business logic grows beyond what the raw driver handles cleanly.
- [ ] **TypeScript on the backend:** If/when TypeScript is introduced to the backend, re-evaluate Fastify vs. Express 5 (see Backend section: Revisit condition).
- [ ] **In-memory state persistence:** `lobbyUsers`, `users`, `activeGames` are lost on server restart. Out of scope for this redesign — must be explicitly added to goals before any work begins.
- [ ] **Test coverage:** No tests exist anywhere in the codebase. Adding tests is not in the current goals but should be addressed before any future feature work.

---

## Rejected Alternatives

| Option | Rejected Because |
|--------|-----------------|
| chessboard.jsx (board component) | Unmaintained |
| react-chess | Lacks customization surface for fog-of-war piece/overlay rendering |
| cm-chessboard | Vanilla JS — no React integration |
| Redux (state management) | Overkill for this state surface area; Zustand is sufficient |
| Context + useReducer (state management) | Produces excessive boilerplate at this scale |
| Raw WebSocket (ws/uWS) | No named events, rooms, or reconnection built in; full dispatch layer rebuild for no gain |
| tRPC + WebSockets | RPC+subscription model mismatches symmetric broadcast; requires TypeScript backend for core value |
| SSE + REST | Server-to-client only; incompatible with bidirectional game events |
| Fastify | Advantages (schema validation, TypeScript types) don't apply to this thin HTTP surface; revisit if TypeScript reaches backend |
| Hono | Multi-runtime portability is irrelevant for a persistent Node/MongoDB/WebSocket process |
| Mongoose ODM | Unnecessary complexity for a bounded analytics/logging use case |
| MongoDB driver 3.x (keep current) | Out of support; incompatible with current MongoDB server versions |
