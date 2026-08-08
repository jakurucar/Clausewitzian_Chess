import type { ClausewitzianRules } from '../lib/clausewitzian-rules';

export function randomMove(rules: ClausewitzianRules): { from: string; to: string } | 'pass' {
  const moves = rules
    .moves({ verbose: true })
    .filter((m: any) => m.from !== undefined && m.lan !== '--');
  if (moves.length === 0) return 'pass';
  const m = moves[Math.floor(Math.random() * moves.length)];
  return { from: m.from, to: m.to };
}
