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
import { EXPERIMENTS, EXPERIMENT_BY_ID } from "@/data/experiments";
import { seedWorkspaceFromTemplate } from "@/state/tutorial-seed";
import { saveExperiment } from "@/services/storage";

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

beforeEach(() => {
  resetStores();
  push.mockClear();
  cleanup();
});

describe("tutorial seeds render analysis for every template (crash sweep)", () => {
  for (const exp of EXPERIMENTS) {
    it(`analysis renders engine provenance for ${exp.id}`, async () => {
      seedWorkspaceFromTemplate(exp);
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
    seedWorkspaceFromTemplate(EXPERIMENT_BY_ID["exp-zn-hcl"]);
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
    it(`detail for ${exp.id} renders steps and Start seeds the exact starter inputs`, () => {
      render(wrap(<ExperimentDetail id={exp.id} />));
      fireEvent.click(screen.getByRole("button", { name: "Start in lab" }));
      expect(push).toHaveBeenCalledWith("/lab");
      const actual = useWorkspace.getState().items[0].contents
        .map(({ compoundId, amount, phase, concentration }) => ({
          compoundId,
          amount,
          phase,
          concentration,
        }))
        .sort((a, b) => a.compoundId.localeCompare(b.compoundId));
      const expected = (exp.defaultInput ?? [])
        .map((substance) => ({
          compoundId: substance.compoundId,
          amount: substance.amount,
          phase: substance.phase,
          concentration: substance.concentration,
        }))
        .sort((a, b) => a.compoundId.localeCompare(b.compoundId));
      expect(actual).toEqual(expected);
    });
  }

  it("labels rule-derived details honestly and keeps Ni's approximation status", () => {
    render(wrap(<ExperimentDetail id="exp-ni-cuso4" />));
    expect(screen.getByText("rule-derived")).toBeInTheDocument();
    cleanup();
    render(wrap(<ExperimentDetail id="exp-ca-water" />));
    expect(screen.getByText("rule-derived")).toBeInTheDocument();
    cleanup();
    seedWorkspaceFromTemplate(EXPERIMENT_BY_ID["exp-ni-cuso4"]);
    render(wrap(<LabPage />));
    expect(screen.getByTestId("analysis-status")).toHaveTextContent("educational approximation");
  });
});
