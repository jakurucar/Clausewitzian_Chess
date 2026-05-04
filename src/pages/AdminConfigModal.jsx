import { useState } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import styles from './AdminConfigModal.module.css';

export default function AdminConfigModal({ onClose }) {
  const { playerName, gameId } = useConnectionStore();
  const { maxTurns, maxBudget, setMaxTurns, setMaxBudget } = useGameStore();

  const [turns, setTurns] = useState(maxTurns);
  const [budget, setBudget] = useState(maxBudget);

  function handleSubmit(e) {
    e.preventDefault();
    const payload = {
      userId: playerName,
      gameId,
      maxTurns: turns,
      maxBudget: budget,
      showScores: true,
      showCurrFP: true,
      showNextFP: true,
      showPiecesCaptured: true,
      showAdversaryScores: false,
    };
    setMaxTurns(turns);
    setMaxBudget(budget);
    socket.emit('adminupdate', payload);
    onClose();
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h2 className={styles.title}>Admin Config</h2>
        <form onSubmit={handleSubmit} className={styles.form}>
          <label className={styles.label}>
            Max Turns
            <input
              className={styles.input}
              type="number"
              min={1}
              value={turns}
              onChange={(e) => setTurns(Number(e.target.value))}
            />
          </label>
          <label className={styles.label}>
            Max Budget
            <input
              className={styles.input}
              type="number"
              min={1}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            />
          </label>
          <div className={styles.actions}>
            <button type="button" className={styles.cancel} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.submit}>Apply</button>
          </div>
        </form>
      </div>
    </div>
  );
}
