import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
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
