/**
 * Integration tests for the user journeys reported as broken:
 *   1. Experiment detail → "Start in lab" → lab prefilled + auto-run → Analysis numbers
 *   2. Lab opened directly → choose experiment from dropdown → select vessel → Run
 *   3. Adding a substance to the selected vessel
 *   4. Saving a session after a run
 *
 * These render the real pages with the real zustand store and engine —
 * only `next/navigation` is mocked (no router in jsdom).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push,
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/lab",
}));

import { I18nProvider } from "@/i18n/I18nProvider";
import LabPage from "@/app/lab/page";
import { ExperimentDetail } from "@/components/experiments/ExperimentDetail";
import { useLabStore } from "@/state/lab-store";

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

/** Find the <select> whose options contain the given text. */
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
});

describe("journey: experiment detail → Start in lab", () => {
  it("prefills the bench, auto-runs, and shows pH 7.00 in Analysis", async () => {
    render(wrap(<ExperimentDetail id="exp-hcl-naoh" />));

    fireEvent.click(screen.getByRole("button", { name: "Start in lab" }));

    // Navigation requested and store initialized from the template.
    expect(push).toHaveBeenCalledWith("/lab");
    const s = useLabStore.getState();
    expect(s.templateId).toBe("exp-hcl-naoh");
    expect(s.equipment).toHaveLength(4); // requiredEquipment: beaker, thermometer, cylinder, rod
    expect(s.equipment[0].contents).toHaveLength(2); // HCl + NaOH starter input

    // Auto-run (queueMicrotask) must produce a result without clicking Run.
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());
    const result = useLabStore.getState().result!;
    expect(result.validationStatus).toBe("validated");
    expect(result.ph?.value).toBeCloseTo(7, 10);

    // Lab page renders with that state and Analysis shows the number.
    render(wrap(<LabPage />));
    expect(
      screen.getByRole("button", { name: "Beaker (250 mL)" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Analysis" }));
    expect(await screen.findByText("7.00")).toBeInTheDocument();
  });

  it("shows the chosen experiment in the lab dropdown", async () => {
    render(wrap(<ExperimentDetail id="exp-zn-hcl" />));
    fireEvent.click(screen.getByRole("button", { name: "Start in lab" }));
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());

    render(wrap(<LabPage />));
    const templateSelect = screen.getByLabelText("Experiment");
    expect((templateSelect as HTMLSelectElement).value).toBe("exp-zn-hcl");
  });
});

describe("journey: lab opened directly", () => {
  it("starts an experiment from the dropdown, runs it, and shows results", async () => {
    render(wrap(<LabPage />));

    // Empty bench: nothing selected, no result yet.
    expect(screen.getByText("Select an item on the bench or from the inventory.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Experiment"), {
      target: { value: "exp-hcl-naoh" },
    });

    // Equipment from the template appears and the engine auto-runs.
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());
    expect(useLabStore.getState().equipment).toHaveLength(4);
    expect(useLabStore.getState().result!.ph?.value).toBeCloseTo(7, 10);

    // Select the beaker from the equipment list → contents visible.
    fireEvent.click(screen.getByRole("button", { name: "Beaker (250 mL)" }));
    expect(screen.getByText("HCl")).toBeInTheDocument();
    expect(screen.getByText("NaOH")).toBeInTheDocument();

    // Manual Run switches to Analysis and logs the balanced equation.
    fireEvent.click(screen.getByRole("button", { name: "Run experiment" }));
    await waitFor(() => {
      expect(useLabStore.getState().log.some((l) => l.message.startsWith("Run:"))).toBe(true);
    });
    expect(useLabStore.getState().view).toBe("analysis");
    expect(await screen.findByText("7.00")).toBeInTheDocument();
  });

  it("keeps the result fresh after editing a substance amount on Run", async () => {
    render(wrap(<LabPage />));
    fireEvent.change(screen.getByLabelText("Experiment"), {
      target: { value: "exp-hcl-naoh" },
    });
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Beaker (250 mL)" }));
    const amount = screen.getAllByLabelText(/^Amount:/)[0] as HTMLInputElement;
    fireEvent.change(amount, { target: { value: "0.01" } });
    expect(useLabStore.getState().equipment[0].contents[0].amount.value).toBe(0.01);

    fireEvent.click(screen.getByRole("button", { name: "Run experiment" }));
    await waitFor(() =>
      expect(useLabStore.getState().resultRevision).toBe(useLabStore.getState().revision),
    );
  });
});

describe("journey: adding a substance", () => {
  it("adds NaCl to the selected beaker", async () => {
    render(wrap(<LabPage />));
    fireEvent.change(screen.getByLabelText("Experiment"), {
      target: { value: "exp-hcl-naoh" },
    });
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Beaker (250 mL)" }));
    expect(useLabStore.getState().equipment[0].contents).toHaveLength(2);

    const compoundSelect = selectContaining("NaCl —");
    fireEvent.change(compoundSelect, { target: { value: "nacl" } });
    fireEvent.click(screen.getByRole("button", { name: "+ Add" }));

    await waitFor(() =>
      expect(useLabStore.getState().equipment[0].contents).toHaveLength(3),
    );
    expect(
      useLabStore.getState().equipment[0].contents.some((c) => c.compoundId === "nacl"),
    ).toBe(true);
    expect(screen.getByText("NaCl")).toBeInTheDocument();
  });
});

describe("journey: saving a session", () => {
  it("saves after a run and reports the saved id", async () => {
    render(wrap(<LabPage />));
    fireEvent.change(screen.getByLabelText("Experiment"), {
      target: { value: "exp-agno3-nacl" },
    });
    await waitFor(() => expect(useLabStore.getState().result).not.toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Save session" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved as");
  });
});
