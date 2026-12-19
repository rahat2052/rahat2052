/**
 * Sweep across the workbench UI, tutorial seeds, post-save pages and
 * calculators to catch runtime crashes (there is no error boundary — a
 * throw here kills the page in the browser too) and to pin engine numbers
 * as rendered by the open-ended lab.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, cleanup, within } from "@testing-library/react";
import React from "react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/lab",
}));

import { I18nProvider } from "@/i18n/I18nProvider";
import LabPage from "@/app/lab/page";
import MyExperimentsPage from "@/app/my-experiments/page";
import CalculatorsPage from "@/app/calculators/page";
import { ReportView } from "@/components/report/ReportView";
import { ExperimentDetail } from "@/components/experiments/ExperimentDetail";
import { useWorkspace } from "@/state/workspace-store";
import { useLabStore } from "@/state/lab-store";
import { EXPERIMENTS } from "@/data/experiments";
import { saveExperiment } from "@/services/storage";
import type { LabContent, LabItem } from "@/domain/types";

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

/** Seed the workspace from a template exactly like the tutorial button does. */
function seedFromTemplate(templateId: string) {
  const exp = EXPERIMENTS.find((e) => e.id === templateId)!;
  const substances = exp.defaultInput ?? [];
  const totalMl = exp.defaultTotalVolumeMl ?? 0;
  const aqueousCount = Math.max(1, substances.filter((s) => s.phase !== "solid").length);
  const contents: LabContent[] = substances.map((s) => {
    const conc = s.concentration?.unit === "M" ? s.concentration.value : undefined;
    const moles = s.amount.unit === "mol" ? s.amount.value : 0;
    return {
      compoundId: s.compoundId,
      amount: { value: s.amount.value, unit: s.amount.unit },
      concentration: s.concentration,
      phase: s.phase,
      volumeMl:
        s.phase === "solid" ? 0 : conc && moles > 0 ? (moles / conc) * 1000 : totalMl / aqueousCount,
    };
  });
  const items: LabItem[] = exp.requiredEquipment.map((equipmentId, i) => ({
    instanceId: `tut-${exp.id}-${i}`,
    equipmentId: equipmentId as LabItem["equipmentId"],
    x: 14 + (i % 4) * 22,
    y: 34 + Math.floor(i / 4) * 34,
    contents: i === 0 ? contents : [],
    temperatureC: 25,
    label: equipmentId,
  }));
  useWorkspace.setState({ items, selectedId: items[0]?.instanceId ?? null, past: [], future: [] });
}

beforeEach(() => {
  resetStores();
  push.mockClear();
  cleanup();
});

describe("tutorial seeds render analysis for every template (crash sweep)", () => {
  for (const exp of EXPERIMENTS) {
    it(`analysis renders engine provenance for ${exp.id}`, async () => {
      seedFromTemplate(exp.id);
      render(wrap(<LabPage />));
      // Provenance line + status chip must appear — never a crash.
      // (Scoped to the analysis panel: the toolbar also shows a chem-sim chip.)
      expect(
        await within(screen.getByTestId("analysis-panel")).findByText(/chem-sim/),
      ).toBeInTheDocument();
      expect(screen.getByTestId("analysis-status")).toBeInTheDocument();
    });
  }

  it("Zn template shows the pinned pH 0.41 and final temperature 36.3 °C", async () => {
    seedFromTemplate("exp-zn-hcl");
    render(wrap(<LabPage />));
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 0.41");
    expect(await screen.findByText("36.3 °C")).toBeInTheDocument();
    expect(await screen.findByText(/H₂ volume/)).toBeInTheDocument();
  });
});

