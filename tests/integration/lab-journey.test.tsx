/**
 * Open-ended workbench journeys (integration):
 *   1. Place two containers → add chemicals → transfer/combine → engine results
 *   2. Honest reporting: no-reaction / precipitation / gas evolution
 *   3. Indicator color from pH
 *   4. Undo / redo / clear
 *   5. Save → clear → reopen (local persistence)
 *   6. Tutorial "Start" seeds the workbench (tutorials guide, engine computes)
 *
 * Renders the real pages with the real zustand store, engine and IndexedDB
 * (fake-indexeddb) — only `next/navigation` is mocked (no router in jsdom).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, cleanup, within } from "@testing-library/react";
import React from "react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/lab",
}));

import { I18nProvider } from "@/i18n/I18nProvider";
import { listSavedExperiments } from "@/services/storage";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import LabPage from "@/app/lab/page";
import ExperimentsPage from "@/app/experiments/page";
import { ExperimentDetail } from "@/components/experiments/ExperimentDetail";
import { liquidVolumeMl, useWorkspace } from "@/state/workspace-store";
import { useLabStore } from "@/state/lab-store";

const wrap = (node: React.ReactNode) => <I18nProvider>{node}</I18nProvider>;

function resetStores() {
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null });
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

/** Place equipment from the palette and return the new bench item count. */
function addEquipment(id: string) {
  const before = useWorkspace.getState().items.length;
  fireEvent.click(screen.getByTestId(`palette-${id}`));
  expect(useWorkspace.getState().items.length).toBe(before + 1);
  return useWorkspace.getState().items[useWorkspace.getState().items.length - 1];
}

function selectItem(instanceId: string) {
  const idx = useWorkspace.getState().items.findIndex((i) => i.instanceId === instanceId);
  const svg = document.querySelector(
    `[data-testid="bench-item-${useWorkspace.getState().items[idx].equipmentId}"] svg`,
  );
  // Pick the nth matching bench item (multiple beakers possible).
  const svgs = document.querySelectorAll(
    `[data-testid="bench-item-${useWorkspace.getState().items[idx].equipmentId}"] svg`,
  );
  const target = svgs[idx] ?? svg;
  fireEvent.click(target as Element);
  expect(useWorkspace.getState().selectedId).toBe(instanceId);
}

function addChemical(opts: {
  compoundId: string;
  mode: "solid" | "solution" | "liquid";
  solid?: string;
  conc?: string;
  volume?: string;
}) {
  fireEvent.change(screen.getByTestId("add-chem-select"), { target: { value: opts.compoundId } });
  fireEvent.change(screen.getByTestId("add-mode"), { target: { value: opts.mode } });
  if (opts.mode === "solid") {
    fireEvent.change(screen.getByTestId("solid-value"), { target: { value: opts.solid ?? "1" } });
  } else {
    if (opts.conc !== undefined) {
      fireEvent.change(screen.getByTestId("conc-value"), { target: { value: opts.conc } });
    }
    fireEvent.change(screen.getByTestId("volume-value"), { target: { value: opts.volume ?? "10" } });
  }
  fireEvent.click(screen.getByTestId("add-substance"));
}

const contentIds = (instanceId: string) =>
  useWorkspace
    .getState()
    .items.find((i) => i.instanceId === instanceId)!
    .contents.map((c) => c.compoundId);

beforeEach(() => {
  resetStores();
  push.mockClear();
  cleanup();
});

