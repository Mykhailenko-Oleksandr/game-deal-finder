import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import {
  fetchGameDetails,
  fetchStoreNames,
  type Game,
  type GameDetails,
} from "../api/cheapshark.ts";
import { formatPrice } from "../formatPrice.ts";
import styles from "./GameDialog.module.css";
import { PixelCross } from "./PixelCross.tsx";
import { StoreOffer } from "./StoreOffer.tsx";

type StoreNames = ReadonlyMap<string, string>;

const dateFormat = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "long",
  timeZone: "UTC",
});
const countFormat = new Intl.NumberFormat("uk-UA");

interface GameDialogProps {
  game: Game;
  /** null, якщо назви ще не завантажені. */
  storeNames: StoreNames | null;
  onStoreNamesLoad: (names: StoreNames) => void;
  onClose: () => void;
}

/** Модальне вікно з даними про гру й магазинами, де її можна купити. */
export function GameDialog({
  game,
  storeNames,
  onStoreNamesLoad,
  onClose,
}: GameDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isPressedOutside = useRef(false);
  const [hasImage, setHasImage] = useState(Boolean(game.imageUrl));
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Вміст займає все вікно, тому ціль-діалог означає клік по тлу.
  function handleMouseDown(event: MouseEvent) {
    isPressedOutside.current = event.target === event.currentTarget;
  }

  // Виділення тексту, яке почалося у вікні, а скінчилося зовні, не закриває.
  function handleClick(event: MouseEvent) {
    if (isPressedOutside.current && event.target === event.currentTarget) {
      dialogRef.current?.close();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
    >
      <button
        type="button"
        className={styles.close}
        aria-label="Закрити"
        onClick={() => dialogRef.current?.close()}
      >
        <PixelCross />
      </button>
      <div className={styles.content}>
        {hasImage ? (
          <img
            className={styles.image}
            src={game.imageUrl}
            alt=""
            onError={() => setHasImage(false)}
          />
        ) : (
          <p className={styles.noImage}>Немає обкладинки</p>
        )}
        <div className={styles.body}>
          <h2 id={titleId} className={styles.title}>
            {game.title}
          </h2>
          <GameFacts game={game} />
          <h3 className={styles.subtitle}>Де купити</h3>
          <Stores
            game={game}
            names={storeNames}
            onNamesLoad={onStoreNamesLoad}
          />
        </div>
      </div>
    </dialog>
  );
}

function GameFacts({ game }: { game: Game }) {
  const [details, setDetails] = useState<GameDetails | null>(null);
  const [hasError, setHasError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { offers } = game;

  useEffect(() => {
    const controller = new AbortController();
    fetchGameDetails(offers, controller.signal).then(
      (loaded) => {
        if (!controller.signal.aborted) setDetails(loaded);
      },
      () => {
        if (!controller.signal.aborted) setHasError(true);
      },
    );
    return () => controller.abort();
  }, [offers, attempt]);

  return (
    <>
      <dl className={styles.facts}>
        <Fact
          label="Найнижча ціна за весь час"
          value={formatPrice(game.lowestPriceEver)}
        />
        {details?.steamRating && (
          <Fact
            label="Рейтинг Steam"
            value={`${details.steamRating.percent}% (відгуків: ${countFormat.format(details.steamRating.count)})`}
          />
        )}
        {details?.metacriticScore && (
          <Fact label="Metacritic" value={`${details.metacriticScore}/100`} />
        )}
        {details?.releaseDate && (
          <Fact
            label="Дата виходу"
            value={dateFormat.format(details.releaseDate)}
          />
        )}
        {details?.publisher && (
          <Fact label="Видавець" value={details.publisher} />
        )}
      </dl>
      {hasError ? (
        <LoadError
          text="Не вдалося завантажити дані про гру."
          onRetry={() => {
            setHasError(false);
            setAttempt(attempt + 1);
          }}
        />
      ) : (
        !details && (
          <p className={styles.loading} role="status">
            Завантажуємо дані про гру…
          </p>
        )
      )}
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Stores({
  game,
  names,
  onNamesLoad,
}: {
  game: Game;
  names: StoreNames | null;
  onNamesLoad: (names: StoreNames) => void;
}) {
  const [hasError, setHasError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [openDealId, setOpenDealId] = useState("");
  const isLoaded = names !== null;

  useEffect(() => {
    if (isLoaded) return;
    const controller = new AbortController();
    fetchStoreNames(controller.signal).then(
      (loaded) => {
        if (!controller.signal.aborted) onNamesLoad(loaded);
      },
      () => {
        if (!controller.signal.aborted) setHasError(true);
      },
    );
    return () => controller.abort();
  }, [isLoaded, attempt, onNamesLoad]);

  // Ціни вже є, тому список не чекає на назви.
  return (
    <>
      {!isLoaded && !hasError && (
        <p className={styles.loadingNames} role="status">
          Завантажуємо назви магазинів…
        </p>
      )}
      {hasError && (
        <LoadError
          text="Не вдалося завантажити назви магазинів."
          onRetry={() => {
            setHasError(false);
            setAttempt(attempt + 1);
          }}
        />
      )}
      <ul className={styles.offers}>
        {game.offers.map((offer, index) => (
          <StoreOffer
            key={offer.dealId}
            offer={offer}
            storeName={names?.get(offer.storeId) || `Магазин ${index + 1}`}
            isOpen={offer.dealId === openDealId}
            onToggle={() =>
              setOpenDealId(offer.dealId === openDealId ? "" : offer.dealId)
            }
          />
        ))}
      </ul>
    </>
  );
}

function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className={styles.error} role="alert">
      <p>{text}</p>
      <button type="button" className={styles.retry} onClick={onRetry}>
        Спробувати ще раз
      </button>
    </div>
  );
}
