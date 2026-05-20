// @ts-nocheck
export interface PieceCapability {
  viewRange: number;
  sightStrength: number;
  jammingValue: number;
  showThreatening: boolean;
  showThreatened: boolean;
  friction: boolean;
  value: number;
}

export type PieceCapabilities = Record<string, PieceCapability>;

export const pieceCapabilitiesDefault: PieceCapabilities = {
  P: { viewRange: 2, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 1 },
  N: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  B: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  R: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 5 },
  Q: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 9 },
  K: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 2 },
  p: { viewRange: 2, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 1 },
  n: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  b: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  r: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 5 },
  q: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 9 },
  k: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 2 },
};

const VALID_PIECES = new Set(['k', 'q', 'r', 'n', 'b', 'p', 'K', 'Q', 'R', 'N', 'B', 'P']);

export function getPieceCaps(piece: string, caps: PieceCapabilities): PieceCapability {
  if (!VALID_PIECES.has(piece)) {
    throw new Error('Value Error: invalid piece passed to getPieceCaps');
  }
  return caps[piece];
}
