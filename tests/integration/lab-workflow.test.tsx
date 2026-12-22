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
import { contentMoles } from "@/engines/chemistry/container";
import { resolveSpecies } from "@/engines/chemistry/species";
import { listSavedExperiments } from "@/services/storage";
import { useWorkspace } from "@/state/workspace-store";

const openLab = () =>
  render(
    <I18nProvider>
      <LabPage />
    </I18nProvider>,
  );
const press = (id: string) => fireEvent.click(screen.getByTestId(id));
const enter = (id: string, value: string) =>
  fireEvent.change(screen.getByTestId(id), { target: { value } });
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const beakers = () => screen.getAllByTestId("bench-item-beaker");
const selectBeaker = (n: number) =>
  fireEvent.click(within(beakers()[n]).getByRole("button", { hidden: true }));

/** Formula → moles of what beaker `n` holds. */
const inBeaker = (n: number): Record<string, number> =>
  Object.fromEntries(
    useWorkspace
      .getState()
      .items[n].contents.map((c) => [resolveSpecies(c.compoundId)!.formula, contentMoles(c)]),
  );
/** Formulas the properties panel lists for the selected container. */
const listed = () =>
  screen.queryAllByTestId("content-row").map((row) => row.getAttribute("data-formula"));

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

function combine(first: Reagent, second: Reagent) {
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

beforeEach(() => {
  cleanup();
  push.mockClear();
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null, titration: {} });
});

