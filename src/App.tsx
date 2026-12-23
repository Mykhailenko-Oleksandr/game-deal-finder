import { useState } from "react";
import type { Game } from "./api/cheapshark.ts";
import styles from "./App.module.css";
import { DealCatalog } from "./components/DealCatalog.tsx";
import { GameDialog } from "./components/GameDialog.tsx";
import { GameSearch } from "./components/GameSearch.tsx";
import { Logo } from "./components/Logo.tsx";
import { ThemeToggle } from "./components/ThemeToggle.tsx";

export function App() {
  // Номер змінює кожен пошук, тому той самий запит можна повторити.
  const [{ query, id }, setSearch] = useState({ query: "", id: 0 });
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  // Назви магазинів спільні для всіх ігор, тому завантажуємо їх один раз.
  const [storeNames, setStoreNames] = useState<ReadonlyMap<
    string,
    string
  > | null>(null);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <ThemeToggle />
        <h1 className={styles.title}>
          <Logo />
        </h1>
        <p className={styles.tagline}>Знижки на ігри з різних магазинів</p>
      </header>
      <main>
        <GameSearch
          query={query}
          onSearch={(next) => setSearch({ query: next, id: id + 1 })}
        />
        {/* Каталог лише ховаємо, щоб не втратити довантажені картки. */}
        <div hidden={query !== ""}>
          <DealCatalog onSelect={setSelectedGame} />
        </div>
        {query && (
          <DealCatalog key={id} query={query} onSelect={setSelectedGame} />
        )}
      </main>
      {selectedGame && (
        <GameDialog
          key={selectedGame.id}
          game={selectedGame}
          storeNames={storeNames}
          onStoreNamesLoad={setStoreNames}
          onClose={() => setSelectedGame(null)}
        />
      )}
    </div>
  );
}
