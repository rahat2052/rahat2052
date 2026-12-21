import { render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EXPERIMENT_BY_ID } from "@/data/experiments";
import { runSimulation, MODEL_VERSION } from "@/engines/chemistry/simulate";
import type { ExperimentInput, SimulationResult } from "@/domain/types";
import { I18nProvider } from "@/i18n/I18nProvider";
import { AnalysisView } from "@/components/visualization/AnalysisView";
import { particleDots, particleRows } from "@/components/visualization/particles";

function runTemplate(id: string): SimulationResult {
  const template = EXPERIMENT_BY_ID[id];
  if (!template?.defaultInput) throw new Error(`Template ${id} has no starter input`);
  const input: ExperimentInput = {
    substances: template.defaultInput,
    temperatureC: 25,
    totalVolumeMl: template.defaultTotalVolumeMl,
    modelVersion: MODEL_VERSION,
  };
  return runSimulation(input);
}

function run(parts: ExperimentInput["substances"], totalVolumeMl = 100): SimulationResult {
  return runSimulation({ substances: parts, temperatureC: 25, totalVolumeMl, modelVersion: MODEL_VERSION });
}

describe("schematic particle counts", () => {
  it("maps positive engine moles to deterministic, clamped dot counts", () => {
    expect(particleDots(0.0001)).toBe(2);
    expect(particleDots(0.001)).toBe(4);
    expect(particleDots(0.005)).toBe(10);
    expect(particleDots(0.01)).toBe(16);
    expect(particleDots(1)).toBe(16);
    expect(particleDots(0)).toBe(0);
    expect(particleDots(-1)).toBe(0);
    expect(particleDots(Number.NaN)).toBe(0);
    expect(particleDots(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("uses product + leftover engine moles and orders gas → liquid → aqueous → solid", () => {
    const result = runTemplate("exp-na2co3-hcl");
    expect(result.products.map((p) => [p.formula, p.phase, p.moles])).toEqual([
      ["NaCl", "aq", 0.01],
      ["H2O", "l", 0.005],
      ["CO2", "g", 0.005],
    ]);
    const rows = particleRows(result);
    expect(rows.map((r) => [r.formula, r.phase, r.moles, r.dots])).toEqual([
      ["CO2", "g", 0.005, 10],
      ["H2O", "l", 0.005, 10],
      ["NaCl", "aq", 0.01, 16],
    ]);
    expect(particleRows(result)).toEqual(rows);

    // The generated displacement seed exercises the final solid phase in the same order.
    expect(particleRows(runTemplate("exp-ni-cuso4")).map((r) => [r.formula, r.phase])).toEqual([
      ["NiSO4", "aq"],
      ["Cu", "s"],
    ]);
  });

  it("no-reaction results draw only the actual inputs, retained as unreacted", () => {
    const result = run(
      [
        { compoundId: "nacl", amount: { value: 0.01, unit: "mol" }, phase: "aqueous" },
        { compoundId: "h2o", amount: { value: 0.5, unit: "mol" }, phase: "liquid" },
      ],
    );
    expect(result.validationStatus).toBe("no-reaction");
    expect(result.products).toEqual([]);
    expect(result.unreacted).toEqual([
      { formula: "NaCl", moles: 0.01, phase: "aq" },
      { formula: "H2O", moles: 0.5, phase: "l" },
    ]);
    expect(particleRows(result).map((r) => [r.formula, r.phase, r.moles])).toEqual([
      ["H2O", "l", 0.5],
      ["NaCl", "aq", 0.01],
    ]);
  });

  it("not-modeled results draw the input species, never guessed products", () => {
    const result = run([
      { compoundId: "na", amount: { value: 0.002, unit: "mol" }, phase: "solid" },
      { compoundId: "hcl", amount: { value: 0.004, unit: "mol" }, phase: "aqueous" },
    ]);
    expect(result.validationStatus).toBe("not-modeled");
    expect(result.products).toEqual([]);
    expect(result.unreacted.map((u) => [u.formula, u.moles, u.phase])).toEqual([
      ["Na", 0.002, "s"],
      ["HCl", 0.004, "aq"],
    ]);
    expect(particleRows(result).map((r) => r.formula)).toEqual(["HCl", "Na"]);
  });

  it("renders the bilingual-ready schematic note and engine-pinned row data", async () => {
    const result = runTemplate("exp-na2co3-hcl");
    render(
      <I18nProvider>
        <AnalysisView result={result} />
      </I18nProvider>,
    );
    const view = await screen.findByTestId("particle-view");
    await waitFor(() => expect(document.documentElement.lang).toMatch(/^(en|bn)$/));
    expect(within(view).getByText(/One dot ≈ scaled engine moles — schematic, not a literal count\./)).toBeInTheDocument();
    const co2 = within(view)
      .getAllByTestId("particle-species")
      .find((row) => row.textContent?.includes("CO2"));
    expect(co2).toBeDefined();
    expect(co2).toHaveAttribute("data-phase", "g");
    expect(co2).toHaveAttribute("data-dots", "10");
  });

  it("shows the input species in the mini-view for an honest no-reaction result", async () => {
    const result = run([
      { compoundId: "nacl", amount: { value: 0.01, unit: "mol" }, phase: "aqueous" },
      { compoundId: "h2o", amount: { value: 0.5, unit: "mol" }, phase: "liquid" },
    ]);
    render(
      <I18nProvider>
        <AnalysisView result={result} />
      </I18nProvider>,
    );
    const view = await screen.findByTestId("particle-view");
    await waitFor(() => expect(document.documentElement.lang).toMatch(/^(en|bn)$/));
    expect(within(view).getAllByTestId("particle-species")).toHaveLength(2);
    expect(within(view).getByText("NaCl")).toBeInTheDocument();
    expect(within(view).getByText("H2O")).toBeInTheDocument();
    expect(result.products).toEqual([]);
  });
});
