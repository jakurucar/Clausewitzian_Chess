# Session 8 — Research
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Items in scope:** R-01, R-02  
**Depends on:** Nothing (fully independent, can run any time)  
**JK required:** Yes — both research tracks end in a decision that JK makes

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents | JK? |
|--------|------|----------------|-------------|----------|-----|
| 1 | Research Playwright vs computer use | `/debate` | Agent A argues for Playwright as the complete test solution; Agent B argues for OS-level computer use (Anthropic computer use API); synthesizer produces a concrete recommendation with specific use cases for each. | 3 | |
| 2 | Present tooling recommendation | `none` | Synthesize the debate output into a 1-page brief for JK: recommendation, rationale, use cases for each tool, migration cost if switching. | 1 | ✓ |
| 3 | Research chess engine landscape | `/swarm` | Parallel agents investigate: (a) available open-source chess engines (Stockfish, Leela, etc.) and their APIs; (b) how fog/friction movement changes the legal move space in ways that break standard engine assumptions; (c) existing "fog of war chess" engine research or prior art. | 4 | |
| 4 | Assess engine compatibility | `/peer-review` | Maker drafts a compatibility assessment: which engines could work with Clausewitzian rules, what modifications would be required; Critic stress-tests the assessment for overlooked complications. | 2 | |
| 5 | Present chess engine brief | `none` | Synthesize engine research into a 1-page brief for JK: what's feasible, what would need to change, recommended path forward (or recommendation to defer). | 1 | ✓ |

**Total agents:** 11 + 1 orchy = 12  
**Critical path:** `1 → 2` and `3 → 4 → 5` (two independent research tracks; both end in JK decision)

---

## Per-Item Context

### R-02 — Playwright vs Computer Use (OS-Level Mouse Control)

**The question:** For testing a web app like Clausewitzian Chess, should we use:
- **Playwright** (current) — browser automation, programmatic element selection, fast and reliable for structured UI testing
- **Anthropic computer use** — OS-level screen + mouse + keyboard control, can interact with anything visible on screen, more like a human user

**Why this is a real debate:**
- Playwright requires knowing the DOM structure — `data-testid`, CSS selectors, etc. We already had to add `data-testid="spare-panel"` to make tests work. Hard to test drag-and-drop.
- Computer use doesn't care about DOM structure — it sees the screen like a human and clicks what it sees. Could test drag-and-drop naturally, visually verify board state.
- Computer use is slower, less deterministic, and more expensive per test run. Playwright is fast and cheap.

**Likely conclusion (don't pre-judge, let the debate surface it):**
- Playwright for all structured flow tests (login, lobby, invite, game over)
- Computer use for visual/interaction tests that are hard to express in DOM terms (drag-and-drop, visual board state verification, fog rendering)

**Resources:**
- Anthropic computer use API: https://docs.anthropic.com/en/docs/build-with-claude/computer-use
- react-chessboard drag-and-drop in Playwright: existing session 11 notes on `data-piece` and `data-square` selectors

### R-01 — Chess Engine Integration

**The question:** Can a chess engine (e.g., Stockfish) play Clausewitzian Chess, and if so, what's the integration path?

**Why this is hard:**

Standard chess engines assume:
1. Full board visibility — they see all pieces
2. Legal moves only — no pseudo-legal moves, no fog collisions
3. Standard victory conditions — checkmate or stalemate

Clausewitzian Chess breaks all three:
1. Fog of war — an engine playing as Player 1 should only "see" what Player 1 sees (the visible FEN, not the actual FEN)
2. Pseudo-legal moves — pieces can bump into fog-obscured opponents
3. Multiple victory conditions — the engine needs to optimize for a specific VC, not just checkmate

**Research questions:**
1. Can Stockfish accept a custom position (visible FEN only) and return legal moves for that position? Yes — it accepts FEN via UCI protocol. But moves returned assume full visibility.
2. Can Stockfish be told to optimize for something other than checkmate? With custom evaluation functions — but this requires compiling a modified Stockfish.
3. Is there prior art on "fog of war chess engines"? Research this — there may be academic work or hobby projects.
4. Alternative: use the engine only for move suggestion (not full play) — "here are 3 good moves from what you can see" — simpler integration, no need to solve the VC optimization problem.

**Engines to research:**
- **Stockfish** — strongest open source engine, UCI protocol, WASM version available (could run in browser)
- **Leela Chess Zero (Lc0)** — neural network approach, might be more adaptable
- **python-chess + custom eval** — if we write a custom engine in Python with our own evaluation function
- **chess.js `moves()` with scoring** — not an engine, but using material counting as a simple "AI" that knows only the visible board

**Likely outcome:** Full engine integration is complex and probably post-MVP. A simpler "move suggester" that runs Stockfish on the visible FEN and returns candidate moves is more feasible. JK decides.

---

## Notes for Session Start

- This is a research session — no code is written. Output is two decision briefs for JK.
- Both briefs should be written to `docs/` as markdown files: `docs/research-testing-tooling.md` and `docs/research-chess-engines.md`.
- The chess engine research (R-01) is exploratory — the swarm agents should cast a wide net before Peer Review narrows it.
- After JK reviews both briefs, the decisions feed future sessions: R-02 outcome affects how Session 7 tests are written; R-01 outcome may spawn a new session if engine integration is greenlit.
