import { useState, useEffect } from 'react';
import socket from '../socket';
import { useConnectionStore } from '../store/connectionStore';
import { useGameStore } from '../store/gameStore';
import styles from './AdminConfigModal.module.css';

export default function AdminConfigModal({ onClose }) {
  const { playerName, gameId } = useConnectionStore();
  const { maxTurns, maxBudget, setMaxTurns, setMaxBudget } = useGameStore();

  const [turns, setTurns] = useState(maxTurns);
  const [budget, setBudget] = useState(maxBudget);

  // S-06: sync store into local state if opponent sends adminupdate while modal is open
  useEffect(() => { setTurns(maxTurns); }, [maxTurns]);
  useEffect(() => { setBudget(maxBudget); }, [maxBudget]);

  function handleSubmit(e) {
    e.preventDefault();
    // S-13: only send fields actually tracked in the store — no phantom display flags
    const payload = {
      userId: playerName,
      gameId,
      maxTurns: turns,
      maxBudget: budget,
    };
    setMaxTurns(turns);
    setMaxBudget(budget);
    socket.emit('adminupdate', payload);
    onClose();
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <h2 className={styles.title}>Game settings</h2>
        <form onSubmit={handleSubmit} className={styles.form}>
          <label className={styles.label}>
            Turn limit
            <input
              className={styles.input}
              type="number"
              min={1}
              value={turns}
              onChange={(e) => setTurns(Number(e.target.value))}
            />
          </label>
          <label className={styles.label}>
            Point budget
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
