# Manual Review Findings — 2026-05-07

Full inventory of bugs, UX issues, copy gaps, new features, tests, and research tasks from JK's manual review session. Source of truth for upcoming session planning.

---

## Bugs

| #    | Location     | Issue                                                                          |
| ---- | ------------ | ------------------------------------------------------------------------------ |
| B-01 | Play screen  | Turn counter overflow — turn 21 of 20                                          |
| B-02 | Play screen  | Fog bump — piece snaps back instead of bounding one square next to blocker     |
| B-03 | Setup screen | Spare pieces show black for both players; correct color on placement           |
| B-04 | Play screen  | Right-side dock inaccessible — stacking under resign button, top-right overlap |
| B-05 | All screens  | Board too large — doesn't fit normal screen on setup AND play                  |

---

## Broken / Unimplemented Features

| #    | Location    | Issue                                                             |
| ---- | ----------- | ----------------------------------------------------------------- |
| F-01 | Lobby       | Quick match does nothing — needs random or longest-waiting player |
| F-02 | Play screen | Pieces not drag-and-drop; drag off board should remove            |
| F-03 | Play screen | No board flip option (only on setup)                              |

---

## UX / Visual Issues

| #    | Location                     | Issue                                                                                                                                |
| ---- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| U-01 | All                          | Breadcrumb/workflow at top — bigger and bolder                                                                                       |
| U-02 | Play screen                  | Turn indicator not alerting enough on your turn                                                                                      |
| U-03 | Setup screen                 | Board shows fog on opponent's back 2 ranks — show legal placement zones instead                                                      |
| U-04 | Lobby                        | Live games list needs player names and game details                                                                                  |
| U-05 | Setup / Play / Victory modal | Victory conditions shows all 4 — highlight + label the 1 you drew; seeing all 4 is good (opponent scouting), just make yours obvious |
| U-06 | Play screen                  | Real-time opponent status missing — is opponent moving? have they readied? waiting on me?                                            |

---

## Copy / Words — Full Inventory

Every screen, modal, and view needs a copy pass and JK sign-off.

| #    | Location                   | Notes                                                         |
| ---- | -------------------------- | ------------------------------------------------------------- |
| C-01 | Login page                 | "HANDLE", "callsign", "PATIENT MIND" — all need replacement   |
| C-02 | Invitation modal           | Words need tweaking                                           |
| C-03 | Lobby page                 | Full copy rewrite — JK explains philosophy first              |
| C-04 | Setup page                 | Words pass needed                                             |
| C-05 | Play screen                | Words pass needed                                             |
| C-06 | Victory conditions modal   | Words pass needed                                             |
| C-07 | Admin modal                | Words pass needed                                             |
| C-08 | Pieces modal               | Words pass needed                                             |
| C-09 | Game over / end state view | Words pass needed                                             |
| C-10 | Everywhere                 | "fates" → "victory conditions" globally (canonical, resolved) |

---

## New Features

| #    | Feature                    | Notes                                                                                                                                                                    |
| ---- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| N-01 | Dashboard / Spectator mode | Merged concept — clicking a live game in lobby enters spectator view for that game; shows all 3 boards (P1 view, P2 view, true board with no fog); or join a random game |
| N-02 | Lobby search + filters     | Find friends, filter by game state, browse interesting games to watch                                                                                                    |
| N-03 | Preset piece configs       | Standard + fun variants — JK picks                                                                                                                                       |
| N-04 | Preset game rule configs   | Named presets with fun names — JK picks                                                                                                                                  |
| N-05 | Admin + pieces modals      | Design + copy work needed                                                                                                                                                |
| N-06 | Chess engine integration   | Research task — unknown how it interacts with fog/friction movement mechanics                                                                                            |

---

## Tests Needed

| #    | What to test                                                                              |
| ---- | ----------------------------------------------------------------------------------------- |
| T-01 | Game rules sync — one player changes config, both see it in real time                     |
| T-02 | Full game — both players achieve victory                                                  |
| T-03 | Full game — both players lose                                                             |
| T-04 | Full game — one player wins                                                               |
| T-05 | Each victory condition counted correctly (individually)                                   |
| T-06 | Piece config changes propagate correctly                                                  |
| T-07 | Individual piece logic — threatening/threatened per config (currently only tested all-on) |
| T-08 | Drag-and-drop piece movement (once F-02 lands)                                            |
| T-09 | Systematic test gap review — audit all existing tests for missing coverage                |

---

## Research Tasks

| #    | Topic                                                                                                                                  |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------- |
| R-01 | Chess engine integration — how does it interact with fog/friction mechanics? What engines are viable?                                  |
| R-02 | Playwright vs computer use (OS-level mouse/screen control) — debate which fits which test types; possibly both for different scenarios |

---

## Resolved Decisions

| #    | Decision                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | **"Victory conditions"** is canonical — already standard in all docs, more descriptive                                                      |
| D-02 | Dashboard/spectator: clicking a live game in lobby → spectator view; option to join a random game; add search/filter to lobby (N-01 + N-02) |
| D-03 | Playwright vs computer use — R-02 research task, debate before committing                                                                   |

---

## Verify

| #    | Item                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------- |
| V-01 | Rules confirm only 1 victory condition is ever drawn — verify in `docs/game-design.md` and `docs/behavior-specs.md` |
