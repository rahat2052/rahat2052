/** Which forms a chemical can be added in, and the records of formed species. */
import { describe, expect, it } from "vitest";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { addModes, checkAddRequest, maxConcentrationM } from "@/engines/chemistry/reagents";
import { MODEL_VERSION, runSimulation } from "@/engines/chemistry/simulate";
import { isInsoluble, resolveSpecies, speciesByFormula } from "@/engines/chemistry/species";

const rec = (id: string) => COMPOUND_BY_ID[id];

describe("forms a chemical is offered in", () => {
  it.each([
    ["zn", ["solid"]],
    ["caco3", ["solid"]],
    ["sio2", ["solid"]],
    ["hcl", ["solution"]],
    ["nh3", ["solution"]],
    ["nacl-aq", ["solution"]],
    ["h2o", ["liquid"]],
    ["ethanol", ["liquid"]],
    ["phenolphthalein", ["liquid"]],
    ["naoh", ["solution", "solid"]],
    ["agno3", ["solution", "solid"]],
    ["caoh2", ["solid", "solution"]],
  ])("%s", (id, modes) => {
    expect(addModes(rec(id))).toEqual(modes);
  });

  it("every chemical on the shelf can be added somehow", () => {
    for (const c of COMPOUNDS) expect(addModes(c).length, c.id).toBeGreaterThan(0);
  });
});

describe("checks before adding", () => {
  it("accepts ordinary amounts", () => {
    expect(checkAddRequest(rec("hcl"), { mode: "solution", concentrationM: 0.1, volumeMl: 50 })).toBeNull();
    expect(checkAddRequest(rec("nacl"), { mode: "solution", concentrationM: 6, volumeMl: 20 })).toBeNull();
    expect(checkAddRequest(rec("zn"), { mode: "solid", solidValue: 1 })).toBeNull();
  });

  it.each([
    ["hcl", { mode: "solution", concentrationM: 0.1, volumeMl: 0 }, /volume greater than zero/],
    ["hcl", { mode: "solution", concentrationM: Number.NaN, volumeMl: 5 }, /concentration greater than zero/],
    ["zn", { mode: "solid", solidValue: -2 }, /amount greater than zero/],
    ["zn", { mode: "solution", concentrationM: 1, volumeMl: 5 }, /only be added as a solid/],
    ["hcl", { mode: "solution", concentrationM: 20, volumeMl: 5 }, /about 12 M/],
    ["nacl", { mode: "solution", concentrationM: 10, volumeMl: 5 }, /only up to about 6\.2 M/],
  ] as const)("refuses %s %o", (id, request, reason) => {
    const problem = checkAddRequest(rec(id), request);
    expect(problem?.en).toMatch(reason);
    expect(problem?.bn).toBeTruthy();
  });

  it("derives the highest concentration from the solubility on record", () => {
    // 36.0 g per 100 g of water ≈ 360 g/L ÷ 58.443 g/mol
    expect(maxConcentrationM(rec("nacl"))).toBeCloseTo(6.16, 2);
    expect(maxConcentrationM(rec("glucose"))).toBeCloseTo(5.05, 1);
  });
});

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
