import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Без глобальних функцій Vitest бібліотека не очищає DOM сама.
afterEach(cleanup);
