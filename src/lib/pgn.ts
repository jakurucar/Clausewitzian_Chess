export interface MoveRecord {
  san: string;
  friction?: string;
}

export interface GameMeta {
  gameId: string;
  playerName: string;
  opponentName: string;
  playerColor: 'white' | 'black';
  initialFEN?: string | null;
  gameEndReason?: string | null;
  victoryConditions?: string[];
  moveNumber?: number;
  startedAt?: number | null;
}

const STANDARD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// Use UTC accessors so the date header never drifts with server timezone offset.
function formatDate(ts: number | null | undefined): string {
  const d = ts ? new Date(ts) : new Date();
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

// Escape backslashes and double-quotes per PGN spec. Also replace newlines
// (tag lines must be single-line) and brackets (no valid PGN escape exists for
// them; replace with parens to preserve readability without breaking parsers).
function sanitize(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')');
}

function header(tag: string, value: string): string {
  return `[${tag} "${sanitize(value)}"]`;
}

// Bare '--' is non-standard PGN; Z0 is the Fritz null-move convention.
function renderSan(san: string): string {
  return san === '--' ? 'Z0 {pass}' : san;
}

function buildMoveText(moves: MoveRecord[]): string {
  const tokens: string[] = [];
  for (let i = 0; i < moves.length; i++) {
    const isWhite = i % 2 === 0;
    if (isWhite) {
      tokens.push(`${Math.floor(i / 2) + 1}.`);
    }
    tokens.push(renderSan(moves[i].san));
    if (moves[i].friction) {
      tokens.push(`{${moves[i].friction}}`);
    }
  }
  return tokens.join(' ');
}

export function toPgn(moves: MoveRecord[], meta: GameMeta): string {
  const white = meta.playerColor === 'white' ? meta.playerName : meta.opponentName;
  const black = meta.playerColor === 'black' ? meta.playerName : meta.opponentName;

  const headers: string[] = [
    header('Event', 'Clausewitzian Chess'),
    header('Site', 'clausewitzian.app'),
    header('Date', formatDate(meta.startedAt)),
    header('White', white),
    header('Black', black),
    header('Result', '*'),
    header('GameId', meta.gameId),
  ];

  if (meta.initialFEN && meta.initialFEN !== STANDARD_FEN) {
    headers.push(header('FEN', meta.initialFEN));
    headers.push(header('SetUp', '1'));
  }

  headers.push(header('FogMode', 'enabled'));
  headers.push(header('FrictionMode', 'enabled'));

  if (meta.victoryConditions && meta.victoryConditions.length > 0) {
    headers.push(header('VictoryConditions', meta.victoryConditions.join(', ')));
  }

  if (meta.gameEndReason) {
    headers.push(header('GameEndReason', meta.gameEndReason));
  }

  headers.push(header('TimeControl', '-'));

  const moveText = buildMoveText(moves);

  return headers.join('\n') + '\n\n' + moveText + (moveText ? ' *' : '*');
}

/**
 * Serialise the game to JSON for export.
 * `meta.initialFEN` should be present for clients to replay from move 1.
 * When absent the key is still emitted as `null` so consumers detect the gap.
 */
export function toJson(moves: MoveRecord[], meta: GameMeta): string {
  const safeMeta: GameMeta = {
    ...meta,
    initialFEN: meta.initialFEN ?? null,
  };
  return JSON.stringify({ meta: safeMeta, moves }, null, 2);
}
