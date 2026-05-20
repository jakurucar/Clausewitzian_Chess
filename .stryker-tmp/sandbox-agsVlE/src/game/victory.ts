// @ts-nocheck
import { PieceCapabilities } from './piece-config';

declare const console: { warn: (...args: unknown[]) => void };

export interface ScoreState {
  vcKing: boolean;
  vcChecks: number;
  vcMaterial: number;
  vcPieces: number;
}

export interface OppScores {
  KINGCAPTURE: boolean;
  THREECHECK: number;
  MATERIAL: number;
  PIECES: number;
  Condition: VictoryCondition;
}

export type VictoryCondition = 'King Capture' | 'Three Check' | 'Most Material' | 'Most Pieces';

export interface VictoryResult {
  myOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
  theirOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';
}

export function checkScores(
  move: { captured?: string; color: 'w' | 'b' },
  scores: ScoreState,
  game: { inCheck(): boolean },
  pieceCapabilities: PieceCapabilities,
  dualKingCapture: boolean,
  onForceEnd: () => void,
): void {
  if (move.captured) {
    // chess.js always provides captured piece type in lowercase regardless of color.
    // White captures a black piece → lowercase key (e.g. 'r'). Black captures a white piece
    // → uppercase key (e.g. 'R'). This correctly maps to the pieceCapabilities key convention.
    const cPiece = move.color === 'w'
      ? move.captured.toLowerCase()
      : move.captured.toUpperCase();

    scores.vcPieces += 1;
    if (!pieceCapabilities[cPiece]) {
      console.warn(`checkScores: no capability entry for captured piece '${cPiece}' — skipping material update`);
    } else {
      scores.vcMaterial += pieceCapabilities[cPiece].value;
    }

    if (move.captured.toLowerCase() === 'k') {
      scores.vcKing = true;
      if (dualKingCapture) {
        onForceEnd();
      }
    }
  }

  if (game.inCheck()) {
    scores.vcChecks += 1;
  }
}

export function checkScoresPass(
  scores: ScoreState,
  game: { inCheck(): boolean },
): void {
  if (game.inCheck()) {
    scores.vcChecks += 1;
  }
}

export function showVictories(
  myScores: ScoreState,
  oppScores: OppScores,
  myVC: VictoryCondition,
): VictoryResult {
  let myOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';

  switch (myVC) {
    case 'King Capture':
      myOutcome = myScores.vcKing ? 'TOTAL VICTORY!!!' : 'NO Victory!';
      break;
    case 'Three Check':
      myOutcome = myScores.vcChecks >= 3 ? 'VICTORY!' : 'NO Victory!';
      break;
    case 'Most Material':
      // strict > intentional: ties give neither player victory
      myOutcome = myScores.vcMaterial > oppScores.MATERIAL ? 'VICTORY!' : 'NO Victory!';
      break;
    case 'Most Pieces':
      myOutcome = myScores.vcPieces > oppScores.PIECES ? 'VICTORY!' : 'NO Victory!';
      break;
    default: {
      const _exhaustive: never = myVC;
      void _exhaustive;
      myOutcome = 'NO Victory!';
    }
  }

  let theirOutcome: 'TOTAL VICTORY!!!' | 'VICTORY!' | 'NO Victory!';

  switch (oppScores.Condition) {
    case 'King Capture':
      theirOutcome = oppScores.KINGCAPTURE ? 'TOTAL VICTORY!!!' : 'NO Victory!';
      break;
    case 'Three Check':
      theirOutcome = oppScores.THREECHECK >= 3 ? 'VICTORY!' : 'NO Victory!';
      break;
    case 'Most Material':
      theirOutcome = oppScores.MATERIAL > myScores.vcMaterial ? 'VICTORY!' : 'NO Victory!';
      break;
    case 'Most Pieces':
      theirOutcome = oppScores.PIECES > myScores.vcPieces ? 'VICTORY!' : 'NO Victory!';
      break;
    default: {
      const _exhaustive: never = oppScores.Condition;
      void _exhaustive;
      theirOutcome = 'NO Victory!';
    }
  }

  return { myOutcome, theirOutcome };
}
