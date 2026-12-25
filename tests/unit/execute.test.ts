/**
 * The execution function: reads a container's contents, carries out every
 * supported reaction with the real amounts, and returns the new contents.
 * Expected numbers are worked out by hand in the comments.
 */
import { describe, expect, it } from "vitest";
import type { LabContent } from "@/domain/types";
import { amountToG, amountToMol, liquidMl } from "@/engines/bench/contents";
import { executeExperiment, type ExperimentOutcome } from "@/engines/chemistry/execute";
import { resolveSpecies } from "@/engines/chemistry/species";
import { reagent, solid } from "../helpers/mixtures";

/** Formula → moles of everything in the container. */
const inside = (o: ExperimentOutcome): Record<string, number> =>
  Object.fromEntries(
    o.contents.map((c) => [resolveSpecies(c.compoundId)!.formula, amountToMol(c)]),
  );
const find = (o: ExperimentOutcome, formula: string): LabContent | undefined =>
  o.contents.find((c) => resolveSpecies(c.compoundId)!.formula === formula);
const observed = (o: ExperimentOutcome) => o.result?.observations.map((x) => x.key) ?? [];
const calculated = (o: ExperimentOutcome, label: RegExp) =>
  o.result?.calculated.find((c) => label.test(c.label))?.quantity.value;
const equations = (o: ExperimentOutcome) => o.steps.map((s) => s.balancedEquation);

describe("experiment A: HCl + NaOH → NaCl + H2O", () => {
  it("equal amounts neutralise exactly and leave only salt water", () => {
    const o = executeExperiment([reagent("hcl", 0.005), reagent("naoh", 0.005)], 25);
    expect(o.status).toBe("reacted");
    expect(equations(o)).toEqual(["HCl + NaOH → NaCl + H2O"]);
    expect(Object.keys(inside(o)).sort()).toEqual(["H2O", "NaCl"]);
    expect(inside(o).NaCl).toBeCloseTo(0.005, 10);
    expect(liquidMl(o.contents)).toBe(100);
    expect(o.final?.ph?.value).toBe(7);
    // q = 57.1 kJ/mol × 0.005 mol = 285.5 J; ΔT = 285.5 / (100 g × 4.18) = 0.683 °C
    expect(o.temperatureC).toBeCloseTo(25.68, 2);
  });

  it("the limiting reagent decides how much forms and what is left", () => {
    // 0.010 mol HCl + 0.004 mol NaOH → 0.004 mol NaCl, 0.006 mol HCl in 100 mL
    const o = executeExperiment([reagent("hcl", 0.01), reagent("naoh", 0.004)], 25);
    expect(o.result?.limitingReagent).toEqual({ formula: "NaOH", moles: 0.004 });
    expect(inside(o).HCl).toBeCloseTo(0.006, 10);
    expect(inside(o).NaCl).toBeCloseTo(0.004, 10);
    expect(inside(o).NaOH).toBeUndefined();
    expect(o.final?.ph?.value).toBeCloseTo(-Math.log10(0.06), 6); // 1.22
  });

  it("a diprotic acid takes two hydroxides", () => {
    const o = executeExperiment([reagent("h2so4", 0.002), reagent("naoh", 0.004)], 25);
    expect(inside(o).Na2SO4).toBeCloseTo(0.002, 10);
    expect(o.final?.ph?.value).toBe(7);
  });
});

describe("experiment B: HCl + NaHCO3 → NaCl + H2O + CO2", () => {
  it("CO2 follows the acid when bicarbonate is in excess", () => {
    // 1.00 g / 84.007 g/mol = 0.011904 mol NaHCO3; 0.005 mol HCl limits.
    const o = executeExperiment([solid("nahco3", 1), reagent("hcl", 0.005)], 25);
    expect(o.gases).toEqual([{ formula: "CO2", moles: 0.005 }]);
    expect(find(o, "CO2")).toBeUndefined(); // it has left the vessel
    expect(inside(o).NaCl).toBeCloseTo(0.005, 10);
    expect(inside(o).NaHCO3).toBeCloseTo(1 / 84.007 - 0.005, 9);
    // V = nRT/P = 0.005 × 0.082057 × 298.15 = 0.122 L
    expect(calculated(o, /CO₂ volume/)).toBeCloseTo(0.122, 3);
    expect(observed(o)).toContain("gas-evolved");
    expect(observed(o)).not.toContain("solid-dissolved"); // some of it is left
  });

  it("CO2 follows the bicarbonate when the acid is in excess", () => {
    const o = executeExperiment([solid("nahco3", 0.42), reagent("hcl", 0.02, 100)], 25);
    const n = 0.42 / 84.007;
    expect(o.gases[0].moles).toBeCloseTo(n, 9);
    expect(inside(o).HCl).toBeCloseTo(0.02 - n, 9);
    expect(observed(o)).toContain("solid-dissolved");
    expect(o.result?.observations.find((x) => x.key === "solid-dissolved")?.params?.limiting).toBe(
      "NaHCO3",
    );
  });
});

