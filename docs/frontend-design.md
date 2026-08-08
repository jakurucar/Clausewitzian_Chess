# Clausewitzian Chess — Frontend Design

Synthesized from: chess site stack research, board library research, framework research, and `docs/game-design.md`. Post-critique revision incorporated inline.

---

## 1. Recommended Stack

**React 18 + Vite + react-chessboard + chess.js + Zustand + Socket.io-client 4.x**

| Component             | Replaces                                           | Reason                                                                                                                                         |
| --------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| React 18              | Vanilla DOM + jQuery show/hide routing             | Component model handles the config panel complexity (12×7 table, reactive state) that broke the monolithic `default.js`                        |
| Vite                  | No build tool                                      | Fast HMR, native ESM, dead simple proxy config for Socket.io WebSocket upgrade                                                                 |
| react-chessboard v5.x | chessboard.js (vendored, dead)                     | Native React, SVG rendering, MIT license, active maintenance (Feb 2026) — takes a `position` prop that maps directly to `visibleFEN`           |
| chess.js              | chess.js (same library, pin version — see §4)      | Move validation, FEN manipulation; keep same version to avoid API breaks                                                                       |
| Zustand               | Scattered `var` globals in `default.js`            | Minimal boilerplate, no provider wrap, singleton-friendly for Socket.io integration; store shape maps cleanly to existing game state variables |
| Socket.io-client 4.x  | socket.io-client 1.2.0 (vendored in `public/lib/`) | Protocol-compatible with Socket.io 4.x server; must upgrade server simultaneously                                                              |

### Why React over the alternatives

**Svelte** is a legitimate contender — chess.com reportedly uses it, it has genuinely elegant reactive stores, and the bundle is smaller. The reason not to use it here is ecosystem, not quality: there is no native chess board component for Svelte. `cm-chessboard` (the best vanilla/Svelte option) must be wrapped imperatively, adding a non-trivial integration surface for a solo developer. React's `react-chessboard` is a first-class component with no wrapper layer. For a project where the board is the centerpiece UI, this gap matters.

**Vue 3** is technically equivalent to React for this use case. Fewer indie multiplayer chess examples exist, and there is no native Vue chess board component.

**Vanilla JS** is what the current codebase is — the 2,486-line `default.js` is the argument against it. The piece config panel alone (12×7 table with controlled inputs, reactive to pieceCapabilities state) is where frameworks stop being overhead and start being load-bearing.

---

## 2. What We're Replacing

| Current                           | Replacement                        | Reason                                                                                                      |
| --------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| jQuery 1.11.1                     | React (native DOM, event handling) | Dead weight; all usage is DOM manipulation and event binding that React handles                             |
| jQuery UI (dialogs)               | react-modal or headlessui          | Invite flow modals, game-over modal                                                                         |
| WinJS 4.0                         | Nothing                            | UI chrome library from Microsoft's Metro era; no meaningful functionality used                              |
| chessboard.js (vendored)          | react-chessboard v5.x              | Unmaintained; no React integration; SVG rendering in react-chessboard is superior                           |
| socket.io-client 1.2.0 (vendored) | socket.io-client 4.x (npm)         | Mismatched with server (1.3.5 → upgrading to 4.x); vendored pattern replaced by npm                         |
| Vanilla DOM manipulation          | React component tree               | Eliminates the CSS show/hide multi-page pattern; replace with proper routing (React Router or manual state) |

---

## 3. Architecture Overview

### Directory structure

