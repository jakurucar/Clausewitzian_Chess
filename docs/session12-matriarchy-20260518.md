# Session 12 Final Quality Gate — Matriarchy Brief
**Date:** 2026-05-18  
**Purpose:** Confirm "Session 12 good to go for Session 13" or surface blockers  
**Input:** Session 12 test scorecard (unit A-, E2E D+, 19 E2E definitive failures)

---

## Clan 1 — Unit Test Quality

1022 passing, 98.29% statement coverage, 100% function coverage, branch coverage at 92.23% — this is a strong unit baseline. The mutation scores tell the real story: fog at 92.34%, friction at 100%, rectify at 88.1% (with a credible ceiling argument), victory at ~97%, rules at ~96%. These are not vanity numbers. The mutation suite is adversarially designed and the survivors in rectify have been examined and confirmed equivalent. This is A- work and I'll stand behind that.

The gaps I'm required to name: `sendscores` scope fix — the critical server-side change from Session 12 — has no unit test coverage in `server-integration.test.ts`. The resign handler and stale-event guard are missing from `useGameEvents.test.ts`. These are real gaps, not cosmetic. But they are bounded and well-understood. They do not invalidate the A- grade; they are items for Session 13's code quality pass.

My view: unit quality is not a blocker. The module-level logic is well-verified. Proceed.

---

## Clan 2 — E2E Test Quality

I will not soften this. D+ is the grade and it is deserved.

19 definitively failed tests is not a rounding error. This is roughly 15% of the E2E suite failing with both retry attempts exhausted. The failures cluster around the most important things in the game:

The `__onPieceDrop` hook cluster is 7 tests across 4 spec files. These are not isolated — they span `game-mechanics`, `game-play`, `score-accumulation`, and `king-capture`. The root cause is unknown. "Could be wrong build artifact or regression in VITE_TEST_MODE hook registration" is not a diagnosis. It is a guess. An unknown root cause in a test hook that touches move-drop across 4 spec files is not a minor issue.

The reverse king-capture failure deserves particular attention. King Capture is the **default victory condition** of this game. Black winning by king capture is not an edge case — it is half of the core gameplay loop. If `king-capture:243` is failing and the root cause is unknown, there is a real possibility this is a production regression, not a test environment artifact.

`score-accumulation.spec.ts` at 0/1 is a complete absence of E2E verification for an entire feature. The spectator gameover tests definitively failing means Session 12's stated fix is unverified at the level that matters.

The 8 flaky tests recovered on retry — that's a 6.4% flakiness rate before counting the definitive failures. That is not a healthy test environment.

My position: the E2E state is NOT acceptable for proceeding to Session 13 as a "good to go." Session 13 is code quality iterations — if you go in without knowing whether king capture works end-to-end, and code changes break it further, you will not know until it's worse.

---

## Clan 3 — Infrastructure & Tooling

The infrastructure picture is mixed, and I want to separate two distinct problems that are being conflated.

**Problem A: Known headless drag limitations.** The `__onPieceDrop` hook exists precisely because headless drag-captures are impossible via pointer events in this stack. This is documented in `docs/gotchas.md`. The hook is the correct architectural response to a known constraint. If the hook cluster is failing, the first diagnostic question is: was `build:e2e` run (not `build:client`)? The MEMORY.md calls this out explicitly. If the E2E failures are due to a wrong build artifact, that is a process failure in test execution, not a production regression. These are different things.

**Problem B: Genuine unknown regressions.** If `build:e2e` was run correctly and the hook cluster is still failing, that is a real regression in VITE_TEST_MODE hook registration. I cannot tell from the scorecard which of these is true. That ambiguity is the infrastructure failure.

The 31.7-minute E2E runtime is a CI problem. With 8 flaky tests and 19 definitive failures, the suite is not CI-ready in its current state. The `workers: 1, fullyParallel: false` configuration is intentional (MEMORY.md), but it means every flaky test costs maximum wall time.

The maxTurns slider injection timeout at 1.5 minutes is a fragile test design — that's a candidate for refactoring in Session 13.

My ask before declaring Session 12 complete: confirm whether `build:e2e` was used for this scorecard run. If not, re-run. If yes, the hook cluster failures are real and must be diagnosed.

---

## Facilitator Synthesis

There is genuine consensus on two points: the unit quality is strong and not a blocker, and the E2E failures cannot be waved away before moving to Session 13. The clans are not actually in disagreement about the facts — they disagree about what those facts mean for the verdict.

