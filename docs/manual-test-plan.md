# Clausewitzian Chess — Manual Test Plan

**How to use:** Two browser tabs signed in as different users (or one tab + bot game for single-player flows). Start the server with:

```
NODE_ENV=test TEST_RATE_LIMIT_DISABLE=true TEST_COLOR=inviter VITE_TEST_VC=0 node app.js
```

Check each box when verified. Note failures inline.

---

## 1. Server & Infrastructure

- [ ] `GET /health` returns 200 and reports DB connected
- [ ] App loads at `http://localhost:3000`
- [ ] Any unknown route (e.g. `/foo`) shows the NotFound page
- [ ] ErrorBoundary — deliberately throw a JS error (console); confirm "Friction blocked this move" screen with Reload + Back to login buttons

---

## 2. Login Page

- [ ] Page loads with two random username options and a re-roll button
- [ ] Re-roll generates two new names
- [ ] Clicking a name selects it (highlighted)
- [ ] Connect button shows "Joining…" and disables inputs during connection
- [ ] Successful login navigates to `/lobby`
- [ ] Duplicate username rejected — log in with same name in a second tab; confirm error banner with reason
- [ ] Session token restored — reload the lobby tab; confirm it reconnects without needing to log in again
- [ ] Game preview loop animates on the login page background
- [ ] Hero text (fog/friction/VC/force composition rules) is readable
- [ ] GitHub link present in footer
- [ ] Theme toggle (☾/☀) works from login page
- [ ] Colorblind toggle (◑) works from login page — confirm board zone colors shift
- [ ] Dyslexia font toggle (Aa) works from login page — confirm font change

---

## 3. Accessibility (all pages)

- [ ] **Dark/light** — toggle on login, lobby, setup, play; confirm color scheme changes
- [ ] **Colorblind** — enable on login; navigate through lobby → setup → play; board squares turn blue/amber; frozen piece highlight is blue not red; Setup opponent zone is blue not red; all persist across navigation
- [ ] **Dyslexia font** — enable; confirm OpenDyslexic applies globally; disable; confirm Inter restored
- [ ] **Both enabled simultaneously** — no visual breakage
- [ ] **localStorage persistence** — enable colorblind + dyslexia; hard-refresh; confirm both still active
- [ ] **ThemeToggle aria-pressed** — inspect element; confirm aria-pressed reflects current state for all 3 buttons

---

## 4. Lobby

### Player List

- [ ] Other logged-in users appear in the player list
- [ ] Status indicators: Available (green), In queue (violet), Setting up (brass), In game (gray) — verify each by putting a player in each state
- [ ] Search box filters player list (case-insensitive)
- [ ] "Nobody else is here yet" empty state when no other users

### Invitations

- [ ] Invite button appears next to available players; disabled for busy players
- [ ] Sending an invite shows outgoing invite banner with Cancel
- [ ] Receiving an invite shows incoming invite banner with "Open Matchmaking" button
- [ ] Matchmaking badge shows count of pending invites
- [ ] Accept invite → both players proceed to setup
- [ ] Decline invite → invite dismissed for both sides
- [ ] Rescind outgoing invite → invite dismissed for both sides
- [ ] Invite a player who then goes busy → invite auto-dismissed

### Quick Match

- [ ] "Find a match" enters queue, button changes to "Searching…" with Cancel
- [ ] Cancel exits queue
- [ ] Two players in queue → both proceed to setup

### Bot Game

- [ ] "vs. Computer" opens BotPickerModal
- [ ] 4 difficulty cards shown; Expert is disabled ("Coming soon")
- [ ] Beginner, Intermediate, Hard selectable
- [ ] Cancel closes modal without starting
- [ ] Select Beginner + Play → proceeds to setup

### Lobby Chat

- [ ] 6 emoji buttons in Matchmaking Hub send chat bubble to all lobby users

### Navigation

- [ ] Leaderboard link navigates to `/leaderboard`
- [ ] AI Tournament link navigates to `/tournament`
- [ ] Sign Out clears session and returns to `/login`

### Games in Progress

- [ ] Active games appear as cards in sidebar
- [ ] "Spectatable" filter shows only spectatable games
- [ ] Clicking a spectatable game navigates to `/spectator?gameId=...`
- [ ] "No games in progress" empty state when none active

