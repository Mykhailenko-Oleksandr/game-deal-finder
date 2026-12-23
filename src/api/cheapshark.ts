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
  deals: { price: string }[];
}

interface ApiFoundGame {
  gameID: string;
  external: string;
  thumb: string;
}

export interface Game {
  id: string;
  title: string;
  imageUrl: string;
  /** Найнижча ціна серед усіх магазинів. */
  cheapestPrice: number;
  /** Середня поточна ціна по всіх магазинах, зі знижками включно. */
  averagePrice: number;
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

async function request(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(`${API_URL}${path}`, { signal });
  if (!response.ok) {
    throw new Error(`CheapShark відповів статусом ${response.status}`);
  }
  return response;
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
    const prices = (games[deal.gameID]?.deals ?? []).map((offer) =>
      Number(offer.price),
    );
    if (prices.length === 0) return [];
    return {
      id: deal.gameID,
      title: deal.title,
      imageUrl: deal.thumb,
      cheapestPrice: Math.min(...prices),
      averagePrice:
        prices.reduce((sum, price) => sum + price, 0) / prices.length,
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
