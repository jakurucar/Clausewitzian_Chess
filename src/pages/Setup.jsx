import styles from './Setup.module.css';

export default function Setup() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.headerTitle}>Clausewitzian Chess</span>
        <span className={styles.headerSub}>Game Setup</span>
      </header>

      <div className={styles.columns}>
        <section className={styles.board}>
          <h2 className={styles.colHeading}>Board</h2>
          <p className={styles.placeholder}>Place your pieces</p>
        </section>

        <section className={styles.config}>
          <h2 className={styles.colHeading}>Piece Config</h2>
          <p className={styles.placeholder}>Piece selection panel</p>
        </section>
      </div>
    </div>
  );
}
