import { create } from 'zustand';

export const useGameStore = create((set) => ({
  // Play phase
  actualFEN: null,
  visibleFEN: null,
  currentFrictionPiece: null,
  nextFrictionPiece: null,
  pieceCapabilities: null,
  scores: { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 0 },
  opponentScores: null,
  victoryCondition: null,
  gameOver: false,
  moveNumber: 1,

  // Setup phase
  setupFEN: null,           // stored when player clicks Start; used by triggerInitGame
  meReady: false,
  opponentReady: false,
  theirStartFEN: null,
  maxBudget: 42,
  maxTurns: 20,

  // Setters
  setActualFEN: (fen) => set({ actualFEN: fen }),
  setVisibleFEN: (fen) => set({ visibleFEN: fen }),
  setPieceCapabilities: (caps) => set({ pieceCapabilities: caps }),
  setCurrentFrictionPiece: (p) => set({ currentFrictionPiece: p }),
  setNextFrictionPiece: (p) => set({ nextFrictionPiece: p }),
  setScores: (s) => set({ scores: s }),
  setOpponentScores: (s) => set({ opponentScores: s }),
  setVictoryCondition: (vc) => set({ victoryCondition: vc }),
  setGameOver: (v) => set({ gameOver: v }),
  setMoveNumber: (n) => set({ moveNumber: n }),
  setSetupFEN: (fen) => set({ setupFEN: fen }),
  setMeReady: (v) => set({ meReady: v }),
  setOpponentReady: (v) => set({ opponentReady: v }),
  setTheirStartFEN: (fen) => set({ theirStartFEN: fen }),
  setMaxBudget: (v) => set({ maxBudget: v }),
  setMaxTurns: (v) => set({ maxTurns: v }),
}));
