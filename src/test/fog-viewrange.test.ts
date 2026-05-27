import { describe, it, expect } from 'vitest';
import { pieceCapabilitiesDefault } from '../game/piece-config';
import { getVisibleFEN } from '../game/fog';

// F13: Pin the default viewRange for every piece type so future changes are explicit.

describe('pieceCapabilitiesDefault — viewRange pinning', () => {
  it('pawn viewRange is 2', () => {
    expect(pieceCapabilitiesDefault.P.viewRange).toBe(2);
    expect(pieceCapabilitiesDefault.p.viewRange).toBe(2);
  });

  it('knight viewRange is 1', () => {
    expect(pieceCapabilitiesDefault.N.viewRange).toBe(1);
    expect(pieceCapabilitiesDefault.n.viewRange).toBe(1);
  });

  it('bishop viewRange is 1', () => {
    expect(pieceCapabilitiesDefault.B.viewRange).toBe(1);
    expect(pieceCapabilitiesDefault.b.viewRange).toBe(1);
  });

  it('rook viewRange is 1', () => {
    expect(pieceCapabilitiesDefault.R.viewRange).toBe(1);
    expect(pieceCapabilitiesDefault.r.viewRange).toBe(1);
  });

  it('queen viewRange is 1', () => {
    expect(pieceCapabilitiesDefault.Q.viewRange).toBe(1);
    expect(pieceCapabilitiesDefault.q.viewRange).toBe(1);
  });

  it('king viewRange is 1', () => {
    expect(pieceCapabilitiesDefault.K.viewRange).toBe(1);
    expect(pieceCapabilitiesDefault.k.viewRange).toBe(1);
  });
});

describe('getVisibleFEN — viewRange sensitivity', () => {
  // White king at e1, black rook at e5. With default viewRange=1, e5 is at
  // Chebyshev distance 4 from e1 — outside white's sight.
  const FEN_KING_VS_ROOK = '8/8/8/4r3/8/8/8/4K3 w - - 0 1';

  it('enemy rook 4 squares away is hidden with default viewRange=1', () => {
    const visible = getVisibleFEN(FEN_KING_VS_ROOK, 'white', pieceCapabilitiesDefault);
    // e5 should be empty (hidden) in the visible FEN
    const ranks = visible.split(' ')[0].split('/');
    // Rank 5 is FEN index 3 (rank 8=idx0, 7=idx1, 6=idx2, 5=idx3)
    const rank5 = ranks[3];
    // Expand the rank string to array of 8 chars
    const cols: (string | null)[] = [];
    for (const ch of rank5) {
      if (/[1-8]/.test(ch)) {
        for (let k = 0; k < parseInt(ch, 10); k++) cols.push(null);
      } else {
        cols.push(ch);
      }
    }
    // File e is index 4
    expect(cols[4]).toBeNull();
  });

  it('enemy rook 4 squares away is visible when viewRange is increased to 4', () => {
    const wideCaps = {
      ...pieceCapabilitiesDefault,
      K: { ...pieceCapabilitiesDefault.K, viewRange: 4 },
    };
    const visible = getVisibleFEN(FEN_KING_VS_ROOK, 'white', wideCaps);
    const ranks = visible.split(' ')[0].split('/');
    const rank5 = ranks[3];
    const cols: (string | null)[] = [];
    for (const ch of rank5) {
      if (/[1-8]/.test(ch)) {
        for (let k = 0; k < parseInt(ch, 10); k++) cols.push(null);
      } else {
        cols.push(ch);
      }
    }
    // With viewRange=4, king at e1 can see e5
    expect(cols[4]).toBe('r');
  });
});
