/**
 * The played-out reaction on a real bench: the store settles the chemistry at
 * once and hands over the two engine answers; the hook keeps the clock for the
 * couple of seconds the change is shown for. Time is faked here, so these tests
 * are as exact as the engine's own numbers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useReactionProgress } from "@/components/lab/use-reaction-progress";
import { MAX_DURATION_MS } from "@/engines/bench/progress";
import { useWorkspace } from "@/state/workspace-store";

const store = () => useWorkspace.getState();
const solution = (compoundId: string, concentrationM: number, volumeMl: number) =>
  ({ compoundId, mode: "solution", concentrationM, volumeMl }) as const;

/** Motion is on unless the test says otherwise (the suite default is reduced). */
function setMotion(reduce: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: reduce ? /prefers-reduced-motion/.test(query) : false,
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

const play = () => renderHook(() => useReactionProgress(store().progress));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T09:00:00Z"));
  useWorkspace.setState({
    items: [],
    past: [],
    future: [],
    selectedId: null,
    titration: {},
    log: [],
    progress: {},
  });
  setMotion(false);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a reaction is played out on the bench", () => {
  it("runs for a couple of seconds and then hands back to the engine's result", () => {
    const beaker = store().addEquipment("beaker");
    const view = play();
    expect(view.result.current.frames).toEqual({});
    expect(view.result.current.active).toBe(false);

    act(() => {
      store().operate({ kind: "add", itemId: beaker, substance: solution("hcl", 0.1, 50) });
    });
    act(() => view.rerender());
    expect(view.result.current.active).toBe(false); // nothing has reacted yet

    // The second reagent brings the mixture together: the engine settles at once…
    act(() => {
      store().operate({ kind: "add", itemId: beaker, substance: solution("naoh", 0.1, 50) });
    });
    // …and the bench starts showing the change.
    act(() => view.rerender());

    const started = view.result.current;
    expect(started.active).toBe(true);
    expect(Object.keys(started.frames)).toEqual([beaker]);
    expect(started.frames[beaker].contents.map((c) => c.compoundId).sort()).toEqual(["hcl", "naoh"]);
    expect(started.frames[beaker].temperatureC).toBeCloseTo(25, 6);

    // Half a window later the temperature is on its way up, not yet settled.
    act(() => {
      vi.advanceTimersByTime(800);
    });
    const middle = view.result.current.frames[beaker];
    expect(middle.temperatureC).toBeGreaterThan(25);
    expect(middle.temperatureC).toBeLessThan(25.68);

    // Past the window the frame is gone and the container shows the engine result.
    act(() => {
      vi.advanceTimersByTime(MAX_DURATION_MS);
    });
    expect(view.result.current.active).toBe(false);
    expect(view.result.current.frames).toEqual({});

    const container = store().items.find((i) => i.instanceId === beaker)!;
    expect(container.contents.map((c) => c.compoundId).sort()).toEqual(["h2o", "nacl"]);
    expect(container.temperatureC).toBeCloseTo(25.68, 2);
    view.unmount();
  });

  it("shows the change for a while even before the first tick", () => {
    const beaker = store().addEquipment("beaker");
    const view = play();
    act(() => {
      store().operate({ kind: "add", itemId: beaker, substance: solution("hcl", 0.1, 50) });
      store().operate({ kind: "add", itemId: beaker, substance: solution("naoh", 0.1, 50) });
    });
    act(() => view.rerender());
    expect(view.result.current.active).toBe(true);
    expect(view.result.current.frames[beaker].progress).toBe(0);
    view.unmount();
  });

  it("respects prefers-reduced-motion: the result is shown at once", () => {
    setMotion(true);
    const beaker = store().addEquipment("beaker");
    const view = play();
    act(() => {
      store().operate({ kind: "add", itemId: beaker, substance: solution("hcl", 0.1, 50) });
      store().operate({ kind: "add", itemId: beaker, substance: solution("naoh", 0.1, 50) });
    });
    act(() => view.rerender());
    expect(store().progress[beaker]).toBeDefined(); // the store still records it
    expect(view.result.current.active).toBe(false); // it is just not played
    expect(view.result.current.frames).toEqual({});
    view.unmount();
  });

  it("does not replay a bench that comes from the history or a save", () => {
    const beaker = store().addEquipment("beaker");
    act(() => {
      store().operate({ kind: "add", itemId: beaker, substance: solution("hcl", 0.1, 50) });
      store().operate({ kind: "add", itemId: beaker, substance: solution("naoh", 0.1, 50) });
    });
    expect(store().progress[beaker]).toBeDefined();
    const view = play();
    act(() => view.rerender());
    expect(view.result.current.active).toBe(true);

    act(() => store().undo()); // back to the reagents: nothing to play
    act(() => view.rerender());
    expect(store().progress).toEqual({});
    expect(view.result.current.active).toBe(false);
    expect(view.result.current.frames).toEqual({});
    view.unmount();
  });
});
