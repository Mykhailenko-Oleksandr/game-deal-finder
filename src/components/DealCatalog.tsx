import { useEffect, useState } from "react";
import { fetchNextBatch, type Cursor, type Game } from "../api/cheapshark.ts";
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

export function DealCatalog() {
  const [state, setState] = useState<CatalogState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchNextBatch(undefined, controller.signal).then(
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
  }, [attempt]);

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
      <div role="status" aria-label="Завантажуємо знижки">
        <div className={styles.grid} aria-hidden="true">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <div key={index} className={styles.skeleton} />
          ))}
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className={styles.message} role="alert">
        <p>Не вдалося завантажити знижки.</p>
        <button type="button" className={styles.button} onClick={retry}>
          Спробувати ще раз
        </button>
      </div>
    );
  }

  if (state.games.length === 0 && !state.nextCursor) {
    return <p className={styles.message}>Знижок поки немає.</p>;
  }

  return (
    <>
      <ul className={styles.grid}>
        {state.games.map((game) => (
          <DealCard key={game.id} game={game} />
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
