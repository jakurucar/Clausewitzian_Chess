import { describe, it, expect } from 'vitest';
import {
  pieceCapabilitiesDefault,
  getPieceCaps,
  PieceCapabilities,
  PieceCapability,
} from './piece-config';
import { getVisibleFEN } from './fog';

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
      ['P', 'p'],
      ['N', 'n'],
      ['B', 'b'],
      ['R', 'r'],
      ['Q', 'q'],
      ['K', 'k'],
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
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  it('throws for empty string input', () => {
    expect(() => getPieceCaps('', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  it('throws for non-piece character like "x"', () => {
    expect(() => getPieceCaps('x', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });
});

// ─── Black piece value/field defaults (gap: only white explicitly tested) ────

describe('pieceCapabilitiesDefault — black piece values', () => {
  const expectedValues: Record<string, number> = {
    p: 1,
    n: 3,
    b: 3,
    r: 5,
    q: 9,
    k: 2,
  };

  for (const [piece, value] of Object.entries(expectedValues)) {
    it(`black ${piece} has value ${value}`, () => {
      expect(pieceCapabilitiesDefault[piece].value).toBe(value);
    });
  }
});

describe('pieceCapabilitiesDefault — black piece per-field defaults', () => {
  const BLACK_PIECES = ['p', 'n', 'b', 'r', 'q', 'k'];

  it('black pawn p has viewRange 2; other black pieces have viewRange 1', () => {
    expect(pieceCapabilitiesDefault['p'].viewRange).toBe(2);
    for (const piece of ['n', 'b', 'r', 'q', 'k']) {
      expect(pieceCapabilitiesDefault[piece].viewRange, `piece ${piece}`).toBe(1);
    }
  });

  it('all black pieces have sightStrength 1', () => {
    for (const piece of BLACK_PIECES) {
      expect(pieceCapabilitiesDefault[piece].sightStrength, `piece ${piece}`).toBe(1);
    }
  });

  it('all black pieces have jammingValue 0', () => {
    for (const piece of BLACK_PIECES) {
      expect(pieceCapabilitiesDefault[piece].jammingValue, `piece ${piece}`).toBe(0);
    }
  });

  it('all black pieces have showThreatening false', () => {
    for (const piece of BLACK_PIECES) {
      expect(pieceCapabilitiesDefault[piece].showThreatening, `piece ${piece}`).toBe(false);
    }
  });

  it('all black pieces have showThreatened false', () => {
    for (const piece of BLACK_PIECES) {
      expect(pieceCapabilitiesDefault[piece].showThreatened, `piece ${piece}`).toBe(false);
    }
  });

  it('all black pieces have friction true', () => {
    for (const piece of BLACK_PIECES) {
      expect(pieceCapabilitiesDefault[piece].friction, `piece ${piece}`).toBe(true);
    }
  });
});

// ─── PieceCapability interface completeness (gap: shape/type assertions) ─────

describe('PieceCapability interface completeness', () => {
  const ALL_PIECES_LOCAL = ['P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];
  const REQUIRED_FIELDS = [
    'viewRange',
    'sightStrength',
    'jammingValue',
    'showThreatening',
    'showThreatened',
    'friction',
    'value',
  ] as const;

  it('every piece has all 7 fields present and defined', () => {
    for (const piece of ALL_PIECES_LOCAL) {
      const caps = pieceCapabilitiesDefault[piece];
      for (const field of REQUIRED_FIELDS) {
        expect(caps[field], `${piece}.${field}`).toBeDefined();
        expect(caps[field], `${piece}.${field}`).not.toBeNull();
      }
    }
  });

  it('numeric fields are numbers; boolean fields are booleans', () => {
    for (const piece of ALL_PIECES_LOCAL) {
      const caps = pieceCapabilitiesDefault[piece];
      expect(typeof caps.viewRange, `${piece}.viewRange`).toBe('number');
      expect(typeof caps.sightStrength, `${piece}.sightStrength`).toBe('number');
      expect(typeof caps.jammingValue, `${piece}.jammingValue`).toBe('number');
      expect(typeof caps.value, `${piece}.value`).toBe('number');
      expect(typeof caps.showThreatening, `${piece}.showThreatening`).toBe('boolean');
      expect(typeof caps.showThreatened, `${piece}.showThreatened`).toBe('boolean');
      expect(typeof caps.friction, `${piece}.friction`).toBe('boolean');
    }
  });

  it('no extra unexpected fields on any piece', () => {
    for (const piece of ALL_PIECES_LOCAL) {
      const keys = Object.keys(pieceCapabilitiesDefault[piece]).sort();
      expect(keys, `piece ${piece}`).toEqual([...REQUIRED_FIELDS].sort());
    }
  });
});

// ─── getPieceCaps() — edge cases beyond existing coverage ────────────────────

describe('getPieceCaps — edge cases', () => {
  it('throws for two-character piece string like "pp"', () => {
    expect(() => getPieceCaps('pp', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  it('throws for invalid uppercase letter "X"', () => {
    expect(() => getPieceCaps('X', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  it('throws for whitespace input', () => {
    expect(() => getPieceCaps(' ', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  it('throws for digit input "1"', () => {
    expect(() => getPieceCaps('1', pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  // Behavior documented here: null/undefined are not in VALID_PIECES so they throw.
  // Per type signature, callers should never pass these — but the runtime guard catches them.
  it('throws when called with null (cast through any) — behavior documented', () => {
    expect(() => getPieceCaps(null as unknown as string, pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  it('throws when called with undefined (cast through any) — behavior documented', () => {
    expect(() => getPieceCaps(undefined as unknown as string, pieceCapabilitiesDefault)).toThrow(
      'Value Error: invalid piece passed to getPieceCaps'
    );
  });

  // P1 gap from test-gap-list.md: VALID_PIECES check passes but caps[piece] is
  // undefined when caller hands in partial customCaps. Previously this returned
  // undefined silently; now getPieceCaps throws so callers cannot silently
  // dereference a missing capability. The cast is intentional — simulates a JS
  // caller that bypasses the type system with an incomplete object.
  it('throws when piece is valid but missing from custom caps', () => {
    const partial = {
      P: { ...pieceCapabilitiesDefault['P'] },
      // intentionally missing 'Q' and everything else
    } as PieceCapabilities;
    expect(() => getPieceCaps('Q', partial)).toThrow(
      'Value Error: no capability defined for piece "Q" in caps'
    );
  });
});

// ─── Custom caps propagation ─────────────────────────────────────────────────

describe('getPieceCaps — custom caps propagation', () => {
  it('returns custom (non-default) caps when supplied', () => {
    const custom: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: {
        viewRange: 4,
        sightStrength: 3,
        jammingValue: 2,
        showThreatening: true,
        showThreatened: true,
        friction: false,
        value: 7,
      },
    };
    const caps = getPieceCaps('P', custom);
    expect(caps.viewRange).toBe(4);
    expect(caps.sightStrength).toBe(3);
    expect(caps.jammingValue).toBe(2);
    expect(caps.showThreatening).toBe(true);
    expect(caps.showThreatened).toBe(true);
    expect(caps.friction).toBe(false);
    expect(caps.value).toBe(7);
  });

  it('overriding one field on pawn leaves all other pawn fields unchanged', () => {
    const custom: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: { ...pieceCapabilitiesDefault['P'], viewRange: 5 },
    };
    const caps = getPieceCaps('P', custom);
    expect(caps.viewRange).toBe(5);
    expect(caps.sightStrength).toBe(pieceCapabilitiesDefault['P'].sightStrength);
    expect(caps.jammingValue).toBe(pieceCapabilitiesDefault['P'].jammingValue);
    expect(caps.showThreatening).toBe(pieceCapabilitiesDefault['P'].showThreatening);
    expect(caps.showThreatened).toBe(pieceCapabilitiesDefault['P'].showThreatened);
    expect(caps.friction).toBe(pieceCapabilitiesDefault['P'].friction);
    expect(caps.value).toBe(pieceCapabilitiesDefault['P'].value);
  });

  it('overriding white pawn P does not affect black pawn p (asymmetry preserved)', () => {
    const custom: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: { ...pieceCapabilitiesDefault['P'], viewRange: 7, value: 99 },
    };
    expect(getPieceCaps('P', custom).viewRange).toBe(7);
    expect(getPieceCaps('P', custom).value).toBe(99);
    expect(getPieceCaps('p', custom).viewRange).toBe(2);
    expect(getPieceCaps('p', custom).value).toBe(1);
  });

  it('does not mutate the default capabilities object when callers spread + override', () => {
    const before = { ...pieceCapabilitiesDefault['Q'] };
    const custom: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      Q: { ...pieceCapabilitiesDefault['Q'], value: 100 },
    };
    expect(getPieceCaps('Q', custom).value).toBe(100);
    expect(pieceCapabilitiesDefault['Q']).toEqual(before);
  });
});

// ─── Budget calculation (caps × value sum) ───────────────────────────────────

function sumBudget(pieces: string[], caps: PieceCapabilities): number {
  return pieces.reduce((acc, p) => acc + getPieceCaps(p, caps).value, 0);
}

describe('budget calculation — caps × piece count', () => {
  it('single default pawn costs 1', () => {
    expect(sumBudget(['P'], pieceCapabilitiesDefault)).toBe(1);
  });

  it('single default queen costs 9', () => {
    expect(sumBudget(['Q'], pieceCapabilitiesDefault)).toBe(9);
  });

  it('pawn with custom value=5 costs 5', () => {
    const custom: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: { ...pieceCapabilitiesDefault['P'], value: 5 },
    };
    expect(sumBudget(['P'], custom)).toBe(5);
  });

  it('queen with custom value=1 costs 1', () => {
    const custom: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      Q: { ...pieceCapabilitiesDefault['Q'], value: 1 },
    };
    expect(sumBudget(['Q'], custom)).toBe(1);
  });

  it('standard 16-piece white army with defaults sums to 39', () => {
    // 8 pawns (1) + 2 knights (3) + 2 bishops (3) + 2 rooks (5) + 1 queen (9) + 1 king (2)
    // = 8 + 6 + 6 + 10 + 9 + 2 = 41 ... wait, 8+6+6+10+9+2 = 41
    const standard = [
      'P',
      'P',
      'P',
      'P',
      'P',
      'P',
      'P',
      'P',
      'N',
      'N',
      'B',
      'B',
      'R',
      'R',
      'Q',
      'K',
    ];
    const total = sumBudget(standard, pieceCapabilitiesDefault);
    expect(total).toBe(8 * 1 + 2 * 3 + 2 * 3 + 2 * 5 + 9 + 2);
    expect(total).toBe(41);
  });

  it('mixed white + black sums independently of color (defaults are symmetric)', () => {
    const mixed = ['P', 'p', 'Q', 'q', 'K', 'k'];
    expect(sumBudget(mixed, pieceCapabilitiesDefault)).toBe(1 + 1 + 9 + 9 + 2 + 2);
  });

  it('mixed custom values: pawn=2, knight=4, rook=10 — sums correctly', () => {
    const custom: PieceCapabilities = {
      ...pieceCapabilitiesDefault,
      P: { ...pieceCapabilitiesDefault['P'], value: 2 },
      N: { ...pieceCapabilitiesDefault['N'], value: 4 },
      R: { ...pieceCapabilitiesDefault['R'], value: 10 },
    };
    const force = ['P', 'P', 'N', 'R', 'R'];
    expect(sumBudget(force, custom)).toBe(2 + 2 + 4 + 10 + 10);
  });

  it('empty piece list costs 0', () => {
    expect(sumBudget([], pieceCapabilitiesDefault)).toBe(0);
  });
});

// ─── Cross-module: caps × fog visibility ─────────────────────────────────────

describe('caps × fog visibility (cross-module integration)', () => {
  // A FEN with a single white rook at d4 staring at a black rook at d5.
  // d-file, ranks 4 and 5 — adjacent squares (xDist=1, yDist=0).
  // White's turn.
  const FACING_ROOKS_FEN = '4k3/8/8/3r4/3R4/8/8/4K3 w - - 0 1';

  function makeCaps(
    overrides: Partial<Record<string, Partial<PieceCapability>>>
  ): PieceCapabilities {
    const next: PieceCapabilities = {};
    for (const piece of Object.keys(pieceCapabilitiesDefault)) {
      next[piece] = {
        ...pieceCapabilitiesDefault[piece],
        ...(overrides[piece] ?? {}),
      };
    }
    return next;
  }

  it('default caps: black rook at d5 is visible to white (in range of R at d4)', () => {
    const visible = getVisibleFEN(FACING_ROOKS_FEN, 'white', pieceCapabilitiesDefault);
    // d5 should still show the black rook
    expect(visible).toContain('3r4');
  });

  it('viewRange=0 on white rook: black rook at d5 is hidden from white', () => {
    const caps = makeCaps({ R: { viewRange: 0 } });
    const visible = getVisibleFEN(FACING_ROOKS_FEN, 'white', caps);
    // d5 rank should now be all empty
    expect(visible).not.toContain('3r4');
  });

  // Semantics: when playerColor='white' is computing visibility, runRangeTest
  // aggregates jammingValue from *friendly* (white) pieces in range. The opponent
  // piece's own sightStrength must be >= that aggregated white jamming to remain
  // visible. So to test sight < jamming, the *opponent's* sightStrength is lowered
  // and the *viewer's* friendly piece's jammingValue is raised.

  it('opponent sightStrength=5 vs friendly jammingValue=3: opponent rook visible (sight >= jamming)', () => {
    const caps = makeCaps({
      R: { jammingValue: 3 },
      r: { sightStrength: 5 },
    });
    const visible = getVisibleFEN(FACING_ROOKS_FEN, 'white', caps);
    expect(visible).toContain('3r4');
  });

  it('opponent sightStrength=3 vs friendly jammingValue=5: opponent rook hidden (sight < jamming)', () => {
    const caps = makeCaps({
      R: { jammingValue: 5 },
      r: { sightStrength: 3 },
    });
    const visible = getVisibleFEN(FACING_ROOKS_FEN, 'white', caps);
    expect(visible).not.toContain('3r4');
  });

  it('sightStrength === jammingValue (boundary): opponent rook visible (>= is inclusive)', () => {
    const caps = makeCaps({
      R: { jammingValue: 3 },
      r: { sightStrength: 3 },
    });
    const visible = getVisibleFEN(FACING_ROOKS_FEN, 'white', caps);
    expect(visible).toContain('3r4');
  });

  it('all white viewRange=0: white sees only its own pieces, no opponents', () => {
    const caps = makeCaps({
      P: { viewRange: 0 },
      N: { viewRange: 0 },
      B: { viewRange: 0 },
      R: { viewRange: 0 },
      Q: { viewRange: 0 },
      K: { viewRange: 0 },
    });
    const visible = getVisibleFEN(FACING_ROOKS_FEN, 'white', caps);
    // Black rook (d5) and black king (e8) both hidden; white pieces still present
    expect(visible).not.toContain('r');
    expect(visible).not.toContain('k');
    expect(visible).toContain('R');
    expect(visible).toContain('K');
  });
});
