export const TUTORIAL_STEPS = {
  lobby: [
    {
      selector: '.lb-game',
      title: 'Games in progress',
      body: 'Each card is a live game. You can see who is playing, what turn they are on, and how far along the match is. Click a card to spectate.',
      position: 'left',
    },
    {
      selector: '.lb-hub-btn',
      title: 'Matchmaking',
      body: 'Open the matchmaking hub to send, accept, or decline direct challenges. The badge shows pending invites. Quick match pairs you with whoever else is in the queue.',
      position: 'bottom',
    },
    {
      selector: '.lb-quick',
      title: 'vs. Computer',
      body: 'Not ready for a human opponent? The "vs. computer" button drops you into a game against a bot. Good for learning the fog and friction rules without the pressure.',
      position: 'bottom',
    },
    {
      selector: '.lb-user',
      title: 'Leaderboard and AI Tournament',
      body: 'Leaderboard shows win records and which victory conditions are actually winning games. AI Tournament runs bots against each other — useful for studying how different strategies perform under uncertainty.',
      position: 'bottom',
    },
  ],

  setup: [
    {
      selector: '.su-tray__pieces',
      title: 'Piece tray',
      body: 'These are your pieces. Each one costs points. Click to select, then click a square in your zone to place it. You can also drag directly from the tray to the board.',
      position: 'top',
    },
    {
      selector: '.su-budget',
      title: 'Budget',
      body: 'Every piece has a point cost. You cannot exceed your budget. The bar turns red if you go over — remove pieces until you are back in range.',
      position: 'top',
    },
    {
      selector: '.su-left',
      title: 'Place your pieces',
      body: 'Your zone is highlighted in purple. The red zone belongs to your opponent. Drag pieces from the tray or click-to-select then click a square. Click a placed piece to pick it up and reposition it.',
      position: 'right',
    },
    {
      selector: '.su-presets',
      title: 'Presets and auto-fill',
      body: 'Presets snap a named layout onto the board instantly. Auto-fill places random pieces up to your budget — useful when you want a legal starting position without thinking too hard about it.',
      position: 'top',
    },
    {
      selector: '.su-tray__h',
      title: 'Fog preview',
      body: 'Toggle fog preview to see which squares your pieces will be able to see from their starting positions. Purple overlay means hidden. You need a King on the board before the preview activates.',
      position: 'bottom',
    },
    {
      selector: '.cw-btn--primary',
      title: 'Ready up',
      body: 'When your pieces are placed and you are satisfied, hit Start game. Your setup is locked and sent to the server. The game begins when both players are ready.',
      position: 'bottom',
    },
  ],

  play: [
    {
      selector: '.gp-center__turn',
      title: 'Turn counter',
      body: 'This is the current turn out of the maximum. When the turn limit hits zero, the game ends and victory conditions are evaluated. The pips below fill as the game progresses.',
      position: 'bottom',
    },
    {
      selector: '.gp-clock',
      title: 'Clock',
      body: 'If the game was set up with a time control, this counts down your remaining time. Run out and you flag. Untimed games have no clock.',
      position: 'bottom',
    },
    {
      selector: '.gp-main',
      title: 'Fog of war',
      body: 'You only see what your pieces can see. Squares outside their vision are hidden. Your opponent is in the same situation. Neither of you has the full picture — that is the point.',
      position: 'right',
    },
    {
      selector: '.cw-friction',
      title: 'Friction',
      body: 'One piece type is affected by friction this turn. It might go where you aimed. It might deviate to a nearby square. It might not move at all. Check which piece is highlighted before you commit.',
      position: 'bottom',
    },
    {
      selector: '.gp-history-panel',
      title: 'Move history',
      body: 'The move log shows every move in SAN notation. Open it from the bottom bar. Useful for reconstructing what happened when fog made it unclear.',
      position: 'top',
    },
    {
      selector: '.gp-bottom',
      title: 'Quick chat and resign',
      body: 'Quick chat sends a single emoji to your opponent — no text, no ambiguity. Resign ends the game immediately and triggers score comparison. The Resign button is in the top-right header.',
      position: 'top',
    },
  ],

  spectator: [
    {
      selector: '.sp-featured',
      title: 'Featured match',
      body: 'The main panel shows the selected live game. The right column lists all other games in progress — click any row to switch focus.',
      position: 'right',
    },
    {
      selector: '.sp-featured',
      title: 'Ground truth board',
      body: 'Spectators see the full board — no fog. The ground truth view shows every piece. Below it, you can see each player\'s fogged view as they actually see it.',
      position: 'bottom',
    },
    {
      selector: '.sp-react-palette',
      title: 'Reactions',
      body: 'Send an emoji reaction into the game. Players see it as a brief overlay on their screen. Keep it to yourself if a move is obviously bad — they will find out soon enough.',
      position: 'top',
    },
    {
      selector: '.sp-featured',
      title: 'Spectator rules',
      body: 'You cannot communicate moves, suggest tactics, or intervene in any way. You watch. That is the full scope of your authority here.',
      position: 'bottom',
    },
  ],

  leaderboard: [
    {
      selector: '.ldr-section',
      title: 'Top players',
      body: 'Ranked by wins. The win percentage column matters more than raw win count — a player with 10 wins from 12 games is doing better than one with 15 wins from 40.',
      position: 'bottom',
    },
    {
      selector: '.ldr-bars',
      title: 'Victory condition distribution',
      body: 'Which VCs are actually winning games. If King Capture dominates, the meta is aggressive. If Material leads, players are surviving to the end and trading well. Use this to inform your setup strategy.',
      position: 'bottom',
    },
    {
      selector: '.ldr-fastest',
      title: 'Fastest wins',
      body: 'The shortest games on record. A fast win usually means an early king capture or a decisive material advantage that finished before the turn limit. Worth studying if you want to understand aggressive openings.',
      position: 'bottom',
    },
    {
      selector: '.ldr-search',
      title: 'Game ID search',
      body: 'Every game has an ID. Paste one here to jump directly to its replay. Share IDs with other players to review specific games together.',
      position: 'bottom',
    },
  ],

  tournament: [
    {
      selector: '.tn-standings',
      title: 'Bot standings',
      body: 'Each row is a bot. Wins, losses, draws, and win percentage. Bots play under the same fog and friction rules as human games — the standings reflect how well each strategy handles uncertainty.',
      position: 'bottom',
    },
    {
      selector: '.tn-game-list',
      title: 'Game results',
      body: 'Every matchup in the tournament. White bot, black bot, winner, duration, and how the game ended. The result column shows which victory condition triggered or whether the game went to score comparison.',
      position: 'top',
    },
    {
      selector: '.tn-game-row',
      title: 'Replay',
      body: 'Click any game row to expand a replay viewer. Step through the moves, toggle fog on or off, and see exactly how the bots played out the position.',
      position: 'top',
    },
  ],
};