### Last Game Panel

- [ ] Appears after completing a game and returning to lobby
- [ ] Shows opponent name, outcome, move count
- [ ] "View Replay" expands inline ReplayViewer
- [ ] "Clear" button removes the panel

---

## 5. Setup Phase

### Piece Placement

- [ ] Your zone highlighted (purple), opponent zone highlighted (red or blue in colorblind)
- [ ] Drag piece from tray to board — places correctly
- [ ] Click piece in tray to select, click board square to place
- [ ] Click a placed piece to remove it back to tray
- [ ] Cannot place piece outside your zone
- [ ] King required to enable Start and fog preview

### Budget

- [ ] Budget bar fills as pieces placed
- [ ] "Over budget" warning in red if total exceeds max
- [ ] Start button disabled while over budget
- [ ] Piece cost deducted correctly per piece type

### Auto-Fill & Presets

- [ ] Auto-fill button places pieces up to budget (King first)
- [ ] All 6 presets apply valid layouts
- [ ] Presets auto-mirror correctly for black orientation
- [ ] Applying preset overwrites current placement

### Fog Preview

- [ ] Toggle shows purple overlay for squares your pieces can see
- [ ] Preview blocked until King is placed
- [ ] Fog updates when pieces added/removed

### Board Flip

- [ ] Flip button reverses orientation
- [ ] Pieces and zone remain correct after flip

### Readiness Flow

- [ ] Start button disabled until: King placed + within budget
- [ ] Click Start → "Waiting for opponent…" shown until they ready
- [ ] "Opponent is ready" indicator appears before you ready
- [ ] Both ready → proceeds to play

### Game Settings (from Setup)

- [ ] Settings button opens GameSettingsModal
- [ ] "·" badge on button when opponent proposed changes
- [ ] Match tab: Lightning / Standard / Marathon presets set both turns and budget
- [ ] Manual turn and budget sliders work independently
- [ ] Clock preset selector (untimed through classical) works
- [ ] Full fog toggle sets all piece sight ranges to 1
- [ ] Max VCs slider adjusts number of active VCs
- [ ] Piece tab: Default / Long-range / Blind / Scouting presets apply
- [ ] Per-piece sliders: view range, sight strength, jamming value, friction toggle, value
- [ ] Mini-board preview updates when view range changes
- [ ] Contested settings show "!" and resolution buttons (use theirs / split / use standard)
- [ ] Settings marked ok/neutral correctly; both ok required to ready up
- [ ] Warning modal if starting with unreviewed opponent changes

### vs. Bot indicators

- [ ] "vs. Bot" badge visible in setup when playing a bot
- [ ] Bot difficulty shown

### Quit

- [ ] Quit Setup returns both players to lobby

---

## 6. Play Phase

### Board & Movement

- [ ] Fog-of-war applied — only your pieces' visible squares shown; opponent pieces hidden in fog
- [ ] Drag-and-drop move works
- [ ] Illegal move rejected (piece stays)
- [ ] "Your move" indicator pulses on your turn
- [ ] "Opponent's turn" indicator shown while waiting

### Turn & Clock

- [ ] Turn counter increments each move (white + black = 1 full turn)
- [ ] Progress pips show current / max turns
- [ ] Clock displays and counts down on active player's turn (timed game)
- [ ] Clock turns red under 30 seconds
- [ ] Time flag — let clock expire; confirm game ends with flag win

### Friction

- [ ] Friction indicator shows which piece type is frozen this turn
- [ ] Attempt to move frozen piece type — toast: "Your [piece] was blocked by friction"
- [ ] Friction deviation — piece lands on adjacent square; toast: "Your [piece] deviated to [sq]"
- [ ] Deviation square highlighted orange briefly
- [ ] Frozen piece highlight color: red (normal) / blue (colorblind mode)

### Pass

- [ ] Pass button submits a pass move when available

### Resign

- [ ] Resign button ends game immediately
- [ ] Resign button disabled after game over

### Score & VC Panel

