import { useEffect, useState } from "react";
import {
  fetchNextBatch,
  fetchSearchBatch,
  type Cursor,
  type Game,
} from "../api/cheapshark.ts";
import { DealCard } from "./DealCard.tsx";
import styles from "./DealCatalog.module.css";

interface ReadyState {
  status: "ready";
  games: Game[];
  /** null, якщо довантажувати більше нічого. */
  nextCursor: Cursor | null;
  more: "idle" | "loading" | "error";
}

type CatalogState = { status: "loading" } | { status: "error" } | ReadyState;

const SKELETON_COUNT = 8;
const SEARCH_SKELETON_COUNT = 3;

/** Каталог знижок або, якщо є query, результати пошуку великими картками. */
export function DealCatalog({
  query,
  onSelect,
}: {
  query?: string;
  onSelect: (game: Game) => void;
}) {
  const [state, setState] = useState<CatalogState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const firstBatch = query
      ? fetchSearchBatch(query, controller.signal)
      : fetchNextBatch(undefined, controller.signal);
    firstBatch.then(
      (batch) => {
        if (!controller.signal.aborted) {
          setState({ status: "ready", more: "idle", ...batch });
        }
      },
      () => {
        if (!controller.signal.aborted) setState({ status: "error" });
      },
    );
    return () => controller.abort();
  }, [attempt, query]);

  const gridClass = query ? styles.results : styles.grid;

  function retry() {
    setState({ status: "loading" });
    setAttempt((current) => current + 1);
  }

  function loadMore(current: ReadyState) {
    if (current.more === "loading" || !current.nextCursor) return;
    setState({ ...current, more: "loading" });
    fetchNextBatch(current.nextCursor).then(
      (batch) =>
        setState({
          status: "ready",
          games: [...current.games, ...batch.games],
          nextCursor: batch.nextCursor,
          more: "idle",
        }),
      () => setState({ ...current, more: "error" }),
    );
  }

  if (state.status === "loading") {
    return (
      <div
        role="status"
        aria-label={query ? "Шукаємо ігри" : "Завантажуємо знижки"}
      >
        <div className={gridClass} aria-hidden="true">
          {Array.from(
            { length: query ? SEARCH_SKELETON_COUNT : SKELETON_COUNT },
            (_, index) => (
              <div key={index} className={styles.skeleton} />
            ),
          )}
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className={styles.message} role="alert">
        <p>
          {query
            ? "Не вдалося виконати пошук."
            : "Не вдалося завантажити знижки."}
        </p>
        <button type="button" className={styles.button} onClick={retry}>
          Спробувати ще раз
        </button>
      </div>
    );
  }

  if (state.games.length === 0 && !state.nextCursor) {
    return (
      <p className={styles.message} role="status">
        {query
          ? `За запитом «${query}» нічого не знайдено.`
          : "Знижок поки немає."}
      </p>
    );
  }

  return (
    <>
      <ul className={gridClass}>
        {state.games.map((game) => (
          <DealCard
            key={game.id}
            game={game}
            isLarge={Boolean(query)}
            onOpen={() => onSelect(game)}
          />
        ))}
      </ul>
      {state.nextCursor && (
        <div className={styles.more}>
          {state.more === "error" && (
            <p role="alert">Не вдалося довантажити ігри.</p>
          )}
          {/* aria-disabled замість disabled, щоб кнопка не втрачала фокус. */}
          <button
            type="button"
            className={styles.button}
            aria-disabled={state.more === "loading"}
            onClick={() => loadMore(state)}
          >
            {state.more === "loading" ? "Завантажуємо…" : "Показати ще"}
          </button>
        </div>
      )}
    </>
  );
}
