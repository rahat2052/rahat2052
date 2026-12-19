/**
 * Regression tests for the four required demonstration experiments.
 * Each test cross-checks engine output against independently computed
 * reference values (shown in comments) from stoichiometry first principles.
 */
import { describe, expect, it } from "vitest";
import { runSimulation, MODEL_VERSION, validateInput } from "@/engines/chemistry/simulate";
import type { ExperimentInput } from "@/domain/types";
import { EXPERIMENTS, EXPERIMENT_BY_ID } from "@/data/experiments";
import { balanceEquation } from "@/engines/chemistry/equation";
import { REACTIONS } from "@/data/reactions";
import { COMPOUND_BY_ID } from "@/data/compounds";

const REQUIRED = [
  "exp-hcl-naoh",
  "exp-h2so4-naoh",
  "exp-agno3-nacl",
  "exp-zn-hcl",
];

function input(
  substances: ExperimentInput["substances"],
  totalVolumeMl: number,
): ExperimentInput {
  return {
    substances,
    temperatureC: 25,
    totalVolumeMl,
    modelVersion: MODEL_VERSION,
  };
}

describe("required experiment library presence", () => {
  it("all four required experiments exist", () => {
    for (const id of REQUIRED) {
      expect(EXPERIMENT_BY_ID[id], `missing ${id}`).toBeDefined();
    }
    expect(EXPERIMENTS).toHaveLength(4);
  });

  it("every experiment references an existing reaction and compounds", () => {
    for (const exp of EXPERIMENTS) {
      if (exp.reactionId) {
        expect(REACTIONS.find((r) => r.id === exp.reactionId), `${exp.id} → ${exp.reactionId}`).toBeDefined();
      }
      for (const cid of exp.requiredChemicals) {
        expect(COMPOUND_BY_ID[cid], `${exp.id} chemical ${cid}`).toBeDefined();
      }
      expect(exp.quiz.length).toBeGreaterThan(0);
      for (const q of exp.quiz) {
        expect(q.answerIndex).toBeGreaterThanOrEqual(0);
        expect(q.answerIndex).toBeLessThan(q.options.length);
      }
    }
  });
});

describe("experiment 1: HCl + NaOH neutralization", () => {
  // 50 mL × 0.1 M = 0.005 mol each; exact stoichiometry → ξ = 0.005
  const result = runSimulation(
    input(
      [
        {
          compoundId: "hcl",
          amount: { value: 0.005, unit: "mol" },
          concentration: { value: 0.1, unit: "M" },
          phase: "aqueous",
        },
        {
          compoundId: "naoh",
          amount: { value: 0.005, unit: "mol" },
          concentration: { value: 0.1, unit: "M" },
          phase: "aqueous",
        },
      ],
      100,
    ),
  );

  it("matches the required balanced equation", () => {
    expect(result.balancedEquation).toBe("HCl + NaOH → NaCl + H2O");
  });

  it("is validated", () => {
    expect(result.validationStatus).toBe("validated");
    expect(result.reactionId).toBe("hcl-naoh-neutralization");
  });

  it("extent of reaction = 0.005 mol, no leftovers", () => {
    const xi = result.calculated.find((c) => c.label === "Extent of reaction ξ")!;
    expect(xi.quantity.value).toBeCloseTo(0.005, 10);
    expect(result.unreacted).toHaveLength(0);
    expect(result.limitingReagent!.moles).toBeCloseTo(0.005, 10);
  });

  it("produces 0.005 mol NaCl and 0.005 mol H2O", () => {
    expect(result.products.find((p) => p.formula === "NaCl")!.moles).toBeCloseTo(0.005, 10);
    expect(result.products.find((p) => p.formula === "H2O")!.moles).toBeCloseTo(0.005, 10);
  });

  it("pH = 7 at equivalence", () => {
    expect(result.ph!.value).toBe(7);
    expect(result.ph!.method).toMatch(/neutral/i);
  });

  it("temperature rise ≈ 0.68 °C (q = 57.1 kJ/mol × 0.005 mol = 285.5 J; 100 g × 4.18)", () => {
    // ΔT = 285.5 / (100 × 4.18) = 0.683 °C
    expect(result.temperatureC!.value).toBeCloseTo(25.68, 1);
    const dt = result.calculated.find((c) => c.label === "Temperature rise ΔT")!;
    expect(dt.quantity.value).toBeCloseTo(0.68, 1);
  });

  it("observation: temperature rise, no color change", () => {
    const keys = result.observations.map((o) => o.key);
    expect(keys).toContain("temperature-rise");
    expect(keys).toContain("color-unchanged");
  });

  it("is deterministic across runs", () => {
    const again = runSimulation(result.input);
    expect(again.balancedEquation).toBe(result.balancedEquation);
    expect(again.ph!.value).toBe(result.ph!.value);
    expect(again.temperatureC!.value).toBe(result.temperatureC!.value);
    // computedAt timestamp differs; strip it
    const strip = (r: typeof again) => ({ ...r, modelProvenance: { ...r.modelProvenance, computedAt: "" } });
    expect(JSON.stringify(strip(again))).toBe(JSON.stringify(strip(result)));
  });
});

