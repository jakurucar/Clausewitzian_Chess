# Session 15I Plan — Spectator

**Date:** 2026-05-29
**Status:** In progress

---

## Destination

Spectator reactions (C7) shipped and tested. C30 scope confirmed. All tests green. Single commit.

## Definition of Done

- [ ] C7 implementation complete: `spectatorreact` handler in app.js, reaction feed + emoji palette in Spectator.jsx, spectator badge in Play.jsx, kit.css styles
- [ ] C30 verified: spectator page shows live human games only, no past games or replays, no MongoDB read path in spectator flow
- [ ] 1318/1318 unit/integration tests passing
- [ ] 175/175 E2E tests passing (includes new `spectator reaction appears in feed` test)
- [ ] `npm run lint` clean
- [ ] Single commit tagged `feat: session 15I — spectator reactions (C7) + scope verified (C30)`

---

## Steps

### Step 1 — C7: Spectator Reactions (DONE)

**Status:** Implemented, not yet committed.

**What was built:**
- `app.js` — `spectatorreact` socket handler: rate-limited 10/min, emoji allowlist `['😮','👏','🔥','😬','♟','🤯']`, players blocked from reacting to own game, emits to `io.to(gameId).to('spectator:' + gameId)`
- `Spectator.jsx` — `reactionFeed` state + `onSpectatorReact` handler, 3s auto-expire with cleanup, `FeaturedCard` emoji palette (logged-in only), feed overlay, `handleReact` callback
- `Play.jsx` — `spectatorReact` state, `spectatorreact` listener, badge `<div className="gp-spec-react">`
- `kit.css` — `.sp-react-feed`, `.sp-react-item`, `@keyframes sp-react-in`, `.sp-react-palette`, `.sp-react-btn`, `.gp-spec-react`
- `tests/e2e/spectator.spec.ts` — `'spectator reaction appears in feed'` test

**No further action needed.**

---

### Step 2 — C30: Verify Spectator Page Scope (DONE)

**Status:** Verified inline — no code changes needed.

**Findings:**
- `activeGamesList` emits only `Object.values(activeGames)` (in-memory, live games only)
- `spectatorJoin` reads only `activeGames[gameId]` — no MongoDB read path
- `gameover` removes games from rail immediately
- No replay or history data flows through any spectator socket event
- Bot color indicator: deferred to 15J (no bots exist yet, N/A)

**C30 is satisfied as-implemented.**

---

### Step 3 — Full Test Suite Pass

Run unit tests and E2E suite to confirm all fixes from this session are stable:
- `npm test` — target 1318/1318
- `npm run build:e2e && npm run test:e2e` — target 175/175

Fix any regressions before proceeding to commit.

**Agent:** none (mechanical)

---

### Step 4 — Lint Pass

`npm run lint` — must be clean before commit.

**Agent:** none (mechanical)

---

### Step 5 — Memory + Commit

Update session-log.md with 15I outcomes. Mark C30 resolved in tech-debt.md.

Commit all staged changes:
```
feat: session 15I — spectator reactions (C7) + scope verified (C30)
```

**Agent:** none (mechanical)

---

## Critical Path

1 (done) → 2 (done) → 3 → 4 → 5

## Risks

- **E2E server availability:** `spectator reaction appears in feed` test requires MongoDB running and server with `NODE_ENV=test TEST_RATE_LIMIT_DISABLE=true`
- **`spectatorreact` self-join guard:** test uses `charlie` (not alice/bob) so the player-guard should not fire — but if charlie somehow has a gameId match it will silently drop
- **C7 reaction emoji unicode:** emoji allowlist must match exactly between app.js and Spectator.jsx — both use `['😮','👏','🔥','😬','♟','🤯']`

---

## Open Items Carrying into 15J

- Bot color indicator (C30 implementation note) — no bots exist yet; add badge hook when AI framework lands
- **15J scope:** C1 (AI opponent mode UI), D1 (minimax evaluator), D2 (Fairy-Stockfish), D3 (ImpCatcher — evaluate viability first)
- D3 (ImpCatcher) flagged PENDING evaluation — assess before committing to build