describe("two beakers, two chemicals, one reaction", () => {
  it("A. HCl + NaOH → NaCl + H2O", () => {
    combine(solution("hcl", "0.1", "50"), solution("naoh", "0.1", "50"));

    expect(inBeaker(0)).toEqual({});
    expect(inBeaker(1).NaCl).toBeCloseTo(0.005, 10);
    expect(listed().sort()).toEqual(["H2O", "NaCl"]); // the receiver is now selected
    expect(screen.getByTestId("props-title")).toHaveTextContent("Beaker (250 mL) #2");
    const results = within(screen.getByTestId("analysis-panel"));
    expect(results.getByText("HCl + NaOH → NaCl + H2O")).toBeInTheDocument();
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("validated");
    expect(screen.getByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(screen.getByTestId("props-temp")).toHaveTextContent("25.68 °C");
  });

  it("B. HCl + NaHCO3 → NaCl + H2O + CO2, with the acid limiting", () => {
    combine(solution("hcl", "0.1", "50"), solid("nahco3", "1"));

    expect(inBeaker(1).NaCl).toBeCloseTo(0.005, 10);
    expect(inBeaker(1).NaHCO3).toBeCloseTo(1 / 84.007 - 0.005, 9);
    expect(listed()).not.toContain("CO2");
    const results = within(screen.getByTestId("analysis-panel"));
    expect(results.getByText("NaHCO3 + HCl → NaCl + H2O + CO2")).toBeInTheDocument();
    expect(results.getByText(/gas bubbles evolve \(CO₂, 0\.005 mol/)).toBeInTheDocument();
    expect(results.getByText("0.122 L")).toBeInTheDocument();
    expect(screen.getByTestId("vessel-bubbles")).toHaveAttribute("data-gas-moles", "0.005");
  });

  it("C. AgNO3 + NaCl → AgCl + NaNO3, with sodium chloride in excess", () => {
    combine(solution("agno3", "0.1", "20"), solution("nacl", "0.2", "20"));

    expect(inBeaker(1).AgCl).toBeCloseTo(0.002, 10);
    expect(inBeaker(1).NaNO3).toBeCloseTo(0.002, 10);
    expect(inBeaker(1).NaCl).toBeCloseTo(0.002, 10);
    const results = within(screen.getByTestId("analysis-panel"));
    expect(results.getByText(/White precipitate forms: 0\.287 g AgCl/)).toBeInTheDocument();
    expect(results.getByText("0.2866 g")).toBeInTheDocument();
    expect(screen.getByTestId("precipitate-layer")).toHaveAttribute("data-mass-g", "0.2866");
  });
});

describe("what the learner is told", () => {
  it("an unsupported combination is explained and changes nothing", () => {
    combine(solution("hno3", "1", "50"), solid("cu", "1"));
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("not modeled");
    expect(screen.getByText(/Oxidising-acid chemistry is not modeled/)).toBeInTheDocument();
    expect(screen.queryByText("Balanced equation")).not.toBeInTheDocument();
    expect(Object.keys(inBeaker(1)).sort()).toEqual(["Cu", "HNO3"]);
    expect(screen.queryByTestId("vessel-bubbles")).not.toBeInTheDocument();
  });

  it("substances that do not react show no gas and no precipitate", () => {
    combine(solution("kno3", "0.1", "20"), solution("nacl", "0.1", "20"));
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("no reaction");
    expect(screen.queryByTestId("vessel-bubbles")).not.toBeInTheDocument();
    expect(screen.queryByTestId("precipitate-layer")).not.toBeInTheDocument();
  });

  it("wrong quantities are refused with a reason under the button", () => {
    openLab();
    press("palette-beaker");
    openTab("Chemicals");
    press("chem-hcl");
    enter("volume-value", "0");
    press("add-substance");
    expect(screen.getByTestId("props-error")).toHaveTextContent("Enter a volume greater than zero.");
    enter("volume-value", "300");
    press("add-substance");
    expect(screen.getByTestId("props-error")).toHaveTextContent("Not enough space for 300 mL");
    expect(inBeaker(0)).toEqual({});
  });

  it("an empty beaker cannot be poured, and the panel says what is missing", () => {
    openLab();
    press("palette-beaker");
    press("palette-beaker");
    expect(screen.getByTestId("transfer-btn")).toBeDisabled();
    expect(screen.getByTestId("mixing-controls")).toHaveTextContent(
      "Add a substance to this vessel before pouring.",
    );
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
    expect(screen.getByText("HCl + NaOH → NaCl + H2O")).toBeInTheDocument();
    const then = within(screen.getByTestId("further-reactions"));
    expect(then.getByText("CuSO4 + 2NaOH → Cu(OH)2(s) + Na2SO4")).toBeInTheDocument();
    expect(then.getByText(/Blue precipitate forms: 0\.293 g/)).toBeInTheDocument();
    expect(listed()).not.toContain("NaOH");
  });
});

describe("choosing chemicals", () => {
  it("the dropdown stays free after a pick in the palette", () => {
    openLab();
    press("palette-beaker");
    openTab("Chemicals");
    press("chem-hcl");
    enter("add-chem-select", "naoh");
    expect(screen.getByTestId("add-chem-select")).toHaveValue("naoh");
    press("chem-hcl"); // the same card again counts as a new pick
    expect(screen.getByTestId("add-chem-select")).toHaveValue("hcl");
  });

  it("only forms the chemical really comes in are offered", () => {
    openLab();
    press("palette-beaker");
    openTab("Chemicals");
    const forms = () =>
      [...screen.getByTestId<HTMLSelectElement>("add-mode").options].map((o) => o.value);
    press("chem-zn");
    expect(forms()).toEqual(["solid"]);
    press("chem-hcl");
    expect(forms()).toEqual(["solution"]);
    press("chem-h2o");
    expect(forms()).toEqual(["liquid"]);
  });

  it("cards wait for a container, then name the one they fill", () => {
    openLab();
    openTab("Chemicals");
    expect(screen.getByTestId("chem-hcl")).toBeDisabled();
    openTab("Equipment");
    press("palette-beaker");
    openTab("Chemicals");
    expect(screen.getByTestId("chem-hcl")).toBeEnabled();
    expect(screen.getByTestId("palette-target")).toHaveTextContent("Beaker (250 mL)");
  });
});

describe("messages and results follow the action", () => {
  it("a message belongs to its beaker and to the step it reports", () => {
    openLab();
    press("palette-beaker");
    press("palette-beaker");
    openTab("Chemicals");
    selectBeaker(0);
    addFromInventory(solution("hcl", "0.1", "25"));
    expect(screen.getByTestId("props-info")).toHaveTextContent("Added Hydrochloric acid");
    selectBeaker(1);
    expect(screen.queryByTestId("props-info")).not.toBeInTheDocument();
    selectBeaker(0);
    press("undo-btn");
    expect(screen.queryByTestId("props-info")).not.toBeInTheDocument();
    press("redo-btn");
    expect(screen.getByTestId("props-info")).toBeInTheDocument();
  });

  it("titrating shows the flask while the burette stays selected", () => {
    openLab();
    press("palette-conical-flask");
    openTab("Chemicals");
    addFromInventory(solution("hcl", "0.1", "20"));
    openTab("Equipment");
    press("palette-burette");
    openTab("Chemicals");
    addFromInventory(solution("naoh", "0.1", "40"));
    for (let i = 0; i < 4; i++) press("deliver-5"); // the only flask is preselected
    expect(screen.getByTestId("props-title")).toHaveTextContent("Burette");
    expect(screen.getByTestId("deliver-status")).toHaveTextContent("pH 7.00");
    const results = within(screen.getByTestId("analysis-panel"));
    expect(results.getByRole("heading", { name: /Results\s*· Conical flask/ })).toBeInTheDocument();
    expect(results.getByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(results.getByTestId("titration-curve")).toBeInTheDocument();
  });
});

describe("other ways to combine", () => {
  it("both reagents in one beaker react at once, and one undo takes it back", () => {
    openLab();
    press("palette-beaker");
    openTab("Chemicals");
    addFromInventory(solution("hcl", "0.1", "25"));
    addFromInventory(solution("naoh", "0.1", "25"));
    expect(screen.getByTestId("props-info")).toHaveTextContent("They reacted");
    expect(listed().sort()).toEqual(["H2O", "NaCl"]);
    press("undo-btn");
    expect(listed()).toEqual(["HCl"]);
  });

  it("a measured part can be poured by choosing the receiver on the bench", () => {
    openLab();
    press("palette-beaker");
    press("palette-beaker");
    openTab("Chemicals");
    selectBeaker(1);
    addFromInventory(solution("naoh", "0.1", "50"));
    selectBeaker(0);
    addFromInventory(solution("hcl", "0.1", "50"));
    enter("pour-volume", "20");
    press("begin-bench-pour");
    expect(screen.getByTestId("pour-banner")).toBeInTheDocument();
    selectBeaker(1);
    expect(screen.queryByTestId("pour-banner")).not.toBeInTheDocument();
    expect(inBeaker(0).HCl).toBeCloseTo(0.003, 12);
    expect(inBeaker(1).NaOH).toBeCloseTo(0.003, 12);
    expect(inBeaker(1).NaCl).toBeCloseTo(0.002, 12);
  });

  it("a stirring rod mixes what a set-up only put together", () => {
    openLab();
    press("palette-beaker");
    const id = useWorkspace.getState().items[0].instanceId;
    for (const compoundId of ["hcl", "naoh"]) {
      useWorkspace
        .getState()
        .addSubstance(id, { compoundId, mode: "solution", concentrationM: 0.1, volumeMl: 50 });
    }
    press("palette-stirring-rod");
    enter("tool-target", id);
    press("stir-btn");
    expect(screen.getByTestId("props-info")).toHaveTextContent("They reacted");
    expect(Object.keys(inBeaker(0)).sort()).toEqual(["H2O", "NaCl"]);
    // The results of that beaker stay visible while the rod is selected.
    expect(screen.getByText("HCl + NaOH → NaCl + H2O")).toBeInTheDocument();
  });
});

describe("temperature", () => {
  it("a typed value is applied once, when it is confirmed or left", () => {
    openLab();
    press("palette-beaker");
    openTab("Chemicals");
    press("chem-h2o");
    press("add-substance");
    const steps = useWorkspace.getState().past.length;
    enter("temp-input", "8");
    enter("temp-input", "80");
    expect(useWorkspace.getState().items[0].temperatureC).toBe(25); // still typing
    fireEvent.blur(screen.getByTestId("temp-input"));
    expect(screen.getByTestId("props-temp")).toHaveTextContent("80 °C");
    expect(useWorkspace.getState().past).toHaveLength(steps + 1);
    enter("temp-input", "");
    fireEvent.blur(screen.getByTestId("temp-input"));
    expect(screen.getByTestId("props-temp")).toHaveTextContent("80 °C"); // empty changes nothing
  });
});

describe("result tabs and session history", () => {
  const entries = () => screen.queryAllByTestId(/^history-entry-/);

  it("overview and analysis show the same reaction, coefficients included", () => {
    combine(solution("h2so4", "0.1", "20"), solution("naoh", "0.1", "40"));
    const drawn = within(screen.getByTestId("reaction-equation"));
    expect(drawn.getByText("2NaOH")).toBeInTheDocument();
    expect(drawn.getByText("2H₂O")).toBeInTheDocument();
    expect(within(screen.getByTestId("result-quantities")).getByText("7.00")).toBeInTheDocument();
    press("tab-analysis");
    expect(screen.queryByTestId("experiment-result-panel")).not.toBeInTheDocument();
    expect(screen.getByText("H2SO4 + 2NaOH → Na2SO4 + 2H2O")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Balanced equation" })).toBeInTheDocument();
  });

  it("records what reacted and leads back to its container", () => {
    combine(solution("hcl", "0.1", "50"), solution("naoh", "0.1", "50"));
    selectBeaker(0);
    press("tab-history");
    const reacted = entries().filter((e) => e.textContent!.includes("HCl + NaOH → NaCl + H2O"));
    expect(reacted).toHaveLength(1);
    expect(reacted[0]).toHaveTextContent("Beaker (250 mL) #2");
    fireEvent.click(reacted[0]);
    expect(screen.getByTestId("props-title")).toHaveTextContent("Beaker (250 mL) #2");

    // The entry outlives its container; pressing it then changes nothing.
    selectBeaker(1);
    press("remove-item");
    expect(beakers()).toHaveLength(1);
    selectBeaker(0);
    fireEvent.click(entries().find((e) => e.textContent!.includes("HCl + NaOH"))!);
    expect(useWorkspace.getState().selectedId).toBe(useWorkspace.getState().items[0].instanceId);
  });

  it("does not record a set-up before it is mixed", () => {
    const store = useWorkspace.getState();
    const id = store.addEquipment("beaker");
    store.addSubstance(id, { compoundId: "hcl", mode: "solution", concentrationM: 0.1, volumeMl: 50 });
    store.addSubstance(id, { compoundId: "naoh", mode: "solution", concentrationM: 0.1, volumeMl: 50 });
    openLab();
    press("tab-history");
    expect(entries()).toHaveLength(0);
    press("mix-btn");
    expect(entries()).toHaveLength(1);
  });

  it("a new result comes to the front even while the history is open", () => {
    openLab();
    press("palette-beaker");
    press("palette-beaker");
    openTab("Chemicals");
    selectBeaker(0);
    addFromInventory(solution("agno3", "0.1", "20"));
    selectBeaker(1);
    addFromInventory(solution("nacl", "0.1", "20"));
    selectBeaker(0);
    press("tab-history");
    press("transfer-btn");
    expect(screen.queryByTestId("experiment-history")).not.toBeInTheDocument();
    expect(screen.getByText(/White precipitate forms: 0\.287 g AgCl/)).toBeInTheDocument();
  });
});

describe("saving", () => {
  it("keeps the result, so My Experiments and the report can show it", async () => {
    combine(solution("agno3", "0.1", "10"), solution("nacl", "0.1", "10"));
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
    await waitFor(() => expect(useWorkspace.getState().items).toHaveLength(2));
    expect(inBeaker(1).AgCl).toBeCloseTo(0.001, 10);
  }, 15000);
});