```
clausewitzian-chess/
├── app.js                   # Express server (unchanged)
├── public/                  # Current frontend (keep until replacement is complete)
├── dashboard/               # Admin dashboard (keep as-is — see §4)
├── src/                     # New React frontend
│   ├── main.jsx             # Vite entry point
│   ├── App.jsx              # Page router (Login / Lobby / Game)
│   ├── socket.js            # Socket.io singleton
│   ├── store/
│   │   ├── gameStore.js     # actualFEN, visibleFEN, pieceCapabilities, friction state, scores
│   │   ├── lobbyStore.js    # userList, activeGames, pendingInvite
│   │   └── configStore.js   # adminConfig (maxTurns, maxBudget, display toggles)
│   ├── lib/
│   │   ├── fog.js           # getVisibleFEN() — pure utility (see §4 for porting notes)
│   │   ├── rectify.js       # rectifyIllegalMoves() family — pure utility
│   │   └── chess-utils.js   # FEN parsing helpers (fenToGrid, gridToFenPos, etc.)
│   ├── components/
│   │   ├── Board.jsx        # react-chessboard wrapper; receives visibleFEN, handles onDrop
│   │   ├── PieceConfigTable.jsx  # 12×7 data-driven config table
│   │   ├── AdminPanel.jsx   # maxTurns, maxBudget, victory condition, display toggles
│   │   ├── ChatPanel.jsx    # Chat + user list
│   │   ├── FrictionDisplay.jsx  # Current/next friction piece indicators
│   │   ├── ScorePanel.jsx   # vcKing, vcChecks, vcMaterial, vcPieces
│   │   └── modals/
│   │       ├── InviteModal.jsx    # Receive invite (yes/no)
│   │       ├── AwaitingModal.jsx  # Sent invite (rescind option)
│   │       └── GameOverModal.jsx  # Win/lose/both display
│   └── pages/
│       ├── Login.jsx        # Username entry, socket login emit
│       ├── Lobby.jsx        # User list, active games, invite flow
│       └── Game.jsx         # Setup phase + active play
├── vite.config.js
└── package.json
```

### Socket.io as a module singleton

`src/socket.js` creates and exports the socket instance once. Zustand store action files import it directly. Do not put the socket in React context — context causes unnecessary re-renders on every event and complicates the store-first architecture.

```js
// src/socket.js
import { io } from 'socket.io-client';
export const socket = io({ autoConnect: false });
```

Connection is opened in the Login page after the user enters a username: `socket.connect()` then `socket.emit('login', username)`.

### Vite dev proxy

Socket.io requires WebSocket upgrade support in the dev proxy:

```js
// vite.config.js
export default {
  server: {
    proxy: {
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
};
```

### Two board states in Zustand

```js
// src/store/gameStore.js (shape)
{
  actualFEN: string,      // true game state — all move legality computed against this
  visibleFEN: string,     // filtered FEN — what the player sees; board always renders this
  pieceCapabilities: {},  // 12-piece config object, keyed by FEN char
  currentFrictionPiece: string,
  nextFrictionPiece: string,
  scores: { vcKing, vcChecks, vcMaterial, vcPieces },
  playerColor: 'w' | 'b',
  isMyTurn: boolean,
  gameOver: boolean,
}
```

On each `move` Socket.io event, the Zustand action: updates `actualFEN`, calls `getVisibleFEN(actualFEN, pieceCapabilities, playerColor)` from `src/lib/fog.js`, updates `visibleFEN`. The board component subscribes to `visibleFEN` and re-renders.

---

## 4. Key Design Decisions

### Fog-of-war rendering

`react-chessboard` takes a `position` prop (FEN string). Binding `visibleFEN` from Zustand to this prop is the complete rendering integration — the component re-renders whenever `visibleFEN` changes.

The fog filter logic ports to `src/lib/fog.js` as a pure function: `getVisibleFEN(actualFEN, pieceCapabilities, playerColor) → visibleFEN`. The Zustand action that handles the `move` event calls this function.

**Porting risk — chess.js dependency inside fog.js:** The current `getVisibleGrid()` is not a pure FEN transform. The threat-override logic (`showThreatening` / `showThreatened`) calls chess.js internally to determine legal capture moves:

```js
// Inside isThreatening() / isThreatened() in current default.js
var tempGame = new Chess(actualFEN);
var moves = tempGame.moves({ verbose: true });
// checks if any move.to === pieceSquare and move.flags includes 'c'
```

This means `fog.js` must import chess.js and construct temporary `Chess` instances for threat detection. This is not a blocker — it's already how the game works — but the utility function is not purely computational. It carries a chess.js dependency.

**chess.js version pinning — critical:** The current codebase uses chess.js with an older API: `game.in_check()`, `game.move()`, `game.game_over()`, `game.get()`, `game.moves({ verbose: true })`. Chess.js v1.x (released 2023) broke all of these:

| Old API (v0.10.x)            | New API (v1.x)                                         |
| ---------------------------- | ------------------------------------------------------ |
| `game.in_check()`            | `game.inCheck()`                                       |
| `game.game_over()`           | `game.isGameOver()`                                    |
| `game.move(obj)`             | `game.move(obj)` (compatible but return value changed) |
| `game.moves({verbose:true})` | `game.moves({verbose:true})` (compatible)              |

**Recommendation:** Pin chess.js at `0.10.x` for the initial frontend replacement. The API migration to v1.x is a separate, bounded task. Do not combine it with the frontend replacement — the surface area of changes is too large to debug simultaneously.

