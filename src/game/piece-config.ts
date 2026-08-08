export interface PieceCapability {
  viewRange: number;
  sightStrength: number;
  jammingValue: number;
  showThreatening: boolean;
  showThreatened: boolean;
  friction: boolean;
  value: number;
}

// All 12 chess piece characters used as capability map keys (uppercase = white, lowercase = black).
export type ChessPiece = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type PieceCapabilities = Record<ChessPiece, PieceCapability>;

export const pieceCapabilitiesDefault: PieceCapabilities = {
  P: {
    viewRange: 2,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 1,
  },
  N: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  B: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  R: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 5,
  },
  Q: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 9,
  },
  // value: 2 — kings participate in 'Most Material' victory scoring; infinity/0 would
  // either dominate the tally or exclude kings from the count entirely. 2 signals
  // "high-value piece present" without distorting pawn-count comparisons.
  K: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 2,
  },
  p: {
    viewRange: 2,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 1,
  },
  n: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  b: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 3,
  },
  r: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 5,
  },
  q: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 9,
  },
  k: {
    viewRange: 1,
    sightStrength: 1,
    jammingValue: 0,
    showThreatening: false,
    showThreatened: false,
    friction: true,
    value: 2,
  },
};

const VALID_PIECES = new Set<ChessPiece>([
  'k',
  'q',
  'r',
  'n',
  'b',
  'p',
  'K',
  'Q',
  'R',
  'N',
  'B',
  'P',
]);

export function getPieceCaps(piece: string, caps: PieceCapabilities): PieceCapability {
  if (!VALID_PIECES.has(piece as ChessPiece)) {
    throw new Error('Value Error: invalid piece passed to getPieceCaps');
  }
  const cap = caps[piece as ChessPiece];
  if (cap === undefined) {
    throw new Error(`Value Error: no capability defined for piece "${piece}" in caps`);
  }
  return cap;
}
