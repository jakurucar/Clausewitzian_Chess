import styles from './Login.module.css';

export default function Login() {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Clausewitzian Chess</h1>
        <p className={styles.sub}>Enter your callsign</p>
        <input
          className={styles.input}
          type="text"
          placeholder="callsign"
          readOnly
        />
        <button className={styles.btn} type="button">
          Join
        </button>
      </div>
    </div>
  );
}
