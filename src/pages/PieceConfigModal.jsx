import { useState } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import styles from './PieceConfigModal.module.css';

const DEFAULT_CAPS = {
  P: { viewRange: 2, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 1 },
  N: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  B: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 3 },
  R: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 5 },
  Q: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 9 },
  K: { viewRange: 1, sightStrength: 1, jammingValue: 0, showThreatening: false, showThreatened: false, friction: true, value: 2 },
};

const PIECE_LABELS = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };

function buildInitialCaps(stored) {
  const caps = {};
  ['K', 'Q', 'R', 'B', 'N', 'P'].forEach((t) => {
    // S-17: use != null so an explicit null/0 doesn't silently fall back to defaults
    caps[t] = stored?.[t] != null ? { ...stored[t] } : { ...DEFAULT_CAPS[t] };
    caps[t.toLowerCase()] = stored?.[t.toLowerCase()] != null ? { ...stored[t.toLowerCase()] } : { ...DEFAULT_CAPS[t] };
  });
  return caps;
}

export default function PieceConfigModal({ onClose }) {
  const { playerName, gameId } = useConnectionStore();
  const { pieceCapabilities, setPieceCapabilities } = useGameStore();
  const [caps, setCaps] = useState(() => buildInitialCaps(pieceCapabilities));

  function updateCap(type, field, value) {
    setCaps((prev) => {
      const updated = {
        ...prev,
        [type]: { ...prev[type], [field]: value },
        [type.toLowerCase()]: { ...prev[type.toLowerCase()], [field]: value },
      };
      return updated;
    });
  }

  function handleSubmit(e) {
    e.preventDefault();
    setPieceCapabilities(caps);
    socket.emit('configupdate', { userId: playerName, gameId, config: caps });
    onClose();
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h2 className={styles.title}>Piece capabilities</h2>
        <form onSubmit={handleSubmit}>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Piece</th>
                  <th>View range</th>
                  <th>Sight strength</th>
                  <th>Jamming</th>
                  <th>Reveals attackers</th>
                  <th>Reveals targets</th>
                  <th>Friction</th>
                  <th>Point value</th>
                </tr>
              </thead>
              <tbody>
                {['K', 'Q', 'R', 'B', 'N', 'P'].map((t) => (
                  <tr key={t}>
                    <td className={styles.pieceLabel}>{PIECE_LABELS[t]}</td>
                    <td><input className={styles.numInput} type="number" min={0} max={8} value={caps[t].viewRange}
                      onChange={(e) => updateCap(t, 'viewRange', Number(e.target.value))} /></td>
                    <td><input className={styles.numInput} type="number" min={0} max={2} value={caps[t].sightStrength}
                      onChange={(e) => updateCap(t, 'sightStrength', Number(e.target.value))} /></td>
                    <td><input className={styles.numInput} type="number" min={0} max={2} value={caps[t].jammingValue}
                      onChange={(e) => updateCap(t, 'jammingValue', Number(e.target.value))} /></td>
                    <td><input type="checkbox" checked={caps[t].showThreatening}
                      onChange={(e) => updateCap(t, 'showThreatening', e.target.checked)} /></td>
                    <td><input type="checkbox" checked={caps[t].showThreatened}
                      onChange={(e) => updateCap(t, 'showThreatened', e.target.checked)} /></td>
                    <td><input type="checkbox" checked={caps[t].friction}
                      onChange={(e) => updateCap(t, 'friction', e.target.checked)} /></td>
                    <td><input className={styles.numInput} type="number" min={1} max={9} value={caps[t].value}
                      onChange={(e) => updateCap(t, 'value', Number(e.target.value))} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.note}>Settings apply to both colors symmetrically.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.cancel} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.submit}>Apply</button>
          </div>
        </form>
      </div>
    </div>
  );
}