describe("experiment 2: H2SO4 + NaOH neutralization", () => {
  // 25 mL × 0.1 M = 0.0025 mol H2SO4 (×2 protons = 0.005 mol H+);
  // 50 mL × 0.1 M = 0.005 mol NaOH → exact equivalence
  const result = runSimulation(
    input(
      [
        {
          compoundId: "h2so4",
          amount: { value: 0.0025, unit: "mol" },
          concentration: { value: 0.1, unit: "M" },
          phase: "aqueous",
        },
        {
          compoundId: "naoh",
          amount: { value: 0.005, unit: "mol" },
          concentration: { value: 0.1, unit: "M" },
          phase: "aqueous",
        },
      ],
      75,
    ),
  );

  it("balanced as H2SO4 + 2NaOH → Na2SO4 + 2H2O", () => {
    expect(result.balancedEquation).toBe("H2SO4 + 2NaOH → Na2SO4 + 2H2O");
  });

  it("ξ = 0.0025 mol, 0.005 mol H2O formed", () => {
    const xi = result.calculated.find((c) => c.label === "Extent of reaction ξ")!;
    expect(xi.quantity.value).toBeCloseTo(0.0025, 10);
    expect(result.products.find((p) => p.formula === "H2O")!.moles).toBeCloseTo(0.005, 10);
    expect(result.products.find((p) => p.formula === "Na2SO4")!.moles).toBeCloseTo(0.0025, 10);
  });

  it("pH = 7 at equivalence", () => {
    expect(result.ph!.value).toBe(7);
  });

  it("temperature rise ≈ 0.91 °C (q = 114.6 × 0.0025 = 286.5 J; 75 g × 4.18)", () => {
    // ΔT = 286.5 / (75 × 4.18) = 0.913
    expect(result.temperatureC!.value).toBeCloseTo(25.91, 1);
  });

  it("excess-base scenario → pH > 7", () => {
    const r = runSimulation(
      input(
        [
          { compoundId: "h2so4", amount: { value: 0.001, unit: "mol" }, phase: "aqueous" },
          { compoundId: "naoh", amount: { value: 0.004, unit: "mol" }, phase: "aqueous" },
        ],
        50,
      ),
    );
    // H+ = 0.002, OH− = 0.004 → excess OH− 0.002 mol / 0.05 L = 0.04 M
    // pOH = 1.398 → pH = 12.602
    expect(r.ph!.value).toBeCloseTo(12.6, 1);
  });
});

