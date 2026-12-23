/**
 * The laboratory workflow through the real page: palette cards, forms and
 * buttons, with the real store and engine behind them.
 *
 *   1 open lab · 2 place two beakers · 3–5 chemical, quantity, first beaker ·
 *   6–8 chemical, quantity, second beaker · 9 pour · 10 engine evaluates ·
 *   11 container is updated · 12 results panel shows the outcome
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/lab",
}));

import LabPage from "@/app/lab/page";
import MyExperimentsPage from "@/app/my-experiments/page";
import { I18nProvider } from "@/i18n/I18nProvider";
import { amountToMol } from "@/engines/bench/contents";
import { resolveSpecies } from "@/engines/chemistry/species";
import { listSavedExperiments } from "@/services/storage";
import { useWorkspace } from "@/state/workspace-store";

const openLab = () =>
  render(
    <I18nProvider>
      <LabPage />
    </I18nProvider>,
  );
const store = () => useWorkspace.getState();
const press = (id: string) => fireEvent.click(screen.getByTestId(id));
const enter = (id: string, value: string) =>
  fireEvent.change(screen.getByTestId(id), { target: { value } });
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const beakers = () => screen.getAllByTestId("bench-item-beaker");
const selectBeaker = (n: number) => fireEvent.click(within(beakers()[n]).getByRole("button"));

/** Formula → moles of what item `n` holds. */
const inside = (n: number): Record<string, number> =>
  Object.fromEntries(
    store().items[n].contents.map((c) => [resolveSpecies(c.compoundId)!.formula, amountToMol(c)]),
  );
/** The contents the properties panel lists for the selected container. */
const listed = () => screen.getByTestId("props-contents");
const results = () => within(screen.getByTestId("analysis-panel"));

interface Reagent {
  chemical: string;
  mode: "solution" | "solid";
  amount: [string, string?];
}
const solution = (chemical: string, molar: string, mL: string): Reagent => ({
  chemical,
  mode: "solution",
  amount: [molar, mL],
});
const solid = (chemical: string, grams: string): Reagent => ({
  chemical,
  mode: "solid",
  amount: [grams],
});

/** Steps 3–5: pick the card in the inventory, set the quantity, add. */
function addFromInventory({ chemical, mode, amount }: Reagent) {
  press(`chem-${chemical}`);
  expect(screen.getByTestId("add-chem-select")).toHaveValue(chemical);
  enter("add-mode", mode);
  if (mode === "solid") enter("solid-value", amount[0]);
  else {
    enter("conc-value", amount[0]);
    enter("volume-value", amount[1]!);
  }
  press("add-substance");
}

/** Steps 1–9: two beakers, one reagent each, then the first is poured into the second. */
function pourTogether(first: Reagent, second: Reagent) {
  openLab();
  press("palette-beaker");
  press("palette-beaker");
  expect(beakers()).toHaveLength(2);
  openTab("Chemicals");
  selectBeaker(0);
  addFromInventory(first);
  selectBeaker(1);
  addFromInventory(second);
  selectBeaker(0);
  press("transfer-btn"); // the only other container is preselected
}

/** A set-up whose reagents share a beaker but have not reacted, as tutorials place them. */
function openSetUp() {
  const reagent = (compoundId: string) => ({
    compoundId,
    amount: { value: 0.005, unit: "mol" as const },
    phase: "aqueous" as const,
    volumeMl: 50,
  });
  store().loadWorkspace({
    version: 1,
    items: [
      {
        instanceId: "set-up",
        equipmentId: "beaker",
        x: 40,
        y: 40,
        temperatureC: 25,
        contents: [reagent("hcl"), reagent("naoh")],
      },
    ],
  });
  openLab();
}

beforeEach(() => {
  cleanup();
  push.mockClear();
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null, titration: {}, log: [] });
});

