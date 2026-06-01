/**
 * Shared Socket.io payload types for Clausewitzian Chess.
 *
 * Import in frontend (ESM):
 *   import type { ClientToServerEvents, ServerToClientEvents } from '../types/socket-events';
 *
 * Import in app.js (JSDoc):
 *   /** @typedef {import('./src/types/socket-events').ServerToClientEvents} ServerToClientEvents *\/
 *
 * Use with the Socket.io generic:
 *   const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer);
 */

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

export type PlayerColor = 'white' | 'black';
export type InternalColor = 'w' | 'b';

export type ClockPreset = 'untimed' | 'bullet' | 'blitz' | 'rapid' | 'classical';

export type BotDifficulty = 'random' | 'minimax' | 'stockfish' | 'impcatcher';

export type GameEndReason =
  | 'king_capture'
  | 'max_turns'
  | 'resign'
  | 'opponent_dropped'
  | 'flag'
  | 'unknown';

export type PlayerStatus = 'available' | 'searching' | 'in-setup' | 'in-game';

export type SettingsPath = 'matchSettings' | 'pieceCapabilities';

export type SettingsAction = 'useTheirs' | 'split' | 'useStandard';

export type PieceKey = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

// ---------------------------------------------------------------------------
// Nested shared shapes
// ---------------------------------------------------------------------------

export interface GameUsers {
  white: string;
  black: string;
}

export interface MatchSettings {
  maxTurns: number;
  maxBudget: number;
  fullFog: boolean;
  maxVCs: number;
  clockPreset: ClockPreset;
}

export interface PieceCapability {
  viewRange?: number;
  sightStrength?: number;
  jammingValue?: number;
  showThreatening?: boolean;
  showThreatened?: boolean;
  friction?: unknown;
  value?: number;
}

export type PieceCapabilities = Partial<Record<PieceKey, PieceCapability>>;

export interface PlayerScores {
  KINGCAPTURE?: number;
  THREECHECK?: number;
  MATERIAL?: number;
  PIECES?: number;
  Conditions?: string[];
  pColor?: PlayerColor;
}

export interface VCPlayerMetrics {
  won: boolean;
  victoryCondition: string | null;
  checksDelivered?: number;
  materialScore?: number;
  pieceCount?: number;
  kingCaptured?: boolean;
}

export interface VCMetrics {
  white: VCPlayerMetrics;
  black: VCPlayerMetrics;
}

export interface MovePayload {
  from: string;
  to: string;
  promotion?: string;
  san?: string;
  captured?: string;
}

export interface SettingsMark {
  white: 'ok' | 'neutral';
  black: 'ok' | 'neutral';
}

export interface SettingsState {
  gameId: string;
  matchSettings: MatchSettings;
  pieceCapabilities: PieceCapabilities | null;
  marks: Record<string, SettingsMark>;
  readyFlags: { white: boolean; black: boolean };
  proposed: {
    matchSettings: Partial<MatchSettings> | null;
    pieceCapabilities: PieceCapabilities | null;
  };
}

// ---------------------------------------------------------------------------
// Client → Server events
// ---------------------------------------------------------------------------

export interface ClientToServerEvents {
  /** Log in with a username (and optional session token for reconnect). */
  login: (msg: { username: string; token?: string } | string) => void;

  /** Re-bind a reconnected socket to an existing server-side session. */
  rejoin: (msg: { userId: string }) => void;

  /** Enter the lobby after login or leaving a game. */
  lobby: (userId: string) => void;

  /** Invite a specific player to a game. */
  invite: (opponentId: string) => void;

  /** Send an invite (from the lobby invite UI). */
  sendinvite: (inviteeId: string) => void;

  /** Accept a received invite. */
  inviteaccepted: (inviterId: string) => void;

  /** Deny a received invite. */
  invitedenied: (inviterId: string) => void;

  /** Rescind a sent invite. */
  inviterescinded: (inviteeId: string) => void;

  /** Enter the quick-match queue. */
  quickmatch: () => void;

  /** Send a lobby emoji reaction. */
  lobbychat: (emoji: string) => void;

  /** Request a bot game. */
  playvsbot: (msg: { difficulty: BotDifficulty }) => void;

  /** Signal setup complete; provide starting FEN for force composition. */
  readyup: (msg: {
    userId: string;
    gameId: string;
    startFEN?: string;
    readyup?: boolean;
  }) => void;