**Where consensus exists:**
- Unit A- is well-earned. Mutation scores at this level are credible.
- The E2E suite has a real problem. 19 definitive failures, unknown root cause on the hook cluster, and an unverified Session 12 fix are not acceptable uncertainty to carry into code quality iterations.
- The infrastructure question about `build:e2e` vs `build:client` is unresolved and must be resolved before any verdict is final.

**Genuine disagreement:**
- Clan 2 argues the D+ E2E grade blocks Session 13 entirely. Clan 3 argues that some failures may be process artifacts (wrong build), and that a re-run with the correct build could materially change the picture. Clan 1 is agnostic — unit quality holds regardless.

**Minority view preserved on record:**
- Clan 2's strongest point — that an unknown root cause touching the default victory condition is a production risk, not just a test risk — is not resolved by any build artifact argument. Even if `build:e2e` was run correctly, the reverse king-capture failure in `king-capture:243` needs an explanation before Session 13 begins code changes that could mask or worsen a production regression.

**The pivot point:** The entire verdict hinges on whether the `__onPieceDrop` cluster failures are a build process error or a genuine regression. That question has a binary answer and can be resolved in one diagnostic run.

---

## Elder's Long View

Three months from now is late August 2026. By that point, the roadmap calls for Sessions 13–21 to be complete: code quality, security review, feature work, final testing, deployment, live pen test, close-out. That is eight sessions in roughly three months.

Here is what I see from the high ridge:

The unit suite is a genuine asset. 1022 tests at 98.29% statement coverage with meaningful mutation scores is the kind of foundation that lets you refactor confidently in Session 13. That work is not wasted.

The E2E suite is a liability until the hook cluster root cause is understood. Not because 19 failures are catastrophic — they may turn out to be process artifacts — but because **undiagnosed failures in a test suite are worse than no tests for those cases**. They create false confidence about what you know and what you don't. Going into Session 13 code quality iterations with an undiagnosed E2E failure in the default victory condition is a risk that compounds. If Session 13 changes something that worsens the king-capture regression, the signal will be buried in existing noise.

The long view says: spend 30–60 minutes at the top of Session 13 resolving the diagnostic question (correct build, re-run, root cause). Do not proceed into code quality work until you know whether `king-capture:243` is a test environment artifact or a production bug. The cost of that diagnostic is small. The cost of carrying forward an undiagnosed regression through Sessions 13–15 is not.

The spectator gameover tests failing is a specific, bounded concern. Session 12's stated fix is unverified at E2E level. That is a Session 13 item, but it should be item #2 after the hook cluster diagnosis, not buried in the general code quality pass.

At the Session 21 horizon: the quality gate (B floor on all 10 files) is reasonable and the unit work is tracking toward it. The E2E fragility is the drift risk. If the 31.7-minute suite stays flaky and non-CI-ready through Sessions 13–15, you will arrive at Session 16 (JK's final testing) with a test suite you cannot fully trust. Fix the E2E foundation now, before feature work in Session 15 adds more surface area to test.

---

## Verdict

**❌ NOT READY — with specific, actionable conditions to flip.**

Session 12 is NOT cleared for Session 13 as a clean hand-off. The unit work is solid and carries forward. The E2E state has unresolved questions that must be answered before code quality iterations begin.

### Exact Conditions to Flip to READY

**Condition 1 — Confirm build artifact:** Verify the Session 12 scorecard was produced with `npm run build:e2e` (not `build:client`). If it was not, re-run the E2E suite with the correct build and produce an updated count of definitive failures. This single check may resolve the `__onPieceDrop` cluster entirely.

**Condition 2 — Diagnose `king-capture:243`:** Regardless of build artifact outcome, confirm whether reverse king-capture (black winning by king capture) is a production regression or a test environment failure. This is the default victory condition. A definitive answer — not a guess — is required before Session 13 proceeds.

**Condition 3 — Confirm or retract the spectator gameover fix:** `spectator.spec.ts:140` and `:166` definitively fail. Either diagnose and fix, or explicitly retract the Session 12 claim that this is resolved and carry it as an open item into Session 13 with a clear label.

### Items Explicitly Not Blocking Session 13
- `sendscores` unit coverage gap → Session 13
- Resign handler and stale-event guard gaps → Session 13
- `error-flows` empty/whitespace username timeouts → Session 13
- F17 maxTurns slider injection fragile → Session 13
- 8 flaky tests → acceptable with retry
- 31.7-minute runtime → CI infrastructure concern, Session 13/17
- `drag-approaches.spec.ts` diagnostic mixed into suite → hygiene, Session 13

**The flip is not far. Conditions 1–3 are fast checks — under an hour combined. But they require answers, not assumptions.**
