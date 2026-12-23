const API_URL = "https://www.cheapshark.com/api/1.0";
const PAGE_SIZE = 60;
/** Розмір партії. Запит /games приймає щонайбільше 25 ігор за раз. */
const BATCH_SIZE = 24;
/** Картки результатів більші, тому партія менша: 3 ряди по 3. */
const SEARCH_BATCH_SIZE = 9;
/** Більше ігор за один пошук API не віддає. */
const MAX_SEARCH_RESULTS = 60;
/** Обмежує кількість запитів на партію, якщо на сторінках самі повтори. */
const MAX_PAGES_PER_BATCH = 3;

/** Поля відповідей API, які ми використовуємо. Числа приходять рядками. */
interface ApiDeal {
  gameID: string;
  title: string;
  thumb: string;
}

interface ApiGame {
  cheapestPriceEver?: { price: string } | null;
  deals: ApiOffer[];
}

interface ApiOffer {
  storeID: string;
  dealID: string;
  price: string;
  retailPrice: string;
}

/** Невідомі значення приходять як null, "0", 0 або "N/A". */
interface ApiGameInfo {
  steamRatingPercent: string | null;
  steamRatingCount: string | null;
  metacriticScore: string | null;
  releaseDate: number | null;
  publisher: string | null;
}

interface ApiStore {
  storeID: string;
  storeName: string;
}

interface ApiFoundGame {
  gameID: string;
  external: string;
  thumb: string;
}

/** Пропозиція одного магазину. */
export interface Offer {
  /** Уже закодований для URL: повторне кодування ламає посилання. */
  dealId: string;
  storeId: string;
  price: number;
  /** null, якщо ціна без знижки невідома. */
  retailPrice: number | null;
}

/** Дані про гру. null — значення невідоме. */
export interface GameDetails {
  steamRating: { percent: number; count: number } | null;
  metacriticScore: number | null;
  releaseDate: Date | null;
  publisher: string | null;
}

export interface Game {
  id: string;
  title: string;
  imageUrl: string;
  /** Найнижча ціна серед усіх магазинів. */
  cheapestPrice: number;
  /** Середня поточна ціна по всіх магазинах, зі знижками включно. */
  averagePrice: number;
  /** Найнижча ціна за весь час, не вища за поточну. */
  lowestPriceEver: number;
  /** Від найдешевшої. Завжди є хоча б одна. */
  offers: Offer[];
}

/** Місце, з якого треба брати наступну партію. */
export interface Cursor {
  /** null, якщо всі сторінки API вже прочитані. */
  nextPage: number | null;
  /** Ігри, які вже отримані, але не ввійшли в попередню партію. */
  queue: ApiDeal[];
  seenIds: ReadonlySet<string>;
  batchSize: number;
}

export interface Batch {
  games: Game[];
  /** null, якщо довантажувати більше нічого. */
  nextCursor: Cursor | null;
}

const FIRST_CURSOR: Cursor = {
  nextPage: 0,
  queue: [],
  seenIds: new Set(),
  batchSize: BATCH_SIZE,
};

class ApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`CheapShark відповів статусом ${status}`);
    this.status = status;
  }
}

async function request(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(`${API_URL}${path}`, { signal });
  if (!response.ok) throw new ApiError(response.status);
  return response;
}

/** Додатне число або null, якщо значення невідоме. */
function toPositive(value: string | number | null | undefined): number | null {
  const number = Number(value);
  return number > 0 ? number : null;
}

async function fetchGames(
  deals: ApiDeal[],
  signal?: AbortSignal,
): Promise<Game[]> {
  if (deals.length === 0) return [];

  // У /deals є не всі магазини, тому ціни беремо з /games.
  const ids = deals.map((deal) => deal.gameID).join(",");
  const response = await request(`/games?ids=${ids}`, signal);
  const games = (await response.json()) as Record<string, ApiGame | undefined>;

  return deals.flatMap((deal) => {
    const game = games[deal.gameID];
    const offers = (game?.deals ?? [])
      .map((offer) => ({
        dealId: offer.dealID,
        storeId: offer.storeID,
        price: Number(offer.price),
        retailPrice: toPositive(offer.retailPrice),
      }))
      .sort((a, b) => a.price - b.price);
    if (offers.length === 0) return [];
    const cheapestPrice = offers[0].price;
    const everPrice = game?.cheapestPriceEver?.price;
    return {
      id: deal.gameID,
      title: deal.title,
      imageUrl: deal.thumb,
      cheapestPrice,
      averagePrice:
        offers.reduce((sum, offer) => sum + offer.price, 0) / offers.length,
      // API оновлює найнижчу ціну із запізненням, тому порівнюємо з поточною.
      lowestPriceEver: everPrice
        ? Math.min(cheapestPrice, Number(everPrice))
        : cheapestPrice,
      offers,
    };
  });
}

