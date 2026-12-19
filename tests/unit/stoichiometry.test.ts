import { describe, expect, it } from "vitest";
import {
  balanceEquation,
} from "@/engines/chemistry/equation";
import {
  limitingReagent,
  molesToMass,
  massToMoles,
  molesToParticles,
  particlesToMoles,
  molarity,
  molesFromMolarity,
  dilution,
  theoreticalYieldG,
  percentageYield,
} from "@/engines/chemistry/stoichiometry";

function rxn(equation: string) {
  const b = balanceEquation(equation);
  return {
    parsed: b.parsed,
    reactantCoefficients: b.reactantCoefficients,
    productCoefficients: b.productCoefficients,
  };
}

describe("mole conversions", () => {
  // Reference: H2O = 18.015 g/mol (dataset weights)
  it("moles ↔ mass", () => {
    expect(molesToMass(1, "H2O")).toBeCloseTo(18.015, 3);
    expect(massToMoles(18.015, "H2O")).toBeCloseTo(1, 6);
  });

  it("moles ↔ particles", () => {
    expect(molesToParticles(1)).toBeCloseTo(6.02214076e23, 15);
    expect(particlesToMoles(6.02214076e23)).toBeCloseTo(1, 12);
    expect(molesToParticles(2)).toBeCloseTo(1.204428152e24, 14);
  });

  it("round-trips mass → moles → mass", () => {
    const m = massToMoles(5, "NaCl");
    expect(molesToMass(m, "NaCl")).toBeCloseTo(5, 10);
  });
});

describe("molarity and dilution", () => {
  it("computes molarity", () => {
    expect(molarity(0.5, 2)).toBeCloseTo(0.25, 10);
    expect(molarity(2, 0.5)).toBeCloseTo(4, 10);
  });

  it("rejects non-positive volume", () => {
    expect(() => molarity(1, 0)).toThrow();
  });

  it("moles from molarity × volume", () => {
    expect(molesFromMolarity(0.1, 0.05)).toBeCloseTo(0.005, 10);
  });

  it("solves C1V1 = C2V2 for V2", () => {
    // 12 M × 5 mL diluted to 0.24 M → V2 = 250 mL
    const r = dilution({ c1: 12, v1: 5, c2: 0.24 });
    expect(r.v2).toBeCloseTo(250, 8);
  });

  it("solves for C2", () => {
    const r = dilution({ c1: 6, v1: 10, v2: 100 });
    expect(r.c2).toBeCloseTo(0.6, 10);
  });

  it("solves for V1", () => {
    const r = dilution({ c2: 0.1, v2: 500, c1: 5 });
    expect(r.v1).toBeCloseTo(10, 8);
  });

  it("requires exactly three known values", () => {
    expect(() => dilution({ c1: 1, v1: 1 })).toThrow(/exactly three/);
    expect(() => dilution({ c1: 1, v1: 1, c2: 2, v2: 2 })).toThrow(/exactly three/);
  });
});

describe("limiting reagent", () => {
  it("H2: N2 + 3H2 → 2NH3 with 1 mol N2 and 3 mol H2 → exact stoichiometry", () => {
    const r = limitingReagent(rxn("N2 + H2 → NH3"), { N2: 1, H2: 3 });
    expect(r.extentOfReaction).toBeCloseTo(1, 10);
    expect(r.productMoles.find((p) => p.formula === "NH3")!.moles).toBeCloseTo(2, 10);
    expect(r.unreacted.every((u) => u.moles < 1e-10)).toBe(true);
  });

  it("identifies H2 as limiting with 1 mol N2 and 2 mol H2", () => {
    const r = limitingReagent(rxn("N2 + H2 → NH3"), { N2: 1, H2: 2 });
    expect(r.limitingFormula).toBe("H2");
    expect(r.extentOfReaction).toBeCloseTo(2 / 3, 10);
    expect(r.productMoles.find((p) => p.formula === "NH3")!.moles).toBeCloseTo(4 / 3, 10);
    // N2 leftover: 1 − (2/3) = 1/3
    const leftover = r.unreacted.find((u) => u.formula === "N2")!;
    expect(leftover.moles).toBeCloseTo(1 / 3, 10);
  });

  it("Zn + 2HCl → ZnCl2 + H2: 0.0153 mol Zn vs 0.05 mol HCl → Zn limiting", () => {
    const r = limitingReagent(rxn("Zn + HCl → ZnCl2 + H2"), {
      Zn: 0.0153,
      HCl: 0.05,
    });
    expect(r.limitingFormula).toBe("Zn");
    expect(r.extentOfReaction).toBeCloseTo(0.0153, 10);
    const h2 = r.productMoles.find((p) => p.formula === "H2")!;
    expect(h2.moles).toBeCloseTo(0.0153, 10);
    const hclLeft = r.unreacted.find((u) => u.formula === "HCl")!;
    expect(hclLeft.moles).toBeCloseTo(0.05 - 0.0306, 10);
  });

  it("throws when a reactant amount is missing", () => {
    expect(() => limitingReagent(rxn("N2 + H2 → NH3"), { N2: 1 })).toThrow(/Missing/);
  });

  it("zero moles → zero extent", () => {
    const r = limitingReagent(rxn("N2 + H2 → NH3"), { N2: 0, H2: 3 });
    expect(r.extentOfReaction).toBe(0);
  });
});

describe("yield calculations", () => {
  it("theoretical yield of NH3 from 1 mol N2 + 3 mol H2", () => {
    const g = theoreticalYieldG(rxn("N2 + H2 → NH3"), { N2: 1, H2: 3 }, "NH3");
    // NH3 = 14.007 + 3(1.008) = 17.031 g/mol × 2 mol = 34.062 g
    expect(g).toBeCloseTo(34.062, 2);
  });

  it("percentage yield", () => {
    expect(percentageYield(17, 34)).toBeCloseTo(50, 8);
    expect(percentageYield(34, 34)).toBeCloseTo(100, 8);
    expect(() => percentageYield(1, 0)).toThrow();
  });
});