describe("experiment 3: AgNO3 + NaCl precipitation", () => {
  // 10 mL × 0.1 M = 0.001 mol each → 0.001 mol AgCl = 0.1433 g
  const result = runSimulation(
    input(
      [
        {
          compoundId: "agno3",
          amount: { value: 0.001, unit: "mol" },
          concentration: { value: 0.1, unit: "M" },
          phase: "aqueous",
        },
        {
          compoundId: "nacl",
          amount: { value: 0.001, unit: "mol" },
          concentration: { value: 0.1, unit: "M" },
          phase: "aqueous",
        },
      ],
      20,
    ),
  );

  it("balanced as AgNO3 + NaCl → AgCl(s) + NaNO3", () => {
    expect(result.balancedEquation).toBe("AgNO3 + NaCl → AgCl(s) + NaNO3");
  });

  it("0.001 mol AgCl precipitate ≈ 0.143 g", () => {
    const precip = result.calculated.find((c) => c.label === "AgCl precipitate mass")!;
    expect(precip.quantity.value).toBeCloseTo(0.143, 2);
    // independent check: 0.001 mol × (107.868 + 35.45) = 0.1433 g
    expect(precip.quantity.value).toBeCloseTo(0.001 * (107.8682 + 35.45), 4);
  });

  it("observation includes white precipitate", () => {
    expect(result.observations.map((o) => o.key)).toContain("precipitate-white");
  });

  it("ions fully consumed (no excess)", () => {
    expect(result.unreacted).toHaveLength(0);
    expect(result.limitingReagent!.moles).toBeCloseTo(0.001, 10);
  });

  it("excess NaCl scenario leaves unreacted NaCl", () => {
    const r = runSimulation(
      input(
        [
          { compoundId: "agno3", amount: { value: 0.001, unit: "mol" }, phase: "aqueous" },
          { compoundId: "nacl", amount: { value: 0.003, unit: "mol" }, phase: "aqueous" },
        ],
        40,
      ),
    );
    const leftover = r.unreacted.find((u) => u.formula === "NaCl");
    expect(leftover).toBeDefined();
    expect(leftover!.moles).toBeCloseTo(0.002, 10);
  });
});

describe("experiment 4: Zn + HCl metal-acid", () => {
  // 1 g Zn = 1/65.38 = 0.015295 mol; 50 mL × 1 M = 0.05 mol HCl
  // Zn needs 2×0.015295 = 0.03059 mol HCl ≤ 0.05 → Zn limiting
  const result = runSimulation(
    input(
      [
        { compoundId: "zn", amount: { value: 1, unit: "g" }, phase: "solid" },
        {
          compoundId: "hcl",
          amount: { value: 0.05, unit: "mol" },
          concentration: { value: 1, unit: "M" },
          phase: "aqueous",
        },
      ],
      50,
    ),
  );

  it("balanced as Zn + 2HCl → ZnCl2 + H2", () => {
    expect(result.balancedEquation).toBe("Zn + 2HCl → ZnCl2 + H2");
  });

  it("Zn is limiting; ξ = 0.015295 mol", () => {
    expect(result.limitingReagent!.formula).toBe("Zn");
    const xi = result.calculated.find((c) => c.label === "Extent of reaction ξ")!;
    expect(xi.quantity.value).toBeCloseTo(1 / 65.38, 6);
  });

  it("0.0153 mol H2 produced", () => {
    const h2 = result.products.find((p) => p.formula === "H2")!;
    expect(h2.moles).toBeCloseTo(1 / 65.38, 6);
  });

  it("HCl excess: 0.05 − 2×0.015295 = 0.01941 mol unreacted", () => {
    const hcl = result.unreacted.find((u) => u.formula === "HCl")!;
    expect(hcl.moles).toBeCloseTo(0.05 - 2 / 65.38, 6);
  });

  it("final pH from excess HCl ≈ 0.41 (0.01941 mol / 0.05 L = 0.388 M)", () => {
    // −log10(0.3882) = 0.411
    expect(result.ph!.value).toBeCloseTo(0.41, 1);
    expect(result.ph!.method).toMatch(/excess HCl/i);
  });

  it("temperature rise ≈ 11.3 °C (q = 153.9 × 0.015295 = 2353 J; 50 g × 4.18)", () => {
    // ΔT = 2353.9 / (50 × 4.18) = 11.26 → final ≈ 36.26 °C
    expect(result.temperatureC!.value).toBeCloseTo(36.26, 1);
  });

  it("H2 volume at final T, 1 atm ≈ 0.387 L", () => {
    // n = 0.015295, T = 36.26 °C = 309.41 K → V = nRT = 0.015295 × 0.082057 × 309.41
    const vol = result.calculated.find((c) => c.label.startsWith("H₂ volume"))!;
    const expected = (1 / 65.38) * 0.082057 * (25 + 11.26 + 273.15);
    expect(vol.quantity.value).toBeCloseTo(expected, 2);
    expect(vol.quantity.value).toBeCloseTo(0.387, 1);
  });

  it("observations include gas evolution and dissolving solid", () => {
    const keys = result.observations.map((o) => o.key);
    expect(keys).toContain("gas-evolved");
    expect(keys).toContain("solid-dissolved");
  });
});

