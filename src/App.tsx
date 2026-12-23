import { useState } from "react";
import styles from "./App.module.css";

export function App() {
  const [clicks, setClicks] = useState(0);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Game Deal Finder</h1>
      <p className={styles.description}>Пошук вигідних цін на ігри</p>
      <button
        type="button"
        className={styles.button}
        onClick={() => setClicks((current) => current + 1)}
      >
        Натисни мене
      </button>
      <output className={styles.counter}>Кліків: {clicks}</output>
    </main>
  );
}
