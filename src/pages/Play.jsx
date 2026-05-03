import styles from './Play.module.css';

export default function Play() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.headerTitle}>Clausewitzian Chess</span>
        <span className={styles.headerSub}>In Play</span>
      </header>

      <div className={styles.columns}>
        <section className={styles.board}>
          <h2 className={styles.colHeading}>Board</h2>
          <p className={styles.placeholder}>Game board renders here</p>
        </section>

        <aside className={styles.panel}>
          <div className={styles.panelSection}>
            <h3 className={styles.panelHeading}>Friction</h3>
            <p className={styles.placeholder}>Friction events</p>
          </div>
          <div className={styles.panelSection}>
            <h3 className={styles.panelHeading}>Scores</h3>
            <p className={styles.placeholder}>Score display</p>
          </div>
          <div className={styles.panelSection}>
            <h3 className={styles.panelHeading}>Chat</h3>
            <p className={styles.placeholder}>Chat feed</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
