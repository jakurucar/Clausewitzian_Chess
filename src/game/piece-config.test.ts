import { describe, it, expect } from 'vitest';
import { pieceCapabilitiesDefault, getPieceCaps, PieceCapabilities } from './piece-config';

const ALL_PIECES = ['P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];
const NON_PAWN_PIECES = ['N', 'B', 'R', 'Q', 'K', 'n', 'b', 'r', 'q', 'k'];

describe('pieceCapabilitiesDefault', () => {
  it('white pawn P has viewRange 2', () => {
    expect(pieceCapabilitiesDefault['P'].viewRange).toBe(2);
  });

  it('black pawn p has viewRange 2', () => {
    expect(pieceCapabilitiesDefault['p'].viewRange).toBe(2);
  });

  it('all other pieces have viewRange 1', () => {
    for (const piece of NON_PAWN_PIECES) {
      expect(pieceCapabilitiesDefault[piece].viewRange, `piece ${piece}`).toBe(1);
    }
  });

  it('all pieces have sightStrength 1', () => {
    for (const piece of ALL_PIECES) {
      expect(pieceCapabilitiesDefault[piece].sightStrength, `piece ${piece}`).toBe(1);
    }
  });

  it('all pieces have jammingValue 0', () => {
    for (const piece of ALL_PIECES) {
      expect(pieceCapabilitiesDefault[piece].jammingValue, `piece ${piece}`).toBe(0);
    }
  });

  it('all pieces have showThreatening false', () => {
    for (const piece of ALL_PIECES) {
      expect(pieceCapabilitiesDefault[piece].showThreatening, `piece ${piece}`).toBe(false);
    }
  });

  it('all pieces have showThreatened false', () => {
    for (const piece of ALL_PIECES) {
      expect(pieceCapabilitiesDefault[piece].showThreatened, `piece ${piece}`).toBe(false);
    }
  });

  it('all pieces have friction true', () => {
    for (const piece of ALL_PIECES) {
      expect(pieceCapabilitiesDefault[piece].friction, `piece ${piece}`).toBe(true);
    }
  });

  it('white king K has value 2', () => {
    expect(pieceCapabilitiesDefault['K'].value).toBe(2);
  });

  it('white queen Q has value 9', () => {
    expect(pieceCapabilitiesDefault['Q'].value).toBe(9);
  });

  it('white rook R has value 5', () => {
    expect(pieceCapabilitiesDefault['R'].value).toBe(5);
  });

  it('white bishop B and knight N have value 3', () => {
    expect(pieceCapabilitiesDefault['B'].value).toBe(3);
    expect(pieceCapabilitiesDefault['N'].value).toBe(3);
  });

  it('white pawn P has value 1', () => {
    expect(pieceCapabilitiesDefault['P'].value).toBe(1);
  });

  it('lowercase pieces match uppercase counterparts for all non-value fields', () => {
    const pairs: [string, string][] = [
      ['P', 'p'], ['N', 'n'], ['B', 'b'], ['R', 'r'], ['Q', 'q'], ['K', 'k'],
    ];
    for (const [upper, lower] of pairs) {
      const u = pieceCapabilitiesDefault[upper];
      const l = pieceCapabilitiesDefault[lower];
      expect(u.viewRange, `viewRange ${upper}/${lower}`).toBe(l.viewRange);
      expect(u.sightStrength, `sightStrength ${upper}/${lower}`).toBe(l.sightStrength);
      expect(u.jammingValue, `jammingValue ${upper}/${lower}`).toBe(l.jammingValue);
      expect(u.showThreatening, `showThreatening ${upper}/${lower}`).toBe(l.showThreatening);
      expect(u.showThreatened, `showThreatened ${upper}/${lower}`).toBe(l.showThreatened);
      expect(u.friction, `friction ${upper}/${lower}`).toBe(l.friction);
    }
  });

  it('covers all 12 FEN piece characters', () => {
    expect(Object.keys(pieceCapabilitiesDefault).length).toBe(12);
    for (const piece of ALL_PIECES) {
      expect(pieceCapabilitiesDefault[piece], `missing piece ${piece}`).toBeDefined();
    }
  });
});

describe('getPieceCaps', () => {
  it('returns correct caps for each of the 12 pieces', () => {
    for (const piece of ALL_PIECES) {
      const caps = getPieceCaps(piece, pieceCapabilitiesDefault);
      expect(caps).toEqual(pieceCapabilitiesDefault[piece]);
    }
  });

  it('uses the passed caps object, not a hardcoded default', () => {
    const customCaps: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      Q: { ...pieceCapabilitiesDefault['Q'], viewRange: 5 },
    };
    const caps = getPieceCaps('Q', customCaps);
    expect(caps.viewRange).toBe(5);
  });

  it('throws "Value Error: invalid piece passed to getPieceCaps" for invalid input', () => {
    expect(() => getPieceCaps('x', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps',
    );
  });

  it('throws for empty string input', () => {
    expect(() => getPieceCaps('', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps',
    );
  });

  it('throws for non-piece character like "x"', () => {
    expect(() => getPieceCaps('x', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps',
    );
  });
});
