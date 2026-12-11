# Clausewitzian Chess

[![License: BSD-3-Clause](https://img.shields.io/badge/License-BSD%203--Clause-blue.svg)](LICENSE)
[![Node: >=24](https://img.shields.io/badge/Node-%3E%3D24-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg?logo=react&logoColor=white)](https://react.dev/)
[![Socket.io](https://img.shields.io/badge/Socket.io-4.x-010101.svg?logo=socket.io&logoColor=white)](https://socket.io/)
[![MongoDB](https://img.shields.io/badge/MongoDB-7.x-47A248.svg?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-game%20logic-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)

A fog and friction chess variant — two players, real-time, in the browser. Standard chess rules are broken in deliberate and instructive ways.

---

## Table of Contents

- [Screenshots](#screenshots)
- [What This Is](#what-this-is)
- [Game Mechanics](#game-mechanics)
  - [Fog](#fog)
  - [Friction](#friction)
  - [Force Composition](#force-composition)
  - [Asymmetric Victory Conditions](#asymmetric-victory-conditions)
- [The Clausewitz Connection](#the-clausewitz-connection)
- [MIT LL EduCATE Curriculum](#mit-ll-educate-curriculum)
- [Local Setup](#local-setup)
- [Watching Games](#watching-games)
- [Computer Opponents](#computer-opponents)
- [Adding a Chess Engine](#adding-a-chess-engine)
- [Future Extensions](#future-extensions)
- [Contributing](#contributing)
- [License](#license)

---

## Screenshots

> _Screenshots coming — run the server locally and grab one from `/play` and `/spectator`._

---

## What This Is

Clausewitzian Chess is a two-player, browser-based chess variant originally built at MIT Lincoln Laboratory for the DARPA CASCADE program. It is not a polished game — it is an engineering research prototype that uses chess as a substrate for exploring concepts from military theory and complex systems.

The core idea: chess is a perfect-information game with deterministic outcomes. Real-world decision-making under conflict is none of those things. This variant removes the comfortable certainties one at a time.

**What changes from standard chess:**

- You can only see pieces within your visibility range
- One piece type per turn is randomly blocked from moving
- Each player picks their starting pieces and layout from a point budget
- Each player gets a secret, randomly assigned victory condition — and the game is non-zero-sum

**What does not change:**

- The board, the piece movement rules, and the turn structure are standard chess
- The game uses pseudo-legal moves — check is not enforced, and kings are captured like any other piece. This is intentional: it prevents check status from leaking information about hidden board state and keeps game-over conditions explicit

This codebase is a full rewrite of the original prototype: React 19 frontend, TypeScript game logic, Express 5 / Socket.io 4.x / MongoDB 7.x backend.

---

## Game Mechanics

### Fog

You cannot see the entire board. Each of your pieces has a **view range** (Chebyshev distance — the square neighborhood around the piece). Opponent pieces outside any of your pieces' view ranges are hidden — they do not appear on the board at all.

Default ranges: pawns see 2 squares away, all other pieces see 1 square away. Both players can configure these values before the game starts.

Additional visibility modifiers:

- **Jamming** — some pieces can reduce the effective sight range of nearby enemy observers
- **Threat reveal** — a piece can be configured to become visible when it is attacking one of your pieces (or when one of your pieces can capture it), regardless of range

When you move a sliding piece (rook, bishop, queen) through fog, you might run into a hidden enemy piece. The game does not snap back — the piece advances to the square just in front of the blocker instead. You learn something about the board by running into it.

### Friction

Each turn, one piece type is randomly selected as the **friction piece**. All of your pieces of that type are blocked from moving that turn. You can still pick them up, drag them across the board, and release them — the move is rejected at the drop point. This is a deliberate design choice: the disruption happens at the moment of commitment, not before it.

The friction piece for the current turn and the next turn are shown below the board. You can configure whether to display these indicators.

Friction models the inability to execute an order as desired: lost communications, coordination failures, unexpected contingencies. Playtesting found this to be the most immediately frustrating mechanic — which was taken as a sign that it was working.

### Force Composition

Before the game starts, both players build their army. Each player has a **point budget** (default 42) and places pieces on their back two ranks. Piece costs are standard chess material values: pawn = 1, knight = 3, bishop = 3, rook = 5, queen = 9, king = 2.

You must place at least one king. Blank boards default to the standard chess starting arrangement.

This replaces the fixed starting position and models _composition_ — players design their force before deploying it. Setup happens in real time; a chat channel is available during this phase.

### Asymmetric Victory Conditions

Each player is randomly assigned one of four secret victory conditions at game start. You do not know your opponent's condition. The game is **non-zero-sum**: both players can win, both can lose, or outcomes can differ.

| Condition         | Win Criteria                                                               |
| ----------------- | -------------------------------------------------------------------------- |
| **King Capture**  | Physically capture the opponent's king                                     |
| **Three Check**   | Put the opponent's king in check 3 or more times                           |
| **Most Material** | Capture more total material value than your opponent when the game ends    |
| **Most Pieces**   | Capture more total pieces (by count) than your opponent when the game ends |

The game ends when the turn limit is reached (default 20 turns) or either player resigns. Kings are captured like any other piece — if both players draw King Capture, the turn limit is removed entirely and the game runs until one king falls.

Score values are tracked and optionally shared with your opponent during play. The victory condition itself is never revealed until the game ends.

---

## The Clausewitz Connection

The game is named after Carl von Clausewitz, the Prussian general whose 1832 treatise _On War_ remains a foundational text in military theory. Clausewitz described three conditions that separate real conflict from idealized models:

> **Fog of war** — hidden or uncertain information about friendly and adversary forces  
> **Friction** — the gap between intended and executed action  
> **Chance** — the unpredictable element present in all conflict

The DARPA CASCADE program (Complex Adaptive System Composition and Design Environment) that funded this work was interested in modeling systems-of-systems behavior — large, interdependent systems where actors have incomplete information, imperfect execution, and conflicting goals. Earlier CASCADE wargames assumed perfect communications, instantaneous order execution, and complete world-state knowledge.

Clausewitzian Chess was built to remove those assumptions and make the consequences playable.

From the original research findings: players held capable pieces in reserve under fog uncertainty (mirroring how military operations hold critical assets until area security is established), adapted strategies when friction blocked planned moves, and behaved differently based on their secret victory condition — including attempting to deduce and disrupt the opponent's condition from their move patterns.

---

## MIT LL EduCATE Curriculum

This game is used in MIT Lincoln Laboratory's **EduCATE** (Education through Computation, Algorithms, and Technology in Engineering) program, which teaches systems-of-systems reasoning to students in the top high school / early college range.

The game is a classroom tool, not a competitive platform. The concepts it embeds — operating under uncertainty, adapting plans when execution fails, reasoning about an adversary with different objectives — are transferable to engineering, logistics, and policy contexts.

**How it works in the classroom:**

Students play the game first, then analyze what happened. The mechanics surface naturally: Why did you move that piece into fog? What did you do when friction blocked your rook? Did you ever figure out your opponent's victory condition?

The game produces experiences that are easy to discuss and hard to manufacture in a lecture hall.

**This codebase is the platform that runs it.** Students contribute code as part of the curriculum — see [Contributing](#contributing) below.

---

## Local Setup

**Prerequisites:**

- Node.js 24 or newer
- MongoDB running locally (7.x recommended)

**Step 1 — Clone and install dependencies:**

```bash
git clone https://github.com/jakurucar/Clausewitzian_Chess.git
cd Clausewitzian_Chess
npm install
```

**Step 2 — Configure environment variables:**

```bash
cp .env.example .env
```

Open `.env` and fill in your MongoDB credentials. At minimum you need `DB_USER` and `DB_PASS`. All variables are documented in `.env.example`, including optional settings for port, CORS, TLS, and proxy.

**Step 3 — Set up MongoDB:**

MongoDB must be running before the server starts. For local development:

```bash
# Ubuntu/Debian
sudo apt install mongodb
sudo systemctl start mongodb

# macOS (Homebrew)
brew install mongodb-community
brew services start mongodb-community

# Windows
# See: https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-windows/
```

Then create the database user. Connect to the Mongo shell and run:

```javascript
use dcchess;
db.createUser({
  user: "mongouser",
  pwd: "mongopass",
  roles: [{ role: "readWrite", db: "dcchess" }]
});
```

Use credentials that match what you put in `.env`. Full details in [`database/README.md`](database/README.md).

**Step 4 — Build, then start the server:**

```bash
npm run build      # client bundle (vite) + server-side rules engine (tsc), both into dist/
npm start          # runs node app.js — does not build
```

`npm start` won't build for you. The server needs both halves of `dist/`: the client bundle and the compiled rules engine it uses to validate moves. In production it refuses to start if either is missing.

The server starts at [http://localhost:3000](http://localhost:3000).

Open two browser tabs (or two browsers) and log in with different usernames to play a game against yourself.

**Running tests:**

```bash
npm test                  # unit + server integration tests (Vitest); no MongoDB needed
npm run build:e2e         # build with test mode enabled (required before E2E)
npm run test:e2e          # Playwright E2E suite — needs MongoDB running
npm run test:e2e:headed   # headed mode (for drag-capture and replay tests)
```

CI (`.github/workflows/ci.yml`) runs lint, unit tests and the build on every push and pull request.

---

## Deploying

The server is one Node process that serves the built client and runs the game over Socket.io. It's deployed to Render from the Blueprint in `render.yaml`, with the database on MongoDB Atlas.

**How deploys work.** Every push to `master` deploys automatically once CI passes (`autoDeployTrigger: checksPass`). A deploy restarts the server, and live games are held in memory, so any game in progress when a deploy lands is ended. Players get an "opponent disconnected" notice.

**First-time setup:**

1. **Atlas.** Create a free M0 cluster on AWS `us-east-1`. Add a database user with a long random password and only `readWrite` on the `dcchess` database. Allow network access from `0.0.0.0/0`: Render's Starter plan has no fixed outbound IP, so the password and TLS are the protection. Copy the connection string and put `/dcchess` in its path.
2. **Render.** Choose New → Blueprint and pick this repo. Render reads `render.yaml` and asks for the secret values: `MONGO_URI`, plus the two Sentry DSNs (leave those blank to skip error reporting).
3. **Check it.** `/health` should report the database as connected. Then play one game in two browsers, try the Hard bot, and open `/spectator`.

The build is `npm ci --include=dev && npm run build && bash scripts/fetch-stockfish.sh`. Dev dependencies are included explicitly because `NODE_ENV=production` also applies during the build, and Vite and tsc are dev dependencies. The last step fetches a checksum-pinned Linux Fairy-Stockfish so the Hard bot works.

`render.yaml` sets the fixed values. Everything else is optional:

| Variable                            | Set by         | What it does                                                                                                               |
| ----------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV=production`               | `render.yaml`  | Turns on the startup checks (CORS, `dist/` present, no `TEST_*` variables).                                                |
| `CLIENT_IP_HEADER=cf-connecting-ip` | `render.yaml`  | Reads each visitor's IP from Cloudflare's header. On Render, `X-Forwarded-For` ends in internal hops, so it can't be used. |
| `MONGO_URI`                         | you, in Render | Atlas connection string, with the database name in the path.                                                               |
| `SENTRY_DSN` / `VITE_SENTRY_DSN`    | you, in Render | Server and browser error reporting. The CSP allows the browser DSN's host automatically.                                   |
| `CORS_ORIGIN`                       | optional       | Defaults to Render's own URL (`RENDER_EXTERNAL_URL`). Set it only when you add a custom domain.                            |
| `TRUST_PROXY=true`                  | optional       | For other hosts: take the client IP from the rightmost `X-Forwarded-For` entry. Don't use it on Render.                    |
| `SPECTATOR_FINGERPRINT_CHECK=true`  | optional       | Also blocks spectating from a player's own IP. Off by default, because a classroom behind one network shares an IP.        |
| `LEADERBOARD_CACHE_MS`              | optional       | How long the leaderboard aggregate is cached. Default 30000.                                                               |
| `FAIRY_STOCKFISH_PATH`              | optional       | Path to a Fairy-Stockfish binary, if it isn't at `tools/fairy-stockfish`.                                                  |
| `TOURNAMENT_SECRET`                 | optional       | Enables the signed `POST /admin/tournament/start` endpoint. It's off without this.                                         |

Rate limits allow for a class of about 40 students on one school network: per-student limits on game events once a student is logged in, 80 connections and 30 logins a minute per IP, and 120 API requests a minute per IP.

**HTTP routes.** Gameplay is all Socket.io. These are the only HTTP endpoints besides the static site:

| Route                                            | Purpose                                                        |
| ------------------------------------------------ | -------------------------------------------------------------- |
| `GET /health`                                    | Liveness and database check for the platform.                  |
| `GET /api/game/:id`                              | One completed game, for replay.                                |
| `GET /api/leaderboard`                           | Leaderboard aggregates (cached). `?gameId=` looks up one game. |
| `GET /api/tournament`, `GET /api/tournament/:id` | Bot tournament results.                                        |
| `POST /admin/tournament/start`                   | Runs a bot tournament. HMAC-signed with `TOURNAMENT_SECRET`.   |

---

## Watching Games

Navigate to `/spectator` while the server is running to watch live games. Active games appear as cards — click any card to follow that game in real time. The spectator view updates on every move and cleans up automatically when the game ends.

No login required to spectate.

---

## Computer Opponents

The "vs. computer" button in the lobby launches a game against a bot. Three difficulty tiers are available:

| Tier         | Engine          | Fog behavior | Notes                                                               |
| ------------ | --------------- | ------------ | ------------------------------------------------------------------- |
| Beginner     | Random          | —            | Picks any legal move. Always available.                             |
| Intermediate | Minimax         | Fog-blind    | Negamax depth 3, evaluates visible FEN only. Always available.      |
| Hard         | Fairy-Stockfish | Fog-blind    | UCI engine, evaluates visible FEN. **Requires binary** — see below. |

**Fairy-Stockfish binary (Hard tier):**

The Hard tier requires the Fairy-Stockfish binary placed at `tools/fairy-stockfish` (or `tools/fairy-stockfish.exe` on Windows). Without it, the card is still selectable; the game falls back to Intermediate and tells the player the Hard bot isn't available on this server. The `.exe` in `tools/` is Windows-only. On Linux, `bash scripts/fetch-stockfish.sh` downloads the matching pinned build, and deploys do this automatically.

Download from [nickvdyck/fairy-stockfish-prebuilt](https://github.com/nickvdyck/fairy-stockfish-prebuilt) or build from source at [fairy-stockfish/Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish). After placing the binary, set `FAIRY_STOCKFISH_PATH` in `.env` if you put it somewhere other than `tools/`.

All bots are fog-blind — they evaluate only what a player of their color would be able to see. A fog-aware engine (one that reasons over hidden pieces) is an open research problem for this variant; see [Future Extensions](#future-extensions).

---

## Adding a Chess Engine

The bot dispatcher lives in `src/ai/index.ts`. Adding a new engine takes four steps:

**1. Create `src/ai/<name>.ts`** — export a function that returns a move or `null`:

```typescript
// return { from, to } | 'pass' | null
// null means "I can't move" — the dispatcher falls back to random
export async function getMyEngineMove(
  fen: string,
  color: 'white' | 'black',
  timeoutMs: number
): Promise<{ from: string; to: string } | 'pass' | null> {
  // UCI binary, HTTP POST, or any other interface
}
```

The FEN you receive is the bot's _visible_ FEN — fogged squares are already removed. This keeps the bot fog-blind by default. If you want fog-awareness, you will need to pass the full FEN separately and handle hidden state yourself.

**2. Add a case to `src/ai/index.ts`:**

```typescript
case 'myengine': {
  try {
    const { getMyEngineMove } = require('../../dist/ai/myengine');
    const result = await getMyEngineMove(rules.fen(), _color, 3000);
    return result ?? fallback();
  } catch { return fallback(); }
}
```

**3. Add a card to `src/pages/BotPickerModal.jsx`:**

```javascript
{ id: 'myengine', label: 'My Engine', description: 'One sentence.', badge: null, disabled: false }
```

**4. Add unit tests in `src/test/bot.test.ts`** — at minimum: returns a valid move, returns `'pass'` or falls back gracefully on empty board.

The dispatcher wraps every evaluator in a 5-second timeout and falls back to random on any error, so a broken or absent engine will not crash a running game.

---

## Future Extensions

These are known directions for the engine layer that are not implemented yet.

### Expert tier — fog-aware engine

The three current bot tiers are all fog-blind: they evaluate only the squares their color can see. A genuinely strong bot for this variant would reason over hidden board state — tracking possible opponent piece positions as a probability distribution and factoring that uncertainty into move selection.

[ImpCatcher](https://github.com/anoojpatel/ImpCatcher) is an academic engine for standard Dark Chess (fog-of-war chess) that uses Monte Carlo Tree Search with belief state tracking and Counterfactual Regret decomposition. As of 2026 it is a research prototype: Julia-based, 8 commits, no HTTP API, and no documented compatibility with arbitrary FEN positions or Clausewitzian piece rules. Integrating it would require building an HTTP wrapper around its Julia internals and verifying FEN compatibility — it is not a drop-in.

The `IMPCATCHER_URL` environment variable (documented in `.env.example`) is reserved as the integration point for any external fog-aware engine — not ImpCatcher specifically. If a fog-aware engine with a stable HTTP API becomes available, pointing that variable at it is all the code change required.

A Clausewitzian-native fog-aware engine — one trained on this variant's specific fog rules, friction mechanics, and asymmetric victory conditions — does not exist and would be a meaningful research contribution.

### Custom bot tournament submissions

The tournament system (`POST /admin/tournament/start`) accepts any bot identifier registered with the server. A natural next step is allowing external contributors to submit their own bot implementations for ranked tournament play — a student submits a bot via PR, it gets registered, and the next tournament run includes it alongside the built-in tiers. The bot ELO system in `/api/leaderboard` is already designed to handle new entrants: ELO ratings update transitively from shared opponents, so a new bot does not need to have played every other bot to get a meaningful rating.

If you want to contribute a bot, open an issue describing your approach and we can discuss the integration interface.

---

## Contributing

This codebase is used in the EduCATE curriculum, which means students submit PRs as part of their coursework. Here is what that process looks like.

**Before you start:**

Read the code you are changing. The game logic lives in `src/game/` (TypeScript modules). The server is `app.js` (CommonJS). The React frontend is `src/`. If you are not sure where something lives, `docs/codebase-inventory.md` is a good starting point.

**Workflow:**

1. Fork the repository on GitHub
2. Create a branch from `master` — name it after the thing you are doing, e.g. `fix/friction-display` or `feat/move-history-panel`
3. Make your changes. Run `npm run lint` and `npm run format` before committing
4. Run the test suite: `npm test`. If you are adding a feature, add tests for it
5. Open a pull request against `master` on the upstream repo

**What to expect in review:**

PRs are reviewed by the maintainer (JK). Expect feedback on correctness, test coverage, and whether the change preserves the Socket.io event contracts that the game relies on. Event names and payloads are stable — do not rename or restructure them without flagging it explicitly in the PR description.

**What is in scope:**

- Bug fixes
- UI/UX improvements to the React frontend
- New game features (discuss in an issue first if the scope is large)
- Test coverage improvements
- Documentation

**What is out of scope:**

- Changes to the Socket.io event contracts without discussion
- Modifications to `public/lib/` (the vendored legacy library directory — these files are being phased out, not maintained)
- Anything that removes or weakens the fog, friction, or victory condition mechanics — these are load-bearing

**Code conventions:**

- Backend (`app.js`): CommonJS — use `require`, not `import`
- Game logic (`src/game/`, `src/lib/`): TypeScript with strict mode
- Frontend (`src/`): ESM / Vite
- Comments: only when explaining a non-obvious constraint or design choice, not what the code does

---

## License

[BSD 3-Clause](LICENSE) — Copyright (c) 2019, MIT Lincoln Laboratory / DARPA.

_This material is based upon work supported by the Defense Advanced Research Projects Agency under Air Force Contract No. FA8702-15-D-0001. Any opinions, findings, conclusions, or recommendations expressed in this material are those of the author(s) and do not necessarily reflect the views of the Defense Advanced Research Projects Agency. DISTRIBUTION STATEMENT A — Approved for public release. Distribution is unlimited._