describe("journey: place two containers → combine → engine result", () => {
  it("HCl + NaOH transfer produces validated pH 7.00 in the analysis panel", async () => {
    render(wrap(<LabPage />));

    // 1. Place two beakers from the equipment palette.
    const a = addEquipment("beaker");
    const b = addEquipment("beaker");
    expect(useWorkspace.getState().items).toHaveLength(2);

    // 2. Add 0.1 M HCl (50 mL) to beaker A.
    selectItem(a.instanceId);
    addChemical({ compoundId: "hcl", mode: "solution", conc: "0.1", volume: "50" });
    expect(
      useWorkspace.getState().items[0].contents.some((c) => c.compoundId === "hcl"),
    ).toBe(true);

    // 3. Add 0.1 M NaOH (50 mL) to beaker B.
    selectItem(b.instanceId);
    addChemical({ compoundId: "naoh", mode: "solution", conc: "0.1", volume: "50" });

    // 4. Transfer A → B (select target + pour).
    selectItem(a.instanceId);
    fireEvent.change(screen.getByTestId("transfer-target"), {
      target: { value: b.instanceId },
    });
    fireEvent.click(screen.getByTestId("transfer-btn"));
    await waitFor(() => expect(contentIds(b.instanceId)).toEqual(["nacl", "h2o"]));

    // 5. Follow the mixture automatically; users should not need to find and
    // re-select the destination just to see whether a reaction occurred.
    expect(useWorkspace.getState().selectedId).toBe(b.instanceId);
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("validated");
    // Balanced equation shown from the engine.
    expect(await screen.findByTestId("raw-equation")).toHaveTextContent("HCl + NaOH");
    // Volume updated on the receiving container (50 + 50 = 100 mL).
    expect(liquidVolumeMl(useWorkspace.getState().items[1])).toBe(100);
  });

  it("Try a reaction sets up two reactants and pouring shows the live result", async () => {
    render(wrap(<LabPage />));
    fireEvent.click(screen.getByTestId("try-reaction"));

    const [acidVessel, baseVessel] = useWorkspace.getState().items;
    expect(acidVessel.contents[0]?.compoundId).toBe("hcl");
    expect(baseVessel.contents[0]?.compoundId).toBe("naoh");
    expect(useWorkspace.getState().selectedId).toBe(acidVessel.instanceId);

    const guide = screen.getByTestId("guided-experiment-guide-desktop");
    expect(guide).toHaveTextContent("Step 1/3");
    expect(guide).toHaveTextContent("Two beakers are ready");
    fireEvent.click(screen.getByTestId("guide-desktop-next"));
    expect(guide).toHaveTextContent("Step 2/3");

    expect(screen.getByTestId("mixing-controls")).toBeInTheDocument();
    expect(screen.getByTestId("transfer-target")).toHaveValue(baseVessel.instanceId);
    expect(screen.getByTestId("transfer-btn")).toBeEnabled();

    fireEvent.click(screen.getByTestId("transfer-btn"));
    await waitFor(() => expect(useWorkspace.getState().selectedId).toBe(baseVessel.instanceId));
    await waitFor(() => expect(guide).toHaveTextContent("Step 3/3"));
    expect(guide).toHaveTextContent("Read the live analysis");
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("validated");
    expect(await screen.findByTestId("raw-equation")).toHaveTextContent("HCl + NaOH");

    // Clearing the seeded vessels must also remove their setup-specific guide.
    fireEvent.click(screen.getByTestId("clear-lab"));
    expect(useWorkspace.getState().items).toHaveLength(0);
    expect(screen.queryByTestId("guided-experiment-guide-desktop")).not.toBeInTheDocument();
  });

  it("Zn + HCl (tutorial starter contents) keeps the pinned engine numbers", async () => {
    render(wrap(<LabPage />));
    const beaker = addEquipment("beaker");
    selectItem(beaker.instanceId);
    addChemical({ compoundId: "zn", mode: "solid", solid: "1" });
    addChemical({ compoundId: "hcl", mode: "solution", conc: "1", volume: "50" });

    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 0.41");
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("validated");
    // Final temperature from the engine's adiabatic model: 36.3 °C.
    expect(await screen.findByTestId("props-temp")).toHaveTextContent("36.3 °C");
    // H₂ gas volume ≈ 0.387 L.
    expect(await screen.findByText(/H₂ volume/)).toBeInTheDocument();
    expect(await screen.findByText("0.388 L")).toBeInTheDocument();
  });
});