describe("experiment C: AgNO3 + NaCl → AgCl + NaNO3", () => {
  it("precipitates the stoichiometric mass and keeps the excess dissolved", () => {
    // 0.002 mol AgNO3 + 0.005 mol NaCl → 0.002 mol AgCl × 143.32 g/mol = 0.2866 g
    const o = executeExperiment([reagent("agno3", 0.002, 20), reagent("nacl", 0.005, 50)], 25);
    const agcl = find(o, "AgCl")!;
    expect(agcl).toMatchObject({ phase: "solid", precipitate: true });
    expect(amountToG(agcl)).toBeCloseTo(0.2866, 3);
    expect(calculated(o, /AgCl precipitate mass/)).toBeCloseTo(0.2866, 4);
    expect(inside(o).NaNO3).toBeCloseTo(0.002, 10);
    expect(inside(o).NaCl).toBeCloseTo(0.003, 10);
    expect(inside(o).AgNO3).toBeUndefined();
    expect(observed(o)).toContain("precipitate-white");
  });

  it("nothing precipitates below the solubility product", () => {
    // [Ag⁺] = [Cl⁻] = 1e-6 M → Q = 1e-12, below Ksp(AgCl)
    const o = executeExperiment([reagent("agno3", 1e-7), reagent("nacl", 1e-7)], 25);
    expect(o.status).toBe("no-reaction");
    expect(observed(o)).toEqual([]);
    expect(o.result?.warnings.map((w) => w.message).join(" ")).toMatch(/Too dilute.*Ksp\(AgCl\)/);
  });

  it("dry solids do not react until there is water", () => {
    const dry = [solid("agno3", 1), solid("nacl", 1)];
    const o = executeExperiment(dry, 25);
    expect(o.status).toBe("no-reaction");
    expect(o.contents).toBe(dry); // untouched
    expect(o.result?.warnings.map((w) => w.message).join(" ")).toMatch(/dry/);
    expect(executeExperiment([...dry, reagent("h2o", 0, 50)], 25).status).toBe("reacted");
  });
});

