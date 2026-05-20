// @ts-nocheck
import { create } from 'zustand';

export const useGameStore = create((set) => ({
  // Play phase
  actualFEN: null,
  visibleFEN: null,
  currentFrictionPiece: null,   // FrictionPieceValue string e.g. 'Pawn'
  nextFrictionPiece: null,
  pieceCapabilities: null,
  scores: { vcKing: false, vcChecks: 0, vcMaterial: 0, vcPieces: 0 },
  opponentScores: null,
  victoryCondition: null,
  gameOver: false,
  moveNumber: 1,
  dualKingCapture: false,
  sentScores: false,
  gameEndReason: null,          // 'max_turns' | 'resign' | 'opponent_dropped' | 'king_capture' | null
  resignedByMe: false,          // true when the local player initiated the resign
  isMyTurn: false,

  // Setup phase
  setupFEN: null,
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
  setDualKingCapture: (v) => set({ dualKingCapture: v }),
  setSentScores: (v) => set({ sentScores: v }),
  setGameEndReason: (r) => set({ gameEndReason: r }),
  setResignedByMe: (v) => set({ resignedByMe: v }),
  setIsMyTurn: (v) => set({ isMyTurn: v }),
  setSetupFEN: (fen) => set({ setupFEN: fen }),
  setMeReady: (v) => set({ meReady: v }),
  setOpponentReady: (v) => set({ opponentReady: v }),
  setTheirStartFEN: (fen) => set({ theirStartFEN: fen }),
  setMaxBudget: (v) => set({ maxBudget: v }),
  setMaxTurns: (v) => set({ maxTurns: v }),
}));

// Expose for E2E test control — allows tests to override store state directly,
// e.g. setting `victoryCondition` to test VCs other than the one baked in via
// VITE_TEST_VC at build time. Gated to test builds — stripped from production.
if (typeof window !== 'undefined' && import.meta.env.VITE_TEST_MODE) {
  window.__gameStore = useGameStore;
}