describe("journey: honest outcomes", () => {
  it("NaCl solution alone → no-reaction status with pH and curated warning", async () => {
    render(wrap(<LabPage />));
    const beaker = addEquipment("beaker");
    selectItem(beaker.instanceId);
    addChemical({ compoundId: "nacl", mode: "solution", conc: "0.1", volume: "50" });

    expect(await screen.findByTestId("analysis-status")).toHaveTextContent(
      "no reaction — properties only",
    );
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(await screen.findByText(/curated reaction list/i)).toBeInTheDocument();
    // No balanced equation is invented.
    expect(
      screen.queryByRole("heading", { name: "Balanced equation" }),
    ).not.toBeInTheDocument();
  });

  it("AgNO3 + NaCl → validated precipitation with white precipitate mass", async () => {
    render(wrap(<LabPage />));
    const beaker = addEquipment("beaker");
    selectItem(beaker.instanceId);
    addChemical({ compoundId: "agno3", mode: "solution", conc: "0.1", volume: "10" });
    addChemical({ compoundId: "nacl", mode: "solution", conc: "0.1", volume: "10" });

    expect(await screen.findByTestId("analysis-status")).toHaveTextContent("validated");
    expect((await screen.findAllByText(/AgCl/)).length).toBeGreaterThan(0);
    // 0.001 mol × 143.32 = 0.1433 g → in the calculated table and in the vessel.
    expect(await screen.findAllByText("0.1433 g")).toHaveLength(2);
    expect(await screen.findByText(/White precipitate forms/)).toBeInTheDocument();
  });

  it("Na2CO3 + HCl → CO₂ gas volume computed by the ideal gas law", async () => {
    render(wrap(<LabPage />));
    const beaker = addEquipment("beaker");
    selectItem(beaker.instanceId);
    addChemical({ compoundId: "na2co3", mode: "solution", conc: "0.5", volume: "20" });
    addChemical({ compoundId: "hcl", mode: "solution", conc: "1", volume: "20" });

    expect(await screen.findByTestId("analysis-status")).toHaveTextContent("validated");
    expect(await screen.findByText(/CO₂ gas produced/)).toBeInTheDocument();
    expect(await screen.findByText(/CO₂ volume at/)).toBeInTheDocument();
  });

  it("NaOH + phenolphthalein → pink indicator color from pH", async () => {
    render(wrap(<LabPage />));
    const beaker = addEquipment("beaker");
    selectItem(beaker.instanceId);
    addChemical({ compoundId: "naoh", mode: "solution", conc: "0.1", volume: "50" });
    addChemical({ compoundId: "phenolphthalein", mode: "liquid", volume: "1" });

    // pH of ≈0.098 M NaOH (50 mL + 1 mL indicator) ≈ 12.99 → pink indicator.
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 12.99");
    const chip = await screen.findByText("pink");
    expect(chip).toBeInTheDocument();
  });
});

describe("journey: undo / redo / clear", () => {
  it("undo removes the last placed item, redo restores it, clear empties the bench", () => {
    render(wrap(<LabPage />));
    addEquipment("beaker");
    addEquipment("test-tube");
    expect(useWorkspace.getState().items).toHaveLength(2);

    fireEvent.click(screen.getByTestId("undo-btn"));
    expect(useWorkspace.getState().items).toHaveLength(1);

    fireEvent.click(screen.getByTestId("redo-btn"));
    expect(useWorkspace.getState().items).toHaveLength(2);

    fireEvent.click(screen.getByTestId("clear-lab")); // label: "Clear bench"
    expect(useWorkspace.getState().items).toHaveLength(0);
  });
});

describe("journey: save → clear → reopen", () => {
  it("saves the workspace locally and restores it through Open", async () => {
    const name = `Workbench journey ${Date.now()}`;
    render(wrap(<LabPage />));
    const beaker = addEquipment("beaker");
    selectItem(beaker.instanceId);
    addChemical({ compoundId: "hcl", mode: "solution", conc: "0.1", volume: "30" });

    // Save
    fireEvent.click(screen.getByTestId("save-lab"));
    fireEvent.change(await screen.findByTestId("save-name"), { target: { value: name } });
    fireEvent.click(screen.getByTestId("save-confirm"));
    expect(await screen.findByText(/Saved locally/)).toBeInTheDocument();

    // Phase-7 audit: the saved record must carry the engine result so My
    // Experiments badges and printable reports are never hollow.
    const records = await listSavedExperiments();
    const record = records.find((s) => s.name === name);
    expect(record).toBeDefined();
    expect(record!.result?.ph?.value).toBeCloseTo(1, 6); // 0.1 M HCl
    expect(record!.result?.modelProvenance.modelVersion).toBe(MODEL_VERSION);

    // Clear the bench
    fireEvent.click(screen.getByTestId("clear-lab"));
    expect(useWorkspace.getState().items).toHaveLength(0);

    // Open → the saved workspace restores items + contents.
    fireEvent.click(screen.getByTestId("open-lab"));
    const entry = await screen.findByText(name);
    fireEvent.click(entry.closest("button")!);
    await waitFor(() => expect(useWorkspace.getState().items.length).toBeGreaterThan(0));
    const restored = useWorkspace.getState().items[0];
    expect(restored.contents.some((c) => c.compoundId === "hcl")).toBe(true);
    expect(screen.getByTestId("analysis-ph")).toHaveTextContent("pH");
  }, 15000);
});