### Move rectification for hidden pieces

`rectifyIllegalMoves()` and its four subordinate functions (`relaxIllegalPawnMove`, `relaxIllegalHorizontalMove`, `relaxIllegalVerticalMove`, `relaxIllegalDiagonalMove`) are game logic, not UI code. They must be ported to `src/lib/rectify.js` as pure functions called from the `Board` component's `onDrop` handler.

This is load-bearing. Without it, sliding pieces cannot move through fog — any move that crosses a hidden piece snaps back, which breaks the fundamental fog-of-war gameplay. Do not skip or defer this.

### Piece configuration panel

`PieceConfigTable` is a data-driven component. It maps over `pieceCapabilities` (the 12-piece object) and renders a controlled input per cell:

```jsx
// Conceptual shape
const PIECES = ['K', 'Q', 'R', 'B', 'N', 'P', 'k', 'q', 'r', 'b', 'n', 'p'];
const ATTRS = [
  'viewRange',
  'sightStrength',
  'jammingValue',
  'showThreatening',
  'showThreatened',
  'friction',
  'value',
];

function PieceConfigTable() {
  const caps = useGameStore((s) => s.pieceCapabilities);
  // render 12×7 grid of controlled inputs
  // on change: update Zustand, emit configupdate socket event
}
```

Config changes emit `configupdate` as before — the event name and payload shape stay the same.

### Socket.io upgrade sequencing

The server (1.7.4) and client must upgrade together. Socket.io 1.x and 4.x are protocol-incompatible — you cannot have a v4 client talking to a v1.x server.

**However:** You can build and test the React frontend in parallel against the old server by installing `socket.io-client@1.x` from npm (not the vendored file) during development. This lets you scaffold components, stores, and UI without blocking on the server upgrade. The constraint is that the final integration PR must upgrade both sides simultaneously.

Recommended sequence:

1. Scaffold the React app in `src/` using `socket.io-client@1.x` (matching the current server)
2. Build and validate the full frontend against the existing server
3. In a single PR: bump `socket.io` on the server to 4.x, add CORS config, install `socket.io-client@4.x` in the frontend, validate end-to-end

Key server-side changes for Socket.io 4.x:

- Explicit CORS config required: `const io = new Server(server, { cors: { origin: 'http://localhost:5173', methods: ['GET', 'POST'] } })`
- `socket.handshake.auth` replaces `socket.query` for connection metadata
- The 1→4 hop crosses two protocol-breaking boundaries (1→2 and 2→3); the 3→4 hop is API-only. All three hops happen in one version bump when going directly 1→4.

### Modals and dialogs

Replace jQuery UI dialogs with react-modal (MIT, 850 bytes gzipped) or headlessui (Tailwind Labs, MIT). The invite flow requires three modal states: sent invite (awaiting), received invite (accept/deny), game over. All three are straightforward controlled components.

### Dashboard — not out of scope for Socket.io upgrade

The existing `dashboard/` uses the same vendored socket.io-client 1.2.0 as the current frontend. When the server upgrades to Socket.io 4.x, the dashboard breaks — it cannot connect to a v4 server. This must be addressed in the Socket.io upgrade PR, not deferred.

Options:

1. **Minimal fix**: Replace the vendored socket.io-client in `dashboard/dashboard.html` with a CDN link to socket.io-client 4.x and update any changed event API calls. The dashboard is a simple monitoring view — the surface area is small.
2. **Defer the dashboard entirely**: Disconnect it from Socket.io and serve it as a static read-only page (polling a REST endpoint for state). This is more work but makes it independent of the real-time protocol.

Option 1 is recommended: the dashboard is lightweight, and fixing it in the same PR as the Socket.io upgrade keeps the scope bounded and the dashboard operational.

---

## 5. What Stays the Same

These are frozen contracts. Do not change event names, payload shapes, or game logic behavior.

### Socket.io event names

**Server listens for (client emits):**
`error`, `disconnecting`, `disconnect`, `login`, `lobby`, `invite`, `sendinvite`, `inviteaccepted`, `invitedenied`, `inviterescinded`, `readyup`, `resign`, `tolobby`, `gameover`, `move`, `configupdate`, `adminupdate`, `comparescores`, `sendscores`, `kingcapture`

**Server emits to clients:**
`leavelobby`, `opponentdropped`, `logout`, `login`, `joinlobby`, `updategames`, `gameadd`, `resign`, `joingame`, `loginfailure`, `configupdate`, `adminupdate`, `move`, `gameover`, `comparescores`, `sendscores`, `kingcapture`, `readyup`

