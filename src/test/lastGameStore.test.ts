import { describe, it, expect, beforeEach } from 'vitest';
import { useLastGameStore } from '../store/lastGameStore';

const SNAPSHOT = {
  opponentName: 'Ada',
  playerColor: 'white' as const,
  initialFEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1',
  finalFEN: 'rnbqkb1r/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b - - 0 1',
  moveHistory: ['e4'],
  moveNumber: 2,
  scores: { vcKing: false, vcChecks: 0, vcMaterial: 1, vcPieces: 0 },
  opponentScores: null,
  victoryConditions: ['King Capture'],
  gameEndReason: 'max_turns',
  result: null,
};

beforeEach(() => {
  useLastGameStore.setState({ lastGame: null });
});

describe('lastGameStore — saveLastGame', () => {
  it('stores the snapshot', () => {
    useLastGameStore.getState().saveLastGame(SNAPSHOT);
    expect(useLastGameStore.getState().lastGame).toEqual(SNAPSHOT);
  });

  it('includes moveNumber in the stored snapshot', () => {
    useLastGameStore.getState().saveLastGame(SNAPSHOT);
    expect(useLastGameStore.getState().lastGame?.moveNumber).toBe(2);
  });

  it('includes initialFEN in the stored snapshot', () => {
    useLastGameStore.getState().saveLastGame(SNAPSHOT);
    expect(useLastGameStore.getState().lastGame?.initialFEN).toBe(SNAPSHOT.initialFEN);
  });

  it('includes finalFEN in the stored snapshot', () => {
    useLastGameStore.getState().saveLastGame(SNAPSHOT);
    expect(useLastGameStore.getState().lastGame?.finalFEN).toBe(SNAPSHOT.finalFEN);
  });

  it('includes playerColor and opponentName', () => {
    useLastGameStore.getState().saveLastGame(SNAPSHOT);
    const g = useLastGameStore.getState().lastGame!;
    expect(g.playerColor).toBe('white');
    expect(g.opponentName).toBe('Ada');
  });

  it('overwrites a previous snapshot', () => {
    useLastGameStore.getState().saveLastGame(SNAPSHOT);
    const second = { ...SNAPSHOT, opponentName: 'Turing', moveNumber: 10 };
    useLastGameStore.getState().saveLastGame(second);
    expect(useLastGameStore.getState().lastGame?.opponentName).toBe('Turing');
    expect(useLastGameStore.getState().lastGame?.moveNumber).toBe(10);
  });
});

describe('lastGameStore — clearLastGame', () => {
  it('nulls lastGame', () => {
    useLastGameStore.getState().saveLastGame(SNAPSHOT);
    useLastGameStore.getState().clearLastGame();
    expect(useLastGameStore.getState().lastGame).toBeNull();
  });

  it('is a no-op when already null', () => {
    expect(() => useLastGameStore.getState().clearLastGame()).not.toThrow();
    expect(useLastGameStore.getState().lastGame).toBeNull();
  });
});

describe('lastGameStore — initial state', () => {
  it('starts with null lastGame', () => {
    expect(useLastGameStore.getState().lastGame).toBeNull();
  });
});
