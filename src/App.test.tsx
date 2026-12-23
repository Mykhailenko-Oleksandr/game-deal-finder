import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { App } from "./App.tsx";

test("показує назву проєкту", () => {
  render(<App />);

  expect(
    screen.getByRole("heading", { name: "Game Deal Finder" }),
  ).toBeInTheDocument();
});

test("кнопка збільшує лічильник кліків", async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByRole("status")).toHaveTextContent("Кліків: 0");

  const button = screen.getByRole("button", { name: "Натисни мене" });
  await user.click(button);
  await user.click(button);

  expect(screen.getByRole("status")).toHaveTextContent("Кліків: 2");
});
