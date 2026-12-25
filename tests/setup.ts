import "@testing-library/jest-dom/vitest";

/**
 * jsdom has no compositor, so the bench is told the reader prefers less motion:
 * a reaction then shows its settled engine result straight away, which is what
 * the rest of the suite pins. The played-out reaction itself (real time, frames,
 * reduced-motion opt-out) is exercised with its own clock in
 * tests/unit/reaction-progress-hook.test.tsx, which turns motion back on.
 */
if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: /prefers-reduced-motion/.test(query),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}
