import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// У jsdom немає matchMedia. За замовчуванням система світла.
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), { matches: false, media }) as MediaQueryList;

// У jsdom немає методів <dialog>. Escape закриває вікно, як у браузері.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
  this.addEventListener("keydown", (event) => {
    if (event.key === "Escape") this.close();
  });
  this.querySelector("button")?.focus();
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

// Без глобальних функцій Vitest бібліотека не очищає DOM сама.
afterEach(cleanup);
