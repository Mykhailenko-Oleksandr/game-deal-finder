import { useId } from "react";
import { getOfferUrl, type Offer } from "../api/cheapshark.ts";
import { formatPrice } from "../formatPrice.ts";
import styles from "./StoreOffer.module.css";

interface StoreOfferProps {
  offer: Offer;
  storeName: string;
  isOpen: boolean;
  onToggle: () => void;
}

/** Міні-картка магазину: назва й ціна, а після кліку — подробиці. */
export function StoreOffer({
  offer,
  storeName,
  isOpen,
  onToggle,
}: StoreOfferProps) {
  const detailsId = useId();
  const { price, retailPrice } = offer;
  const discount = retailPrice
    ? Math.round((1 - price / retailPrice) * 100)
    : 0;

  return (
    <li className={styles.offer}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={isOpen}
        aria-controls={isOpen ? detailsId : undefined}
        onClick={onToggle}
      >
        <span className={styles.store}>{storeName}</span>
        <span className={styles.price}>{formatPrice(price)}</span>
        {/* Піксельний плюс, а у відкритій картці — мінус. */}
        <svg viewBox="0 0 5 5" shapeRendering="crispEdges" aria-hidden="true">
          <path
            d={isOpen ? "M0 2h5v1h-5z" : "M0 2h5v1h-5zM2 0h1v5h-1z"}
            fill="currentColor"
          />
        </svg>
      </button>
      {isOpen && (
        <div id={detailsId} className={styles.details}>
          {retailPrice && (
            <dl className={styles.facts}>
              <div>
                <dt>Звичайна ціна</dt>
                <dd>{formatPrice(retailPrice)}</dd>
              </div>
              {discount > 0 && (
                <>
                  <div>
                    <dt>Знижка</dt>
                    <dd>{discount}%</dd>
                  </div>
                  <div>
                    <dt>Економія</dt>
                    <dd>{formatPrice(retailPrice - price)}</dd>
                  </div>
                </>
              )}
            </dl>
          )}
          <a
            className={styles.link}
            href={getOfferUrl(offer)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Перейти: ${storeName}, нова вкладка`}
          >
            Перейти
          </a>
        </div>
      )}
    </li>
  );
}
