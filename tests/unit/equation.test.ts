import { describe, expect, it } from "vitest";
import { balanceEquation, parseEquation, EquationError, verifyBalance } from "@/engines/chemistry/equation";

describe("equation parsing", () => {
  it("splits reactants and products", () => {
    const eq = parseEquation("HCl + NaOH → NaCl + H2O");
    expect(eq.reactants.map((s) => s.formula)).toEqual(["HCl", "NaOH"]);
    expect(eq.products.map((s) => s.formula)).toEqual(["NaCl", "H2O"]);
  });

  it("parses coefficients and phases", () => {
    const eq = parseEquation("Zn(s) + 2HCl(aq) → ZnCl2(aq) + H2(g)");
    expect(eq.reactants[1].coefficient).toBe(2);
    expect(eq.reactants[0].phase).toBe("s");
    expect(eq.products[1].phase).toBe("g");
  });

  it("rejects equations without arrows", () => {
    expect(() => parseEquation("HCl NaOH")).toThrow(EquationError);
  });
});

describe("equation balancing", () => {
  const cases: Array<[string, string, number[]]> = [
    ["HCl + NaOH → NaCl + H2O", "already balanced", [1, 1, 1, 1]],
    ["H2SO4 + NaOH → Na2SO4 + H2O", "diprotic neutralization", [1, 2, 1, 2]],
    ["AgNO3 + NaCl → AgCl + NaNO3", "precipitation", [1, 1, 1, 1]],
    ["Zn + HCl → ZnCl2 + H2", "metal-acid", [1, 2, 1, 1]],
    ["Fe + O2 → Fe2O3", "classic unbalanced", [4, 3, 2]],
    ["CH4 + O2 → CO2 + H2O", "combustion", [1, 2, 1, 2]],
    ["Al + O2 → Al2O3", "synthesis", [4, 3, 2]],
    ["KMnO4 + HCl → KCl + MnCl2 + H2O + Cl2", "redox", [2, 16, 2, 2, 8, 5]],
    ["NH3 + O2 → NO + H2O", "catalytic oxidation", [4, 5, 4, 6]],
    ["CaCO3 → CaO + CO2", "decomposition", [1, 1, 1]],
  ];

  for (const [equation, label, expected] of cases) {
    it(`balances ${label}: ${equation}`, () => {
      const r = balanceEquation(equation);
      const all = [...r.reactantCoefficients, ...r.productCoefficients];
      expect(all).toEqual(expected);
    });
  }

  it("verifies atom conservation on every balanced result", () => {
    for (const [equation] of cases) {
      const r = balanceEquation(equation);
      expect(() =>
        verifyBalance(r.parsed, r.reactantCoefficients, r.productCoefficients, equation),
      ).not.toThrow();
    }
  });

  it("balances ionic equations with charge conservation", () => {
    // Fe^2+ + MnO4- + H+ → Fe^3+ + Mn^2+ + H2O  (acidic medium)
    const r = balanceEquation("Fe^2+ + MnO4^- + H^+ → Fe^3+ + Mn^2+ + H2O");
    const all = [...r.reactantCoefficients, ...r.productCoefficients];
    expect(all.every((c) => Number.isInteger(c) && c > 0)).toBe(true);
    expect(() =>
      verifyBalance(r.parsed, r.reactantCoefficients, r.productCoefficients, "ionic"),
    ).not.toThrow();
  });

  it("produces deterministic output (same input → same coefficients)", () => {
    const a = balanceEquation("Fe + O2 → Fe2O3");
    const b = balanceEquation("Fe + O2 → Fe2O3");
    expect(a.reactantCoefficients).toEqual(b.reactantCoefficients);
    expect(a.productCoefficients).toEqual(b.productCoefficients);
  });

  it("rejects impossible equations", () => {
    // H2 → O2 cannot be balanced (H atoms only on left)
    expect(() => balanceEquation("H2 → O2")).toThrow(EquationError);
  });
});
