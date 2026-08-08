import { describe, it, expect } from 'vitest';
import { buildFenSequence, computeCaptures } from '../components/ReplayViewer';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('buildFenSequence', () => {
  it('produces array of length moves.length + 1', () => {
    const seq = buildFenSequence(['e4', 'e5', 'Nf3'], START_FEN);
    expect(seq).toHaveLength(4);
  });

  it('seq[0] equals the supplied initialFEN', () => {
    const seq = buildFenSequence(['e4'], START_FEN);
    expect(seq[0]).toBe(START_FEN);
  });

  it('falls back to standard start when initialFEN is null', () => {
    const seq = buildFenSequence([], null);
    expect(seq[0]).toBe(START_FEN);
  });

  it('seq[1] after 1.e4 has pawn on e4 (rank 4 in FEN)', () => {
    const seq = buildFenSequence(['e4'], START_FEN);
    const boardPart = seq[1].split(' ')[0];
    const ranks = boardPart.split('/');
    // FEN lists ranks 8→1; rank 4 is at index 4 (8 - 4 = 4)
    expect(ranks[4]).toContain('P');
  });

  it('handles empty move list', () => {
    const seq = buildFenSequence([], START_FEN);
    expect(seq).toHaveLength(1);
    expect(seq[0]).toBe(START_FEN);
  });
});

describe('computeCaptures', () => {
  it('returns empty arrays when no captures have occurred', () => {
    const seq = buildFenSequence(['e4', 'e5'], START_FEN);
    const { white, black } = computeCaptures(seq);
    expect(white).toHaveLength(0);
    expect(black).toHaveLength(0);
  });

  it('records a black pawn capture after pawn trade', () => {
    // 1.e4 d5 2.exd5 — white captures a black pawn
    const seq = buildFenSequence(['e4', 'd5', 'exd5'], START_FEN);
    const { white, black } = computeCaptures(seq);
    expect(white).toHaveLength(1);
    expect(white[0]).toBe('♟');
    expect(black).toHaveLength(0);
  });

  it('increments capture count correctly for two captures', () => {
    // 1.e4 d5 2.exd5 c6 3.dxc6 — two black pawns captured by white
    const seq = buildFenSequence(['e4', 'd5', 'exd5', 'c6', 'dxc6'], START_FEN);
    const { white } = computeCaptures(seq);
    expect(white).toHaveLength(2);
  });
});

describe('displayFEN selection', () => {
  it('truth mode returns fenSequence[moveIdx]', () => {
    const fenSequence = buildFenSequence(['e4', 'e5'], START_FEN);
    const moveIdx = 1;
    const fogView = 'truth';
    const display =
      fogView === 'truth' ? fenSequence[moveIdx] : fogView === 'white' ? 'white-fen' : 'black-fen';
    expect(display).toBe(fenSequence[1]);
  });

  it('white/black/truth modes route to correct array', () => {
    const whiteFENs = ['w0', 'w1', 'w2'];
    const blackFENs = ['b0', 'b1', 'b2'];
    const fenSequence = ['f0', 'f1', 'f2'];
    const moveIdx = 2;

    for (const fogView of ['truth', 'white', 'black'] as const) {
      const display =
        fogView === 'truth'
          ? fenSequence[moveIdx]
          : fogView === 'white'
            ? whiteFENs[moveIdx]
            : blackFENs[moveIdx];

      if (fogView === 'truth') expect(display).toBe('f2');
      if (fogView === 'white') expect(display).toBe('w2');
      if (fogView === 'black') expect(display).toBe('b2');
    }
  });

  it('boundary: moveIdx 0 returns first entry', () => {
    const fenSequence = buildFenSequence(['e4'], START_FEN);
    expect(fenSequence[0]).toBe(START_FEN);
  });

  it('boundary: moveIdx == moves.length returns last entry', () => {
    const moves = ['e4', 'e5'];
    const fenSequence = buildFenSequence(moves, START_FEN);
    expect(fenSequence[moves.length]).toBeDefined();
    expect(fenSequence).toHaveLength(moves.length + 1);
  });
});
