import { PieceCapabilities, ChessPiece } from './piece-config';

declare const console: { warn: (...args: unknown[]) => void };

export interface ScoreState {
  vcKing: boolean;
  vcChecks: number;
  vcMaterial: number;
  vcPieces: number;
}

// OppScores is the server-side payload shape received from `comparescores` socket events.
// Its all-caps field names match the wire format and are intentionally different from
// ScoreState, which is the local accumulator built during play. The two types represent
// the same logical quantities but are kept separate to make the impedance mismatch explicit.
export interface OppScores {
  KINGCAPTURE: boolean;
  THREECHECK: number;
  MATERIAL: number;
  PIECES: number;
  Condition: VictoryCondition;
}

export type VictoryCondition = 'King Capture' | 'Three Check' | 'Most Material' | 'Most Pieces';

// VictoryResult may express a tie: both myOutcome and theirOutcome can be 'NO Victory!'
// simultaneously. This happens when the active victory condition uses strict inequality
// (Most Material, Most Pieces) and the scores are equal. Callers must treat that case as
// a draw rather than assuming one side always wins.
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
    // chess.js always returns move.captured in lowercase regardless of which side captured.
    // The scoring system keys pieceCapabilities by the capturing side's convention:
    //   white captures → lowercase key (piece belongs to black, already lowercase — no-op)
    //   black captures → uppercase key (piece belongs to white, toUpperCase converts it)
    // toUpperCase() here is intentional: it maps to the pieceCapabilities schema, not to
    // chess.js color semantics.
    const cPiece = move.color === 'w'
      ? move.captured.toLowerCase()
      : move.captured.toUpperCase();

    scores.vcPieces += 1;
    if (!pieceCapabilities[cPiece as ChessPiece]) {
      console.warn(`checkScores: no capability entry for captured piece '${cPiece}' — skipping material update`);
    } else {
      scores.vcMaterial += pieceCapabilities[cPiece as ChessPiece].value;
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
  // After a pass move, chess.js switches the active side. game.inCheck() then reports
  // whether the OPPONENT (now the side to move) is in check. If the passer was already
  // applying check before passing, the position is unchanged and the check persists —
  // the opponent is still in check on their turn. This counts as the passer maintaining
  // pressure and is credited toward their vcChecks. Design decision: holding a check
  // across your pass turn is intentional play, not free accumulation.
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
