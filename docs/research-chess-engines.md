# Chess Engine Integration — Decision Brief

## Recommendation

Build the custom TypeScript evaluator. It is a ~2.5-day build using `ClausewitzianRules.moves()` and `undo()` directly, handles all four victory conditions explicitly, and produces student-readable code that fits the teaching purpose of this codebase. It will play at beginner level — fog blindness is a structural property, not a tunable parameter — and that is acceptable and worth stating plainly in the UI. Fairy-Stockfish WASM is worth wiring as a labeled analysis/hint surface after the evaluator ships, but it cannot serve as a game opponent without misleading players about what it sees.

## Compatibility Matrix

| Approach                          | Feasibility                                                                                     | Fog Quality                                                                 | Effort         | Verdict                              |
| --------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------- | ------------------------------------ |
| Custom TS evaluator               | High — uses existing `ClausewitzianRules.moves()` + `undo()`                                    | Structurally fog-blind; each side evaluates from its own visible board only | ~2.5 days      | **Build now**                        |
| Fairy-Stockfish WASM              | High — `fairy-stockfish-nnue.wasm` npm package exists; King Capture via `extinctionValue = win` | Structurally fog-blind, cannot be fixed within the library                  | ~1 day to wire | **Hint layer only, after evaluator** |
| MCTS belief-state (Obscuro-style) | Research-grade — no off-shelf integration path                                                  | Theoretically correct fog reasoning via sampled hidden worlds               | Thesis-scale   | **Document only**                    |
| Leela Chess Zero                  | Low — GPU-dependent, requires retraining on variant rules                                       | Same structural fog-blindness as Stockfish                                  | Months         | **Do not pursue**                    |

## Action Items

1. **Pin chess.js to an exact version** (0.5 days, do this first) — Change `package.json` from `"^1.0.0"` to a pinned version like `"1.1.0"`. The `_moves` private API breaks on minor bumps. This is a hard prerequisite before any evaluator code is written.

2. **Build depth-3 minimax evaluator** (2 days) — Implement `src/ai/evaluator.ts`: a ~15-line material scoring function, negamax with depth 3, and explicit terminal handlers for all four VCs (King Capture as terminal state, Three Check counter, Most Material and Most Pieces scored from visible board only). Wire via the delivery mechanism decided in the Decision section below.

3. **Wire Fairy-Stockfish WASM as a hint layer** (1 day, after evaluator ships) — Add `fairy-stockfish-nnue.wasm` from npm. Expose a "suggest move" button labeled "analysis only — evaluates visible board, ignores hidden pieces." Never label or use it as a game opponent. Add a comment in the component explaining the fog-blindness limitation for student maintainers.

## Key Risk

The evaluator will be a weak opponent against any player who actively uses fog. Fog blindness means the evaluator cannot reason about hidden enemy pieces — it will walk into ambushes that a human with board memory avoids, and it has no mechanism to model what the opponent might be hiding. This is not fixable within a minimax framework without sampling hidden board states (the MCTS path below). For a teaching codebase where the AI is a development tool and a starting point for student study, a weak beginner-level opponent is defensible. The risk is setting the wrong expectation — the UI should say "beginner AI" explicitly, and the code should invite students to improve the evaluator as a defined extension point.

## Research Path

The theoretically correct approach is MCTS over sampled belief states: sample N plausible completions of the hidden board, run MCTS on each, aggregate move scores. This handles fog correctly at the cost of significant compute. The key reference is **Obscuro**, an approach applying MCTS to imperfect-information games via world sampling — search arXiv for "Obscuro imperfect information MCTS chess" to find the current paper (the arxiv ID in the compatibility analysis may be provisional; verify before citing). A broader entry point is the literature on **Information Set MCTS (ISMCTS)**, introduced by Cowling, Powley, and Whitehouse (2012) — "Information Set Monte Carlo Tree Search," _IEEE Transactions on Computational Intelligence and AI in Games_ — which is the foundational technique Obscuro and similar systems build on. The right student onramp: read ISMCTS, then scope a single-player MCTS prototype using `ClausewitzianRules.moves({ legal: false })` as the move generator and compare win rates against the depth-3 evaluator. This is a semester-scale project, not a weekend build.

## JK Decisions (2026-05-11)

1. **AI opponent is post-MVP.** Custom evaluator and any AI opponent feature deferred to post-MVP development — not in the current 9-session plan.
2. **Delivery mechanism** (Socket.io vs REST) is part of the AI feature scoping conversation when that work starts.
3. **Fairy-Stockfish hint layer** is an option for the AI feature. Also post-MVP.
