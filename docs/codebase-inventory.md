# Clausewitzian Chess — Codebase Inventory

Last updated: 2026-04-29

---

## 1. Project Overview

Clausewitzian Chess is a fog-of-war and friction variant of chess, playable in real time by two players. It originated as a DARPA-funded research prototype developed at MIT (Air Force Contract FA8702-15-D-0001), released under BSD-3-Clause. The game design — rules, victory conditions, fog logic, piece budgets — is stable and not under active change.

The current effort is a personal fork modernization with two goals:

1. **Frontend replacement** — rewrite `public/` entirely; stack not yet chosen (React / Vue / vanilla — decide before work begins)
2. **Backend hardening** — dependency upgrades, environment variable refactor, route fixes

**Stack:** Node 20 / Express 4.16.4 / Socket.io 1.7.4 / MongoDB 3.x / no ODM

---

## 2. Directory & File Tree

```
clausewitzian-chess/
├── app.js                          # Main server entry point (499 lines)
├── package.json
├── .env.example                    # Required env var template
├── .gitignore
├── .nvmrc                          # Node version: 20
├── .eslintrc.json
├── .prettierrc
├── .eslintignore
├── .prettierignore
├── Procfile                        # Heroku: web: node app.js
├── README.md
├── CLAUDE.md                       # Project-level Claude Code instructions
├── dbconfig.js                     # One-time MongoDB user setup (mongosh script)
├── dbconfig.bat
├── npminstall.bat
├── startapp_node.bat
├── startapp_pm2.bat
├── stopapp_pm2.bat
├── restartapp_pm2.bat
├── monitorapp_pm2.bat
├── pm2install.bat
├── startdb.bat
├── checknode.bat
├── Clausewitzian_Chess_v6.pdf      # Original research paper / game spec
│
├── public/                         # Game frontend (to be replaced)
│   ├── index.html                  # 367 lines; 3 show/hide pages
│   ├── default.js                  # 2,486 lines; all client logic
│   ├── default.css                 # 237 lines
│   ├── img/                        # Game images (chess pieces, etc.)
│   └── lib/                        # Vendored frontend dependencies
│       ├── chess.js
│       ├── chess.min.js
│       ├── chessboard-0.3.0.js
│       ├── chessboard-0.3.0.min.js
│       ├── chessboard-0.3.0.css
│       ├── jquery-1.11.1.js
│       ├── jquery-ui-1.12.1.js
│       ├── jquery-ui-1.12.1.css
│       ├── socket.io-1.2.0.js      # Mismatched with server (1.7.4)
│       └── WinJS.4.0/             # Windows-era UI framework
│
├── dashboard/                      # Admin/spectator view (not in frontend replacement scope)
│   ├── dashboard.html
│   ├── dashboard.js
│   └── dashboard.css
│
├── database/
│   ├── mongo.js                    # MongoClient connection + collection writes
│   └── README.md                   # MongoDB setup instructions (written 2019)
│
├── docs/
│   └── codebase-inventory.md       # This file
│
├── .github/
│   └── workflows/
│       └── security-review.yml     # Claude Code security review on PRs
│
└── .claude/
    └── settings.local.json         # Claude Code permissions for this project
```

---

## 3. NPM Scripts & Dependencies

### Scripts

| Script     | Command                    |
| ---------- | -------------------------- |
| `start`    | `node app.js`              |
| `dev`      | `nodemon app.js`           |
| `lint`     | `eslint .`                 |
| `lint:fix` | `eslint . --fix`           |
| `format`   | `prettier --write .`       |
| `test`     | _(no-op — no tests exist)_ |

### Production Dependencies

| Package   | Declared | Resolved      |
| --------- | -------- | ------------- |
| express   | ^4.10.2  | 4.16.4        |
| mongodb   | ^3.2.3   | 3.x           |
| socket.io | ^1.3.5   | 1.7.4         |
| uuid      | 3.3.2    | 3.3.2         |
| dotenv    | latest   | (newly added) |

### Dev Dependencies

| Package  | Version |
| -------- | ------- |
| eslint   | ^8.57.0 |
| prettier | ^3.2.5  |

