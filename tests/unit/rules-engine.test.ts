import { describe, it, expect } from "vitest";
import { runSimulation, MODEL_VERSION } from "@/engines/chemistry/simulate";
import { buildSaltFormula } from "@/engines/chemistry/rules/salt";
import { COMPOUNDS } from "@/data/compounds";
import type { ExperimentInput, SubstancePhase } from "@/domain/types";

/** Build an ExperimentInput the way the tests in experiments.test.ts do. */
function inp(
  parts: Array<{ id: string; mol?: number; phase?: SubstancePhase }>,
  totalVolumeMl = 100,
): ExperimentInput {
  return {
    substances: parts.map((p) => ({
      compoundId: p.id,
      amount: { value: p.mol ?? 0.005, unit: "mol" as const },
      phase: p.phase ?? ("aqueous" as SubstancePhase),
    })),
    temperatureC: 25,
    totalVolumeMl,
    modelVersion: MODEL_VERSION,
  };
}

/* ------------------------------------------------------------------ */
/* salt formula builder                                                */
/* ------------------------------------------------------------------ */

describe("salt formula builder (charge LCM)", () => {
  it("Na⁺ × Cl⁻ → NaCl", () => {
    expect(buildSaltFormula({ sym: "Na", charge: 1 }, { sym: "Cl", charge: -1 })?.formula).toBe(
      "NaCl",
    );
  });
  it("Ca²⁺ × Cl⁻ → CaCl2", () => {
    expect(buildSaltFormula({ sym: "Ca", charge: 2 }, { sym: "Cl", charge: -1 })?.formula).toBe(
      "CaCl2",
    );
  });
  it("Al³⁺ × SO₄²⁻ → Al2(SO4)3 with counts 2 and 3", () => {
    const s = buildSaltFormula({ sym: "Al", charge: 3 }, { sym: "SO4", charge: -2 });
    expect(s).toEqual({ formula: "Al2(SO4)3", nCat: 2, nAn: 3 });
  });
  it("Pb²⁺ × I⁻ → PbI2 with counts 1 and 2", () => {
    const s = buildSaltFormula({ sym: "Pb", charge: 2 }, { sym: "I", charge: -1 });
    expect(s).toEqual({ formula: "PbI2", nCat: 1, nAn: 2 });
  });
  it("NH₄⁺ × NO₃⁻ → NH4NO3", () => {
    expect(buildSaltFormula({ sym: "NH4", charge: 1 }, { sym: "NO3", charge: -1 })?.formula).toBe(
      "NH4NO3",
    );
  });
  it("Zn²⁺ × CH₃COO⁻ → Zn(CH3COO)2 (parentheses for polyatomic)", () => {
    expect(
      buildSaltFormula({ sym: "Zn", charge: 2 }, { sym: "CH3COO", charge: -1 })?.formula,
    ).toBe("Zn(CH3COO)2");
  });
  it("rejects same-sign charges", () => {
    expect(buildSaltFormula({ sym: "Na", charge: 1 }, { sym: "K", charge: 1 })).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* rule: acid–base neutralisation                                      */
/* ------------------------------------------------------------------ */

describe("rule — neutralisation (strong × strong)", () => {
  // Not in the curated registry (that has HCl+NaOH and KOH+HNO3).
  const r = runSimulation(inp([{ id: "hno3" }, { id: "naoh" }], 100));

  it("classifies as a validated reaction with a charge-built salt", () => {
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("HNO3 + NaOH → NaNO3 + H2O");
    expect(r.reactionId).toBe("rule-neut-hno3-naoh");
    expect(r.products.find((p) => p.formula === "NaNO3")!.phase).toBe("aq");
    expect(r.products.find((p) => p.formula === "H2O")!.phase).toBe("l");
  });

  it("ξ = 0.005 mol → pH 7.00 and ΔT from −57.1 kJ/mol H2O", () => {
    expect(r.ph!.value).toBe(7);
    const heat = r.calculated.find((c) => c.label === "Heat released")!;
    expect(heat.quantity.value).toBeCloseTo(0.286, 3); // 57.1 × 0.005
    expect(r.temperatureC!.value).toBeCloseTo(25.68, 1);
  });

  it("reports the standard neutralisation assumption as a limitation", () => {
    expect(r.limitations.join(" ")).toMatch(/−57\.1 kJ per mol H2O/);
  });
});

describe("rule — neutralisation parity with the curated H2SO4 case", () => {
  // Curated exp-2 uses H2SO4 + NaOH; KOH + H2SO4 is rule-generated.
  const r = runSimulation(inp([{ id: "h2so4", mol: 0.0025 }, { id: "koh", mol: 0.005 }], 75));

  it("balances as H2SO4 + 2KOH → K2SO4 + 2H2O with pH 7 and ΔT ≈ 0.91 °C", () => {
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("H2SO4 + 2KOH → K2SO4 + 2H2O");
    expect(r.ph!.value).toBe(7);
    expect(r.temperatureC!.value).toBeCloseTo(25.91, 1);
  });
});

describe("rule — neutralisation to a hydrolysing salt (Na3PO4)", () => {
  const r = runSimulation(inp([{ id: "h3po4", mol: 0.001 }, { id: "naoh", mol: 0.003 }], 100));

  it("forms Na3PO4 and the pH follows the PO4³⁻ hydrolysis Kb", () => {
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("H3PO4 + 3NaOH → Na3PO4 + 3H2O");
    // Kb(PO4³⁻) = Kw/Ka3 ≈ 0.021 → pH ≈ 12.2 at 0.01 M
    expect(r.ph!.value).toBeGreaterThan(11.5);
    expect(r.ph!.value).toBeLessThan(12.8);
    // weak pair → no enthalpy claim
    expect(r.calculated.some((c) => c.label === "Heat released")).toBe(false);
  });
});

describe("rule — ammonium-salt neutralisation releases NH3", () => {
  const r = runSimulation(inp([{ id: "nh4cl" }, { id: "naoh" }], 100));

  it("balances NH4Cl + NaOH → NaCl + H2O + NH3 with a basic pH", () => {
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("NH4Cl + NaOH → NaCl + H2O + NH3(aq)");
    expect(r.ph!.value).toBeGreaterThan(10); // NH3 weak base in solution
  });
});

/* ------------------------------------------------------------------ */
/* rule: carbonate + acid → CO2                                        */
/* ------------------------------------------------------------------ */

describe("rule — gas evolution (carbonate + acid)", () => {
  it("Na2CO3 + HNO3 → NaNO3 + H2O + CO2 (new pair, curated only has HCl)", () => {
    const r = runSimulation(inp([{ id: "na2co3" }, { id: "hno3", mol: 0.01 }], 100));
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("Na2CO3 + 2HNO3 → 2NaNO3 + H2O + CO2");
    expect(r.observations.some((o) => o.key === "gas-evolved")).toBe(true);
    const co2 = r.calculated.find((c) => c.label.includes("gas produced"))!;
    expect(co2.quantity.value).toBeCloseTo(0.005, 6); // ξ = 0.005 mol
    expect(r.products.find((p) => p.formula === "CO2")!.phase).toBe("g");
    expect(r.products.find((p) => p.formula === "H2O")!.phase).toBe("l");
    expect(r.products.find((p) => p.formula === "NaNO3")!.phase).toBe("aq");
  });

  it("solid CaCO3 + HBr → CaBr2 + H2O + CO2", () => {
    const r = runSimulation(
      inp([{ id: "caco3", phase: "solid" }, { id: "hbr", mol: 0.01 }], 100),
    );
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("CaCO3 + 2HBr → CaBr2 + H2O + CO2");
    expect(r.observations.some((o) => o.key === "gas-evolved")).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* rule: precipitation (Q > Ksp)                                       */
/* ------------------------------------------------------------------ */

describe("rule — precipitation with exponents in Q", () => {
  it("KI + Pb(NO3)2 → PbI2(s) (yellow) via Q = [Pb²⁺][I⁻]² > Ksp", () => {
    const r = runSimulation(inp([{ id: "ki" }, { id: "pbno32" }], 100));
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toContain("PbI2(s)");
    expect(r.observations.some((o) => o.key === "precipitate-yellow")).toBe(true);
    const mass = r.calculated.find((c) => c.label.includes("precipitate mass"))!;
    expect(mass.quantity.value).toBeGreaterThan(0); // 0.0025 mol × 461 g/mol ≈ 1.15 g
  });

  it("does NOT precipitate below Ksp — honest no-reaction instead", () => {
    const r = runSimulation(
      inp([{ id: "ki", mol: 1e-4 }, { id: "pbno32", mol: 1e-4 }], 100),
    );
    // Q = (1e-3)(1e-3)² = 1e-9 < 9.8e-9 → no rule applies at all
    expect(r.validationStatus).toBe("no-reaction");
    expect(r.warnings[0].message).toMatch(/curated reaction list/);
  });

  it("AgNO3 + NaBr → AgBr (pale yellow)", () => {
    const r = runSimulation(inp([{ id: "agno3" }, { id: "nabr" }], 100));
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toContain("AgBr(s)");
    expect(r.observations.some((o) => o.key === "precipitate-yellow")).toBe(true);
  });

  it("FeCl3 + NaOH → Fe(OH)3(s) with a brown precipitate observation", () => {
    const r = runSimulation(inp([{ id: "fecl3" }, { id: "naoh" }], 100));
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toContain("Fe(OH)3(s)");
    expect(r.observations.some((o) => o.key === "precipitate-brown")).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* rule: metal + acid / metal + water                                  */
/* ------------------------------------------------------------------ */

describe("rule — metal + dilute acid → H2", () => {
  it("Al + HBr → AlBr3 + H2 with ΔH from ΔHf°(Al³⁺ aq) = −531 kJ/mol", () => {
    const r = runSimulation(inp([{ id: "al", phase: "solid" }, { id: "hbr" }], 100));
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("2Al + 6HBr → 2AlBr3 + 3H2");
    // metal–acid branch reports the adiabatic rise: q = 1062 × ξ × 1000 J,
    // ξ = 0.005/6 → q = 885 J → ΔT = 885 / (100 × 4.18) ≈ 2.12 °C
    const dT = r.calculated.find((c) => c.label === "Temperature rise ΔT")!;
    expect(dT.quantity.value).toBeCloseTo(2.12, 1);
    expect(r.temperatureC!.value).toBeCloseTo(27.12, 1);
    const gas = r.calculated.find((c) => c.label.includes("gas produced"))!;
    expect(gas.quantity.value).toBeCloseTo(0.0025, 6); // 3 × ξ
    // excess HBr consumed exactly → pH comes from Al³⁺ hydrolysis (acidic)
    expect(r.ph!.value).toBeGreaterThan(2);
    expect(r.ph!.value).toBeLessThan(5);
  });

  it("Ni + H2SO4 → NiSO4 + H2 (dilute non-oxidising acid)", () => {
    const r = runSimulation(inp([{ id: "ni", phase: "solid" }, { id: "h2so4" }], 100));
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("Ni + H2SO4 → NiSO4 + H2");
    // ΔH per event = −54 kJ (ΔHf° Ni²⁺); ξ = 0.005 → q = 270 J → ΔT ≈ 0.65 °C
    const dT = r.calculated.find((c) => c.label === "Temperature rise ΔT")!;
    expect(dT.quantity.value).toBeCloseTo(0.65, 1);
  });
});

describe("rule — metal + cold water", () => {
  it("Na + H2O → NaOH + H2 with exothermic heat and a basic pH", () => {
    const r = runSimulation(
      inp([{ id: "na", phase: "solid" }, { id: "h2o", phase: "liquid", mol: 0.01 }], 100),
    );
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("2Na + 2H2O → 2NaOH + H2");
    // ΔH = −366.6 kJ per 2Na event; ξ = 0.0025 → q = 916.5 J → ΔT ≈ 2.19 °C
    const dT = r.calculated.find((c) => c.label === "Temperature rise ΔT")!;
    expect(dT.quantity.value).toBeCloseTo(2.19, 1);
    expect(r.ph!.value).toBeGreaterThan(12);
    expect(r.observations.some((o) => o.key === "gas-evolved")).toBe(true);
  });

  it("Ca + H2O → Ca(OH)2 + H2 with no enthalpy claim", () => {
    const r = runSimulation(
      inp([{ id: "ca", phase: "solid" }, { id: "h2o", phase: "liquid", mol: 0.01 }], 100),
    );
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("Ca + 2H2O → Ca(OH)2 + H2");
    expect(r.calculated.some((c) => c.label === "Heat released")).toBe(false);
    expect(r.calculated.some((c) => c.label.includes("gas produced"))).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* rule: single displacement                                           */
/* ------------------------------------------------------------------ */

describe("rule — single displacement (activity series)", () => {
  it("Ni + CuSO4 → NiSO4 + Cu (educational approximation)", () => {
    const r = runSimulation(inp([{ id: "ni", phase: "solid" }, { id: "cuso4" }], 100));
    expect(r.validationStatus).toBe("educational-approximation");
    expect(r.balancedEquation).toBe("Ni + CuSO4 → NiSO4 + Cu");
  });

  it("Mg + ZnCl2 → MgCl2 + Zn", () => {
    const r = runSimulation(inp([{ id: "mg", phase: "solid" }, { id: "zncl2" }], 100));
    expect(r.validationStatus).toBe("educational-approximation");
    expect(r.balancedEquation).toBe("Mg + ZnCl2 → MgCl2 + Zn");
  });

  it("Cu + AgNO3 → Cu(NO3)2 + 2Ag", () => {
    const r = runSimulation(inp([{ id: "cu", phase: "solid" }, { id: "agno3" }], 100));
    expect(r.validationStatus).toBe("educational-approximation");
    expect(r.balancedEquation).toBe("Cu + 2AgNO3 → Cu(NO3)2 + 2Ag");
  });
});

/* ------------------------------------------------------------------ */
/* honest fallbacks                                                    */
/* ------------------------------------------------------------------ */

describe("honest fallbacks (not-modeled / no-reaction)", () => {
  it("Na + HCl → explicit not-modeled (alkali metal pathway)", () => {
    const r = runSimulation(inp([{ id: "na", phase: "solid" }, { id: "hcl" }], 100));
    expect(r.validationStatus).toBe("not-modeled");
    expect(r.warnings[0].message).toMatch(/Alkali-metal chemistry is not modeled/);
  });

  it("Zn + HNO3 → explicit not-modeled (oxidising acid gives NOx, not H2)", () => {
    const r = runSimulation(inp([{ id: "zn", phase: "solid" }, { id: "hno3" }], 100));
    expect(r.validationStatus).toBe("not-modeled");
    expect(r.warnings[0].message).toMatch(/Oxidising-acid chemistry is not modeled/);
  });

  it("Cu + NaCl → no-reaction with the curated-list honesty message", () => {
    const r = runSimulation(inp([{ id: "cu", phase: "solid" }, { id: "nacl" }], 100));
    expect(r.validationStatus).toBe("no-reaction");
    expect(r.warnings[0].message).toMatch(/curated reaction list/);
  });

  it("curated reactions still win over the rules (subset match)", () => {
    const r = runSimulation(
      inp([{ id: "hcl" }, { id: "naoh" }, { id: "zn", phase: "solid" }], 100),
    );
    expect(r.reactionId).toBe("hcl-naoh-neutralization");
    expect(r.balancedEquation).toBe("HCl + NaOH → NaCl + H2O");
  });
});

/* ------------------------------------------------------------------ */
/* pairwise sweep (Phase 1 acceptance)                                 */
/* ------------------------------------------------------------------ */

describe("pairwise sweep — every pair of inventory chemicals is classified", () => {
  it(
    "68 × 67 / 2 pairs → validated | educational-approximation | no-reaction | not-modeled",
    () => {
      const allowed = new Set([
        "validated",
        "educational-approximation",
        "no-reaction",
        "not-modeled",
      ]);
      const ids = COMPOUNDS.map((c) => c.id);
      let pairs = 0;
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          const a = COMPOUNDS[i];
          const b = COMPOUNDS[j];
          const r = runSimulation({
            substances: [a, b].map((c) => ({
              compoundId: c.id,
              amount: { value: 0.01, unit: "mol" as const },
              phase: (c.metal
                ? "solid"
                : c.formula === "H2O"
                  ? "liquid"
                  : "aqueous") as SubstancePhase,
            })),
            temperatureC: 25,
            totalVolumeMl: 100,
            modelVersion: MODEL_VERSION,
          });
          expect(
            allowed.has(r.validationStatus),
            `${a.id} + ${b.id} → ${r.validationStatus}`,
          ).toBe(true);
          expect(Array.isArray(r.limitations), `${a.id} + ${b.id} limitations`).toBe(true);
          pairs++;
        }
      }
      expect(pairs).toBe((ids.length * (ids.length - 1)) / 2);
    },
    120000,
  );
});
