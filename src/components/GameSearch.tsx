import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type SubmitEvent,
} from "react";
import { fetchSuggestions } from "../api/cheapshark.ts";
import styles from "./GameSearch.module.css";

const MIN_LENGTH = 2;
const MAX_SUGGESTIONS = 8;
/** Пауза після останньої літери, щоб не слати запит на кожну з них. */
const DELAY_MS = 300;
const CLEAR_LABEL = "Очистити й показати весь каталог";
/** Хрестик 5×5 з пікселів, як літери логотипа. */
const CROSS_PATH = [0, 1, 2, 3, 4]
  .map((i) => `M${i} ${i}h1v1h-1zM${4 - i} ${i}h1v1h-1z`)
  .join("");

interface GameSearchProps {
  /** Запит, результати якого зараз на сторінці. Порожній — видно каталог. */
  query: string;
  onSearch: (query: string) => void;
}

export function GameSearch({ query, onSearch }: GameSearchProps) {
  const [text, setText] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState({
    term: "",
    titles: [] as string[],
  });
  const [activeTitle, setActiveTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const term = text.trim();
  const canSuggest = isOpen && term.length >= MIN_LENGTH;
  // Поки йде новий запит, лишаємо підказки до початку того самого слова.
  const titles =
    canSuggest && term.startsWith(suggestions.term) ? suggestions.titles : [];
  // Пам'ятаємо назву, а не номер, щоб нові підказки не збивали вибір.
  const activeIndex = titles.indexOf(activeTitle);
  const isLoaded = suggestions.term === term;

  useEffect(() => {
    if (!canSuggest || isLoaded) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      // Без підказок пошук працює далі, тому помилку не показуємо.
      fetchSuggestions(term, MAX_SUGGESTIONS, controller.signal).then(
        (titles) => {
          if (!controller.signal.aborted) setSuggestions({ term, titles });
        },
        () => {
          if (!controller.signal.aborted) {
            setSuggestions({ term: "", titles: [] });
          }
        },
      );
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, canSuggest, isLoaded]);

  function close() {
    setIsOpen(false);
    setActiveTitle("");
  }

  function pick(title: string) {
    setText(title);
    close();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setIsOpen(true);
      if (titles.length === 0) return;
      const last = titles.length - 1;
      const next =
        event.key === "ArrowDown"
          ? activeIndex >= last
            ? 0
            : activeIndex + 1
          : activeIndex <= 0
            ? last
            : activeIndex - 1;
      setActiveTitle(titles[next]);
    } else if (event.key === "Enter" && titles[activeIndex]) {
      // Enter на підказці лише заповнює поле, а не запускає пошук.
      event.preventDefault();
      pick(titles[activeIndex]);
    }
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    close();
    onSearch(term);
  }

  function reset() {
    setText("");
    close();
    onSearch("");
    // Хрестик зникає, тому переносимо фокус.
    inputRef.current?.focus();
  }

  return (
    <search className={styles.search}>
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <input
            ref={inputRef}
            className={styles.input}
            type="text"
            role="combobox"
            aria-label="Назва гри"
            aria-autocomplete="list"
            aria-expanded={titles.length > 0}
            aria-controls={listId}
            aria-activedescendant={
              titles[activeIndex] ? `${listId}-${activeIndex}` : undefined
            }
            placeholder="Назва гри"
            autoComplete="off"
            enterKeyHint="search"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setIsOpen(true);
              setActiveTitle("");
            }}
            onKeyDown={handleKeyDown}
            onBlur={close}
          />
          {(text || query) && (
            <button
              type="button"
              className={styles.clear}
              aria-label={CLEAR_LABEL}
              onClick={reset}
            >
              <svg
                viewBox="0 0 5 5"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                <path d={CROSS_PATH} fill="currentColor" />
              </svg>
            </button>
          )}
          {titles.length > 0 && (
            <ul
              id={listId}
              className={styles.suggestions}
              role="listbox"
              aria-label="Підказки"
            >
              {titles.map((title, index) => (
                <li
                  key={title}
                  id={`${listId}-${index}`}
                  className={styles.suggestion}
                  role="option"
                  aria-selected={index === activeIndex}
                  // Не даємо полю втратити фокус раніше за клік.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(title)}
                >
                  {title}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" className={styles.button}>
          Пошук
        </button>
      </form>
    </search>
  );
}
