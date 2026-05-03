import { create } from 'zustand';

export const useGameStore = create(() => ({
  actualFEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  visibleFEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  playerColor: null,        // 'white' | 'black' | null
  currentFrictionPiece: null,
  nextFrictionPiece: null,
  pieceCapabilities: null,  // PieceCapabilities object from server config
  scores: {
    vcKing: false,
    vcChecks: 0,
    vcMaterial: 0,
    vcPieces: 0,
  },
  opponentScores: null,     // received via comparescores event
  victoryCondition: null,   // 'King Capture' | 'Three Check' | 'Most Material' | 'Most Pieces'
  gameOver: false,
  moveNumber: 1,
}));
