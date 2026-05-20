# Session 6 — Preset Configs + Modal Redesign
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Items in scope:** N-03, N-04, N-05  
**Depends on:** Session 1 (stable baseline)  
**JK required:** Yes — JK picks preset names, piece configs, and rule configs before implementation

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents | JK? |
|--------|------|----------------|-------------|----------|-----|
| 1 | Design piece config presets | `/atelier` | JK as creative director selects preset piece configurations (e.g., standard, all-bishops, heavy-pieces-only) and names them; agents draft the config objects for review. | 3 | ✓ |
| 2 | Design game rule presets | `/atelier` | JK names and defines preset game rule configurations (max turns, budget, fog/friction settings) with fun names; agents draft the config objects. | 3 | ✓ |
| 3 | Implement piece config presets | `none` | Add preset piece configs to `src/game/piece-config.ts` as named exports; wire a preset selector into `PieceConfigModal.jsx`. | 1 | |
| 4 | Implement game rule presets | `none` | Add preset rule configs to a new `src/game/rule-presets.ts`; wire a preset selector into `AdminConfigModal.jsx`. | 1 | |
| 5 | Redesign admin modal | `none` | Improve AdminConfigModal.jsx layout, labels, and UX — add preset selector, improve field descriptions, cleaner apply/cancel flow. | 1 | |
| 6 | Redesign pieces modal | `none` | Improve PieceConfigModal.jsx layout — add preset selector, cleaner table headers, better symmetry note, visual feedback when values change. | 1 | |
| 7 | Run full test suite | `none` | Run `npm test` and `npm run test:e2e`; confirm all pass. | 1 | |
| 8 | Commit preset + modal work | `none` | Stage and commit all Session 6 changes. | 1 | |

**Total agents:** 12 + 1 orchy = 13  
**Critical path:** `1 → 3 → 5 → 7 → 8` and `2 → 4 → 6 → 7 → 8` (two parallel tracks, both merge at step 7)

---

## Per-Item Context

### N-03 — Preset Piece Configurations
**File:** `src/game/piece-config.ts`  
**Current state:** `pieceCapabilitiesDefault` is the only config — all pieces have standard view/sight/jam/friction/threat/value settings.

**Preset ideas to discuss with JK:**
- **Standard** — default caps (already exists, just needs a name)
- **All Bishops** — high view range, all pieces have bishop-level sight
- **Heavy Pieces** — high piece values, increased friction
- **Ghost Mode** — all pieces have high jamming, hard to see anything
- **Transparent** — all pieces fully visible, no fog
- **Chaos** — high friction everywhere

**Config structure** (from `src/game/piece-config.ts`):
```typescript
export type PieceCapabilities = {
  viewRange: number;       // how far a piece can see
  sightStrength: number;   // strength of vision
  jammingValue: number;    // how much this piece jams opponent vision
  friction: boolean;       // is this piece subject to friction?
  showThreatening: boolean; // show pieces this piece threatens?
  showThreatened: boolean; // show pieces threatening this piece?
  value: number;           // material value for scoring
}
```

### N-04 — Preset Game Rule Configurations
**File:** `src/pages/Setup.jsx` (admin config state), `AdminConfigModal.jsx`  
**Current rule parameters:** Max Turns, Max Budget  

**Preset ideas to discuss with JK:**
- **Standard** — default settings (20 turns, standard budget)
- **Blitz** — fewer turns, same budget (faster game)
- **Endgame** — more turns, reduced budget (bigger piece configs)
- **Fog of War Classic** — specific fog/friction settings
- **Open Board** — no fog, no friction (pure chess variant)

**Note:** Budget and turn count are the current config knobs. If friction and fog level become configurable (they're currently hardcoded), presets could include those settings too. Check AdminConfigModal.jsx for what's currently configurable.

### N-05 — Admin + Pieces Modal Redesign
**AdminConfigModal.jsx** (66 lines) — fairly simple two-field form. Redesign needs:
- Preset selector dropdown at the top
- Better field descriptions (what does "Max Budget" actually mean in plain language?)
- Visual feedback when a preset is selected (fields update)

**PieceConfigModal.jsx** (102 lines) — 6-row × 8-column table. Redesign needs:
- Preset selector at the top
- Cleaner column headers (abbreviations like "Threat↑" are not self-explanatory)
- Tooltip or help text explaining each capability
- Visual feedback when preset is applied (table updates)
- The symmetry note "Settings apply to both colors symmetrically" should be more prominent

---

## Notes for Session Start

- Steps 1 and 2 are both JK-driven design sessions. Don't implement anything until JK has approved the preset names and configs.
- The `/atelier` structure is right here — JK holds aesthetic/naming authority, agents propose, JK approves.
- Piece config presets are pure data (just objects in `piece-config.ts`) — cheap to implement once JK decides.
- Rule presets may need a new file (`src/game/rule-presets.ts`) since `piece-config.ts` is already the piece config home.
- Check if the current `AdminConfigModal` and `PieceConfigModal` sync changes to the opponent in real time — if not, that's T-01 in Session 7.