- [ ] Two VC progress bars visible
- [ ] King Capture VC: ✓ or — shown
- [ ] Three Check VC: X/3 progress shown
- [ ] Most Material / Most Pieces values update with captures
- [ ] VC Drawer opens from "Your victory condition" button
- [ ] VC Drawer shows all 4 VCs, active ones highlighted in violet
- [ ] Completed VCs shown in green
- [ ] Footer note that VCs are secret

### Captured Pieces

- [ ] Captured pieces display updates when pieces taken
- [ ] "—" when no captures yet

### Move History

- [ ] Move history panel toggle opens/closes
- [ ] Moves listed in SAN notation
- [ ] Auto-scrolls to latest move
- [ ] "No moves yet." empty state at game start

### Quick Chat

- [ ] 6 emoji palette appears on click
- [ ] Sending emoji shows brief chat bubble on opponent's screen
- [ ] Palette hides after send

### Game Settings (read-only in Play)

- [ ] Settings panel toggle shows current game config
- [ ] No edits possible mid-game

### Opponent Connection

- [ ] Connection dot changes when opponent disconnects
- [ ] Opponent disconnect ends game with "opponentdropped"
- [ ] Rejoining a game mid-play (disconnect + reconnect same tab) restores game state

### Fog Reveal at Game End

- [ ] 900ms animation shows full board before match summary modal appears

---

## 7. Game End & Match Summary

- [ ] Modal appears after fog reveal animation
- [ ] Header shows Victory / Defeat / Game Over with end reason
- [ ] Game ID badge present
- [ ] Your scores column (King Capture ✓/—, checks X/3, material, pieces)
- [ ] Opponent scores column
- [ ] VC met shown in green, not met in red
- [ ] Embedded ReplayViewer loads with full game playback (if moves exist)
- [ ] Download PGN button produces a valid `.pgn` file
- [ ] Download JSON button produces a valid `.json` file
- [ ] Rematch button sends invite; if opponent already left, shows "Opponent already left" toast after 4s
- [ ] Back to Lobby navigates to `/lobby` and saves game to Last Game panel

**Win conditions to test at least once:**

- [ ] King Capture win
- [ ] Three Check win (check opponent 3 times)
- [ ] Most Material win (max turns reached, higher material wins)
- [ ] Most Pieces win (max turns reached, more pieces wins)
- [ ] Resign loss
- [ ] Time flag loss

---

## 8. Bot Game (additional checks)

- [ ] Beginner bot makes random moves
- [ ] Intermediate bot (minimax) responds within reasonable time
- [ ] Hard bot (Stockfish) responds; "Fog-blind" means it can see everything
- [ ] Hard bot unavailable → toast: "Hard bot unavailable — playing at Intermediate difficulty instead"
- [ ] Bot game completes to game end with match summary
- [ ] Score comparison works correctly against bot

---

## 9. Spectator Page

- [ ] Navigate to `/spectator` with an active game in progress
- [ ] Game rail (right side) lists active games with White vs Black and turn counter
- [ ] Click game in rail → featured match updates
- [ ] Featured match: Ground Truth board shows all pieces
- [ ] White's View shows white fog perspective
- [ ] Black's View shows black fog perspective
- [ ] Boards update in real-time as moves are played
- [ ] Reaction palette (6 emojis) visible; click sends reaction
- [ ] Reaction feed shows reactions with sender name
- [ ] Reactions appear briefly on both players' screens
- [ ] "Select a match" empty state when no game selected
- [ ] "No games in progress" when rail is empty
- [ ] "This match has ended" when spectated game concludes
- [ ] Spectator URL with `?gameId=` directly loads that game

---

## 10. Replay Page

- [ ] Navigate to `/replay/:gameId` with a valid game ID
- [ ] Loads game and renders ReplayViewer
- [ ] Header shows "White vs Black" + game ID
- [ ] Invalid game ID → "Game not found" (404)
- [ ] No auth required — works logged out
- [ ] **ReplayViewer controls:**
  - [ ] « jumps to initial position
  - [ ] ‹ steps back one move (disabled at start)
  - [ ] › steps forward one move (disabled at end)
  - [ ] » jumps to final position
  - [ ] Move counter shows N / Total
- [ ] **Fog toggle:**
  - [ ] Truth shows full board
  - [ ] White shows white's fog view
  - [ ] Black shows black's fog view