---

## 4. Express Routes

| Method | Path          | Handler                           |
| ------ | ------------- | --------------------------------- |
| GET    | `/`           | Serves `public/index.html`        |
| GET    | `/dashboard/` | Serves `dashboard/dashboard.html` |
| Static | —             | `express.static('public')`        |
| Static | —             | `express.static('dashboard')`     |

> Note: The `GET /` route was broken on initial clone (served non-existent `public/default.html`). Fixed 2026-04-29.

All gameplay communication is Socket.io — there is no REST API.

---

## 5. Socket.io Event Map

### Server Listens For (`socket.on(...)`)

| Event             | Description                   |
| ----------------- | ----------------------------- |
| `error`           | Socket error handler          |
| `disconnecting`   | Client about to disconnect    |
| `disconnect`      | Client disconnected           |
| `login`           | User login                    |
| `lobby`           | User joins lobby              |
| `invite`          | Player invites another        |
| `sendinvite`      | Sends the invite to recipient |
| `inviteaccepted`  | Recipient accepted invite     |
| `invitedenied`    | Recipient denied invite       |
| `inviterescinded` | Inviter cancelled invite      |
| `readyup`         | Player signals ready to start |
| `resign`          | Player resigns                |
| `tolobby`         | Player returns to lobby       |
| `gameover`        | Game end signal               |
| `move`            | Player submits a move         |
| `configupdate`    | Piece configuration change    |
| `adminupdate`     | Admin config change           |
| `comparescores`   | Score comparison request      |
| `sendscores`      | Send scores to opponent       |
| `kingcapture`     | King capture event            |
| `sendchat`        | Player sends chat message     |
| `broadcastchat`   | Broadcasts chat to game room  |
| `dashboardlogin`  | Dashboard client connects     |

### Server Emits (`socket.emit(...)` / `socket.broadcast.emit(...)` / `io.emit(...)`)

| Event             | Description                           |
| ----------------- | ------------------------------------- |
| `login`           | Login success confirmation            |
| `loginfailure`    | Login rejected                        |
| `joinlobby`       | Player added to lobby                 |
| `leavelobby`      | Player removed from lobby             |
| `invitereceived`  | Invite delivered to recipient         |
| `inviteaccepted`  | Invite accept forwarded to inviter    |
| `invitedenied`    | Invite denial forwarded to inviter    |
| `inviterescinded` | Rescission forwarded to recipient     |
| `joingame`        | Both players enter game               |
| `gameadd`         | New game added to active list         |
| `opponentdropped` | Opponent disconnected mid-game        |
| `logout`          | Player logged out                     |
| `move`            | Move forwarded to opponent            |
| `gameover`        | Game over signal                      |
| `resign`          | Resignation forwarded to opponent     |
| `readyup`         | Ready signal forwarded                |
| `configupdate`    | Piece config forwarded                |
| `adminupdate`     | Admin config forwarded                |
| `comparescores`   | Score comparison forwarded            |
| `sendscores`      | Scores forwarded                      |
| `kingcapture`     | King capture forwarded                |
| `broadcastchat`   | Chat message forwarded to room        |
| `updategames`     | Active games list pushed to dashboard |
| `dashboardlogin`  | Dashboard login confirmed             |

---

## 6. In-Memory State

```js
let lobbyUsers = {}; // userId → socket
let users = {}; // userId → { userId, games: { gameId: gameId } }
let activeGames = {}; // gameId → { id, board (FEN), users: { white, black } }
```

All state is lost on server restart. Persistence is out of scope unless explicitly added to project goals.

---

## 7. MongoDB Collections

Connection via `database/mongo.js` — raw MongoClient, no ODM. Credentials read from environment variables.

| Collection       | Purpose                        |
| ---------------- | ------------------------------ |
| `login`          | User login events              |
| `disconnect`     | Disconnect events              |
| `initiatinggame` | Game creation events           |
| `startgame`      | Game started events            |
| `moves`          | All moves (replay / analytics) |
| `gameover`       | Game end events                |
| `resign`         | Resignation events             |
| `readyup`        | Ready signal events            |
| `configupdate`   | Piece configuration changes    |
| `adminupdate`    | Admin configuration changes    |
| `chat`           | Chat messages                  |
| `errors`         | Server error logs              |