### Fog-of-war visibility algorithm

The `getVisibleFEN` / `getVisibleGrid` / `runRangeTest` pipeline: Chebyshev-distance range model, sightStrength vs jammingValue interaction, threat-override reveal logic. Port to `src/lib/fog.js`; do not redesign.

### Move rectification

The `rectifyIllegalMoves()` family: pawn, horizontal, vertical, diagonal variants. Port to `src/lib/rectify.js`; do not redesign.

### Piece capability object shape

`pieceCapabilities` keyed by FEN character (`K`, `Q`, `R`, `B`, `N`, `P`, `k`, `q`, `r`, `b`, `n`, `p`), per-piece attributes: `viewRange`, `sightStrength`, `jammingValue`, `showThreatening`, `showThreatened`, `friction`, `value`.

### Game flow

Login → lobby → invite → setup (budget-based, two-rank placement) → play → gameover. All phase transitions are Socket.io event-driven.

### Victory condition mechanic

Four conditions (KINGCAPTURE, THREECHECK, MATERIAL, PIECES), randomized at game start, secret, non-zero-sum. Dual King Capture special case (unlimited turns). Score tracking variables: `vcKing`, `vcChecks`, `vcMaterial`, `vcPieces`.

### Special rules

No castling. Pawn on rank 1/8 gets single-square move only. Promotion always to Queen. Piece placement in setup requires a King.

---

## 6. Migration Sequence

| Step | Work                                                                      | Notes                                                                                                            |
| ---- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1    | Fix root route (`GET /` → `public/index.html`)                            | One-line change in `app.js`; do immediately                                                                      |
| 2    | Refactor DB credentials to `.env`                                         | See `.env.example`; do before any deployment                                                                     |
| 3    | Scaffold React app in `src/` with Vite                                    | Install deps; configure Vite proxy; leave `public/` intact                                                       |
| 4    | Implement socket singleton and Zustand stores                             | Event contracts first; no UI yet; validate events fire correctly against old server using socket.io-client@1.x   |
| 5    | Port `fog.js` and `rectify.js` to `src/lib/`                              | Write unit tests for both — these are pure(-ish) functions; test against known FEN inputs before touching the UI |
| 6    | Implement pages: Login, Lobby, Game shell                                 | Routing, basic layout, socket event wiring                                                                       |
| 7    | Implement board rendering with react-chessboard + fog filter              | Board displays visibleFEN; onDrop calls rectify logic                                                            |
| 8    | Implement piece setup phase                                               | Spare pieces, budget tracking, readyup handshake                                                                 |
| 9    | Implement config panel (PieceConfigTable) and admin panel                 | 12×7 table, configupdate/adminupdate events                                                                      |
| 10   | Implement chat, friction display, score panel, modals                     | Remaining UI surface                                                                                             |
| 11   | Socket.io upgrade PR: server 1.7.4 → 4.x, client 1.x → 4.x, dashboard fix | Single PR; upgrade both sides; validate all event contracts end-to-end                                           |
| 12   | Full game flow validation                                                 | Login → invite → setup → play → gameover; both players; both browsers                                            |
| 13   | Replace `public/` with Vite build output                                  | Delete old frontend; update `app.js` static serve path                                                           |

---

## 7. Open Decisions (for JK to resolve)

**CSS approach** — not yet decided. Three options:

- **Tailwind CSS**: utility-first, excellent for game UI state indicators, panels, and dense layout. No stylesheet management. Larger install footprint.
- **CSS Modules**: scoped styles per component, zero runtime, familiar. More files to manage.
- **Plain CSS**: minimal setup, global scope risk at scale.

Recommendation: Tailwind. Game UIs — dense panels, status indicators, conditional styling based on game state — are exactly the use case where utility-first pays off. The piece config table alone has 84 cells with type-dependent input styles.

**TypeScript** — add TypeScript or stay in JavaScript? Recommendation: yes. The game state types (piece capabilities object shape, FEN strings, socket event payloads, friction state) are complex enough that type errors at the interface between `fog.js`, `rectify.js`, Zustand stores, and the Board component will be hard to catch without types. Add TypeScript from the scaffold step — retrofitting it is painful.

**chess.js version** — as noted in §4, pin to 0.10.x for the initial replacement. Migrating to v1.x is a separate, post-replacement task.

**Mongoose vs raw MongoDB driver** — separate from frontend work; does not block any frontend step. Decide before backend hardening work resumes.
