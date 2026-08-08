# Matriarchy Brief: Independent Test Audit — Clausewitzian Chess

**Structure:** /matriarchy (Facilitator + Clan agents + Elder)
**Date:** 2026-05-16
**Source:** docs/test-audit-independent-20260516.md

---

## Clan Round

---

**Craft** | _Technical correctness — what the tests actually guard_

**Position:** The unit layer is genuinely strong. victory.ts at 100% mutation score, clausewitzian-rules.ts with private-API canary tests, and the pipeline integration test are all examples of tests written to catch real bugs. However, the useGameEvents tests are a structural mistake: they test a hand-rolled copy of the handler. If `useGameEvents.js` changes, those 10 tests never know. A D-grade component sitting in the middle of the integration layer is a gap that looks covered but isn't.

**What must not be lost:** The distinction between "this code was executed" and "this code was tested." The useGameEvents copy-test and the vacuous score panel test pass without protecting anything.

**Gift to the group:** The fog-integration positive assertion gap is subtle but important. Tests that only assert "no black pieces visible" cannot catch a fog implementation that returns an empty board. Both sides of the invariant are required.

---

**Care** | _EduCATE students — top HS / freshman-junior college — who will submit PRs_

**Position:** From the student maintainer's perspective, the most dangerous gaps are in integration and E2E. A student who breaks Alice↔Bob sync gets a failing pipeline.integration test — good. A student whose fog regression returns an empty board passes the fog-integration tests — not good. Tests should tell students _what broke and why_.

**What must not be lost:** Test readability as curriculum documentation. The clausewitzian-rules.ts canary tests serve as documentation that private API usage is intentional. This pattern should be preserved and extended.

**Gift to the group:** The property test problem is partly a labeling problem. `fc.constantFrom(5 FENs)` is parameterized testing, not generative. For students learning about testing, a mislabeled "property test" teaches the wrong lesson. Rename them `it.each`, reserve `fc.property` for actual generators.

---

**Horizon** | _Second-order effects — 2 years out_

**Position:** The suite reveals an asymmetry that will grow: the game logic layer (895 tests) is thoroughly tested; app.js (869 lines, 0 tests) is not. As students add socket events, they have no test safety net. Every session that improves game logic tests without touching app.js makes the imbalance harder to close.

**What must not be lost:** The pipeline.integration test is the most forward-looking test in the suite. It should be the model for future integration tests of any new game mechanic, not a one-off.

**Gift to the group:** The useGameEvents D-grade is not just a test quality problem — it's a coupling problem. `useGameEvents.js` is not designed for testability. Fixing the test will require extracting the handler factory — which is also good design. The test problem and the design problem are the same problem.

---

**Boundary** | _Risk — what could cause a live game to fail silently_

**Position:** Three gaps have production-failure potential: (1) Score panel vacuous test — a bug breaking score display passes every test. (2) App.js auth gap — any socket can emit `resign` or `gameover` for any game; no test guards this. (3) Fog-integration positive assertion gap — getVisibleFEN returning an empty board passes all tests. The auth gap is highest risk because it's exploitable via browser dev console.

**What must not be lost:** "Documented risk" is not "mitigated risk." The auth gap is documented in three places but guarded in none.

**Gift to the group:** The chess.js version pin is the boundary fix that protects the entire private-API-dependent codebase from a chess.js patch silently breaking gameplay. The canary tests catch any bump. This is a model for protecting fragile dependencies.

---

**Falsification** | _Why might these findings NOT be as serious as presented?_

**Challenges:**

1. **useGameEvents D-grade:** The hand-rolled `makeOnMove` mirrors the real handler in ~35 lines. If production changes, the copy doesn't follow — but the E2E tests (king-capture, game-mechanics, spectator) exercise `useGameEvents.js` indirectly. The D-grade reflects structural defect, but actual risk is partially covered.

2. **Score panel vacuous test:** Score display is primarily visual. A bug here is caught by any human running the game for 30 seconds. The feature is not mission-critical to game correctness.

3. **App.js 869 lines, 0 tests:** The auth vulnerability is real, but the audience is MIT EduCATE students in a controlled classroom — not public adversarial users. Trust-based socket architecture is an explicit design decision documented in behavior-specs.md. Risk is proportionate to the threat model.

---

**The Elder** | _Long horizon, accumulated wisdom_

**What the past tells us:** Every project that defers server-side testing pays compound interest debt. App.js is 869 lines today. In 6 months of student PR activity it will be 1,200. The cost of adding server tests scales with complexity; the cost of deferring scales with time.

**What the future asks of us:** In 2 years, a student will submit a PR adding a new socket event to app.js. There will be no test template. The student will write code that works in their browser. It will break in the classroom with 10 concurrent players. JK will get a bug report with no regression test to root-cause from.

