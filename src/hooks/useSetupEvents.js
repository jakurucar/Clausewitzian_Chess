import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import { mergeFENs } from '../utils/fenUtils';

export function useSetupEvents() {
  const navigate = useNavigate();
  const { playerName, gameId } = useConnectionStore();
  // S-08: track mount state so navigate never fires from an unmounted component
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  useEffect(() => {
    function triggerInitGame(theirFEN) {
      const { setupFEN, setActualFEN } = useGameStore.getState();
      const { playerColor, setPhase } = useConnectionStore.getState();
      const fullFEN = mergeFENs(
        setupFEN || '8/8/8/8/8/8/8/8 w - - 0 1',
        theirFEN,
        playerColor
      );
      setActualFEN(fullFEN);
      setPhase('play');
      // S-08: guard against navigating from an unmounted context
      if (isMountedRef.current) navigate('/play');
    }

    function onReadyUp(msg) {
      if (msg.userId === playerName) return;
      if (msg.gameId !== gameId) return;
      useGameStore.getState().setOpponentReady(true);
      useGameStore.getState().setTheirStartFEN(msg.startFEN);
      if (useGameStore.getState().meReady) {
        triggerInitGame(msg.startFEN);
      }
    }

    function onConfigUpdate(msg) {
      if (msg.userId === playerName) return;
      if (msg.gameId !== gameId) return;
      useGameStore.getState().setPieceCapabilities(msg.config);
    }

    function onAdminUpdate(msg) {
      if (msg.userId === playerName) return;
      if (msg.gameId !== gameId) return;
      useGameStore.getState().setMaxTurns(msg.maxTurns);
      useGameStore.getState().setMaxBudget(msg.maxBudget);
    }

    // Propagate Game Settings changes to the gameStore even when the modal is
    // closed, so the spare-panel budget cap and turn count stay in sync for
    // both players regardless of who is editing.
    //
    // Setup.jsx registers a SECOND 'settingsState' listener for its own UI
    // state (settingsPending / blinking header button). The split is
    // intentional: this hook owns store updates; Setup.jsx owns local UI state.
    // Both listeners are correctly cleaned up in their respective effects.
    function onSettingsState(payload) {
      const { matchSettings, pieceCapabilities: pc, proposed } = payload || {};
      // Show proposed values during negotiation so both players see what's pending.
      // Falls back to the confirmed value once both agree (proposed becomes null).
      const displayMs = proposed?.matchSettings || matchSettings;
      const displayPc = proposed?.pieceCapabilities ?? pc;
      if (displayMs) {
        if (displayMs.maxTurns    != null) useGameStore.getState().setMaxTurns(displayMs.maxTurns);
        if (displayMs.maxBudget   != null) useGameStore.getState().setMaxBudget(displayMs.maxBudget);
        if (displayMs.maxVCs      != null) useGameStore.getState().setMaxVCs(displayMs.maxVCs);
        if (displayMs.clockPreset != null) useGameStore.getState().setClockPreset(displayMs.clockPreset);
      }
      if (displayPc) useGameStore.getState().setPieceCapabilities(displayPc);
    }

    socket.on('readyup', onReadyUp);
    socket.on('configupdate', onConfigUpdate);
    socket.on('adminupdate', onAdminUpdate);
    socket.on('settingsState', onSettingsState);
    return () => {
      socket.off('readyup', onReadyUp);
      socket.off('configupdate', onConfigUpdate);
      socket.off('adminupdate', onAdminUpdate);
      socket.off('settingsState', onSettingsState);
    };
  }, [playerName, gameId, navigate]);
}
