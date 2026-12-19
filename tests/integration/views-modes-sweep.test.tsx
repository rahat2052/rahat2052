/**
 * Sweep across every lab view, learning mode, and post-run page to catch
 * runtime crashes (there is no error boundary — a throw here kills the page
 * in the browser too). Also pins key engine numbers in the UI.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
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
import { useLabStore } from "@/state/lab-store";
import { EXPERIMENTS } from "@/data/experiments";

const wrap = (node: React.ReactNode) => <I18nProvider>{node}</I18nProvider>;

function resetStore() {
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

function selectContaining(text: string): HTMLSelectElement {
  const found = screen.getAllByRole("combobox").find((s) => {
    const el = s as HTMLSelectElement;
    return Array.from(el.options ?? []).some((o) => (o.textContent ?? "").includes(text));
  }) as HTMLSelectElement | undefined;
  if (!found) throw new Error(`No combobox with an option containing "${text}"`);
  return found;
}

beforeEach(() => {
  resetStore();
  push.mockClear();
  cleanup();
});

describe("views for every template (crash sweep)", () => {
  for (const exp of EXPERIMENTS) {
    it(`Molecules view renders for ${exp.id}`, async () => {
      useLabStore.getState().startFromTemplate(exp.id);
      await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());

      render(wrap(<LabPage />));
      fireEvent.click(screen.getByRole("tab", { name: "Molecules" }));
      // Either the curated diagram grid (net line) or the honest
      // not-modeled/no-diagram panel — never a crash.
      expect(await screen.findByText(/net:/)).toBeInTheDocument();
    });

    it(`Analysis view renders numbers for ${exp.id}`, async () => {
      useLabStore.getState().startFromTemplate(exp.id);
      await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());

      render(wrap(<LabPage />));
      fireEvent.click(screen.getByRole("tab", { name: "Analysis" }));
      // Status badge + provenance line must appear for a validated run.
      expect(await screen.findByText(/chem-sim/)).toBeInTheDocument();
    });
  }

  it("Zn analysis shows the engine's pH 0.41 and final temperature 36.3 °C", async () => {
    useLabStore.getState().startFromTemplate("exp-zn-hcl");
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());
    expect(useLabStore.getState().result!.ph?.value).toBeCloseTo(0.41, 2);

    render(wrap(<LabPage />));
    fireEvent.click(screen.getByRole("tab", { name: "Analysis" }));
    expect(await screen.findByText("0.41")).toBeInTheDocument();
    expect(await screen.findByText("36.3 °C")).toBeInTheDocument();
  });
});

describe("free mode", () => {
  it("manual equipment + chemicals → Run → validated pH 7 result", async () => {
    render(wrap(<LabPage />));

    // Place a beaker from the inventory select.
    fireEvent.change(selectContaining("Place on bench"), { target: { value: "beaker" } });
    expect(useLabStore.getState().equipment).toHaveLength(1);

    // Select it and add HCl + NaOH (form defaults: 0.01 mol, 0.1 M).
    fireEvent.click(screen.getByRole("button", { name: "Beaker (250 mL)" }));
    fireEvent.change(selectContaining("HCl —"), { target: { value: "hcl" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add" }));
    fireEvent.change(selectContaining("NaOH —"), { target: { value: "naoh" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add" }));
    expect(useLabStore.getState().equipment[0].contents).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Run experiment" }));
    await waitFor(() => expect(useLabStore.getState().result!.ph?.value).toBeCloseTo(7, 6));
    expect(useLabStore.getState().result!.validationStatus).toBe("validated");
    fireEvent.click(screen.getByRole("tab", { name: "Analysis" }));
    expect(await screen.findByText("7.00")).toBeInTheDocument();
  });
});

describe("challenge mode", () => {
  it("quiz options are answerable and reveal feedback", async () => {
    useLabStore.getState().startFromTemplate("exp-zn-hcl", "challenge");
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());

    render(wrap(<LabPage />));
    // The correct answer for the Zn quiz is "Zn".
    fireEvent.click(screen.getByRole("button", { name: "Zn" }));
    await waitFor(() => expect(useLabStore.getState().quizAnswers["0"]).toBe(0));
    // Explanation revealed after answering.
    expect(
      await screen.findByText(/HCl is in excess and Zn is limiting/),
    ).toBeInTheDocument();
  });
});

describe("save → my experiments → reopen → report", () => {
  it("saves, lists, reopens into the lab, and renders the printable report", async () => {
    // 1. Run + save in the lab.
    const lab = render(wrap(<LabPage />));
    fireEvent.change(screen.getByLabelText("Experiment"), {
      target: { value: "exp-agno3-nacl" },
    });
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Save session" }));
    const status = await screen.findByRole("status");
    const savedId = status.querySelector("span.font-mono")?.textContent;
    expect(savedId).toBeTruthy();
    lab.unmount();

    // 2. My Experiments lists it; Open restores the bench.
    const list = render(wrap(<MyExperimentsPage />));
    const openBtn = await screen.findByRole("button", { name: "Open" });
    fireEvent.click(openBtn);
    expect(push).toHaveBeenCalledWith("/lab");
    expect(useLabStore.getState().equipment.length).toBeGreaterThan(0);
    expect(useLabStore.getState().templateId).toBe("exp-agno3-nacl");
    list.unmount();

    // 3. Report page renders sections from the saved record.
    render(wrap(<ReportView id={savedId!} />));
    expect(await screen.findByText(/Engine:/)).toBeInTheDocument();
  }, 15000);
});

describe("calculators", () => {
  it("molar mass calculator returns 18.015 for H2O", async () => {
    render(wrap(<CalculatorsPage />));
    // Default tab is molar-mass with H2O prefilled.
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
