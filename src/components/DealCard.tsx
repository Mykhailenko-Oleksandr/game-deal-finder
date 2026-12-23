import type { Game } from "../api/cheapshark.ts";
import { formatPrice } from "../formatPrice.ts";
import styles from "./DealCard.module.css";

/** Елемент списку: його рядки вирівнює сітка каталогу. */
export function DealCard({
  game,
  isLarge = false,
  onOpen,
}: {
  game: Game;
  isLarge?: boolean;
  onOpen: () => void;
}) {
  return (
    <li className={isLarge ? styles.largeCard : styles.card}>
      <img className={styles.image} src={game.imageUrl} alt="" loading="lazy" />
      <h2 className={styles.title}>
        {/* Кнопка розтягнута на всю картку через ::after. */}
        <button
          type="button"
          className={styles.open}
          aria-haspopup="dialog"
          onClick={onOpen}
        >
          {game.title}
        </button>
      </h2>
      <dl className={styles.prices}>
        <div className={styles.row}>
          <dt>Середня ціна</dt>
          <dd>{formatPrice(game.averagePrice)}</dd>
        </div>
        <div className={styles.row}>
          <dt>Найдешевша ціна</dt>
          <dd className={styles.cheapestPrice}>
            {formatPrice(game.cheapestPrice)}
          </dd>
        </div>
      </dl>
    </li>
  );
}
