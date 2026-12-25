/**
 * Periodic table APG grid keyboard model (roving tabindex):
 *   - exactly ONE gridcell is in the tab order (not 118 buttons),
 *   - arrow keys move focus across rows/columns, skipping grid holes,
 *   - Home/End stay inside the row; Ctrl+Home/Ctrl+End jump to the ends,
 *   - clicking a cell moves the roving stop and opens its details.
 * This closes REMAINING_LIMITATIONS #7 (previously Tab-through only).
 */
import "fake-indexeddb/auto";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nProvider } from "@/i18n/I18nProvider";
import PeriodicTablePage from "@/app/periodic-table/page";

const wrap = (node: ReactNode) => <I18nProvider>{node}</I18nProvider>;

function activeZ(): string | null {
  return (document.activeElement as HTMLElement | null)?.getAttribute("data-el-z") ?? null;
}

afterEach(cleanup);

describe("periodic table keyboard navigation", () => {
  it("keeps exactly one gridcell in the tab order", () => {
    render(wrap(<PeriodicTablePage />));
    const cells = document.querySelectorAll('[role="gridcell"]');
    expect(cells.length).toBe(118);
    const tabbable = [...cells].filter((c) => c.getAttribute("tabindex") === "0");
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0].getAttribute("data-el-z")).toBe("1"); // hydrogen
  });

  it("moves focus with arrow keys, skipping grid holes", () => {
    render(wrap(<PeriodicTablePage />));
    const grid = screen.getByRole("grid");
    const start = document.querySelector('[role="gridcell"][tabindex="0"]') as HTMLElement;
    start.focus();
    expect(activeZ()).toBe("1");

    fireEvent.keyDown(grid, { key: "ArrowRight" }); // H → He (row 1, far column)
    expect(activeZ()).toBe("2");
    fireEvent.keyDown(grid, { key: "ArrowDown" }); // He → Ne (same column)
    expect(activeZ()).toBe("10");
    fireEvent.keyDown(grid, { key: "ArrowLeft" }); // Ne → F
    expect(activeZ()).toBe("9");
    fireEvent.keyDown(grid, { key: "Home" }); // row start → Li
    expect(activeZ()).toBe("3");
  });

  it("Ctrl+End jumps to the last cell and edges never wrap", () => {
    render(wrap(<PeriodicTablePage />));
    const grid = screen.getByRole("grid");
    const cells = [...document.querySelectorAll('[role="gridcell"]')] as HTMLElement[];
    const lastZ = cells[cells.length - 1].getAttribute("data-el-z");

    fireEvent.keyDown(grid, { key: "End", ctrlKey: true });
    expect(activeZ()).toBe(lastZ);

    // At the last cell an ArrowRight keeps focus (no wrap-around).
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    expect(activeZ()).toBe(lastZ);

    fireEvent.keyDown(grid, { key: "Home", ctrlKey: true });
    expect(activeZ()).toBe("1");
    // At the first cell an ArrowLeft keeps focus too.
    fireEvent.keyDown(grid, { key: "ArrowLeft" });
    expect(activeZ()).toBe("1");
  });

  it("clicking a cell moves the roving stop and opens its details", () => {
    render(wrap(<PeriodicTablePage />));
    const fe = document.querySelector('[data-el-z="26"]') as HTMLElement;
    fireEvent.click(fe);
    expect(fe.getAttribute("tabindex")).toBe("0");
    expect(fe.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("Iron");
  });
});