  /** Resign the current game. */
  resign: (msg: { userId: string; gameId: string }) => void;

  /** Send a quick-chat emoji during a game. */
  quickchat: (msg: { userId: string; gameId: string; emoji: string }) => void;

  /** Leave the current game and return to the lobby. */
  tolobby: (msg: { userId: string; gameId: string }) => void;

  /** Report the game as over (server validates before accepting). */
  gameover: (msg: {
    userId: string;
    gameId: string;
    reason: GameEndReason;
    board: string;
    winner?: PlayerColor;
    vcMetrics?: VCMetrics;
  }) => void;

  /**
   * Relay fog/friction config update to opponent.
   * Payload is opaque to the server; passed through verbatim.
   */
  configupdate: (msg: { userId: string; gameId: string; [key: string]: unknown }) => void;

  /**
   * Relay admin/spectator update to opponent.
   * Payload is opaque to the server; passed through verbatim.
   */
  adminupdate: (msg: { userId: string; gameId: string; [key: string]: unknown }) => void;

  /** Propose a settings change during the setup phase. */
  settingsUpdate: (msg: {
    userId: string;
    gameId: string;
    path: SettingsPath;
    value: Partial<MatchSettings> | PieceCapabilities;
  }) => void;

  /** Signal that a player is satisfied with the current settings. */
  settingsReadyUp: (msg: { userId: string; gameId: string }) => void;

  /** Reset a settings field (or all settings) to default. */
  settingsReset: (msg: { userId: string; gameId: string; path?: SettingsPath }) => void;

  /** Resolve a settings conflict using a specific strategy. */
  settingsResolve: (msg: {
    userId: string;
    gameId: string;
    path: SettingsPath;
    action: SettingsAction;
  }) => void;

  /** Submit a move or pass. */
  move: (msg: {
    userId: string;
    gameId: string;
    move: MovePayload | 'pass';
    board: string;
    friction?: unknown;
  }) => void;

  /**
   * Relay post-game score comparison to opponent.
   * Payload is opaque to the server after participant check.
   */
  comparescores: (msg: { userId: string; gameId: string; [key: string]: unknown }) => void;

  /** Report a clock expiry (server re-validates remaining time). */
  flag: (msg: {
    userId: string;
    gameId: string;
    color?: PlayerColor;
  }) => void;

  /** Send end-of-game scores for server-side validation and relay. */
  sendscores: (msg: {
    userId: string;
    gameId: string;
    scores: PlayerScores;
    actualFEN?: string;
    myVisibleFEN?: string;
  }) => void;

  /** Join spectator view for a specific game (or global spectator list). */
  spectatorJoin: (msg: { gameId?: string }) => void;

  /** Leave spectator view. */
  spectatorLeave: (msg: { gameId?: string }) => void;

  /** Send a spectator emoji reaction. */
  spectatorreact: (msg: {
    gameId: string;
    emoji: '😮' | '👏' | '🔥' | '😬' | '♟' | '🤯';
  }) => void;

  /** Report a king capture (client-side detection; server validates). */
  kingcapture: (msg: {
    userId: string;
    gameId: string;
    pColor: PlayerColor;
    conditions: string[];
  }) => void;
}

// ---------------------------------------------------------------------------
// Server → Client events
// ---------------------------------------------------------------------------

export interface ServerToClientEvents {
  /** Emitted on every new connection; client stores for reconnect. */
  sessionToken: (token: string) => void;

  /** Confirm successful login; send lobby state. */
  login: (msg: { users: string[]; games: string[] }) => void;

  /** Login rejected. */
  loginfailure: (msg: { reason: string }) => void;

  /** Auth violation detected for a specific event. */
  autherror: (msg: { event: string; message: string; mismatches?: unknown }) => void;

  /** Assigned to a game; tells client its color and whether opponent is a bot. */
  joingame: (msg: {
    game: { id: string; users: GameUsers };
    color: PlayerColor;
    isBot?: boolean;
  }) => void;

  /** A new game has started; broadcast to lobby. */
  gameadd: (msg: {
    gameId: string;
    gameState: {
      id: string;
      users: GameUsers;
      moveCount: number;
      startedAt: number;
      maxTurns?: number | null;
    };
  }) => void;