describe("unsupported combinations are honestly reported", () => {
  it("reports no-reaction (properties only) for a non-reacting combination", () => {
    const r = runSimulation(
      input(
        [
          { compoundId: "nacl", amount: { value: 0.01, unit: "mol" }, phase: "aqueous" },
          { compoundId: "h2o", amount: { value: 0.5, unit: "mol" }, phase: "liquid" },
        ],
        100,
      ),
    );
    expect(r.validationStatus).toBe("no-reaction");
    expect(r.ph!.value).toBe(7);
    expect(r.balancedEquation).toBeUndefined();
    expect(r.warnings[0].message).toMatch(/curated|supported/i);
  });

  it("rejects invalid inputs", () => {
    const bad: ExperimentInput = {
      substances: [
        { compoundId: "hcl", amount: { value: -1, unit: "mol" }, phase: "aqueous" },
      ],
      temperatureC: 25,
      totalVolumeMl: 100,
      modelVersion: MODEL_VERSION,
    };
    const v = validateInput(bad);
    expect(v.ok).toBe(false);
    const r = runSimulation(bad);
    expect(r.validationStatus).toBe("not-modeled");
    expect(r.warnings.some((w) => w.message.includes("rejected"))).toBe(true);
  });

  it("rejects model version mismatch", () => {
    const v = validateInput({
      substances: [{ compoundId: "hcl", amount: { value: 1, unit: "mol" }, phase: "aqueous" }],
      temperatureC: 25,
      modelVersion: "chem-sim/0.0.0-old",
    });
    expect(v.ok).toBe(false);
    expect(v.errors.join(" ")).toMatch(/model/);
  });

  it("rejects aqueous above 100 °C", () => {
    const v = validateInput({
      substances: [{ compoundId: "hcl", amount: { value: 1, unit: "mol" }, phase: "aqueous" }],
      temperatureC: 150,
      modelVersion: MODEL_VERSION,
    });
    expect(v.ok).toBe(false);
  });
});

describe("registry equations all balance (atom conservation)", () => {
  it("balances every registered reaction equation", () => {
    for (const r of REACTIONS) {
      const b = balanceEquation(r.equation);
      expect(b.reactantCoefficients.length).toBe(r.reactants.length);
      expect(b.productCoefficients.length).toBe(r.products.length);
    }
  });

  it("registered coefficients match engine-balanced coefficients", () => {
    for (const r of REACTIONS) {
      const b = balanceEquation(r.equation);
      expect(b.reactantCoefficients).toEqual(r.reactants.map((s) => s.coefficient));
      expect(b.productCoefficients).toEqual(r.products.map((s) => s.coefficient));
    }
  });
});
