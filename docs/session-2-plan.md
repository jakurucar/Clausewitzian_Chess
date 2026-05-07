# Session 2 — Copy Pass
**Created:** 2026-05-07  
**Status:** Planned, not started  
**Findings source:** docs/review-findings.md  
**Items in scope:** C-01–C-10  
**Depends on:** Nothing (can run any time)  
**JK required:** Yes — every page needs JK sign-off before implementation

---

## Plan Table

| Step # | Task | Agent Structure | Description | # Agents | JK? |
|--------|------|----------------|-------------|----------|-----|
| 1 | Lobby philosophy session | `/talking-circle` | JK explains the brand voice and philosophy for the lobby before any copy is written — this sets the tone for every other page. | 3 | ✓ |
| 2 | Write + approve login copy | `none` | Draft replacement copy for C-01 (handle, callsign, PATIENT MIND); present to JK for approval; implement on sign-off. | 1 | ✓ |
| 3 | Write + approve lobby copy | `none` | Full rewrite of lobby page copy (C-03) using philosophy from step 1; JK approves before implementation. | 1 | ✓ |
| 4 | Write + approve invite modal copy | `none` | Draft replacement copy for C-02 (invitation modal text and CTA labels); JK approves before implementation. | 1 | ✓ |
| 5 | Write + approve setup page copy | `none` | Copy pass for C-04 (setup page labels, instructions, button text); JK approves before implementation. | 1 | ✓ |
| 6 | Write + approve play screen copy | `none` | Copy pass for C-05 (play screen labels, status messages, friction text, pass button); JK approves before implementation. | 1 | ✓ |
| 7 | Write + approve VC modal copy | `none` | Copy pass for C-06 (victory conditions modal — descriptions, progress labels, "your VC" badge text); JK approves. | 1 | ✓ |
| 8 | Write + approve admin modal copy | `none` | Copy pass for C-07 (admin config modal — field labels, apply/cancel, descriptions); JK approves. | 1 | ✓ |
| 9 | Write + approve pieces modal copy | `none` | Copy pass for C-08 (piece config modal — column headers, symmetry note, button text); JK approves. | 1 | ✓ |
| 10 | Write + approve game over copy | `none` | Copy pass for C-09 (game over / end state modal — victory/defeat heading, score labels, back to lobby CTA); JK approves. | 1 | ✓ |
| 11 | Global "fates" replace | `none` | Find all instances of "fates" in src/ and replace with "victory conditions" (C-10); verify with grep. | 1 | |
| 12 | Commit copy changes | `none` | Stage and commit all approved copy changes with a human-sounding conventional commit. | 1 | |

**Total agents:** 12 + 1 orchy = 13  
**Critical path:** `1 → 3 → 11 → 12` (lobby philosophy gates all other copy; C-10 cleanup runs last)

---

## Per-Item Context

### C-01 — Login Page
**Current bad copy:** "HANDLE" (field label), "callsign" (placeholder), "PATIENT MIND" (hero text or tagline)  
**File:** `src/pages/Login.jsx`  
**What to preserve:** The tone should match the lobby philosophy from step 1. JK has strong opinions here — don't pre-draft before the philosophy conversation.

### C-02 — Invitation Modal
**File:** `src/pages/InviteModal.jsx` (45 lines)  
**Current copy:** "{name} has invited you to play", "Accept the challenge", "Decline"  
**Known issue:** The game rules description inside the modal may also need updating.

### C-03 — Lobby Page
**File:** `src/pages/Lobby.jsx` (180 lines)  
**Current copy:** "Find an opponent now", "Or challenge a player", "Signed in as", "Live games", "No games in progress"  
**Note:** This is the most important page for copy — JK wants to explain the philosophy and what parts of the game's character should shine through. **Do this first, before other pages.** The tone here propagates to every other screen.

### C-04 — Setup Page
**File:** `src/pages/Setup.jsx` (330 lines)  
**Current copy:** "Place pieces in your back two ranks. Click a piece below, then click a square.", breadcrumb steps ("Match · Place your pieces · Play"), budget labels  
**Note:** Breadcrumb text is also a UX concern (U-01 in Session 3) — coordinate so copy and sizing changes don't conflict.

### C-05 — Play Screen
**File:** `src/pages/Play.jsx` (415 lines)  
**Current copy:** "Turn {N} of {maxTurns}", "Your move", "{opponent}'s move", friction messages, "Pass turn", "Your victory conditions"

### C-06 — Victory Conditions Modal
**File:** `src/pages/VCDrawerModal.jsx` (114 lines)  
**Current copy:** "Victory conditions · secret", "Your four paths to winning", VC titles/descriptions  
**Note:** "your four paths" implies you have all four — but you only have one. This should be fixed here as part of copy. Coordinate with U-05 (VC highlight) in Session 3.

### C-07 — Admin Config Modal
**File:** `src/pages/AdminConfigModal.jsx` (66 lines)  
**Current copy:** "Admin Config", "Max Turns", "Max Budget", "Cancel", "Apply"

### C-08 — Piece Config Modal
**File:** `src/pages/PieceConfigModal.jsx` (102 lines)  
**Current copy:** "Piece Config", column headers (View, Sight, Jam, Threat↑, Threat↓, Friction, Value), "Settings apply to both colors symmetrically"

### C-09 — Game Over Modal
**File:** `src/pages/GameOverModal.jsx` (138 lines)  
**Current copy:** "Victory" / "Defeat" / "Game Over", final score breakdown, "Back to lobby"

### C-10 — Global "fates" → "victory conditions"
**Search command:** `grep -r "fates" src/`  
**Known location:** Login page — "fates" appeared in at least one place as a synonym for victory conditions  
**Fix:** Find-replace all instances; verify with grep returning 0 results

---

## Notes for Session Start

- Step 1 is not optional. Do not write any copy before JK explains the lobby philosophy.
- Every step has a JK approval gate before implementation. Present the draft, wait for explicit OK, then write to file.
- The copy pass and UX improvements (Session 3) touch some of the same components. If running back-to-back, check for conflicts on VCDrawerModal and Setup breadcrumb.
