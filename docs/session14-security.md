# Session 14 — Security Review

**Date:** 2026-05-20  
**Status:** Complete  
**Test count after session:** 1097 (up from 1043)

---

## Summary

Comprehensive security audit and remediation pass. 8 issues identified, 7 fixed in-session. 1 deferred to deployment (Session 17).

---

## Fixes Applied

### 1. npm audit — dependency vulnerabilities resolved

`npm audit fix` patched 5 moderate vulnerabilities:

- `ws` 8.18.3 → 8.20.1 (uninitialized memory disclosure — GHSA-58qx-3vcg-4xpx)
- `engine.io` 6.6.7 → 6.6.8, `engine.io-client` 6.6.4 → 6.6.5 (ws chain)
- `socket.io-adapter` 2.5.6 → 2.5.7 (ws chain)
- `brace-expansion` 5.0.5 → 5.0.6 (DoS via large numeric range — GHSA-jxxr-4gwj-5jf2)

### 2. `dashboardlogin` — requires `DASHBOARD_ENABLED=true` (`app.js:1185`)

Previously any socket could call `dashboardlogin` and receive the full `activeGames` object (all game IDs, player names, board states, settings). Now gated by `process.env.DASHBOARD_ENABLED !== 'true'`. Disabled by default — production deployments must explicitly opt in.

**Why not IP-based localhost check:** Socket.io `socket.handshake.address` reflects the TCP peer, which becomes `127.0.0.1` for _all_ connections when a reverse proxy (nginx/Caddy) is in front — the localhost check would accept everyone. Environment variable is proxy-safe.

### 3. CORS startup guard — fail-closed on missing `CORS_ORIGIN` (`app.js:48`)

Previously: `console.warn` only if `NODE_ENV === 'production'`. Bypass: set `NODE_ENV=staging` and the server starts with `origin: '*'` silently.

Now: throws and refuses to start unless `NODE_ENV` is explicitly `'development'` or `'test'`. All other environments (production, staging, preprod, unset) fail closed. Dev/test still get a warning and fallback to `*`.

### 4. Security headers — Helmet.js added (`app.js:40`)

`helmet()` middleware added with custom CSP:

- `style-src 'self' 'unsafe-inline'` — React and react-chessboard inject inline styles
- `connect-src 'self' ws: wss:` — Socket.io WebSocket upgrade
- `frame-ancestors 'none'` — clickjacking prevention
- `object-src 'none'`, `script-src 'self'`, etc.

### 5. Socket event rate limiting — `isRateLimited()` helper (`app.js:172`)