**The thing no one has named yet:** The most dangerous gap is the interaction between layers. A student changes `useGameEvents.js`. The hand-rolled copy doesn't match. Unit tests pass. E2E tests fail — but only if the student runs the full E2E suite, which takes 30 minutes. The gap between "unit tests pass" and "E2E tests fail" is 30 minutes of false confidence. That window is where bugs ship. Closing the useGameEvents defect closes that window.

---

## Facilitator Synthesis

**What I hear:** The session produced real, durable improvements. The remaining gaps cluster around three architectural seams: the React hook layer (useGameEvents), the server layer (app.js), and the visual verification layer (fog-integration positive assertions, score panel). These are not random gaps — they're the boundaries between layers the session could test safely and layers it couldn't.

**Where the tension lives:** Boundary and Falsification disagree on auth gap urgency. Both are right for different deployment scenarios. This tension deserves a choice, not a smooth-over.

**Consensus path:** Address structural defects in priority order: (1) Fix useGameEvents to test the real hook — closes the 30-minute false-confidence window. (2) Fix score panel selector — 10 minutes, removes a vacuous test. (3) Create one server-side socket test as a template — not full app.js coverage, just the pattern. Hold auth gap as named, documented risk proportionate to EduCATE threat model. Place it explicitly on Session 10 security review agenda.

**What each clan releases:**

- Craft releases treating useGameEvents as today's blocking issue — it's tomorrow's, and naming that is honest
- Care releases hope for perfect property test labeling before next session — editorial, not safety-critical
- Horizon releases expectation of full app.js testing this session — won't happen, better named than pretended
- Boundary releases demand that auth gaps block progress — documented, proportionate, on the roadmap

---

## Clan Response

- **Craft:** honored
- **Care:** partial — property test relabeling matters for curriculum integrity; one line in the synthesis
- **Horizon:** honored — Elder's 30-minute window is carried; app.js template idea is concrete
- **Boundary:** partial — auth gap should be explicitly on Session 10 agenda, not just "held as known risk"
- **Falsification:** honored — synthesis doesn't overclaim; D-grade named, partial E2E coverage acknowledged
- **Elder:** The synthesis holds the long view. What it does not hold: the compounding cost of deferral. Every month app.js grows without tests, the cost rises. Name this as a commitment to return, not just a deferred task.

---

## Final Synthesis

**The consensus:** The session earned B+. That's real. The finishing work is nine bounded tasks, all under 2 hours, none requiring architectural changes.

**What this carries:** The game logic layer is genuinely trustworthy. The pipeline integration test is a model to replicate. The isFrictionBlocked fix is documented, verified, closed. The mutation testing on victory.ts is a standard to hold.

**What was released:** Full E2E real-piece-move coverage is the next session's opening task. Full server testing of app.js is a future session. Property test relabeling is editorial — should happen, doesn't block anything.

**Minority view on record:** Boundary notes that the auth gap (any socket can resign any game, emit gameover for any game) is a real security risk. It is proportionate to the EduCATE threat model _today_ — classroom-only, known participants. If the game moves toward public access or external demonstration, this gap becomes critical immediately. This view is preserved because the deployment context may change.

**Long-horizon note (Elder):** Before the next student-facing session, create `tests/server/login.test.js` — even a single test for the login handler. That file becomes the template. Students who add features see it exists, know where to put their tests, and learn the pattern. The cost is one hour. The benefit compounds with every student PR for the lifetime of the curriculum.

---

## Action Items

| #   | Action                                                                                           | Domain          | Why it matters                                                          |
| --- | ------------------------------------------------------------------------------------------------ | --------------- | ----------------------------------------------------------------------- |
| 1   | Fix score panel selector — find it in Play.jsx, remove conditional escape                        | Craft           | Removes vacuous test that passes through broken score display           |
| 2   | Export handler factory from `useGameEvents.js`, import it in the test                            | Craft / Horizon | Closes 30-minute false-confidence window between unit pass and E2E fail |
| 3   | Write one real piece move E2E — hookDrop → wait → assert opponent visibleFEN changed             | Craft           | Single most valuable missing test in the entire suite                   |
| 4   | Rename `fc.constantFrom(...)` tests to `it.each`, reserve `fc.property` for real generators      | Care            | Curriculum integrity — students learn from test patterns                |
| 5   | Add king-capture reverse case + scores display verification                                      | Boundary        | B-11 regression guard is thin with only one direction                   |
| 6   | Add positive assertions to fog-integration — white's own pieces appear in correct rank positions | Boundary        | Negative-only assertions miss empty-board regressions                   |
| 7   | Create `tests/server/login.test.js` as socket event test template                                | Horizon / Elder | One file gives every future student a model                             |
| 8   | Hardcode mid-game depth-3 perft anchor (run slow suite, pin the count)                           | Craft           | Self-referential consistency check is not a regression anchor           |
| 9   | Add auth gap explicitly to Session 10 security review agenda                                     | Boundary        | Named risk on roadmap, not buried in a comment                          |
