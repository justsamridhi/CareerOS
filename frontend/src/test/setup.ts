import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// jsdom does not implement HTMLCanvasElement.getContext; returning null allows
// canvas-based decorative components to exit gracefully without stderr noise.
Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
  value: vi.fn(() => null),
  writable: true,
});
