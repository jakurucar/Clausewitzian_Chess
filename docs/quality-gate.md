# Quality Gate — Session 12

## Criteria

Every file in the codebase must score **B or better** on an independent adversarial code review
before any feature development begins.

## Files in scope

fog.ts, friction.ts, piece-config.ts, rectify.ts, victory.ts, clausewitzian-rules.ts,
fenUtils.js, app.js, Play.jsx, Setup.jsx

## Current grades (session 10 rescore)

See docs/code-review-session10.md

## Consequence of not passing

**Feature work is blocked.** No new game mechanics, UI features, or backend capabilities
until the quality gate is cleared. Fix sessions continue until every file reaches B or better.

## How to verify

Run an independent adversarial code review at the start of session 12:

- Spawn a code-reviewer subagent with no knowledge of prior sessions
- Grade each file individually against the same criteria as sessions 9 and 10
- Any file below B is a gate failure

## Rationale

This codebase is a teaching artifact for MIT LL EduCATE students. Student PRs are reviewed
by JK but the underlying code is the model students learn from. A codebase with known
security holes and correctness bugs teaches the wrong lessons. The quality gate exists to
ensure the model is worth learning from before new complexity is added on top of it.
