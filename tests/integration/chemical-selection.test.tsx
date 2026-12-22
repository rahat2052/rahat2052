/**
 * Phase 3 UI journeys: chemical selection from the palette, mode
 * suitability in the add form, unit choices (mg/kg, mM, L), recorded
 * property display, and exact container contents with totals.
 *
 * Renders the real LabPage with the real zustand store (only
 * next/navigation mocked, as in lab-journey.test.tsx).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import React from "react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/lab",
}));

import { I18nProvider } from "@/i18n/I18nProvider";
import LabPage from "@/app/lab/page";
import { useWorkspace } from "@/state/workspace-store";
import { useLabStore } from "@/state/lab-store";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { contentMoles } from "@/domain/chemical-management";

const wrap = (node: React.ReactNode) => <I18nProvider>{node}</I18nProvider>;

function resetStores() {
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null, titration: {} });
  useLabStore.setState({
    templateId: null,
    mode: "guided",
    revision: 0,
    equipment: [],
    selectedInstanceId: null,
    temperatureC: 25,
    totalVolumeMl: 100,
    view: "laboratory",
    result: null,
    resultRevision: -1,
    log: [],
    quizAnswers: {},
  });
}

beforeEach(() => {
  resetStores();
  push.mockClear();
  cleanup();
});

const chemSelect = () =>
  screen.getByTestId("add-chem-select") as HTMLSelectElement;
const modeSelect = () => screen.getByTestId("add-mode") as HTMLSelectElement;
const modeValues = () =>
  Array.from(modeSelect().options).map((o) => o.value);

function placeBeaker() {
  render(wrap(<LabPage />));
  fireEvent.click(screen.getByTestId("palette-beaker"));
  return useWorkspace.getState().items[0];
}
const contentsOf = (id: string) =>
  useWorkspace.getState().items.find((i) => i.instanceId === id)!.contents;

describe("Phase 3: chemical selection flow", () => {
  it("palette pick fills the dropdown, and a manual change is not snapped back", () => {
    const beaker = placeBeaker();
    fireEvent.click(screen.getByRole("tab", { name: "Chemicals" }));
    fireEvent.click(screen.getByTestId("chem-hcl"));
    expect(chemSelect().value).toBe("hcl");
    expect(modeSelect().value).toBe("solution"); // gas-phase chemical

    // Manual change must stick (regression: pending pick used to re-lock).
    fireEvent.change(chemSelect(), { target: { value: "naoh" } });
    expect(chemSelect().value).toBe("naoh");
    fireEvent.change(chemSelect(), { target: { value: "nacl" } });
    expect(chemSelect().value).toBe("nacl");
    expect(contentsOf(beaker.instanceId)).toHaveLength(0);
  });

  it("mode options shrink to the modes that suit the chosen chemical", () => {
    placeBeaker();
    fireEvent.change(chemSelect(), { target: { value: "zn" } });
    expect(modeValues()).toEqual(["solid"]);
    expect(modeSelect().value).toBe("solid");

    fireEvent.change(chemSelect(), { target: { value: "h2o" } });
    expect(modeValues()).toEqual(["liquid"]);
    expect(modeSelect().value).toBe("liquid");

    fireEvent.change(chemSelect(), { target: { value: "ethanol" } });
    expect(modeValues()).toEqual(["liquid", "solution"]);

    fireEvent.change(chemSelect(), { target: { value: "nacl" } });
    expect(modeValues()).toEqual(["solid", "solution"]);
    expect(modeSelect().value).toBe("solid");
  });

  it("shows recorded properties (formula, density, solubility, hazards) when choosing", () => {
    placeBeaker();
    fireEvent.change(chemSelect(), { target: { value: "nacl" } });
    const info = screen.getByTestId("chem-info");
    expect(info).toHaveTextContent("NaCl");
    expect(info).toHaveTextContent("2.17 g/cm³");
    expect(info).toHaveTextContent("36 g/100 g water");
    expect(info).toHaveTextContent("58.443 g/mol");
  });

  it("warns live when a solution concentration exceeds recorded solubility", () => {
    placeBeaker();
    fireEvent.change(chemSelect(), { target: { value: "kno3" } });
    fireEvent.change(modeSelect(), { target: { value: "solution" } });
    fireEvent.change(screen.getByTestId("conc-value"), { target: { value: "4" } });
    expect(screen.getByTestId("chem-warning")).toHaveTextContent(/solubility/i);
    fireEvent.change(screen.getByTestId("conc-value"), { target: { value: "1" } });
    expect(screen.queryByTestId("chem-warning")).not.toBeInTheDocument();
  });
});

describe("Phase 3: quantity entry with unit choices", () => {
  it("solid units mg/kg/mol/mmol convert exactly; contents show true units + totals", () => {
    const beaker = placeBeaker();
    fireEvent.change(chemSelect(), { target: { value: "nacl" } });
    expect(modeSelect().value).toBe("solid");
    fireEvent.change(screen.getByTestId("solid-value"), { target: { value: "5000" } });
    fireEvent.change(screen.getByTestId("solid-unit"), { target: { value: "mg" } });
    fireEvent.click(screen.getByTestId("add-substance"));
    fireEvent.change(screen.getByTestId("solid-value"), { target: { value: "3" } });
    fireEvent.change(screen.getByTestId("solid-unit"), { target: { value: "g" } });
    fireEvent.click(screen.getByTestId("add-substance"));

    const rows = contentsOf(beaker.instanceId).filter((c) => c.compoundId === "nacl");
    expect(rows).toHaveLength(1);
    expect(contentMoles(rows[0], COMPOUND_BY_ID["nacl"])).toBeCloseTo(8 / 58.443, 9);
    expect(screen.getByTestId("props-contents")).toHaveTextContent("mol");
    expect(screen.getByTestId("props-totals")).toHaveTextContent("NaCl");
    expect(screen.getByTestId("props-totals")).toHaveTextContent("8 g");
  });

  it("concentration mM and volume L convert to the same exact stock", () => {
    const beaker = placeBeaker();
    fireEvent.change(chemSelect(), { target: { value: "hcl" } });
    expect(modeSelect().value).toBe("solution");
    fireEvent.change(screen.getByTestId("conc-value"), { target: { value: "100" } });
    fireEvent.change(screen.getByTestId("conc-unit"), { target: { value: "mM" } });
    fireEvent.change(screen.getByTestId("volume-value"), { target: { value: "0.05" } });
    fireEvent.change(screen.getByTestId("sol-volume-unit"), { target: { value: "L" } });
    fireEvent.click(screen.getByTestId("add-substance"));

    const row = contentsOf(beaker.instanceId).find((c) => c.compoundId === "hcl")!;
    expect(row.amount.unit).toBe("mol");
    expect(row.amount.value).toBeCloseTo(0.005, 12);
    expect(row.concentration).toEqual({ value: 0.1, unit: "M" });
    expect(row.volumeMl).toBe(50);
  });

  it("invalid entries are refused with a visible error and nothing is added", () => {
    const beaker = placeBeaker();
    fireEvent.change(chemSelect(), { target: { value: "nacl" } });
    fireEvent.change(screen.getByTestId("solid-value"), { target: { value: "-5" } });
    fireEvent.click(screen.getByTestId("add-substance"));
    expect(screen.getByTestId("props-error")).toBeInTheDocument();
    expect(contentsOf(beaker.instanceId)).toHaveLength(0);
  });

  it("two stock concentrations of one chemical list as separate rows with a combined total", () => {
    const beaker = placeBeaker();
    fireEvent.change(chemSelect(), { target: { value: "hcl" } });
    fireEvent.change(screen.getByTestId("conc-value"), { target: { value: "0.1" } });
    fireEvent.change(screen.getByTestId("volume-value"), { target: { value: "10" } });
    fireEvent.click(screen.getByTestId("add-substance"));
    fireEvent.change(screen.getByTestId("conc-value"), { target: { value: "1" } });
    fireEvent.click(screen.getByTestId("add-substance"));

    const rows = contentsOf(beaker.instanceId).filter((c) => c.compoundId === "hcl");
    expect(rows).toHaveLength(2);
    expect(screen.getByTestId("props-totals")).toHaveTextContent("0.011 mol");
  });
});