Per-socket rolling window limiter attached to the socket object (GC'd on disconnect — no external Map leak). Applied to:

- `login`: 10 calls/minute (generous for classroom typos, blocks brute-force)
- `quickmatch`: 5 entries/minute
- `sendchat`: 30 messages/minute

**Known limitation:** Rate state resets on reconnect (new socket object). Persistent IP-based rate limiting requires Redis or similar — deferred to deployment.

### 6. `isValidFenString()` — structural board validation (`app.js:198`)

New helper validates board payloads in `move` and `gameover` before storing or broadcasting:

- Exactly 8 ranks, each summing to exactly 8 squares
- Valid piece/empty characters only
- Side-to-move must be `w` or `b`
- Both kings must be present (kingless FENs throw in chess.js 1.x)
- Length bounded to 100 characters

In `move` handler: invalid board is stripped from the forwarded message (opponent receives move without garbage board), not silently ignored in transit.

### 7. Invite event type guards — `USERNAME_RE` (`app.js:163`)

`USERNAME_RE = /^[a-zA-Z0-9_-]{1,30}$/` extracted as a module-level constant and applied to:

- `sendinvite` (invitee param)
- `inviteaccepted` (inviter param)
- `invitedenied` (inviter param)
- `inviterescinded` (invitee param)

Previously: no type check — object/array/null passed directly to `lobbyUsers[]` lookup.

### 8. `VITE_TEST_MODE` locked to build mode (`vite.config.js`)

`defineConfig` now takes the `mode` parameter and binds `import.meta.env.VITE_TEST_MODE` to `mode === 'test'` via Vite's `define`. No `.env` file can override this at build time:

- `build:client` (default production) → `false` → test globals tree-shaken
- `build:e2e --mode test` → `true` → hooks enabled for Playwright

**Note:** `dev:client` (development mode) also gets `false` — this is intentional. E2E tests must use `build:e2e` output.

---

## Residual Risks (Deferred)

_Updated after pre-Session 15 security pass (2026-05-20). Items marked ✓ are resolved._

| Risk                                                                                  | Severity | Status                                                              |
| ------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------- |
| Rate limit bypass via socket reconnect                                                | Medium   | Session 17 — requires persistent storage                            |
| `activeGames` truth FEN broadcast to lobby users on login via `emitLoginAndJoinLobby` | Medium   | ✓ Fixed — gameadd payload filtered to summary only                  |
| `sendscores` forwarding truth FEN to opponent                                         | Critical | ✓ Fixed — actualFEN stripped from relay                             |
| `sendscores` client-fabricated FEN as spectator truth                                 | Medium   | ✓ Fixed — game.board takes priority                                 |
| `inviterescinded` ownership check                                                     | Low      | ✓ Fixed — ownership guard added                                     |
| `invitedenied` no pending check                                                       | Medium   | ✓ Fixed — pending invite required                                   |
| `readyup` startFEN unvalidated                                                        | High     | ✓ Fixed — isValidFenString applied                                  |
| Turn enforcement skipped when board=null                                              | High     | ✓ Fixed — server-side currentTurn field                             |
| Move handler no piece color check                                                     | High     | ✓ Fixed — pieceAtSquare() FEN parsing                               |
| `kingcapture` client-asserted                                                         | High     | ✓ Fixed — game.board king presence check                            |
| `gameover` vcMetrics unvalidated                                                      | High     | ✓ Fixed — type validation + clientAsserted flag                     |
| `isValidFenString` requires kings (breaks king capture end state)                     | High     | ✓ Fixed — king requirement removed                                  |
| Dashboard (`dashboardlogin`) full state dump                                          | Critical | ✓ Fixed — dashboard removed entirely                                |
| Self-spectating via second tab                                                        | Medium   | ✓ Mitigated — username + IP guard; SPECTATOR_FINGERPRINT_CHECK flag |
| MongoDB plaintext `mongodb://` (no TLS)                                               | Medium   | Session 17–18 (deployment prep)                                     |
| `settingsUpdate` pieceCapabilities applied before consent                             | Low      | Accepted — marks system gates game start; fog is client-side        |
| Move rate limit state resets on reconnect                                             | Medium   | Session 17 — requires persistent storage                            |

---

## Test Coverage

New tests added to `src/test/server-integration.test.ts`:

- `isValidFenString — unit`: 23 tests (valid FENs, type rejections, rank count, square sum, king presence, side-to-move)
- `isRateLimited — unit`: 9 tests (limit behavior, key isolation, window expiry)
- `USERNAME_RE — unit`: 17 tests (valid usernames, injection attempts)
- `dashboardlogin — DASHBOARD_ENABLED guard`: 2 new tests (disabled by default, disabled when false)
- `move — board FEN validation`: 3 tests (valid forwarded intact, garbage stripped, 'start' stripped)

Total: 1097 tests passing (up from 1043).

---

## Files Changed

| File                                  | Change                                                                                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `app.js`                              | Helmet, CORS guard, dashboardlogin gate, isRateLimited, isValidFenString, USERNAME_RE, invite guards, board validation in move/gameover |
| `vite.config.js`                      | VITE_TEST_MODE locked to mode                                                                                                           |
| `package.json` / `package-lock.json`  | helm@1.x added; 5 transitive dep patches                                                                                                |
| `src/test/server-integration.test.ts` | 54 new tests + 1 pre-existing fix (fake FEN 'fen1')                                                                                     |
