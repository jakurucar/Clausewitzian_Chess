import styles from './Lobby.module.css';

export default function Lobby() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.headerTitle}>Clausewitzian Chess</span>
        <span className={styles.headerUser}>Logged in as: <strong>callsign</strong></span>
      </header>

      <div className={styles.columns}>
        <section className={styles.column}>
          <h2 className={styles.colHeading}>Players</h2>
          <p className={styles.empty}>No players online.</p>
        </section>

        <section className={styles.column}>
          <h2 className={styles.colHeading}>Active Games</h2>
          <p className={styles.empty}>No games in progress.</p>
        </section>
      </div>
    </div>
  );
}
