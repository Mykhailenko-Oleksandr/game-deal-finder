import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import indexHtml from "../index.html?raw";
import { App } from "./App.tsx";

const waltz = {
  gameID: "340618",
  title: "Waltz and Jam",
  thumb: "https://example.com/waltz.jpg",
};

// Як рядок «9.50» більше за «24.10»: ціни треба порівнювати як числа.
const waltzOffers = {
  deals: [{ price: "24.10" }, { price: "9.50" }],
};

function ok(body: unknown) {
  return () => Response.json(body);
}

function fail() {
  return new Response(null, { status: 500 });
}

interface MockApi {
  deals: () => Response;
  games?: () => Response;
}

function mockApi({
  deals,
  games = ok({ [waltz.gameID]: waltzOffers }),
}: MockApi) {
  vi.stubGlobal("fetch", (url: string) =>
    Promise.resolve(url.includes("/games") ? games() : deals()),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

test("показує назву сервісу і стан завантаження", () => {
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  render(<App />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Checkpoint" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("status", { name: "Завантажуємо знижки" }),
  ).toBeInTheDocument();
});

test("показує назву гри, середню і найдешевшу ціну", async () => {
  mockApi({ deals: ok([waltz]) });
  render(<App />);

  expect(
    await screen.findByRole("heading", { name: "Waltz and Jam" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Найдешевша ціна").parentElement).toHaveTextContent(
    "$9.50",
  );
  expect(screen.getByText("Середня ціна").parentElement).toHaveTextContent(
    "$16.80",
  );
});

test("показує одну картку на гру", async () => {
  mockApi({ deals: ok([waltz, waltz]) });
  render(<App />);

  expect(await screen.findAllByRole("listitem")).toHaveLength(1);
});

test("показує не більше 24 ігор", async () => {
  const ids = Array.from({ length: 30 }, (_, index) => String(index));
  mockApi({
    deals: ok(ids.map((gameID) => ({ ...waltz, gameID }))),
    games: ok(Object.fromEntries(ids.map((id) => [id, waltzOffers]))),
  });
  render(<App />);

  expect(await screen.findAllByRole("listitem")).toHaveLength(24);
});

test("показує помилку, якщо ціни недоступні", async () => {
  mockApi({ deals: ok([waltz]), games: fail });
  render(<App />);

  expect(await screen.findByRole("alert")).toBeInTheDocument();
});

test("повідомляє, що знижок немає", async () => {
  mockApi({ deals: ok([]) });
  render(<App />);

  expect(await screen.findByText("Знижок поки немає.")).toBeInTheDocument();
});

test("після помилки завантажує каталог повторно", async () => {
  const user = userEvent.setup();
  mockApi({ deals: fail });
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Не вдалося завантажити знижки.",
  );

  mockApi({ deals: ok([waltz]) });
  await user.click(screen.getByRole("button", { name: "Спробувати ще раз" }));

  expect(
    await screen.findByRole("heading", { name: "Waltz and Jam" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

function dealsPage(from: number, count: number, lastPage: number) {
  const deals = Array.from({ length: count }, (_, index) => ({
    ...waltz,
    gameID: String(from + index),
    title: `Гра ${from + index}`,
  }));
  return Response.json(deals, {
    headers: { "X-Total-Page-Count": String(lastPage) },
  });
}

/** Віддає сторінки /deals за номером і ціни для всіх запитаних ігор. */
function mockPages(pages: (() => Response)[]) {
  const requestedPages: number[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    const params = new URL(input).searchParams;
    const ids = params.get("ids");
    if (ids) {
      return Response.json(
        Object.fromEntries(ids.split(",").map((id) => [id, waltzOffers])),
      );
    }
    const page = Number(params.get("pageNumber"));
    requestedPages.push(page);
    return pages[page]();
  });
  return requestedPages;
}

test("кнопка довантажує такі самі партії і зникає, коли ігор більше немає", async () => {
  const user = userEvent.setup();
  // Друга сторінка повторює 10 ігор першої: разом 60 різних ігор.
  mockPages([() => dealsPage(0, 35, 1), () => dealsPage(25, 35, 1)]);
  render(<App />);
  expect(await screen.findAllByRole("listitem")).toHaveLength(24);

  await user.click(screen.getByRole("button", { name: "Показати ще" }));
  await screen.findByRole("heading", { name: "Гра 47" });
  expect(screen.getAllByRole("listitem")).toHaveLength(48);

  await user.click(screen.getByRole("button", { name: "Показати ще" }));
  await screen.findByRole("heading", { name: "Гра 59" });
  expect(screen.getAllByRole("listitem")).toHaveLength(60);
  expect(
    screen.queryByRole("button", { name: "Показати ще" }),
  ).not.toBeInTheDocument();
});

test("добирає партію з наступної сторінки, якщо на першій мало ігор", async () => {
  const requestedPages = mockPages([
    () => dealsPage(0, 13, 1),
    () => dealsPage(13, 30, 1),
  ]);
  render(<App />);

  expect(await screen.findAllByRole("listitem")).toHaveLength(24);
  expect(requestedPages).toEqual([0, 1]);
});

test("після помилки довантаження зберігає картки і дає повторити", async () => {
  const user = userEvent.setup();
  let secondPage = fail;
  mockPages([() => dealsPage(0, 24, 1), () => secondPage()]);
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "Показати ще" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Не вдалося довантажити ігри.",
  );
  expect(screen.getAllByRole("listitem")).toHaveLength(24);

  secondPage = () => dealsPage(24, 5, 1);
  await user.click(screen.getByRole("button", { name: "Показати ще" }));

  await screen.findByRole("heading", { name: "Гра 28" });
  expect(screen.getAllByRole("listitem")).toHaveLength(29);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("лишає кнопку, якщо перша партія без цін, але ігри ще є", async () => {
  const user = userEvent.setup();
  mockPages([() => dealsPage(0, 30, 0)]);
  const pagesFetch = fetch;
  let hasPrices = false;
  vi.stubGlobal("fetch", (url: string) =>
    url.includes("/games") && !hasPrices
      ? Promise.resolve(Response.json({}))
      : pagesFetch(url),
  );
  render(<App />);

  const button = await screen.findByRole("button", { name: "Показати ще" });
  expect(screen.queryByText("Знижок поки немає.")).not.toBeInTheDocument();

  hasPrices = true;
  await user.click(button);
  expect(await screen.findAllByRole("listitem")).toHaveLength(6);
});

/** Каталог з однієї гри й пошук, що віддає задані назви. */
function mockSearch(search: (title: string) => string[] | Response) {
  const searches: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    const params = new URL(input).searchParams;
    const title = params.get("title");
    if (title !== null) {
      searches.push(params);
      const found = search(title);
      if (found instanceof Response) return found;
      return Response.json(
        found.map((external, index) => ({
          gameID: String(index),
          external,
          thumb: waltz.thumb,
        })),
      );
    }
    const ids = params.get("ids");
    return Response.json(
      ids
        ? Object.fromEntries(ids.split(",").map((id) => [id, waltzOffers]))
        : [waltz],
    );
  });
  return searches;
}

function searchField() {
  return screen.getByRole("combobox", { name: "Назва гри" });
}

test("підказка лише заповнює поле, а кнопка показує всі збіги", async () => {
  const user = userEvent.setup();
  const searches = mockSearch(() => ["Portal 2", "Portal 2 - The Final Hours"]);
  render(<App />);
  await screen.findByRole("heading", { name: "Waltz and Jam" });

  await user.type(searchField(), "port");
  await user.click(await screen.findByRole("option", { name: "Portal 2" }));

  expect(searchField()).toHaveValue("Portal 2");
  expect(screen.queryByRole("option")).not.toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Waltz and Jam" }),
  ).toBeInTheDocument();
  // Один запит на все введене слово, а не на кожну літеру.
  expect(searches.map((params) => params.get("title"))).toEqual(["port"]);

  await user.click(screen.getByRole("button", { name: "Пошук" }));

  expect(await screen.findAllByRole("listitem")).toHaveLength(2);
  expect(
    screen.queryByRole("heading", { name: "Waltz and Jam" }),
  ).not.toBeInTheDocument();
  expect(searches.at(-1)?.get("title")).toBe("Portal 2");
});

test("підказку можна вибрати з клавіатури", async () => {
  const user = userEvent.setup();
  mockSearch(() => ["Hades", "Hades II"]);
  render(<App />);

  await user.type(searchField(), "had");
  await screen.findAllByRole("option");
  await user.keyboard("{ArrowDown}{ArrowDown}");
  expect(screen.getByRole("option", { name: "Hades II" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await user.keyboard("{Enter}");
  expect(searchField()).toHaveValue("Hades II");
  expect(
    await screen.findByRole("heading", { name: "Waltz and Jam" }),
  ).toBeInTheDocument();

  await user.keyboard("{Enter}");
  expect(
    await screen.findByRole("heading", { name: "Hades II" }),
  ).toBeInTheDocument();
});

test("повідомляє, що нічого не знайдено, а хрестик повертає каталог", async () => {
  const user = userEvent.setup();
  const clearName = "Очистити й показати весь каталог";
  mockSearch(() => []);
  render(<App />);
  await screen.findByRole("heading", { name: "Waltz and Jam" });
  expect(
    screen.queryByRole("button", { name: clearName }),
  ).not.toBeInTheDocument();

  await user.type(searchField(), "zzz{Enter}");
  expect(
    await screen.findByText("За запитом «zzz» нічого не знайдено."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: clearName }));
  expect(
    screen.getByRole("heading", { name: "Waltz and Jam" }),
  ).toBeInTheDocument();
  expect(searchField()).toHaveValue("");
  expect(searchField()).toHaveFocus();
});

test("показує результати пошуку партіями по 9", async () => {
  const user = userEvent.setup();
  mockSearch(() => Array.from({ length: 11 }, (_, index) => `Гра ${index}`));
  render(<App />);

  await user.type(searchField(), "гра{Enter}");
  await screen.findByRole("heading", { name: "Гра 8" });
  expect(screen.getAllByRole("listitem")).toHaveLength(9);

  await user.click(screen.getByRole("button", { name: "Показати ще" }));
  await screen.findByRole("heading", { name: "Гра 10" });
  expect(screen.getAllByRole("listitem")).toHaveLength(11);
  expect(
    screen.queryByRole("button", { name: "Показати ще" }),
  ).not.toBeInTheDocument();
});

test("після помилки кнопка «Пошук» повторює той самий запит", async () => {
  const user = userEvent.setup();
  let isBroken = true;
  mockSearch(() => (isBroken ? fail() : ["Hades"]));
  render(<App />);

  await user.type(searchField(), "hades{Enter}");
  await screen.findByRole("alert");

  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Пошук" }));
  expect(
    await screen.findByRole("heading", { name: "Hades" }),
  ).toBeInTheDocument();
});

test("нові підказки не скидають вибрану стрілками назву", async () => {
  const user = userEvent.setup();
  mockSearch((title) =>
    title === "port" ? ["Portal", "Portal 2"] : ["Portal 2", "Portal"],
  );
  render(<App />);

  await user.type(searchField(), "port");
  await screen.findAllByRole("option");
  await user.keyboard("a{ArrowDown}");
  await waitFor(() =>
    expect(screen.getAllByRole("option")[0]).toHaveTextContent("Portal 2"),
  );
  await user.keyboard("{Enter}");

  expect(searchField()).toHaveValue("Portal");
});

const TO_DARK = "Увімкнути темну тему";
const TO_LIGHT = "Увімкнути світлу тему";

function themeButton(name: string) {
  return screen.getByRole("button", { name });
}

/** Відкриває сторінку як браузер: спершу скрипт з index.html, потім React. */
function openPage() {
  cleanup();
  delete document.documentElement.dataset.theme;
  const script = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)![1];
  new Function(script)();
  mockApi({ deals: ok([]) });
  render(<App />);
}

test("перемикає тему в обидва боки і зберігає її після перезавантаження", async () => {
  const user = userEvent.setup();
  const root = document.documentElement;
  openPage();
  expect(root).not.toHaveAttribute("data-theme");

  await user.click(themeButton(TO_DARK));
  expect(root).toHaveAttribute("data-theme", "dark");
  openPage();
  expect(root).toHaveAttribute("data-theme", "dark");

  await user.click(themeButton(TO_LIGHT));
  expect(root).toHaveAttribute("data-theme", "light");
  openPage();
  expect(root).toHaveAttribute("data-theme", "light");
  expect(themeButton(TO_DARK)).toBeInTheDocument();
});

test("без вибору бере тему із системи, а вибір її перекриває", async () => {
  const user = userEvent.setup();
  const matchMedia = window.matchMedia;
  vi.stubGlobal("matchMedia", (media: string) =>
    Object.assign(matchMedia(media), { matches: true }),
  );
  openPage();

  await user.click(themeButton(TO_LIGHT));
  openPage();
  expect(themeButton(TO_DARK)).toBeInTheDocument();
});

test("не чіпає тему іншого проєкту на тій самій адресі", async () => {
  const user = userEvent.setup();
  localStorage.setItem("theme", "dark");
  openPage();
  expect(document.documentElement).not.toHaveAttribute("data-theme");

  await user.click(themeButton(TO_DARK));
  await user.click(themeButton(TO_LIGHT));
  expect(localStorage.getItem("theme")).toBe("dark");
});

test("підхоплює тему, яку змінили або стерли в іншій вкладці", () => {
  const root = document.documentElement;
  const changeInOtherTab = (key: string | null, newValue: string | null) =>
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
    });
  openPage();

  changeInOtherTab("checkpoint-theme", "dark");
  expect(root).toHaveAttribute("data-theme", "dark");
  expect(themeButton(TO_LIGHT)).toBeInTheDocument();

  changeInOtherTab("theme", "light");
  expect(root).toHaveAttribute("data-theme", "dark");

  // Так браузер повідомляє про повне очищення сховища.
  changeInOtherTab(null, null);
  expect(root).not.toHaveAttribute("data-theme");
  expect(themeButton(TO_DARK)).toBeInTheDocument();
});

test("перемикає тему, навіть якщо сховище недоступне", async () => {
  const user = userEvent.setup();
  const deny = () => {
    throw new DOMException("denied", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(deny);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(deny);
  openPage();

  await user.click(themeButton(TO_DARK));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  expect(themeButton(TO_LIGHT)).toBeInTheDocument();
});

test("після помилки пошуку дає повторити", async () => {
  const user = userEvent.setup();
  let isBroken = true;
  mockSearch(() => (isBroken ? fail() : ["Hades"]));
  render(<App />);

  await user.type(searchField(), "hades{Enter}");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Не вдалося виконати пошук.",
  );

  isBroken = false;
  await user.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
  expect(
    await screen.findByRole("heading", { name: "Hades" }),
  ).toBeInTheDocument();
});

const emptyInfo = {
  steamRatingPercent: "0",
  steamRatingCount: "0",
  metacriticScore: "0",
  releaseDate: 0,
  publisher: "N/A",
};
const fullInfo = {
  steamRatingPercent: "92",
  steamRatingCount: "546",
  metacriticScore: "85",
  releaseDate: 1303084800,
  publisher: "Valve",
};

/** Каталог і пошук з однієї гри, яку продають два магазини. */
function mockGame({
  info = ok({ gameInfo: fullInfo }),
  stores = ok([
    { storeID: "1", storeName: "Steam" },
    { storeID: "2", storeName: "GamersGate" },
  ]),
}: {
  info?: (dealId: string) => Response;
  stores?: () => Response | Promise<Response>;
} = {}) {
  const replies = { info, stores };
  const requests: string[] = [];
  const game = {
    cheapestPriceEver: { price: "11.00" },
    deals: [
      { storeID: "2", dealID: "b%3D", price: "24.10", retailPrice: "24.10" },
      { storeID: "1", dealID: "a%2B", price: "9.50", retailPrice: "19.00" },
    ],
  };
  vi.stubGlobal("fetch", async (input: string) => {
    requests.push(input);
    const { pathname, searchParams } = new URL(input);
    if (pathname.endsWith("/stores")) return replies.stores();
    const dealId = searchParams.get("id");
    if (dealId) return replies.info(dealId);
    if (searchParams.has("ids")) {
      return Response.json({ [waltz.gameID]: game });
    }
    if (searchParams.has("title")) {
      return Response.json([{ ...waltz, external: waltz.title }]);
    }
    return Response.json([waltz]);
  });
  return { replies, requests };
}

async function openGame(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: waltz.title }));
  return screen.getByRole("dialog", { name: waltz.title });
}

test("картка відкриває вікно з даними про гру і згорнутими магазинами", async () => {
  const user = userEvent.setup();
  const { requests } = mockGame();
  render(<App />);
  const dialog = await openGame(user);

  expect(await within(dialog).findByText("92% (відгуків: 546)")).toBeVisible();
  expect(within(dialog).getByText("85/100")).toBeVisible();
  expect(within(dialog).getByText(/18 квітня 2011/)).toBeVisible();
  expect(within(dialog).getByText("Valve")).toBeVisible();
  // API віддав 11.00, але поточна ціна вже нижча.
  expect(
    within(dialog).getByText("Найнижча ціна за весь час").parentElement,
  ).toHaveTextContent("$9.50");

  await within(dialog).findByRole("button", { name: /Steam/ });
  const offers = within(dialog).getAllByRole("listitem");
  expect(offers.map((offer) => offer.textContent)).toEqual([
    "Steam$9.50",
    "GamersGate$24.10",
  ]);
  // dealID уже закодований: вдруге кодувати не можна.
  expect(requests.some((url) => url.endsWith("/deals?id=a%2B"))).toBe(true);
});

test("магазин розгортається з посиланням, а попередній згортається", async () => {
  const user = userEvent.setup();
  mockGame();
  render(<App />);
  const dialog = await openGame(user);
  const steam = await within(dialog).findByRole("button", { name: /Steam/ });
  const gamersGate = within(dialog).getByRole("button", { name: /GamersGate/ });

  await user.click(steam);
  expect(within(dialog).getByText("$19.00")).toBeVisible();
  expect(within(dialog).getByText("50%")).toBeVisible();
  const link = within(dialog).getByRole("link", { name: /Перейти: Steam/ });
  expect(link).toHaveAttribute(
    "href",
    "https://www.cheapshark.com/redirect?dealID=a%2B",
  );
  expect(link).toHaveAttribute("target", "_blank");

  // У другому магазині знижки немає.
  await user.click(gamersGate);
  expect(steam).toHaveAttribute("aria-expanded", "false");
  expect(within(dialog).getAllByRole("link")).toHaveLength(1);
  expect(within(dialog).queryByText("Знижка")).not.toBeInTheDocument();

  await user.click(gamersGate);
  expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
});

test("вікно з результатів пошуку закривають хрестик, Escape і клік по тлу", async () => {
  const user = userEvent.setup();
  const { requests } = mockGame();
  render(<App />);
  await user.type(searchField(), "waltz{Enter}");

  const first = await openGame(user);
  await within(first).findAllByRole("listitem");
  await user.click(within(first).getByRole("button", { name: "Закрити" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await openGame(user);
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  const dialog = await openGame(user);
  await user.click(within(dialog).getByText("Де купити"));
  expect(dialog).toBeInTheDocument();
  // Виділення тексту: натиснули у вікні, відпустили зовні.
  fireEvent.mouseDown(within(dialog).getByText("Де купити"));
  fireEvent.click(dialog);
  expect(dialog).toBeInTheDocument();
  await user.click(dialog);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  // Назви магазинів потрібні лише раз.
  expect(requests.filter((url) => url.endsWith("/stores"))).toHaveLength(1);
});

test.each([
  emptyInfo,
  {
    steamRatingPercent: null,
    steamRatingCount: null,
    metacriticScore: null,
    releaseDate: null,
    publisher: null,
  },
])("ховає невідомі дані про гру", async (gameInfo) => {
  const user = userEvent.setup();
  mockGame({ info: ok({ gameInfo }) });
  render(<App />);
  const dialog = await openGame(user);
  await within(dialog).findAllByRole("listitem");
  await waitFor(() =>
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument(),
  );

  expect(
    within(dialog)
      .getAllByRole("term")
      .map((term) => term.textContent),
  ).toEqual(["Найнижча ціна за весь час"]);
  expect(dialog).not.toHaveTextContent(/undefined|null|NaN|N\/A/);
});

test("показує ціни й посилання, поки назви магазинів ще завантажуються", async () => {
  const user = userEvent.setup();
  let sendStores: (response: Response) => void = () => {};
  mockGame({
    stores: () =>
      new Promise((resolve) => {
        sendStores = resolve;
      }),
  });
  render(<App />);
  const dialog = await openGame(user);

  await user.click(within(dialog).getByRole("button", { name: /Магазин 1/ }));
  expect(within(dialog).getByRole("link")).toBeVisible();
  expect(
    within(dialog).getByText("Завантажуємо назви магазинів…"),
  ).toBeVisible();

  // Назва підставляється, а магазин лишається відкритим.
  sendStores(Response.json([{ storeID: "1", storeName: "Steam" }]));
  expect(
    await within(dialog).findByRole("button", { name: /Steam/ }),
  ).toHaveAttribute("aria-expanded", "true");
});

test("бере дані про гру з іншого магазину, якщо пропозиція застаріла", async () => {
  const user = userEvent.setup();
  mockGame({
    info: (dealId) =>
      dealId === "b="
        ? Response.json({ gameInfo: fullInfo })
        : Response.json([], { status: 404 }),
  });
  render(<App />);
  const dialog = await openGame(user);

  expect(await within(dialog).findByText("Valve")).toBeVisible();
  expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
});

test("повідомляє, що не завантажилося, і дає повторити", async () => {
  const user = userEvent.setup();
  const { replies } = mockGame({ info: fail, stores: fail });
  render(<App />);
  const dialog = await openGame(user);

  await waitFor(() =>
    expect(within(dialog).getAllByRole("alert")).toHaveLength(2),
  );
  expect(dialog).toHaveTextContent("Не вдалося завантажити дані про гру.");
  expect(dialog).toHaveTextContent("Не вдалося завантажити назви магазинів.");
  // Без назв магазини все одно можна розгорнути.
  await user.click(within(dialog).getByRole("button", { name: /Магазин 1/ }));
  expect(within(dialog).getByRole("link")).toBeVisible();
  fireEvent.error(dialog.querySelector("img")!);
  expect(within(dialog).getByText("Немає обкладинки")).toBeVisible();

  replies.info = ok({ gameInfo: fullInfo });
  replies.stores = ok([{ storeID: "1", storeName: "Steam" }]);
  for (const button of within(dialog).getAllByRole("button", {
    name: "Спробувати ще раз",
  })) {
    await user.click(button);
  }
  expect(await within(dialog).findByText("Valve")).toBeVisible();
  expect(
    await within(dialog).findByRole("button", { name: /Steam/ }),
  ).toBeVisible();
  expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
});
