/** Records of species that only appear as reaction products. */
import { describe, expect, it } from "vitest";
import { COMPOUNDS } from "@/data/compounds";
import { MODEL_VERSION, runSimulation } from "@/engines/chemistry/simulate";
import { isInsoluble, resolveSpecies, speciesByFormula } from "@/engines/chemistry/species";

describe("species formed by reactions", () => {
  it.each([
    ["AgCl", "Silver chloride", 143.32],
    ["Cu(OH)2", "Copper(II) hydroxide", 97.56],
    ["Fe2(SO4)3", "Iron(III) sulfate", 399.87],
    ["CH3COOK", "Potassium acetate", 98.14],
    ["K2SO4", "Potassium sulfate", 174.25],
    ["Ag", "Silver", 107.87],
  ])("%s is %s", (formula, name, molarMass) => {
    const s = speciesByFormula(formula)!;
    expect(s.id).toBe(`formed:${formula}`);
    expect(s.name).toBe(name);
    expect(s.nameBn).toBeTruthy();
    expect(s.molarMassGmol).toBeCloseTo(molarMass, 1);
    expect(resolveSpecies(s.id)).toBe(s);
  });

  it("uses the inventory record when there is one", () => {
    expect(speciesByFormula("NaCl")?.id).toBe("nacl");
    expect(speciesByFormula("CH3COONa")?.id).toBe("ch3coona");
  });

  it("tells soluble from insoluble", () => {
    const insoluble = ["AgCl", "BaSO4", "PbI2", "Cu(OH)2", "CaCO3", "Zn(OH)2"];
    const soluble = ["NaNO3", "K2SO4", "CuCl2", "Ca(OH)2", "PbCl2"];
    for (const f of insoluble) expect(isInsoluble(speciesByFormula(f)!), f).toBe(true);
    for (const f of soluble) expect(isInsoluble(speciesByFormula(f)!), f).toBe(false);
  });

  it("covers every product of every pair in the inventory", () => {
    const unnamed: string[] = [];
    for (let i = 0; i < COMPOUNDS.length; i++) {
      for (let j = i + 1; j < COMPOUNDS.length; j++) {
        const result = runSimulation({
          substances: [COMPOUNDS[i], COMPOUNDS[j]].map((c) => ({
            compoundId: c.id,
            amount: { value: 0.01, unit: "mol" as const },
            phase: c.metal ? ("solid" as const) : ("aqueous" as const),
          })),
          temperatureC: 25,
          totalVolumeMl: 100,
          modelVersion: MODEL_VERSION,
        });
        for (const p of result.products) {
          const s = speciesByFormula(p.formula);
          if (p.formula === "H2") continue; // leaves as gas, never stored
          if (!s?.molarMassGmol || s.name === p.formula) unnamed.push(p.formula);
        }
      }
    }
    expect([...new Set(unnamed)]).toEqual([]);
  });
});
