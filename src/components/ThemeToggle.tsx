import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./ThemeToggle.module.css";

type Theme = "light" | "dark";

/**
 * Цей самий ключ читає скрипт в index.html. Назва проєкту потрібна, бо
 * сховище спільне для всіх сайтів на тій самій адресі, як-от localhost:5173.
 */
const STORAGE_KEY = "checkpoint-theme";

/** Піксельні іконки 9×9, у стилі логотипа. */
const SUN_PATH = toPath([
  "....#....",
  ".#.....#.",
  "...###...",
  "..#####..",
  "#.#####.#",
  "..#####..",
  "...###...",
  ".#.....#.",
  "....#....",
]);
const MOON_PATH = toPath([
  "...###...",
  ".####....",
  ".###.....",
  "####.....",
  "####.....",
  "#####...#",
  ".#######.",
  ".#######.",
  "...###...",
]);

function toPath(rows: string[]) {
  return rows
    .flatMap((row, y) =>
      [...row].map((pixel, x) => (pixel === "#" ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join("");
}

function systemDarkQuery() {
  return window.matchMedia("(prefers-color-scheme: dark)");
}

function subscribeToSystem(onChange: () => void) {
  const query = systemDarkQuery();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function parseTheme(value: string | null | undefined): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

/** Збережену тему на <html> уже поставив скрипт в index.html. */
function readChosenTheme() {
  return parseTheme(document.documentElement.dataset.theme);
}

/** Без вибраної теми атрибута немає, і діє системна. */
function applyTheme(theme: Theme | null) {
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

export function ThemeToggle() {
  const isSystemDark = useSyncExternalStore(
    subscribeToSystem,
    () => systemDarkQuery().matches,
  );
  const [chosenTheme, setChosenTheme] = useState(readChosenTheme);
  const theme = chosenTheme ?? (isSystemDark ? "dark" : "light");
  const nextTheme: Theme = theme === "dark" ? "light" : "dark";

  useEffect(() => {
    // Подія приходить лише від інших вкладок. Ключ null — сховище очистили.
    function handleStorage({ key, newValue }: StorageEvent) {
      if (key !== STORAGE_KEY && key !== null) return;
      const theme = parseTheme(newValue);
      applyTheme(theme);
      setChosenTheme(theme);
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  function toggle() {
    applyTheme(nextTheme);
    setChosenTheme(nextTheme);
    try {
      localStorage.setItem(STORAGE_KEY, nextTheme);
    } catch {
      // Сховище недоступне: тема діє до перезавантаження.
    }
  }

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={
        nextTheme === "dark" ? "Увімкнути темну тему" : "Увімкнути світлу тему"
      }
      onClick={toggle}
    >
      <svg viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true">
        <path
          d={nextTheme === "dark" ? MOON_PATH : SUN_PATH}
          fill="currentColor"
        />
      </svg>
    </button>
  );
}
