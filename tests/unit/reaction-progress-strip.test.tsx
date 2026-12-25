/**
 * What the learner sees while the reaction plays: a strip on the analysis panel
 * with the progress bar and the rising temperature, gone as soon as the engine's
 * result is what the bench shows. The numbers are the frame's, not guesses.
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { I18nProvider } from "@/i18n/I18nProvider";
import { AnalysisPanel } from "@/components/lab/AnalysisPanel";
import { containerView } from "@/state/container-view";
import { progressAt, reactionStepFor } from "@/engines/bench/progress";
import type { LabItem } from "@/domain/types";
import { performAndReact } from "@/engines/bench/react";
import type { BenchState } from "@/engines/bench/operations";

afterEach(cleanup);

const reagent = (compoundId: string, mol: number, volumeMl: number) => ({
  compoundId,
  amount: { value: mol, unit: "mol" as const },
  phase: "aqueous" as const,
  volumeMl,
});

const emptyBench = (): BenchState => ({ items: [], titration: {} });

/** A beaker in which HCl and NaOH have just met, through the real engine. */
function reactedBeaker(): LabItem {
  const beaker: LabItem = {
    instanceId: "b",
    equipmentId: "beaker",
    x: 30,
    y: 40,
    temperatureC: 25,
    contents: [reagent("naoh", 0.005, 50)],
  };
  const result = performAndReact({ ...emptyBench(), items: [beaker] }, {
    kind: "add",
    itemId: "b",
    substance: { compoundId: "hcl", mode: "solution", concentrationM: 0.1, volumeMl: 50 },
  });
  if (!result.ok || !result.reactionStep) {
    throw new Error(`expected a reaction: ${result.ok ? "none reported" : result.error}`);
  }
  // The strip reports the temperature of that reaction's own frame.
  expect(result.reactionStep.instanceId).toBe("b");
  return result.state.items[0];
}

describe("the reacting strip", () => {
  it("shows the frame's progress and temperature while the change plays", () => {
    const container = reactedBeaker();
    const view = containerView(container)!;
    const step = reactionStepFor(container, 1_000)!;
    const frame = progressAt(step, 1_000 + step.durationMs * 0.5);

    render(
      <I18nProvider>
        <AnalysisPanel item={container} view={view} frame={frame} />
      </I18nProvider>,
    );

    const strip = screen.getByTestId("reaction-progress");
    expect(strip).toHaveTextContent(/Reaction in progress/);
    expect(strip).toHaveTextContent("display pace");
    expect(strip.querySelector('[role="progressbar"]')).toHaveAttribute(
      "aria-valuenow",
      String(Math.round(frame.progress * 100)),
    );
    // The live strip reports the frame's temperature, not the settled one.
    expect(strip).toHaveTextContent(`${frame.temperatureC.toFixed(1)} °C`);
    expect(screen.getByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
  });

  it("disappears once the engine's result is what the bench shows", () => {
    const container = reactedBeaker();
    const view = containerView(container)!;
    const step = reactionStepFor(container, 1_000)!;
    const done = progressAt(step, 1_000 + step.durationMs);

    render(
      <I18nProvider>
        <AnalysisPanel item={container} view={view} frame={done} />
      </I18nProvider>,
    );
    expect(screen.queryByTestId("reaction-progress")).not.toBeInTheDocument();
  });

  it("is absent when nothing is reacting", () => {
    const container = reactedBeaker();
    const view = containerView(container)!;
    render(
      <I18nProvider>
        <AnalysisPanel item={container} view={view} frame={null} />
      </I18nProvider>,
    );
    expect(screen.queryByTestId("reaction-progress")).not.toBeInTheDocument();
  });
});
