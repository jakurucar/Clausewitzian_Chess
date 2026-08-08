# Rebuild vs Upgrade Analysis — Clausewitzian Chess

## TL;DR Recommendation

**Option C — full rewrite with a new, well-documented game logic layer — is the right call, but it is also the hardest one to execute.** The chess.js fork is not a serious technical liability (the modifications are small and localized), but it is a serious _pedagogical_ liability: it is undocumented, opaque to a new student, and impossible to test in isolation. The teaching mission demands that every load-bearing concept be readable and extensible by someone who just arrived. A clean, documented `ClausewitzianRules` module — built on top of upstream chess.js 1.x (TypeScript, well-maintained, familiar) and owning only the fog, friction, and victory-condition logic — is the most teachable architecture possible. Option B produces the same technical outcome as Option C but keeps the opacity. Option A does not move the needle on the thing that matters most: student comprehension.

---

## Context

Clausewitzian Chess is a two-player, real-time chess variant originally built at MIT Lincoln Laboratory under DARPA's CASCADE program. It is now formally integrated into MIT's LL EduCATE curriculum ([MIT OCW](https://ocw.mit.edu/courses/res.ll-004-ll-educate-introduction-to-engineering-concepts-spring-2022/pages/clausewitzian-chess-introduction/)), used to teach systems-of-systems reasoning — fog of war, friction, asymmetric ends — to engineering students ranging from middle school to the graduate level. The game itself is pedagogically solid; the implementation is not.

**What's at stake in this rewrite:**

- Students and instructors will read this code. If they cannot understand the fog-of-war logic in 20 minutes, the codebase is failing its purpose.
- The variant rules are the intellectual content of the tool. They deserve to be the most legible, testable, and extensible part of the system — not buried in a modified vendored library that no one can npm-install.
- The frontend replacement (React 19 + Vite, already locked) is the visible deliverable, but the game logic layer is the durable artifact.

**Current state snapshot:**

- Backend: Node/Express 4 — upgrading to Express 5 / Socket.io 4 (in progress)
- Frontend: 2,486-line jQuery monolith — replacing with React 19 + Vite (locked)
- Game logic: a modified chess.js 0.x fork (`public/lib/chess.js`, 1,811 lines) — UMD, no types, no tests, modifications are scattered and undocumented except for a comment noting `// jk adding to help make things easier`
- No tests anywhere in the codebase

---

## Chess Libraries Considered

### 1. chess.js 1.x (upstream, TypeScript rewrite)

**GitHub:** [jhlywa/chess.js](https://github.com/jhlywa/chess.js)
**NPM:** [`chess.js`](https://www.npmjs.com/package/chess.js) — v1.4.0, last published ~8 months ago

The upstream library that the fork is based on. Has been fully rewritten in TypeScript (v1.0.0+). Key 0.x to 1.x breaking changes relevant here:

- Functions throw exceptions instead of returning null on error
- `flags` field deprecated in favor of helper methods (`.isCapture()`, `.isEnPassant()`)
- New methods: `attackers()`, `getCastlingRights()`, `isAttacked()`
- Full TypeScript types exported

The fork is based on chess.js 0.x (circa 2018). The custom modifications (four custom APIs: `game_over(trigger)`, `set_max_move_number()`, `get_move_number()`, `move("pass")`) do not exist in 1.x and would need to be added. The upstream 1.x still assumes standard chess rules — no fog, no pass, no variant game-over semantics — but it is a clean, well-typed base to layer rules on top of.

**Assessment:** Strong base library. Not variant-aware on its own but excellent as a foundation. Familiar to any JS/TS developer who has touched chess programming. The right choice for Option C.

### 2. chessops (TypeScript, lichess-grade)

**GitHub:** [niklasf/chessops](https://github.com/niklasf/chessops)
**NPM:** [`chessops`](https://www.npmjs.com/package/chessops)

The TypeScript chess library powering lichess. Fully modular — imports are per-concern (`import { Chess } from 'chessops/chess'`, `import { parseFen } from 'chessops/fen'`). Supports standard chess plus: Crazyhouse, King of the Hill, Three-check, Antichess, Atomic, Horde, Racing Kings. GPL-3.0 licensed — this is a copyleft license; this project is BSD-3-Clause, so mixing requires review or careful wrapping.

**What it does well:** Clean position/rules separation, excellent FEN handling, battle-tested at lichess scale, TypeScript-native.

**What it cannot do out of the box:** Fog of war, jamming, per-piece visibility, friction, pass moves, or king-capture semantics. All Clausewitzian mechanics would still be layered on top. The variant architecture addresses board-level rule differences (Crazyhouse drops, Atomic explosions) — not information hiding or stochastic interruptions, which are Clausewitzian's core concepts.

**Assessment:** Powerful but overbuilt for this purpose. GPL-3.0 license adds friction (legally and practically). No fog support means writing the same custom layer regardless. Harder for a student to navigate than chess.js.

### 3. Fairy-Stockfish / ffish.js

**GitHub:** [fairy-stockfish/Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish)
**Site:** [fairy-stockfish.github.io](https://fairy-stockfish.github.io/)

A C++ chess variant engine (derived from Stockfish) with a JavaScript/WASM binding (`ffish.js`). Supports Xiangqi, Shogi, Makruk, Crazyhouse, and many more. Variant rules are defined in data files, not code.

**Assessment:** Wrong tool for this project. This is an AI engine, not a rules library. WASM overhead, no concept of information hiding (it has full board visibility by definition), and the rule-definition model addresses piece-movement variants — not fog-of-war visibility filtering or stochastic friction effects. Not appropriate for a teaching codebase.

### 4. node-chess (Seikho, extensible engine)

**GitHub:** [Seikho/node-chess](https://github.com/Seikho/node-chess)
**NPM:** [`node-chess`](https://www.npmjs.com/package/node-chess)

Claims extensibility: "add your own rules and the analysis engine will factor them in." The extensibility model is oriented toward adding custom piece types and movement patterns, not toward information-hiding or stochastic mechanics. Last significant activity appears to be several years old.

**Assessment:** Stale. The extensibility story is aimed at fairy-chess piece movements, not Clausewitzian-style variant semantics. Would not simplify the custom logic layer and adds a dependency on an unmaintained library.

### 5. The existing chess.js fork (status quo)

**File:** `public/lib/chess.js` (1,811 lines, UMD, no types)

The modifications are actually quite contained. Four custom API additions to the public interface:

- `game_over(trigger=false)` — replaces standard checkmate/draw detection with a move-count check (`move_number > MAX_NUMBER_OF_MOVES`), with a force-trigger path for dual King Capture
- `set_max_move_number(max_num)` — configures the ceiling that `game_over()` checks
- `get_move_number()` — exposes the internal counter
- `move("pass")` — routes to an internal `make_move_pass()` for pass turns

One internal modification: `kingCaptured = true` is set on King capture to null out the kings registry and suppress castling logic. A possible bug: this flag is also set during pawn promotion (line 934–935), which looks like a workaround rather than intentional game design. The legal move filter is also disabled — the fork always returns pseudo-legal moves, never filtering for king safety. This is intentional: the game does not enforce check or checkmate.

The modifications are small. The opacity is not about the size of the changes — it is about the fact that they are invisible from the outside, undocumented, non-tested, and non-installable. A student cannot `npm install` this, cannot read a changelog, and cannot diff it against upstream in a structured way.

---

## Option A — Upgrade In Place

Keep the existing codebase structure. Upgrade dependencies (Express 5, Socket.io 4, MongoDB 6, React 19 frontend). The chess.js fork stays as-is; the fog and friction logic stays embedded in whatever becomes of `default.js`.

### Pros

- Lowest initial effort — no logic rewrites
- Lowest risk of introducing bugs in the game mechanics
- The fork is already working; these rules have been playtested
- Consistent with the "game logic is stable, don't touch it" framing

### Cons

- The chess.js fork remains opaque and untestable — still a 1,811-line UMD blob with undocumented modifications
- Fog-of-war, friction, and victory-condition logic will remain tangled inside whatever replaces `default.js`, now just tangled with React hooks instead of jQuery callbacks
- Students who clone this to learn still face the same wall: where does the fog logic live? How does friction work? It is distributed across files with no clear seams
- No tests means no confidence that the upgrade did not break subtle edge cases (dual King Capture, pass-move friction cycle, illegal move rectification)
- Technical debt is paid down without the pedagogical debt being addressed at all

### Teaching context assessment

This option treats the codebase as a working game to be maintained, not as a teaching artifact to be readable. That is the wrong framing for this project. If a student forks this to do their own research (Scenario 3 in the LL EduCATE course explicitly asks students to modify the design), they will immediately hit the chess.js fork wall. Option A fails the teaching mission.

---

## Option B — Full Rewrite, Keep chess.js Fork

Start fresh with a clean architecture — proper folder structure, separate modules for server, client, game logic, socket events. Keep the chess.js fork as the game logic engine but give it a cleaner home (`src/lib/chess.js`) and add the two-line ESM shim for Vite.

### Pros

- Clean architecture is a genuine win: separation of concerns, testable modules, clear boundaries between socket transport, game state, and rendering
- The fork's rules are known-good — zero risk of introducing logic bugs in the Clausewitzian mechanics
- Avoids the audit cost of rewriting the move validation and pseudo-legal move generation from scratch
- The ESM shim is genuinely two lines of work (`export { Chess }; export default Chess;`)

### Cons

- The fork's opacity survives the rewrite unchanged. It is now in a cleaner location, but it is still a UMD blob with undocumented mutations
- Still cannot be installed from npm, still has no types, still shows no separation between "standard chess rules" and "Clausewitzian extensions"
- The possible king-capture-on-promotion bug (line 934–935) survives
- If a student or future contributor wants to extend the rules (per LL EduCATE Scenario 3: "Your Design"), they still face the same opaque entry barrier
- The incremental improvement over Option A in teaching value is modest — better architecture around the logic, but the logic itself is still the black box

### Teaching context assessment

A significant structural improvement over Option A, but it misses the point on the dimension that matters most for a teaching project. The game logic is what students are supposed to learn from and extend. Keeping it opaque means the best part of the codebase — the fog, friction, and asymmetric-ends implementations — remains illegible. This is the option that feels safest but delivers the least on the stated purpose of the tool.

---

## Option C — Full Rewrite, New Game Logic

Start completely from scratch including replacing the chess.js fork. Re-implement Clausewitzian rules in a clean, documented, TypeScript-first module. Use upstream chess.js 1.x as the base for standard chess mechanics, then layer a `ClausewitzianRules` module on top.

### Pros

- The game logic becomes a first-class module: readable, typed, tested, documented — the most teachable artifact in the codebase
- Custom APIs (`game_over`, `pass`, `set_max_move_number`) are explicit, exported, named functions with JSDoc, not hidden mutations inside a vendored library
- The fork's possible bug (kingCaptured set on pawn promotion) gets examined and resolved as a natural consequence
- Students can `npm install chess.js`, read the upstream docs, then read the thin `ClausewitzianRules` layer on top — the delta is clear and legible
- The fog-of-war pipeline (`getVisibleFEN` → `getVisibleGrid` → `runRangeTest`) can be its own well-named module with unit tests
- Friction, victory conditions, and piece capabilities become injectable/configurable data, not scattered state variables
- TypeScript types enforce the data shapes that were previously implicit (e.g., the `pieceCapabilities` structure, the FEN vs. visibleFEN distinction)
- No license complications: chess.js is BSD-2-Clause, compatible with this project's BSD-3-Clause

### Cons

- Highest implementation cost: rewriting move validation, pseudo-legal move semantics, King capture semantics, pass-turn support, and the game_over override is several focused days of work
- Highest regression risk: subtle behaviors in the fog/friction/rectification logic must be preserved exactly, and there are currently no tests to verify correctness
- Requires careful auditing of the fork diff against upstream before writing a single line of new code
- The chess.js 1.x API changes (exceptions instead of null returns, deprecated flags field) require adjustment in any code calling into it
- Someone has to write the test suite before the rewrite, not after — this is the correct order but it adds upfront cost

### Candidate Libraries

| Library                    | Link                                                                  | License      | Notes for Option C                                                              |
| -------------------------- | --------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| chess.js 1.x               | [jhlywa/chess.js](https://github.com/jhlywa/chess.js)                 | BSD-2-Clause | Recommended base. TypeScript, familiar, actively maintained, compatible license |
| chessops                   | [niklasf/chessops](https://github.com/niklasf/chessops)               | GPL-3.0      | Powerful but license-incompatible and overbuilt; skip                           |
| Fairy-Stockfish / ffish.js | [fairy-stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish) | GPL-3.0      | WASM engine, full-information only; not applicable                              |
| node-chess                 | [Seikho/node-chess](https://github.com/Seikho/node-chess)             | MIT          | Stale; piece-type extensibility model, not variant semantics                    |

---

## Comparison Table

| Dimension                   | Option A — Upgrade in Place | Option B — Rewrite, Keep Fork | Option C — Rewrite, New Logic           |
| --------------------------- | --------------------------- | ----------------------------- | --------------------------------------- |
| Implementation effort       | Low                         | Medium                        | High                                    |
| Bug regression risk         | Low                         | Low-Medium                    | Medium (mitigated by pre-rewrite tests) |
| Student readability         | Poor                        | Poor-Fair                     | Good                                    |
| Extensibility (Scenario 3)  | Poor                        | Fair                          | Good                                    |
| Testability                 | Poor                        | Fair                          | Good                                    |
| TypeScript coverage         | Frontend only               | Frontend only                 | Full stack                              |
| Fork opacity                | Unchanged                   | Unchanged                     | Eliminated                              |
| Upstream chess.js alignment | None                        | None                          | Full                                    |
| Teaching mission fit        | Fails                       | Partial                       | Meets                                   |
| Time to first working game  | Weeks                       | Weeks-months                  | Months                                  |
| 5-year maintenance cost     | High (opacity compounds)    | Medium                        | Low                                     |
| Required prerequisite       | Diff the fork first         | Diff the fork first           | Diff the fork first                     |

---

## Elder's View — 5-Year Horizon

The teaching mission runs longer than any individual contributor. In five years, the people maintaining this codebase will not be the people who wrote it. They may be students who encountered Clausewitzian Chess in LL EduCATE, found it interesting, and cloned the repo. They may be instructors who want to add a new victory condition or change the friction model for a new scenario. They may be engineers at Lincoln Lab who want to run the game in a different context.

What those people need from the codebase:

**Clear seams.** They need to be able to find the fog logic, read it in 20 minutes, and change one thing without touching everything else. A `ClausewitzianRules` module with typed inputs and outputs gives them that. A UMD blob with `// jk adding to help make things easier` does not.

**Tests.** The game logic is subtle. The move-rectification pipeline (`rectifyIllegalMoves` and its four helpers) is the most likely source of bugs — it handles a non-standard case (sliding pieces hitting hidden obstacles) that no upstream library addresses. This code needs tests. Tests require testable architecture. Testable architecture requires Option C.

**A legible diff.** The Clausewitzian modifications to chess are genuinely small. They should be readable as a diff: "here is standard chess, here is what we changed and why." Right now that diff exists as a 2018 commit to a vendored file. In five years, it should exist as a documented module.

**Ecosystem alignment.** chess.js 1.x is the library students will encounter in every other chess tutorial and project. If they arrive at this codebase having learned chess.js, they should orient immediately. If they arrive at the chess.js fork, they encounter a new API with no documentation.

The Elder's note: the sunk cost of the fork should not drive the architecture. The fork is small enough to replace. The cost of carrying opacity forward across the five-year teaching horizon is higher than the cost of one careful, well-sequenced rewrite.

---

## Recommendation

**Option C.** Full rewrite, replace the chess.js fork with a clean `ClausewitzianRules` layer on top of upstream chess.js 1.x.

The discomfort of Option C is real — it is more work and more risk than Option B. But the teaching mission makes it the right call. The game logic is the _point_ of this codebase. It models fog of war, friction, and asymmetric ends in a way that researchers have published and instructors have taught from. That logic deserves to be the clearest, most readable, most testable part of the system — not a modified vendored library nobody can npm-install.

**Execution prerequisites — before writing a single line of new logic:**

1. **Diff the fork against upstream chess.js 0.x.** Produce a written enumeration of every modification. The four public API additions are known; verify there is nothing else. This is the foundation of the rewrite.
2. **Write the behavior spec first.** What are the inputs and outputs of `getVisibleFEN`? What does `move("pass")` return? What does `game_over(trigger)` check? Document the expected behavior before reimplementing it.
3. **Write tests before reimplementing.** Port the behavioral spec to tests that run against the fork first. When they all pass against the fork, they become the acceptance criteria for the new implementation. This is the only reliable way to know the rewrite is correct.

**Proposed module structure:**

```
src/
  lib/
    clausewitzian-rules.ts   # Wraps chess.js 1.x; adds game_over(trigger),
                             # set_max_move_number, get_move_number, move("pass")
  game/
    fog.ts                   # getVisibleFEN, getVisibleGrid, runRangeTest
    friction.ts              # friction state, getNextFP, enforcement
    victory.ts               # VictoryCondition enum, checkScores, showVictories
    rectify.ts               # rectifyIllegalMoves and all four helpers
    piece-config.ts          # pieceCapabilities data model + defaults
```

The `fog.ts`, `friction.ts`, `victory.ts`, and `rectify.ts` modules are the publishable research. They should read like the game design paper.

---

## Open Questions for JK

1. **TypeScript on the backend?** Option C is clean TypeScript on the frontend. If `app.js` stays CommonJS, the type boundary between `ClausewitzianRules` and the server needs a plan — shared types package, or monorepo workspace. Not blocking, but decide before the new logic module is written.

2. **Who are the primary readers?** LL EduCATE targets middle school through university. If the primary audience is middle/high school (Scenarios 1–2), the code should avoid TypeScript generics and abstract patterns. If the primary audience is university engineers (Scenario 3 / advanced use), TypeScript is fine and beneficial. This affects how much abstraction is appropriate in the `ClausewitzianRules` layer.

3. **Is the king-on-promotion flag intentional?** In the fork, `kingCaptured = true` is set inside the pawn promotion block (line 934–935), which appears to be a workaround to suppress castling logic after promotion — not an intentional game rule. Worth confirming before it is or is not replicated in the new implementation.

4. **Scenario 3 extensibility target?** LL EduCATE Scenario 3 asks students to design their own variant. Should the new architecture support student-extensible rule injection (e.g., a `RulesPlugin` interface), or is "extend by forking" acceptable? The answer determines how much abstraction is appropriate in the rules module.

5. **Rectification edge cases.** The move-rectification logic for fog-occluded sliding pieces is the highest-risk code in a rewrite. Before execution begins, it would be worth playing the current game specifically to trigger rectification scenarios (move a rook through a hidden piece, move a bishop diagonally through fog) and documenting the expected behavior as test cases. This cannot be fully inferred from the code alone.

---

_Analysis synthesized from: codebase audit of `public/lib/chess.js`, `public/default.js`, `docs/game-design.md`, `docs/stack-decision.md`; game design paper `Clausewitzian_Chess_v6.pdf`; web research on available chess libraries and teaching context._

_Sources:_

- [mit-ll/Clausewitzian_Chess — GitHub](https://github.com/mit-ll/Clausewitzian_Chess)
- [Clausewitzian Chess Variation — MIT Lincoln Laboratory](https://www.ll.mit.edu/partner-us/available-technologies/clausewitzian-chess-variation)
- [LL EduCATE: Introduction to Engineering Concepts — MIT OCW](https://ocw.mit.edu/courses/res.ll-004-ll-educate-introduction-to-engineering-concepts-spring-2022/pages/clausewitzian-chess-introduction/)
- [jhlywa/chess.js — GitHub](https://github.com/jhlywa/chess.js)
- [chess.js 1.4.0 — npm](https://www.npmjs.com/package/chess.js)
- [niklasf/chessops — GitHub](https://github.com/niklasf/chessops)
- [fairy-stockfish/Fairy-Stockfish — GitHub](https://github.com/fairy-stockfish/Fairy-Stockfish)
- [Seikho/node-chess — GitHub](https://github.com/Seikho/node-chess)
- [chess-variants — GitHub Topics](https://github.com/topics/chess-variants)
- [veloce/scalachessjs — GitHub](https://github.com/veloce/scalachessjs)
