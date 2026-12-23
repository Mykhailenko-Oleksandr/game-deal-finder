import type { Game } from "../api/cheapshark.ts";
import styles from "./DealCard.module.css";

function formatPrice(price: number) {
  return `$${price.toFixed(2)}`;
}

/** Елемент списку: його рядки вирівнює сітка каталогу. */
export function DealCard({
  game,
  isLarge = false,
}: {
  game: Game;
  isLarge?: boolean;
}) {
  return (
    <li className={isLarge ? styles.largeCard : styles.card}>
      <img className={styles.image} src={game.imageUrl} alt="" loading="lazy" />
      <h2 className={styles.title}>{game.title}</h2>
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
