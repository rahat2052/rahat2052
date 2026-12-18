import { describe, expect, it } from "vitest";
import { parseFormula, FormulaParseError, combineComposition } from "@/engines/chemistry/formula";
import { molarMass, molarMassValue } from "@/engines/chemistry/molar-mass";

describe("formula parser", () => {
  it("parses simple formulas", () => {
    expect(parseFormula("H2O").composition).toEqual({ H: 2, O: 1 });
    expect(parseFormula("NaCl").composition).toEqual({ Na: 1, Cl: 1 });
    expect(parseFormula("CO2").composition).toEqual({ C: 1, O: 2 });
  });

  it("parses parentheses with nesting", () => {
    expect(parseFormula("Ca(OH)2").composition).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseFormula("Al2(SO4)3").composition).toEqual({ Al: 2, S: 3, O: 12 });
    expect(parseFormula("Mg(NO3)2·6H2O").composition).toEqual({
      Mg: 1,
      N: 2,
      O: 12,
      H: 12,
    });
  });

  it("parses hydrates", () => {
    const p = parseFormula("CuSO4·5H2O");
    expect(p.hydrateWater).toBe(5);
    expect(p.composition).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
  });

  it("parses ion charges", () => {
    expect(parseFormula("SO4^2-").charge).toBe(-2);
    expect(parseFormula("NH4^+").charge).toBe(1);
    expect(parseFormula("Fe^3+").charge).toBe(3);
    expect(parseFormula("Na+").charge).toBe(1);
    expect(parseFormula("Cl-").charge).toBe(-1);
  });

  it("rejects invalid input", () => {
    expect(() => parseFormula("")).toThrow(FormulaParseError);
    expect(() => parseFormula("H2O(")).toThrow(FormulaParseError);
    expect(() => parseFormula("2H2O")).toThrow(FormulaParseError); // leading digit not allowed
    expect(() => parseFormula("h2o")).toThrow(FormulaParseError); // lowercase start
  });

  it("combines compositions with coefficients", () => {
    const combined = combineComposition([
      { formula: parseFormula("HCl"), coefficient: 2 },
      { formula: parseFormula("Zn"), coefficient: 1 },
    ]);
    expect(combined).toEqual({ H: 2, Cl: 2, Zn: 1 });
  });
});

describe("molar mass", () => {
  // Reference values from CRC Handbook / IUPAC standard atomic weights
  it("computes H2O = 18.015 g/mol", () => {
    expect(molarMassValue("H2O")).toBeCloseTo(18.015, 3);
  });

  it("computes NaCl ≈ 58.44 g/mol (CRC 58.443 within dataset-weight tolerance)", () => {
    // Dataset: Na 22.98976928 + Cl 35.45 = 58.4398; CRC lists 58.443.
    expect(molarMassValue("NaCl")).toBeCloseTo(58.44, 2);
    expect(Math.abs(molarMassValue("NaCl") - 58.443)).toBeLessThan(0.01);
  });

  it("computes H2SO4 ≈ 98.07 g/mol (CRC 98.079 within dataset-weight tolerance)", () => {
    // Dataset: 2(1.008) + 32.06 + 4(15.999) = 98.072; CRC lists 98.079.
    expect(molarMassValue("H2SO4")).toBeCloseTo(98.07, 1);
    expect(Math.abs(molarMassValue("H2SO4") - 98.079)).toBeLessThan(0.01);
  });

  it("computes C6H12O6 = 180.156 g/mol", () => {
    expect(molarMassValue("C6H12O6")).toBeCloseTo(180.156, 2);
  });

  it("computes Ca(OH)2 = 74.093 g/mol", () => {
    expect(molarMassValue("Ca(OH)2")).toBeCloseTo(74.093, 2);
  });

  it("computes AgNO3 = 169.87 g/mol", () => {
    expect(molarMassValue("AgNO3")).toBeCloseTo(169.87, 1);
  });

  it("computes Zn = 65.38 g/mol", () => {
    expect(molarMassValue("Zn")).toBeCloseTo(65.38, 2);
  });

  it("provides a breakdown", () => {
    const r = molarMass("H2O");
    expect(r.breakdown).toHaveLength(2);
    expect(r.breakdown.map((b) => b.symbol).sort()).toEqual(["H", "O"]);
    const sum = r.breakdown.reduce((a, b) => a + b.subtotal, 0);
    expect(sum).toBeCloseTo(r.molarMassGmol, 10);
  });

  it("throws on unknown elements", () => {
    expect(() => molarMass("Xx2")).toThrow(/unavailable/i);
  });
});