/**
 * Завантажує наступну партію ігор без повторів. Одна гра приходить з кількох
 * магазинів, тому на партію може знадобитися кілька сторінок API.
 * Курсор не змінюється, тож після помилки запит можна повторити.
 */
export async function fetchNextBatch(
  cursor: Cursor = FIRST_CURSOR,
  signal?: AbortSignal,
): Promise<Batch> {
  const { batchSize } = cursor;
  const queue = [...cursor.queue];
  const seenIds = new Set(cursor.seenIds);
  let nextPage = cursor.nextPage;

  for (
    let pages = 0;
    pages < MAX_PAGES_PER_BATCH &&
    nextPage !== null &&
    queue.length < batchSize;
    pages += 1
  ) {
    const response = await request(
      `/deals?onSale=1&pageSize=${PAGE_SIZE}&pageNumber=${nextPage}`,
      signal,
    );
    for (const deal of (await response.json()) as ApiDeal[]) {
      if (seenIds.has(deal.gameID)) continue;
      seenIds.add(deal.gameID);
      queue.push(deal);
    }
    // Сторінки рахуються з нуля, а в заголовку — номер останньої з них.
    const lastPage = Number(response.headers.get("X-Total-Page-Count"));
    nextPage = nextPage < lastPage ? nextPage + 1 : null;
  }

  const games = await fetchGames(queue.slice(0, batchSize), signal);
  const rest = queue.slice(batchSize);
  const isFinished = rest.length === 0 && nextPage === null;
  return {
    games,
    nextCursor: isFinished
      ? null
      : { nextPage, queue: rest, seenIds, batchSize },
  };
}

/** Шукає за назвою серед усіх ігор, зокрема тих, що без знижки. */
async function searchGames(
  title: string,
  limit: number,
  signal?: AbortSignal,
): Promise<ApiDeal[]> {
  const params = new URLSearchParams({ title, limit: String(limit) });
  const response = await request(`/games?${params}`, signal);
  return ((await response.json()) as ApiFoundGame[]).map((game) => ({
    gameID: game.gameID,
    title: game.external,
    thumb: game.thumb,
  }));
}

/** Назви для підказок, без повторів. */
export async function fetchSuggestions(
  title: string,
  limit: number,
  signal?: AbortSignal,
): Promise<string[]> {
  const found = await searchGames(title, limit, signal);
  return [...new Set(found.map((game) => game.title))];
}

/**
 * Рейтинги, дата виходу й видавець. Їх віддає лише запит однієї пропозиції.
 * Каталог міг застаріти: якщо пропозиції вже немає, беремо наступну.
 */
export async function fetchGameDetails(
  [offer, ...rest]: Offer[],
  signal?: AbortSignal,
): Promise<GameDetails> {
  let response: Response;
  try {
    response = await request(`/deals?id=${offer.dealId}`, signal);
  } catch (error) {
    const isGone = error instanceof ApiError && error.status === 404;
    if (isGone && rest.length > 0) return fetchGameDetails(rest, signal);
    throw error;
  }
  const { gameInfo } = (await response.json()) as { gameInfo: ApiGameInfo };
  const percent = toPositive(gameInfo.steamRatingPercent);
  const count = toPositive(gameInfo.steamRatingCount);
  const releaseSeconds = toPositive(gameInfo.releaseDate);
  const publisher = gameInfo.publisher?.trim();
  return {
    // 0 % — справжній рейтинг, якщо відгуки є.
    steamRating: count ? { percent: percent ?? 0, count } : null,
    metacriticScore: toPositive(gameInfo.metacriticScore),
    releaseDate: releaseSeconds ? new Date(releaseSeconds * 1000) : null,
    publisher: publisher && publisher !== "N/A" ? publisher : null,
  };
}

/** Назви магазинів за їхнім номером. */
export async function fetchStoreNames(
  signal?: AbortSignal,
): Promise<ReadonlyMap<string, string>> {
  const response = await request("/stores", signal);
  const stores = (await response.json()) as ApiStore[];
  return new Map(stores.map((store) => [store.storeID, store.storeName]));
}

/** Адреса, з якої CheapShark переводить на сторінку гри в магазині. */
export function getOfferUrl(offer: Offer): string {
  return `https://www.cheapshark.com/redirect?dealID=${offer.dealId}`;
}

/** Перша партія результатів пошуку. Наступні дає fetchNextBatch. */
export async function fetchSearchBatch(
  title: string,
  signal?: AbortSignal,
): Promise<Batch> {
  const queue = await searchGames(title, MAX_SEARCH_RESULTS, signal);
  return fetchNextBatch(
    {
      nextPage: null,
      queue,
      seenIds: new Set(),
      batchSize: SEARCH_BATCH_SIZE,
    },
    signal,
  );
}
