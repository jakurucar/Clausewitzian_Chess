import type { ClausewitzianRules } from '../lib/clausewitzian-rules';
import { randomMove } from './random';

const BOT_MOVE_TIMEOUT_MS = 5000;

export async function getBotMove(
  _gameId: string,
  rules: ClausewitzianRules,
  _color: 'white' | 'black',
  difficulty: string
): Promise<{ from: string; to: string } | 'pass'> {
  const fallback = () => randomMove(rules);

  try {
    const movePromise = (async () => {
      switch (difficulty) {
        case 'random':
          return randomMove(rules);
        case 'minimax': {
          try {
            // Lazy require — compiled by pretest tsc step
            const { getBestMove } = require('../../dist/ai/minimax');
            return getBestMove(rules, _color, 3);
          } catch {
            return fallback();
          }
        }
        case 'stockfish': {
          try {
            const { getStockfishMove } = require('../../dist/ai/stockfish');
            const result = await getStockfishMove(rules.fen(), 2000);
            return result ?? fallback();
          } catch {
            return fallback();
          }
        }
        default:
          return fallback();
      }
    })();

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('bot move timeout')), BOT_MOVE_TIMEOUT_MS)
    );

    return await Promise.race([movePromise, timeoutPromise]);
  } catch (e) {
    console.warn('[bot] getBotMove fallback:', (e as Error).message);
    return fallback();
  }
}