MongoDB is append-only event logging. It does not recover full game state — `activeGames` is authoritative during a session.

---

## 8. Environment Variables

Defined in `.env.example`. All required variables must be present in `.env` (not committed).

| Variable  | Default     | Description           |
| --------- | ----------- | --------------------- |
| `DB_HOST` | `localhost` | MongoDB host          |
| `DB_PORT` | `27017`     | MongoDB port          |
| `DB_USER` | —           | MongoDB username      |
| `DB_PASS` | —           | MongoDB password      |
| `DB_NAME` | `dcchess`   | MongoDB database name |
| `PORT`    | `3000`      | Express server port   |

---

## 9. Frontend Architecture (Current — To Be Replaced)

### Structure

`public/index.html` is a single HTML file with three logical pages controlled by CSS `display` toggling:

| Page ID       | Purpose                        |
| ------------- | ------------------------------ |
| `#page-login` | Username entry                 |
| `#page-lobby` | Active users, invite flow      |
| `#page-game`  | Chessboard, piece config, chat |

All client logic lives in `public/default.js` (2,486 lines), structured as an IIFE initialized via `WinJS.UI.processAll()`.

### Key Client State Variables

| Variable            | Description                                    |
| ------------------- | ---------------------------------------------- |
| `actualFEN`         | True board state (all pieces)                  |
| `visibleFEN`        | Fog-filtered board state shown to player       |
| `pieceCapabilities` | Per-piece config object (range, jamming, etc.) |
| `playerColor`       | `'white'` or `'black'`                         |
| `username`          | Current player's username                      |
| `activeGames`       | Map of active game objects                     |
| `lobbyUsers`        | List of users in lobby                         |

### Fog-of-War

Visibility calculated client-side after every move via `getVisibleFEN()`:

- Chebyshev distance determines `viewRange` per piece
- `sightStrength` vs `jammingValue` determines whether a piece can be seen through interference
- Flags: `showThreatening` (show pieces that attack your pieces), `showThreatened` (show pieces your pieces attack)

### Game Rules

| Setting        | Default                  |
| -------------- | ------------------------ |
| Max turns      | 20                       |
| Piece budget   | 42                       |
| Pawn promotion | Always queen (hardcoded) |

**Victory conditions** (randomized per player at game start):

| Condition     | Description                         |
| ------------- | ----------------------------------- |
| `KINGCAPTURE` | Capture the opponent's king         |
| `THREECHECK`  | Put opponent in check 3 times       |
| `MATERIAL`    | Accumulate material score threshold |
| `PIECES`      | Capture a target number of pieces   |

### Setup Phase

Drag-drop piece placement before game starts. Budget tracked per piece type. Players do not see each other's setup.

### Vendored Libraries

| Library             | Version | Notes                                                                                                                                                                                             |
| ------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| chess.js            | —       | **Modified** — not the standard npm package. Custom edits enforce Clausewitzian Chess rules (fog-of-war, jamming, friction). Do not replace with the upstream library without auditing the delta. |
| chessboard-0.3.0.js | 0.3.0   | Board rendering                                                                                                                                                                                   |
| jQuery              | 1.11.1  | EOL; removal is part of frontend replacement                                                                                                                                                      |
| jQuery UI           | 1.12.1  | Drag-drop in setup phase                                                                                                                                                                          |
| socket.io           | 1.2.0   | **Mismatched with server (1.7.4)**                                                                                                                                                                |
| WinJS               | 4.0     | Windows-era UI framework; unnecessary in modern web                                                                                                                                               |

---

## 10. Dashboard

| File                       | Description                                               |
| -------------------------- | --------------------------------------------------------- |
| `dashboard/dashboard.html` | Admin/spectator view of all active games                  |
| `dashboard/dashboard.js`   | Connects via Socket.io; renders live chessboard.js boards |
| `dashboard/dashboard.css`  | Dashboard styles                                          |

The dashboard is a separate surface from the main game frontend. It is not in scope for the frontend replacement. It uses its own `dashboardlogin` / `updategames` Socket.io events.