describe("two beakers, two chemicals, one reaction", () => {
  it("A. HCl + NaOH → NaCl + H2O", () => {
    pourTogether(solution("hcl", "0.1", "50"), solution("naoh", "0.1", "50"));

    expect(inside(0)).toEqual({});
    expect(inside(1).NaCl).toBeCloseTo(0.005, 10);
    expect(screen.getByTestId("props-title")).toHaveTextContent("Beaker (250 mL) #2"); // the receiver
    expect(listed()).toHaveTextContent("NaCl Sodium chloride0.005 mol");
    expect(listed()).not.toHaveTextContent("NaOH");
    expect(results().getByText("HCl + NaOH → NaCl + H2O")).toBeInTheDocument();
    expect(results().getByRole("heading", { name: /Results\s*· Beaker \(250 mL\) #2/ })).toBeInTheDocument();
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("validated");
    expect(screen.getByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(screen.getByTestId("props-temp")).toHaveTextContent("25.7 °C");
  });

  it("B. HCl + NaHCO3 → NaCl + H2O + CO2, with the acid limiting", () => {
    pourTogether(solution("hcl", "0.1", "50"), solid("nahco3", "1"));

    expect(inside(1).NaCl).toBeCloseTo(0.005, 10);
    expect(inside(1).NaHCO3).toBeCloseTo(1 / 84.007 - 0.005, 9);
    expect(listed()).not.toHaveTextContent("CO2");
    expect(screen.getByTestId("props-info")).toHaveTextContent("0.005 mol CO2 escaped as gas.");
    expect(results().getByText("NaHCO3 + HCl → NaCl + H2O + CO2")).toBeInTheDocument();
    expect(results().getByText(/gas bubbles evolve \(CO₂, 0\.005 mol/)).toBeInTheDocument();
    expect(results().getByText("0.122 L")).toBeInTheDocument();
    expect(screen.getByTestId("vessel-bubbles")).toHaveAttribute("data-gas-moles", "0.005");
  });

  it("C. AgNO3 + NaCl → AgCl + NaNO3, with sodium chloride in excess", () => {
    pourTogether(solution("agno3", "0.1", "20"), solution("nacl", "0.2", "20"));

    expect(inside(1).AgCl).toBeCloseTo(0.002, 10);
    expect(inside(1).NaNO3).toBeCloseTo(0.002, 10);
    expect(inside(1).NaCl).toBeCloseTo(0.002, 10);
    expect(listed()).toHaveTextContent("AgCl Silver chloride0.2866 gsolid formed by a reaction");
    expect(results().getByText(/White precipitate forms: 0\.287 g AgCl/)).toBeInTheDocument();
    expect(screen.getByTestId("precipitate-layer")).toHaveAttribute("data-mass-g", "0.2866");
  });
});

describe("what the learner is told", () => {
  it("an unsupported combination is explained and changes nothing", () => {
    pourTogether(solution("hno3", "1", "50"), solid("cu", "1"));
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("not modeled");
    expect(screen.getByText(/Oxidising-acid chemistry is not modeled/)).toBeInTheDocument();
    expect(screen.getByTestId("props-info")).toHaveTextContent("this lab does not calculate it");
    expect(Object.keys(inside(1)).sort()).toEqual(["Cu", "HNO3"]);
    expect(screen.queryByTestId("vessel-bubbles")).not.toBeInTheDocument();
  });

  it("substances that do not react show no gas and no precipitate", () => {
    pourTogether(solution("kno3", "0.1", "20"), solution("nacl", "0.1", "20"));
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("no reaction");
    expect(screen.getByTestId("props-info")).not.toHaveTextContent("react");
    expect(screen.queryByTestId("vessel-bubbles")).not.toBeInTheDocument();
    expect(screen.queryByTestId("precipitate-layer")).not.toBeInTheDocument();
  });

  it("an empty beaker is shown as empty, not as unsupported", () => {
    openLab();
    press("palette-beaker");
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("empty");
  });
});

describe("several reactions in one mixture", () => {
  it("shows them in order and sums up what is left", () => {
    openLab();
    press("palette-beaker");
    openTab("Chemicals");
    addFromInventory(solution("cuso4", "0.1", "50"));
    addFromInventory(solution("hcl", "0.1", "40"));
    addFromInventory(solution("naoh", "0.2", "50"));
    expect(results().getByText("HCl + NaOH → NaCl + H2O")).toBeInTheDocument();
    const then = within(screen.getByTestId("further-reactions"));
    expect(then.getByText("CuSO4 + 2NaOH → Cu(OH)2(s) + Na2SO4")).toBeInTheDocument();
    expect(then.getByText(/Blue precipitate forms: 0\.293 g/)).toBeInTheDocument();
    expect(listed()).not.toHaveTextContent("NaOH");
  });
});

describe("other ways to combine", () => {
  it("both reagents in one beaker react at once, and one undo takes it back", () => {
    openLab();
    press("palette-beaker");
    openTab("Chemicals");
    addFromInventory(solution("hcl", "0.1", "25"));
    addFromInventory(solution("naoh", "0.1", "25"));
    expect(screen.getByTestId("props-info")).toHaveTextContent("They reacted: HCl + NaOH → NaCl + H2O.");
    expect(screen.getByTestId("log-latest")).toHaveTextContent("They reacted: HCl + NaOH → NaCl + H2O.");
    expect(Object.keys(inside(0)).sort()).toEqual(["H2O", "NaCl"]);
    press("undo-btn");
    expect(Object.keys(inside(0))).toEqual(["HCl"]);
  });

  it("a measured part poured on the bench reacts with what it meets", () => {
    openLab();
    press("palette-beaker");
    press("palette-beaker");
    openTab("Chemicals");
    selectBeaker(1);
    addFromInventory(solution("naoh", "0.1", "50"));
    selectBeaker(0);
    addFromInventory(solution("hcl", "0.1", "50"));
    enter("transfer-volume", "20");
    press("begin-bench-pour");
    selectBeaker(1);
    expect(inside(0).HCl).toBeCloseTo(0.003, 12);
    expect(inside(1).NaOH).toBeCloseTo(0.003, 12);
    expect(inside(1).NaCl).toBeCloseTo(0.002, 12);
  });

  it("a set-up reacts when it is stirred, and the panel says so before", () => {
    openSetUp();
    expect(screen.getByTestId("analysis-unmixed")).toBeInTheDocument();
    press("stir-here-btn");
    expect(screen.queryByTestId("analysis-unmixed")).not.toBeInTheDocument();
    expect(Object.keys(inside(0)).sort()).toEqual(["H2O", "NaCl"]);
  });

  it("titrating neutralises the flask drop by drop", () => {
    openLab();
    press("palette-conical-flask");
    openTab("Chemicals");
    addFromInventory(solution("hcl", "0.1", "20"));
    openTab("Equipment");
    press("palette-burette");
    openTab("Chemicals");
    addFromInventory(solution("naoh", "0.1", "40"));
    enter("titration-target", store().items[0].instanceId);
    for (let i = 0; i < 4; i++) press("deliver-5");
    expect(screen.getByTestId("props-info")).toHaveTextContent("pH 7.00");
    expect(inside(0).NaCl).toBeCloseTo(0.002, 10);
    expect(inside(0).HCl).toBeUndefined();
    fireEvent.click(within(screen.getByTestId("bench-item-conical-flask")).getByRole("button"));
    expect(results().getByTestId("titration-curve")).toBeInTheDocument();
  });
});

describe("after the reaction", () => {
  it("heating keeps the report and marks it as past", () => {
    pourTogether(solution("hcl", "0.1", "50"), solution("naoh", "0.1", "50"));
    expect(screen.queryByTestId("analysis-changed")).not.toBeInTheDocument();
    press("heat-btn");
    expect(screen.getByTestId("analysis-changed")).toBeInTheDocument();
    expect(results().getByText("HCl + NaOH → NaCl + H2O")).toBeInTheDocument();
  });

  it("overview and analysis show the same reaction, coefficients included", () => {
    pourTogether(solution("h2so4", "0.1", "20"), solution("naoh", "0.1", "40"));
    const drawn = within(screen.getByTestId("reaction-equation"));
    expect(drawn.getByText("2NaOH")).toBeInTheDocument();
    expect(drawn.getByText("2H₂O")).toBeInTheDocument();
    press("tab-analysis");
    expect(results().getByText("H2SO4 + 2NaOH → Na2SO4 + 2H2O")).toBeInTheDocument();
  });
});

describe("session history", () => {
  const entries = () => screen.queryAllByTestId(/^history-entry-/);

  it("records what reacted and leads back to its container", () => {
    pourTogether(solution("hcl", "0.1", "50"), solution("naoh", "0.1", "50"));
    selectBeaker(0);
    press("tab-history");
    const reacted = entries().filter((e) => e.textContent!.includes("HCl + NaOH → NaCl + H2O"));
    expect(reacted).toHaveLength(1);
    expect(reacted[0]).toHaveTextContent("Beaker (250 mL) #2");
    fireEvent.click(reacted[0]);
    expect(screen.getByTestId("props-title")).toHaveTextContent("Beaker (250 mL) #2");
  });

  it("does not record a set-up before it has reacted", () => {
    openSetUp();
    press("tab-history");
    expect(entries()).toHaveLength(0);
    press("stir-here-btn");
    expect(entries()).toHaveLength(1);
  });
});

describe("saving", () => {
  it("keeps the result, so My Experiments and the report can show it", async () => {
    pourTogether(solution("agno3", "0.1", "10"), solution("nacl", "0.1", "10"));
    const name = `Silver chloride ${Date.now()}`;
    press("save-lab");
    enter("save-name", name);
    press("save-confirm");
    await screen.findByText(/Saved locally/);
    const saved = (await listSavedExperiments()).find((s) => s.name === name)!;
    expect(saved.result?.balancedEquation).toBe("AgNO3 + NaCl → AgCl(s) + NaNO3");
    cleanup();

    render(
      <I18nProvider>
        <MyExperimentsPage />
      </I18nProvider>,
    );
    const entry = (await screen.findByText(name)).closest("li")!;
    expect(within(entry).getByText("AgNO3 + NaCl → AgCl(s) + NaNO3")).toBeInTheDocument();
    fireEvent.click(within(entry).getByRole("button", { name: "Open" }));
    await waitFor(() => expect(store().items).toHaveLength(2));
    expect(inside(1).AgCl).toBeCloseTo(0.001, 10);
  }, 15000);
});
