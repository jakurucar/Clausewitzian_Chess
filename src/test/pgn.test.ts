import { describe, expect, it } from 'vitest';
import { toJson, toPgn } from '../lib/pgn';
import type { GameMeta, MoveRecord } from '../lib/pgn';

const baseMeta: GameMeta = {
  gameId: 'abc123',
  playerName: 'Alice',
  opponentName: 'Bob',
  playerColor: 'white',
  startedAt: 1748217600000, // 2026-05-26T00:00:00Z
};

const basicMoves: MoveRecord[] = [
  { san: 'e4' },
  { san: 'e5' },
  { san: 'Nf3' },
  { san: 'Nc6' },
];

describe('toPgn', () => {
  it('produces a string containing [Event "Clausewitzian Chess"]', () => {
    const pgn = toPgn(basicMoves, baseMeta);
    expect(pgn).toContain('[Event "Clausewitzian Chess"]');
  });

  it('includes [GameId] header', () => {
    const pgn = toPgn(basicMoves, baseMeta);
    expect(pgn).toContain('[GameId "abc123"]');
  });

  it('has correct [White] / [Black] headers when playerColor = white', () => {
    const pgn = toPgn(basicMoves, baseMeta);
    expect(pgn).toContain('[White "Alice"]');
    expect(pgn).toContain('[Black "Bob"]');
  });

  it('has correct [White] / [Black] headers when playerColor = black', () => {
    const pgn = toPgn(basicMoves, { ...baseMeta, playerColor: 'black' });
    expect(pgn).toContain('[White "Bob"]');
    expect(pgn).toContain('[Black "Alice"]');
  });

  it('formats move sequence as 1. e4 e5 2. Nf3 Nc6 with no friction comments', () => {
    const pgn = toPgn(basicMoves, baseMeta);
    expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6');
  });

  it('appends friction annotation as {fPd} comment after the annotated move', () => {
    const moves: MoveRecord[] = [
      { san: 'e4', friction: 'fPd' },
      { san: 'e5' },
    ];
    const pgn = toPgn(moves, baseMeta);
    expect(pgn).toContain('e4 {fPd}');
  });

  it('includes [FEN] header when initialFEN is provided', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const pgn = toPgn(basicMoves, { ...baseMeta, initialFEN: fen });
    expect(pgn).toContain(`[FEN "${fen}"]`);
    expect(pgn).toContain('[SetUp "1"]');
  });

  it('does NOT include [FEN] header when initialFEN is null', () => {
    const pgn = toPgn(basicMoves, { ...baseMeta, initialFEN: null });
    expect(pgn).not.toContain('[FEN');
  });

  it('includes [VictoryConditions] when non-empty', () => {
    const pgn = toPgn(basicMoves, { ...baseMeta, victoryConditions: ['King Capture'] });
    expect(pgn).toContain('[VictoryConditions "King Capture"]');
  });

  it('renders a pass on white move as "1. Z0 {pass}"', () => {
    const moves: MoveRecord[] = [{ san: '--' }];
    const pgn = toPgn(moves, baseMeta);
    expect(pgn).toContain('1. Z0 {pass}');
    expect(pgn).not.toContain('1. --');
  });

  it('renders a pass on black move as "1. e4 Z0 {pass}"', () => {
    const moves: MoveRecord[] = [{ san: 'e4' }, { san: '--' }];
    const pgn = toPgn(moves, baseMeta);
    expect(pgn).toContain('1. e4 Z0 {pass}');
    expect(pgn).not.toContain('1. e4 --');
  });

  it('escapes double-quotes in player names in PGN headers', () => {
    const pgn = toPgn(basicMoves, { ...baseMeta, playerName: 'Ali"ce' });
    expect(pgn).toContain('[White "Ali\\"ce"]');
    expect(pgn).not.toContain('[White "Ali"ce"]');
  });

  it('replaces newlines in tag values with a space', () => {
    const pgn = toPgn(basicMoves, { ...baseMeta, playerName: 'Ali\nce' });
    expect(pgn).toContain('[White "Ali ce"]');
    expect(pgn).not.toContain('[White "Ali\nce"]');
  });

  it('replaces [ and ] in tag values with parens', () => {
    const pgn = toPgn(basicMoves, {
      ...baseMeta,
      victoryConditions: ['King Capture [variant]'],
    });
    expect(pgn).toContain('(variant)');
    expect(pgn).not.toMatch(/\[King Capture/);
  });

  it('formats the Date header as YYYY.MM.DD using UTC', () => {
    const utcMidnight = Date.UTC(2026, 4, 26);
    const pgn = toPgn(basicMoves, { ...baseMeta, startedAt: utcMidnight });
    expect(pgn).toContain('[Date "2026.05.26"]');
  });
});

describe('toJson', () => {
  it('returns valid parseable JSON containing meta and moves keys', () => {
    const json = toJson(basicMoves, baseMeta);
    const parsed = JSON.parse(json) as unknown;
    expect(parsed).toHaveProperty('meta');
    expect(parsed).toHaveProperty('moves');
  });

  it('serialises null initialFEN as null rather than omitting the key', () => {
    const json = toJson(basicMoves, { ...baseMeta, initialFEN: undefined });
    const parsed = JSON.parse(json) as { meta: { initialFEN: unknown } };
    expect(Object.keys(parsed.meta)).toContain('initialFEN');
    expect(parsed.meta.initialFEN).toBeNull();
  });
});