  /** A game's move count or settings changed; broadcast to lobby and spectators. */
  gameupdate: (msg: { gameId: string; moveCount: number; maxTurns: number | null }) => void;

  /** A player is ready; carries the starting FEN for that player's side. */
  readyup: (msg: {
    userId: string;
    gameId: string;
    startFEN?: string;
    readyup?: boolean;
  }) => void;

  /** Game has started; carries full game context for both players. */
  gamestart: (msg: {
    gameId: string;
    players: GameUsers;
    settings: {
      maxTurns: number | null;
      maxBudget: number | null;
      pieceCapabilities: PieceCapabilities | null;
    };
  }) => void;

  /** Opponent has resigned. */
  resign: (msg: { userId: string; gameId: string }) => void;

  /** A move was made; carries the server-authoritative board FEN. */
  move: (msg: {
    userId: string;
    gameId: string;
    move: MovePayload | 'pass';
    board: string;
    friction?: unknown;
  }) => void;

  /** Periodic clock update after each move. */
  clockSync: (msg: { gameId: string; white: number; black: number }) => void;

  /** Game has ended. */
  gameover: (msg: {
    userId: string;
    gameId: string;
    reason: GameEndReason;
    winner?: PlayerColor;
    vcMetrics?: VCMetrics;
    board?: string;
  }) => void;

  /** A player sent a quick-chat emoji. */
  quickchat: (msg: { userId: string; gameId: string; emoji: string }) => void;

  /** Fog/friction config update relayed from opponent. */
  configupdate: (msg: { userId: string; gameId: string; [key: string]: unknown }) => void;

  /** Admin update relayed from opponent. */
  adminupdate: (msg: { userId: string; gameId: string; [key: string]: unknown }) => void;

  /** Full settings state broadcast to both players after any change. */
  settingsState: (msg: SettingsState) => void;

  /** Score comparison payload relayed from opponent. */
  comparescores: (msg: { userId: string; gameId: string; [key: string]: unknown }) => void;

  /** End-of-game scores relayed from opponent after server validation. */
  sendscores: (msg: { userId: string; gameId: string; scores: PlayerScores }) => void;

  /** King capture reported; relayed to opponent for local state update. */
  kingcapture: (msg: {
    userId: string;
    gameId: string;
    pColor: PlayerColor;
    conditions: string[];
  }) => void;

  /** A player joined the lobby. */
  joinlobby: (userId: string) => void;

  /** A player left the lobby. */
  leavelobby: (userId: string) => void;

  /** A player logged out or disconnected permanently. */
  logout: (msg: { userId: string; gameId?: string }) => void;

  /** An incoming invite (or quick-match pairing). */
  invitereceived: (msg: { inviters: string[]; source: 'manual' | 'quickmatch' }) => void;

  /** Opponent accepted your invite. */
  inviteaccepted: (userId: string) => void;

  /** Opponent denied your invite. */
  invitedenied: (userId: string) => void;

  /** An inviter rescinded their invite. */
  inviterescinded: (msg: { from: string; remaining: string[] }) => void;

  /** Confirmed entry into the quick-match queue. */
  quickmatchQueued: () => void;

  /** Lobby emoji broadcast. */
  lobbychat: (msg: { from: string; emoji: string; ts: number }) => void;

  /** Snapshot of all lobby players' statuses. */
  playerstatus: (statuses: Record<string, PlayerStatus>) => void;

  /** Opponent disconnected mid-game. */
  opponentdropped: (msg: {
    gameId: string;
    otherUser: string;
    userId: string;
    reason: string;
  }) => void;

  /** Requested bot difficulty was unavailable; downgraded to fallback. */
  botDifficultyDowngraded: (msg: {
    requested: string;
    actual: string;
    reason: string;
  }) => void;

  /** Spectator reaction emoji broadcast to the game room. */
  spectatorreact: (msg: {
    from: string;
    emoji: string;
    gameId: string;
    ts: number;
  }) => void;

  /** List of all active games sent to a newly-joined spectator. */
  activeGamesList: (games: Array<{
    id: string;
    users: GameUsers;
    moveCount: number;
    maxTurns: number | null;
    startedAt: number;
  }>) => void;

  /** Full spectator state snapshot for a specific game. */
  spectatorState: (msg: {
    gameId: string;
    truth: string | null;
    whiteView: string | null;
    blackView: string | null;
    moveCount: number;
    users: GameUsers;
  }) => void;
}
