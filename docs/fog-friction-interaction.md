# Fog + Friction Interaction

**Status: Closed — no special handling required.**

Fog and friction compose cleanly because they operate at different layers.

**Friction** resolves first, server-side, and determines the actual board state: your piece moves normally, deviates to a random adjacent square, or is blocked entirely. The result is the authoritative FEN.

**Fog** runs after, as a client-side view filter on that authoritative FEN. It computes visibility from where your pieces actually are — not where you intended them to go. If friction deviated your piece to d3 instead of e4, you see what d3 can see. If friction blocked your piece, the board doesn't change and your fog view doesn't change.

**Specific cases:**

- *Deviation into a hidden square:* Your piece ends up somewhere you didn't intend. Fog reveals from the actual landing square. You see where you stumbled. Intentional.
- *Deviation into an occupied opponent square:* Treated as a normal capture — the opponent piece is removed, your piece lands there, fog updates accordingly.
- *Friction blocking:* Your piece stays put. Fog is unchanged. The blocking piece is yours and is never hidden from you.
- *Opponent pieces in fog:* Friction only acts on the moving player's piece. Opponent pieces hidden by fog are irrelevant to friction resolution.

No code changes are needed. This interaction was flagged as unspecified (BUG-26) but the behavior falls out correctly from the existing architecture.
