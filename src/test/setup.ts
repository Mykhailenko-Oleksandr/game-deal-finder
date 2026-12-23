import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// У jsdom немає matchMedia. За замовчуванням система світла.
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), { matches: false, media }) as MediaQueryList;

// Без глобальних функцій Vitest бібліотека не очищає DOM сама.
afterEach(cleanup);