---

## 11. Known Issues & Tech Debt

### Critical

| Issue             | Detail                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Express version   | 4.16.4 — should upgrade to 5.x                                                                                                  |
| Socket.io version | Server 1.7.4 / client 1.2.0 — both ancient, mismatched; upgrade to 4.x must update both sides simultaneously or protocol breaks |
| MongoDB driver    | 3.x — should upgrade to 6.x (or add Mongoose ODM)                                                                               |
| No tests          | `test` script is a no-op; no test files exist anywhere                                                                          |

### Lower Priority

| Issue                  | Detail                                                         |
| ---------------------- | -------------------------------------------------------------- |
| WinJS 4.0              | Windows-era framework; removed as part of frontend replacement |
| jQuery 1.11.1          | EOL; removed as part of frontend replacement                   |
| In-memory state        | Lost on server restart — out of scope                          |
| No TypeScript          | Consider adding when frontend stack is chosen                  |
| Minimal error handling | Multiple `TODO` comments in `app.js`                           |
| Pawn promotion         | Hardcoded to queen — no promotion choice                       |
| No spectating          | Multiple `TODO` comments in `app.js` and `default.js`          |

### Fixed (2026-04-29)

| Issue                                             | Fix                                        |
| ------------------------------------------------- | ------------------------------------------ |
| `GET /` served non-existent `public/default.html` | Route updated to serve `public/index.html` |
| DB credentials hardcoded in `database/mongo.js`   | Moved to `.env` via `dotenv`               |

---

## 12. Deployment & Scripts

### Heroku

```
Procfile: web: node app.js
```

### Windows `.bat` Scripts

| Script               | Purpose                       |
| -------------------- | ----------------------------- |
| `npminstall.bat`     | `npm install`                 |
| `startapp_node.bat`  | `node app.js`                 |
| `startapp_pm2.bat`   | Start via pm2                 |
| `stopapp_pm2.bat`    | Stop pm2 process              |
| `restartapp_pm2.bat` | Restart pm2 process           |
| `monitorapp_pm2.bat` | pm2 monit                     |
| `pm2install.bat`     | `npm install -g pm2`          |
| `startdb.bat`        | Start local MongoDB           |
| `dbconfig.bat`       | Run `dbconfig.js` via mongosh |
| `checknode.bat`      | Print Node version            |

### Local Dev

```bash
# Requires Node 20+, MongoDB running locally
npm install
node app.js
# → http://localhost:3000
```

MongoDB user setup: see `database/README.md` (written 2019 — verify commands against current MongoDB).

---

## 13. Tooling & Config

### ESLint (`.eslintrc.json`)

| Setting          | Value                        |
| ---------------- | ---------------------------- |
| Environments     | `node`, `commonjs`, `es2020` |
| Extends          | `eslint:recommended`         |
| `no-unused-vars` | `warn`                       |
| `no-console`     | `off`                        |

### Prettier (`.prettierrc`)

| Setting         | Value  |
| --------------- | ------ |
| `semi`          | `true` |
| `singleQuote`   | `true` |
| `tabWidth`      | `2`    |
| `trailingComma` | `es5`  |
| `printWidth`    | `100`  |

### Node

- Required: `>=20.0.0`
- `.nvmrc`: `20`

### GitHub Actions

- `security-review.yml` — runs `anthropics/claude-code-security-review@main` on every pull request

---

## 14. Open Decisions

| Decision                               | Status                                                                                                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend stack (React / Vue / vanilla) | Not decided — ask JK before starting frontend work                                                                                                                   |
| Mongoose ODM vs raw MongoDB driver     | Not decided                                                                                                                                                          |
| Socket.io upgrade strategy             | Must coordinate server + client upgrade together; plan before starting                                                                                               |
| Full tech stack scope                  | **Entire stack is up for redesign** — Express, Socket.io, MongoDB driver, and frontend are all candidates for replacement. No component should be treated as locked. |

---

## 15. License

BSD-3-Clause. DARPA-funded (Air Force Contract FA8702-15-D-0001). Distribution unlimited — approved for public release.
