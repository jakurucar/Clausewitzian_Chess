import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { fogCaps } = require('../server/botRunner.js');
const { getVisibleFEN } = require('../../dist/game/fog');

describe('bot fog — a game with no custom capabilities uses the defaults', () => {
  it('the bot can see an enemy piece standing right next to its own', () => {
    // White queen on d4 beside black's pawn on e5: well inside default view range.
    const fen = '4k3/8/8/4p3/3Q4/8/8/4K3 b - - 0 1';
    const visible = getVisibleFEN(fen, 'black', fogCaps(null));
    expect(visible.split(' ')[0]).toContain('Q');
  });

  it('custom capabilities pass straight through', () => {
    const custom = { P: { viewRange: 1 } };
    expect(fogCaps(custom)).toBe(custom);
  });
});