describe("reaction detection in mixtures", () => {
  it("acid uses up the base before copper hydroxide can form", () => {
    const o = executeExperiment(
      [reagent("cuso4", 0.005), reagent("hcl", 0.01), reagent("naoh", 0.01)],
      25,
    );
    expect(equations(o)).toEqual(["HCl + NaOH → NaCl + H2O"]);
    expect(inside(o).CuSO4).toBeCloseTo(0.005, 10);
    // The solution stays blue, so it must not be called colourless.
    expect(observed(o)).not.toContain("color-unchanged");
    expect(o.final?.solutionColor?.name).toMatch(/blue/);
  });

  it("base left over after the acid goes on to precipitate copper", () => {
    const o = executeExperiment(
      [reagent("cuso4", 0.005), reagent("hcl", 0.004), reagent("naoh", 0.01)],
      25,
    );
    expect(equations(o)).toEqual([
      "HCl + NaOH → NaCl + H2O",
      "CuSO4 + 2NaOH → Cu(OH)2(s) + Na2SO4",
    ]);
    expect(inside(o)["Cu(OH)2"]).toBeCloseTo(0.003, 10); // (0.010 − 0.004) / 2
    expect(inside(o).CuSO4).toBeCloseTo(0.002, 10);
  });

  it("the report of several reactions describes the end state", () => {
    // 0.004 mol NaOH goes to HCl, 0.006 mol to copper: none is left.
    const { result, temperatureC } = executeExperiment(
      [reagent("cuso4", 0.005), reagent("hcl", 0.004), reagent("naoh", 0.01)],
      25,
    );
    expect(result?.followedBy?.map((r) => r.balancedEquation)).toEqual([
      "CuSO4 + 2NaOH → Cu(OH)2(s) + Na2SO4",
    ]);
    const amounts = (list?: Array<{ formula: string; moles: number }>) =>
      Object.fromEntries((list ?? []).map((x) => [x.formula, x.moles]));
    expect(amounts(result?.unreacted)).toEqual({ CuSO4: 0.002 });
    expect(amounts(result?.products)).toEqual({
      NaCl: 0.004,
      H2O: 0.004,
      "Cu(OH)2": 0.003,
      Na2SO4: 0.003,
    });
    expect(result?.graphSeries[0].points.map((p) => [p.label, p.y])).toContainEqual(["NaOH", 0]);
    // The heat comes from the neutralisation, and the note must say so.
    expect(result?.temperatureC).toMatchObject({ value: temperatureC });
    expect(result?.temperatureC?.method).toMatch(/Adiabatic mixing/);
  });

  it("a strong acid reacts before a weak one", () => {
    const o = executeExperiment(
      [reagent("ch3cooh", 0.005), reagent("hcl", 0.005), reagent("naoh", 0.005)],
      25,
    );
    expect(inside(o).CH3COOH).toBeCloseTo(0.005, 10);
    expect(inside(o).HCl).toBeUndefined();
  });

  it("two chloride sources both feed the same precipitate", () => {
    const o = executeExperiment(
      [reagent("agno3", 0.003), reagent("nacl", 0.001), reagent("kcl", 0.001)],
      25,
    );
    expect(o.steps).toHaveLength(2);
    expect(inside(o).AgCl).toBeCloseTo(0.002, 10);
    expect(inside(o).AgNO3).toBeCloseTo(0.001, 10);
  });

  it("both insoluble products of CuSO4 + Ba(OH)2 are reported", () => {
    const o = executeExperiment([reagent("cuso4", 0.005), reagent("baoh2", 0.005)], 25);
    expect(observed(o)).toEqual(["precipitate-blue", "precipitate-white"]);
    const mass = (key: string) =>
      o.result?.observations.find((x) => x.key === key)?.params?.massG;
    expect(mass("precipitate-blue")).toBeCloseTo(0.005 * 97.56, 2); // Cu(OH)2
    expect(mass("precipitate-white")).toBeCloseTo(0.005 * 233.39, 2); // BaSO4
  });

  it("calcium meets the water of any solution", () => {
    const o = executeExperiment(
      [{ compoundId: "ca", amount: { value: 0.002, unit: "mol" }, phase: "solid" }, reagent("nacl", 0.01)],
      25,
    );
    expect(equations(o)).toEqual(["Ca + 2H2O → Ca(OH)2 + H2"]);
    expect(o.gases).toEqual([{ formula: "H2", moles: 0.002 }]);
  });

  it("a strong acid sets a weak acid free from its salt", () => {
    // 0.004 mol HCl on 0.010 mol CH3COONa: a buffer with 0.006 : 0.004,
    // pH = 4.74 + log(0.006/0.004) = 4.92
    const o = executeExperiment([reagent("ch3coona", 0.01), reagent("hcl", 0.004)], 25);
    expect(inside(o).CH3COOH).toBeCloseTo(0.004, 10);
    expect(o.final?.ph?.value).toBeCloseTo(4.92, 1);
  });
});

describe("products take part in what happens next", () => {
  const next = (o: ExperimentOutcome, ...added: LabContent[]) =>
    executeExperiment([...o.contents, ...added], o.temperatureC);

  it("a dissolved product reacts with a later reagent", () => {
    const first = executeExperiment([reagent("h2so4", 0.002), reagent("koh", 0.004)], 25);
    expect(inside(first).K2SO4).toBeCloseTo(0.002, 10); // not on the shelf
    const second = next(first, reagent("bacl2", 0.001));
    expect(inside(second).BaSO4).toBeCloseTo(0.001, 10);
    expect(inside(second).K2SO4).toBeCloseTo(0.001, 10);
  });

  it("acid dissolves a hydroxide precipitate again", () => {
    const first = executeExperiment([reagent("cuso4", 0.002), reagent("naoh", 0.004)], 25);
    expect(inside(first)["Cu(OH)2"]).toBeCloseTo(0.002, 10);
    const second = next(first, reagent("hcl", 0.004));
    expect(inside(second)["Cu(OH)2"]).toBeUndefined();
    expect(inside(second).CuCl2).toBeCloseTo(0.002, 10);
  });

  it("AgCl does not form again from AgCl", () => {
    const first = executeExperiment([reagent("agno3", 0.001), reagent("nacl", 0.001)], 25);
    const second = next(first, reagent("nacl", 0.001));
    expect(second.steps).toHaveLength(0);
    expect(inside(second).AgCl).toBeCloseTo(0.001, 10);
  });
});

