# Clausewitzian Chess — Session Plan

**Last updated:** 2026-05-16
**Status:** Sessions 1–11 complete. Sessions 12–21 are the locked remaining plan.

---

## Completed Sessions

| Session | Name                                | Commit                | Summary                                                                      |
| ------- | ----------------------------------- | --------------------- | ---------------------------------------------------------------------------- |
| 1       | Bug fix pass                        | `c66f5dd`             | Root route, env, Express/MongoDB modernization                               |
| 2       | Copy pass                           | `61954ce`             | UI text, labels, game copy                                                   |
| 3       | UX + consensus + spectator          | `b8f105e`             | Marks-based consensus, spectator scaffold                                    |
| 4       | Quick match + lobby                 | `109e8cb`             | Quick match queue, lobby improvements                                        |
| 5       | Dashboard / spectator               | `adf8eb3`             | Live spectator with gameupdate/gameover broadcast                            |
| 6       | Game Settings Modal                 | `03360cd`             | Single modal (Match + Pieces tabs), marks consensus, Quit Setup              |
| 7       | Test expansion (deep)               | `398b6d6` + `3e24445` | 202→626 unit tests, 5 E2E spec files, perft suite                            |
| 8       | Research                            | `d930168`             | R-01 chess engine survey, R-02 fog validation brief                          |
| 9       | Adversarial review                  | `3e24445` + `c8f45fd` | Independent code + test review; C+ baseline established                      |
| 10      | Code quality + socket auth          | `35fe476` + `b990541` | All session 9 findings fixed; socket auth added; app.js refactored           |
| 11      | Close all remaining gaps + red-team | `e5640d0`             | Red-team sweep; all critical findings fixed; B floor met across all 10 files |

---

## Quality Gate (docs/quality-gate.md)

**B or better on all 10 files.** Not meeting it blocks Session 15 (features).

Current grades post-session 11:

- fog.ts: B+ | friction.ts: A- | piece-config.ts: A | rectify.ts: B+ | victory.ts: B+
- clausewitzian-rules.ts: B+ | fenUtils.js: B+ | app.js: B- | Play.jsx: B | Setup.jsx: B

---

## Remaining Sessions (locked 2026-05-16)

| Session | Name                           | Scope                                                                 |
| ------- | ------------------------------ | --------------------------------------------------------------------- |
| 12      | Test iterations                | Iterate until JK is happy with test coverage and quality              |
| 13      | Code iterations                | Iterate until JK is happy with code quality; quality gate enforcement |
| 14      | Comprehensive security review  | Full security audit beyond red-team sweep                             |
| 15      | Feature planning + development | New features with tests included                                      |
| 16      | Final testing                  | JK-led testing pass                                                   |
| 17      | Deployment investigation       | Evaluate hosting options, infra, cost, ops                            |
| 18      | Deployment cleanup             | Clean folder, remove dev artifacts, prep for prod                     |
| 19      | Deploy                         | Ship it                                                               |
| 20      | Live security / pen test       | Real adversarial test on live deployment                              |
| 21      | Project close-out              | Wrap docs, archive, lessons learned                                   |

**Critical path:** 12 → 13 → 14 → 15 → 16 → 17 → 18 → 19 → 20 → 21

---

## Open Items Carrying into Session 12

From session 11 rescore — not blocking quality gate, but should be closed in session 12:

1. `sendscores` emit scope — `socket.broadcast.emit` → `socket.to(msg.gameId).emit` (1 line)
2. `readyup` handler has no auth or participation check
3. `handleResign` doesn't emit `gameover` — spectators miss resignation end state
4. `behavior-specs.md` — clarify undo ordering for interleaved catch-path pass + real move

---

## Post-MVP Feature Candidates (session 15 scope TBD)

In rough priority order (not locked — JK decides at session 15):

1. **State persistence** — MongoDB or Redis for `lobbyUsers`/`users`/`activeGames`; required before stable public deployment
2. **Lobby filters + multi-invite** — filter by player/VC/turn count, queue multiple invites
3. **Built-in tutorial + help** — onboarding flow, fog/friction/VC explainers
4. **AI opponent** — custom TS evaluator (depth-3 minimax on visible FEN); Fairy-Stockfish hint layer; see `docs/research-chess-engines.md`
5. **MCTS belief-state AI** — thesis-scale student contribution; see `docs/research-chess-engines.md`

---

## Key Docs

- `docs/behavior-specs.md` — authoritative API specs (2,350 lines)
- `docs/quality-gate.md` — grade floor, consequences, verification method
- `docs/code-review-session9.md` — session 9 adversarial scorecard (C+ baseline)
- `docs/code-review-session10.md` — session 10 rescore (C+ overall, composition improved)
- `docs/matriarchy-brief-session10-20260516.md` — matriarchy brief on session 10 rescore
- `docs/test-gap-list.md` — 194 test gaps from session 7 audit
- `docs/gotchas.md` — E2E build requirements, headed drag, MongoDB startup
