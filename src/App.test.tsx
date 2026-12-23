import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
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
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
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