describe("unsupported combinations change nothing and say why", () => {
  it.each([
    ["cu", "hno3", /Oxidising-acid chemistry is not modeled/],
    ["cuso4", "nh3", /Ammonia turns this metal ion/],
    ["zncl2", "naoh", /Zn\(OH\)2 is poorly soluble/],
    ["cacl2", "na2so4", /More CaSO4 would form than dissolves/],
    ["cuso4", "ki", /oxidised to iodine/],
    ["al", "naoh", /dissolve in strong bases/],
  ])("%s + %s", (a, b, reason) => {
    const contents = [reagent(a, 0.01), reagent(b, 0.01)];
    const o = executeExperiment(contents, 25);
    expect(o.status).toBe("not-modeled");
    expect(o.contents).toBe(contents);
    expect(o.steps).toHaveLength(0);
    expect(o.result?.balancedEquation).toBeUndefined();
    expect(o.result?.warnings[0].message).toMatch(reason);
    expect(o.result?.warnings[0].messageBn).toBeTruthy();
  });

  it("quicklime with HCl: CaO + 2HCl → CaCl2 + H2O", () => {
    const o = executeExperiment([solid("cao", 0.5608), reagent("hcl", 0.02)], 25);
    expect(o.status).toBe("reacted");
    expect(equations(o).join(" ")).toMatch(/CaCl2/);
    expect(inside(o).CaCl2).toBeCloseTo(0.01, 5);
  });

  it("limewater: CO2 + Ca(OH)2 → CaCO3", () => {
    const o = executeExperiment([reagent("co2", 0.01), reagent("caoh2", 0.01)], 25);
    expect(o.status).toBe("reacted");
    expect(equations(o)[0]).toMatch(/CO2.*Ca\(OH\)2.*CaCO3/);
    expect(inside(o).CaCO3).toBeCloseTo(0.01, 5);
  });

  it("CO2 + NaOH → Na2CO3 + H2O", () => {
    const o = executeExperiment([reagent("co2", 0.01), reagent("naoh", 0.02)], 25);
    expect(o.status).toBe("reacted");
    expect(equations(o)[0]).toMatch(/CO2.*NaOH.*Na2CO3/);
    expect(inside(o).Na2CO3).toBeCloseTo(0.01, 5);
  });

  it("quicklime slakes: CaO + H2O → Ca(OH)2", () => {
    const o = executeExperiment([solid("cao", 0.5608), reagent("h2o", 0, 50)], 25);
    expect(o.status).toBe("reacted");
    expect(equations(o)[0]).toMatch(/CaO \+ H2O → Ca\(OH\)2/);
    expect(inside(o)["Ca(OH)2"]).toBeCloseTo(0.01, 6);
    expect(o.temperatureC).toBeGreaterThan(25);
  });

  it("an inert mixture is a plain no-reaction", () => {
    const o = executeExperiment([reagent("nacl", 0.01), reagent("kno3", 0.01)], 25);
    expect(o.status).toBe("no-reaction");
    expect(observed(o)).toEqual([]);
  });

  it("a supported reaction still runs, with a warning about the rest", () => {
    const o = executeExperiment(
      [reagent("hno3", 0.01), reagent("naoh", 0.004), solid("cu", 1)],
      25,
    );
    expect(equations(o)).toEqual(["HNO3 + NaOH → NaNO3 + H2O"]);
    expect(o.result?.warnings[0].message).toMatch(/reacts further in reality, but that is not modeled/);
  });
});

describe("temperature and dissolving", () => {
  it("heat of consecutive reactions adds up", () => {
    // 0.004 mol H2O from HCl + 0.002 mol from HNO3: 57.1 × 0.006 = 342.6 J in 150 g
    const o = executeExperiment(
      [reagent("hcl", 0.004), reagent("hno3", 0.002), reagent("naoh", 0.01)],
      20,
    );
    expect(o.steps).toHaveLength(2);
    expect(o.temperatureC).toBeCloseTo(20 + 342.6 / (150 * 4.18), 1);
    expect(o.result?.temperatureC?.value).toBeCloseTo(o.temperatureC, 6);
  });

  it("a mixture that would boil is held at 100 °C, with a warning", () => {
    const o = executeExperiment([reagent("hcl", 0.6), reagent("naoh", 0.6)], 25);
    expect(o.temperatureC).toBe(100);
    expect(o.result?.warnings[0].message).toMatch(/above 100 °C/);
  });

  it("a soluble reagent that is left over dissolves in the mixture", () => {
    // 0.005 mol HCl on 1 g (0.0119 mol) NaHCO3: the 0.0069 mol that stay go into solution.
    const o = executeExperiment([solid("nahco3", 1), reagent("hcl", 0.005)], 25);
    const left = o.contents.filter((c) => c.compoundId === "nahco3");
    expect(left).toHaveLength(1);
    expect(left[0].phase).toBe("aqueous");
    expect(amountToMol(left[0])).toBeCloseTo(1 / 84.007 - 0.005, 9);
  });

  it("without a reaction the contents stay exactly as they are", () => {
    const contents = [solid("nacl", 5), reagent("h2o", 0, 100)];
    expect(executeExperiment(contents, 25)).toMatchObject({ status: "no-reaction", temperatureC: 25 });
    expect(executeExperiment(contents, 25).contents).toBe(contents);
  });
});