- [ ] **Move log:**
  - [ ] Moves listed in pairs
  - [ ] Click a move in log jumps to that position
  - [ ] Active move highlighted
  - [ ] Auto-scrolls to active move
- [ ] Captured pieces display updates per move position

---

## 11. Leaderboard

- [ ] Page loads with rankings, VC distribution, Human vs AI stats, Fastest wins
- [ ] No auth required
- [ ] Top Players table: rank, name, wins, losses, win%
- [ ] VC distribution bars reflect actual game outcomes
- [ ] Human vs AI stat blocks show win/loss/draw counts
- [ ] Fastest Wins shows top 5 with name, duration, replay link
- [ ] Replay links from Fastest Wins navigate to correct `/replay/:gameId`
- [ ] Game ID search: enter a valid game ID → redirects to replay
- [ ] Game ID search: enter invalid ID → "Game not found."
- [ ] "No games recorded yet" empty state (fresh DB)
- [ ] "Failed to load leaderboard" error state (kill DB and reload)
- [ ] Tutorial button starts leaderboard tour (4 steps)

---

## 12. Tournament Page

- [ ] Page loads; "No tournaments have been run yet" if DB empty
- [ ] No auth required
- [ ] Standings table: bot name, wins, losses, draws, win%
- [ ] Results list: each game shows White vs Black, winner badge, duration, end reason
- [ ] Expandable replay: click a result row → loads ReplayViewer inline for that game
- [ ] Winner badge: W (white), B (black), or Draw
- [ ] Tournament selector appears if multiple tournaments exist
- [ ] "Failed to load tournament data" error state
- [ ] Tutorial button starts tournament tour (3 steps)

---

## 13. Tutorial System

- [ ] Tutorial button visible on: Lobby, Setup, Play, Spectator, Leaderboard, Tournament
- [ ] Lobby tour (4 steps): games in progress → matchmaking → vs computer → nav links
- [ ] Setup tour (6 steps): piece tray → budget → board → presets → fog preview → start
- [ ] Play tour (6 steps): turn counter → clock → fog → friction → move history → quick chat/resign
- [ ] Spectator tour (4 steps): featured match → ground truth → reactions → rules
- [ ] Leaderboard tour (4 steps): top players → VC distribution → fastest wins → game search
- [ ] Tournament tour (3 steps): standings → results → replay expansion
- [ ] Tour advances step by step; can be dismissed mid-tour
- [ ] Tooltips anchor to correct elements

---

## 14. API Endpoints (HTTP)

- [ ] `GET /health` → 200 + `{ status: "ok", db: "connected" }`
- [ ] `GET /api/leaderboard` → valid JSON with rankings
- [ ] `GET /api/leaderboard?gameId=<id>` → redirect or 404
- [ ] `GET /api/game/:gameId` → valid game object or 404
- [ ] `GET /api/tournament` → array (possibly empty)
- [ ] `GET /api/tournament/:id` → tournament detail or 404

---

## 15. Edge Cases & Stress

- [ ] Two games running simultaneously — no state bleed between games
- [ ] Disconnect and reconnect mid-game — game state restored via session token
- [ ] Browser back button from play → confirm handled gracefully (doesn't break game)
- [ ] Hard refresh on `/play` — confirms session token reconnect (or returns to login cleanly)
- [ ] Hard refresh on `/lobby` — reconnects, re-renders lobby state
- [ ] Both players ready at exact same moment — only one game created
- [ ] Over-budget placement prevented
- [ ] 2+ Kings in setup prevented with toast
- [ ] Max turns reached — game ends with Most Material / Most Pieces VC resolution
- [ ] Dual king capture (both players capture king same turn) — handled gracefully
- [ ] Quickmatch with only 1 player in queue — stays searching, no false match

---

## 16. Visual / Responsive Spot Checks

- [ ] Dark mode — no text invisible on dark background
- [ ] Light mode — no text invisible on light background
- [ ] Colorblind mode — all game-critical info distinguishable without red/green
- [ ] Dyslexia font — all text readable, no layout breaks
- [ ] Both accessibility modes simultaneously — no visual breakage
- [ ] Toast notifications appear and auto-dismiss (~2.5s)
- [ ] Long usernames — no overflow/layout break in player list or game header
