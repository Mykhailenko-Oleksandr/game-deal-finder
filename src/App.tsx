import styles from "./App.module.css";
import { DealCatalog } from "./components/DealCatalog.tsx";
import { Logo } from "./components/Logo.tsx";

export function App() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          <Logo />
        </h1>
        <p className={styles.tagline}>Знижки на ігри з різних магазинів</p>
      </header>
      <main>
        <DealCatalog />
      </main>
    </div>
  );
}