describe("journey: tutorial start seeds the open workbench", () => {
  it("Start in lab places the template equipment + starter contents on the bench", async () => {
    render(wrap(<ExperimentDetail id="exp-hcl-naoh" />));
    fireEvent.click(screen.getByRole("button", { name: "Start in lab" }));

    expect(push).toHaveBeenCalledWith("/lab");
    const ws = useWorkspace.getState();
    expect(ws.items).toHaveLength(4); // requiredEquipment: beaker, thermometer, cylinder, rod
    expect(ws.items[0].contents).toHaveLength(2); // HCl + NaOH validated starter
    expect(ws.selectedId).toBe(ws.items[0].instanceId);

    // The workbench immediately computes pH 7.00 from those contents.
    render(wrap(<LabPage />));
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("validated");
  });

  it("list-page Start also seeds the actual Ca + water rule inputs", async () => {
    render(wrap(<ExperimentsPage />));
    const title = screen.getByRole("heading", { name: "Metal + water: Ca + H₂O" });
    const card = title.closest("article");
    expect(card).not.toBeNull();
    fireEvent.click(within(card!).getByRole("button", { name: "Start in lab" }));

    expect(push).toHaveBeenCalledWith("/lab");
    const contents = useWorkspace.getState().items[0].contents;
    expect(contents.map((c) => c.compoundId)).toEqual(["ca", "h2o"]);
    render(wrap(<LabPage />));
    expect(await screen.findByTestId("analysis-status")).toHaveTextContent("validated");
    expect(await screen.findByText("Ca + 2H2O → Ca(OH)2 + H2")).toBeInTheDocument();
    expect(screen.getByTestId("analysis-ph")).toHaveTextContent("pH = 13.00");
  });

  it("challenge quiz lives with the tutorial and reveals feedback", async () => {
    useLabStore.getState().startFromTemplate("exp-zn-hcl", "challenge");
    render(wrap(<ExperimentDetail id="exp-zn-hcl" />));
    fireEvent.click(screen.getByRole("button", { name: "Zn" }));
    await waitFor(() => expect(useLabStore.getState().quizAnswers["0"]).toBe(0));
    expect(
      await screen.findByText(/HCl is in excess and Zn is limiting/),
    ).toBeInTheDocument();
  });
});

describe("journey: bench tools are functional", () => {
  it("thermometer reads, balance weighs, burner heats a target container", () => {
    render(wrap(<LabPage />));

    // Container with a known amount of water: 25 mL ≈ 25 g.
    const beaker = addEquipment("beaker");
    selectItem(beaker.instanceId);
    addChemical({ compoundId: "h2o", mode: "liquid", volume: "25" });
    expect(useWorkspace.getState().items[0].contents).toHaveLength(1);

    // Thermometer → live reading of the beaker.
    addEquipment("thermometer");
    const thermo = useWorkspace.getState().items.find((i) => i.equipmentId === "thermometer")!;
    selectItem(thermo.instanceId);
    fireEvent.change(screen.getByTestId("tool-target"), {
      target: { value: beaker.instanceId },
    });
    expect(screen.getByTestId("thermo-reading")).toHaveTextContent("25 °C");

    // Balance → weighs the beaker contents (vessel tared).
    addEquipment("balance");
    const bal = useWorkspace.getState().items.find((i) => i.equipmentId === "balance")!;
    selectItem(bal.instanceId);
    fireEvent.change(screen.getByTestId("tool-target"), {
      target: { value: beaker.instanceId },
    });
    expect(screen.getByTestId("balance-reading")).toHaveTextContent("25 g");

    // Burner → heats the beaker; the engine recomputes at the new temperature.
    addEquipment("burner");
    const burner = useWorkspace.getState().items.find((i) => i.equipmentId === "burner")!;
    selectItem(burner.instanceId);
    fireEvent.change(screen.getByTestId("tool-target"), {
      target: { value: beaker.instanceId },
    });
    fireEvent.click(screen.getByTestId("heat-target-btn"));
    expect(
      useWorkspace.getState().items.find((i) => i.instanceId === beaker.instanceId)!.temperatureC,
    ).toBe(35);

    // Thermometer now reads the heated temperature.
    selectItem(thermo.instanceId);
    expect(screen.getByTestId("thermo-reading")).toHaveTextContent("35 °C");
  });
});