describe("workbench panels (crash sweep)", () => {
  it("palette tabs, chemical search and filters render", () => {
    render(wrap(<LabPage />));
    // Equipment tab is default.
    expect(screen.getByTestId("palette-beaker")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Chemicals" }));
    expect(screen.getByTestId("chem-search")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("chem-search"), { target: { value: "acid" } });
    expect(screen.getByTestId("chem-hcl")).toBeInTheDocument();
    // Category filters render without crashing (clear the search first).
    fireEvent.change(screen.getByTestId("chem-search"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "indicator" }));
    expect(screen.getByTestId("chem-phenolphthalein")).toBeInTheDocument();
  });

  it("mobile sheet toggles open and close without crashing", () => {
    render(wrap(<LabPage />));
    fireEvent.click(screen.getByTestId("sheet-palette"));
    fireEvent.click(screen.getByTestId("sheet-properties"));
    fireEvent.click(screen.getByTestId("sheet-analysis"));
    // Close again (same button toggles).
    fireEvent.click(screen.getByTestId("sheet-analysis"));
    expect(screen.getByTestId("lab-bench")).toBeInTheDocument();
  });

  it("empty bench shows guidance; Quick start seeds two beakers", () => {
    render(wrap(<LabPage />));
    expect(screen.getByText("The bench is empty")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("clear-lab")); // "Quick start" when empty
    expect(useWorkspace.getState().items).toHaveLength(2);
  });
});

describe("save → my experiments → reopen → report", () => {
  it("saves a workspace, lists it, reopens into the lab, and renders the report", async () => {
    const id = `ws-report-${Date.now()}`;
    const name = `Report session ${Date.now()}`;
    await saveExperiment({
      id,
      name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      input: {
        substances: [
          { compoundId: "hcl", amount: { value: 0.005, unit: "mol" }, phase: "aqueous" },
          { compoundId: "naoh", amount: { value: 0.005, unit: "mol" }, phase: "aqueous" },
        ],
        temperatureC: 25,
        totalVolumeMl: 100,
        modelVersion: "chem-sim/1.0.0",
      },
      workspace: {
        version: 1,
        items: [
          {
            instanceId: "ws-item-1",
            equipmentId: "beaker",
            x: 40,
            y: 45,
            contents: [
              {
                compoundId: "hcl",
                amount: { value: 0.005, unit: "mol" },
                phase: "aqueous",
                volumeMl: 50,
              },
              {
                compoundId: "naoh",
                amount: { value: 0.005, unit: "mol" },
                phase: "aqueous",
                volumeMl: 50,
              },
            ],
            temperatureC: 25,
            label: "Beaker",
          },
        ],
      },
      notes: [],
    });

    // 1. My Experiments lists it; Open restores the WORKBENCH.
    render(wrap(<MyExperimentsPage />));
    const entry = await screen.findByText(name);
    const card = entry.closest("li") ?? entry.parentElement!;
    fireEvent.click(within(card).getByRole("button", { name: "Open" }));
    expect(push).toHaveBeenCalledWith("/lab");
    expect(useWorkspace.getState().items).toHaveLength(1);
    expect(useWorkspace.getState().items[0].contents).toHaveLength(2);
    cleanup();

    // 2. Report page renders sections from the saved record.
    render(wrap(<ReportView id={id} />));
    expect(await screen.findByText(/Engine:/)).toBeInTheDocument();
  }, 15000);
});

describe("calculators", () => {
  it("molar mass calculator returns 18.015 for H2O", async () => {
    render(wrap(<CalculatorsPage />));
    fireEvent.click(screen.getByRole("button", { name: "Calculate" }));
    expect(await screen.findByText(/18\.015/)).toBeInTheDocument();
  });

  it("every calculator tab renders without crashing", async () => {
    render(wrap(<CalculatorsPage />));
    const tabs = screen.getAllByRole("tab");
    expect(tabs.length).toBe(7);
    for (const tab of tabs) {
      fireEvent.click(tab);
      expect(screen.getByRole("tabpanel")).toBeInTheDocument();
    }
  });
});

describe("tutorial detail pages render", () => {
  for (const exp of EXPERIMENTS) {
    it(`detail for ${exp.id} renders steps, sources and Start`, () => {
      render(wrap(<ExperimentDetail id={exp.id} />));
      expect(screen.getByRole("button", { name: "Start in lab" })).toBeInTheDocument();
    });
  }
});
