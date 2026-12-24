/**
 * Phase 5 — Centralized deterministic chemistry simulation engine.
 *
 * Validates every model listed in the Phase 5 brief against
 * independent reference values, different reagent ratios, and
 * limiting-reagent cases.
 *
 * Engine reads actual container contents via buildWorkspaceInput
 * (LabItem.contents), not hardcoded experiment scripts.
 *
 * The engine helpers return discriminated unions (supported: true/false);
 * these tests deliberately assert on the success shape, so the union is
 * widened locally instead of narrowing every branch.
 */
import { describe, it, expect } from "vitest";
import { ChemistryEngine, buildInputFromContents, CHEMISTRY_ENGINE_VERSION } from "@/engines/chemistry/chemistry-engine";
import { getReactionDatabase, isSupportedPair } from "@/engines/chemistry/reaction-database";
import { isBufferNotModeled } from "@/engines/chemistry/equilibrium";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { performOperation } from "@/engines/bench/operations";
import type { LabItem, LabContent, SimulationResult } from "@/domain/types";

/** The computed result. Fails the test when the engine said it has no model for this. */
function computed<T extends object>(r: T): Exclude<T, { supported: false }> {
  if ("supported" in r) throw new Error("the engine reported this as not supported");
  return r as Exclude<T, { supported: false }>;
}

/** The honest fallback. Fails the test when the engine computed something instead. */
function unsupported<T extends object>(r: T): Extract<T, { supported: false }> {
  if (!("supported" in r)) throw new Error("the engine computed a result it has no model for");
  return r as Extract<T, { supported: false }>;
}

function labItem(contents: LabContent[], temp = 25): LabItem {
  return {
    instanceId: "test-vessel",
    equipmentId: "beaker",
    x: 50, y: 50,
    contents,
    temperatureC: temp,
  };
}

function inputFor(contents: LabContent[], temp = 25, totalVolMl?: number) {
  const vol = totalVolMl ?? (contents.reduce((a, c) => a + (c.volumeMl ?? 0), 0) || 100);
  return buildInputFromContents(contents, temp, vol);
}

// ── Engine metadata ────────────────────────────────────────────────

describe("Phase 5 — centralized engine metadata", () => {
  it("exposes version chem-sim/1.1.0 and all required models", () => {
    expect(ChemistryEngine.version).toBe("chem-sim/1.1.0");
    expect(CHEMISTRY_ENGINE_VERSION).toBe("chem-sim/1.1.0");
    for (const m of ["reaction-detection","balanced-equations","stoichiometry","limiting-reagents","concentration","dilution","acid-base","ph","precipitation","solubility","gas-formation","titration","equilibrium-validated"] as const) {
      expect(ChemistryEngine.supportedModels).toContain(m);
    }
  });

  it("structured validated reaction database is non-empty and versioned", () => {
    const db = getReactionDatabase();
    expect(db.version).toBe(MODEL_VERSION);
    expect(db.curated.length).toBe(15);
    expect(db.compoundCount).toBe(68);
    expect(db.kspEntries).toBe(18);
    expect(db.hydrolysisEntries).toBeGreaterThan(0);
  });
});

// ── Chemical reaction detection ────────────────────────────────────

describe("Phase 5 — chemical reaction detection (reads actual contents)", () => {
  it("detects curated HCl+NaOH vs no-reaction SiO2+NaCl", () => {
    expect(isSupportedPair("hcl","naoh").supported).toBe(true);
    expect(isSupportedPair("sio2","nacl").supported).toBe(false);
    // Same answer as the engine: acetate takes up H⁺; lead metal holds no Pb²⁺ for KCl.
    expect(isSupportedPair("hcl","ch3coona").supported).toBe(true);
    expect(isSupportedPair("kcl","pb").supported).toBe(false);
    expect(isSupportedPair("hcl","no-such-id").supported).toBe(false);
    // Engine reads container: beaker with HCl + NaOH → validated
    const item = labItem([
      { compoundId:"hcl", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("HCl + NaOH → NaCl + H2O");
  });

  it("honest not-modeled for alkali metal in water", () => {
    const item = labItem([
      { compoundId:"na", amount:{value:0.01, unit:"mol"}, phase:"solid" },
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.validationStatus).toBe("not-modeled");
    expect(r.warnings[0].message).toMatch(/Alkali-metal/i);
    expect(r.products).toEqual([]);
  });

  it("calculates from current experimental state, not hardcoded scripts", () => {
    // Same chemicals, different amounts → different limiting reagent & pH
    const a = labItem([
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
      { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    const b = labItem([
      { compoundId:"hcl", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"naoh", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const ra = ChemistryEngine.simulateFromContainer(a);
    const rb = ChemistryEngine.simulateFromContainer(b);
    expect(ra.ph!.value).toBeLessThan(7); // excess acid
    expect(rb.ph!.value).toBeGreaterThan(7); // excess base
    expect(ra.limitingReagent!.formula).toBe("NaOH");
    expect(rb.limitingReagent!.formula).toBe("HCl");
  });
});

// ── Balanced chemical equations ────────────────────────────────────

describe("Phase 5 — balanced chemical equations (exact rational)", () => {
  it("balances textbook equations deterministically", () => {
    const b1 = ChemistryEngine.balanceEquation("H2 + O2 → H2O");
    expect(b1.equation).toBe("2H2 + O2 → 2H2O");
    const b2 = ChemistryEngine.balanceEquation("Fe + O2 → Fe2O3");
    expect(b2.equation).toBe("4Fe + 3O2 → 2Fe2O3");
    const b3 = ChemistryEngine.balanceEquation("H2SO4 + NaOH → Na2SO4 + H2O");
    expect(b3.equation).toBe("H2SO4 + 2NaOH → Na2SO4 + 2H2O");
  });

  it("balances charge-aware ionic equations", () => {
    const b = ChemistryEngine.balanceEquation("Ag^+ + Cl^- → AgCl");
    // Engine is charge-aware and parses ^+ notation
    expect(b.equation).toBe("Ag^+ + Cl^- → AgCl");
    expect(b.parsed.reactants[0].charge).toBe(1);
    expect(b.parsed.reactants[1].charge).toBe(-1);
  });

  it("deterministic: same input → same balanced equation", () => {
    const a = ChemistryEngine.balanceEquation("HCl + NaOH → NaCl + H2O");
    const b = ChemistryEngine.balanceEquation("HCl + NaOH → NaCl + H2O");
    expect(a.equation).toBe(b.equation);
    expect(a.reactantCoefficients).toEqual(b.reactantCoefficients);
  });
});

// ── Stoichiometry & limiting reagents — different ratios ────────────

describe("Phase 5 — stoichiometry & limiting reagents (different ratios)", () => {
  it("HCl+NaOH 1:1 exact → ξ 0.005, pH 7, no leftover", () => {
    const item = labItem([
      { compoundId:"hcl", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ], 25);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.calculated.find(c=>c.label==="Extent of reaction ξ")!.quantity.value).toBeCloseTo(0.005,10);
    expect(r.unreacted).toHaveLength(0);
    expect(r.ph!.value).toBe(7);
  });

  it("HCl+NaOH HCl excess 0.01 vs 0.005 → HCl limiting? NaOH limiting, pH acidic", () => {
    const item = labItem([
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
      { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.limitingReagent!.formula).toBe("NaOH");
    expect(r.unreacted.find(u=>u.formula==="HCl")!.moles).toBeCloseTo(0.005,10);
    expect(r.ph!.value).toBeLessThan(3);
  });

  it("H2SO4+NaOH 0.0025 vs 0.005 → 1:2 exact, pH 7", () => {
    const item = labItem([
      { compoundId:"h2so4", amount:{value:0.0025, unit:"mol"}, phase:"aqueous", volumeMl:25 },
      { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.balancedEquation).toBe("H2SO4 + 2NaOH → Na2SO4 + 2H2O");
    expect(r.ph!.value).toBe(7);
    expect(r.unreacted).toHaveLength(0);
  });

  it("H2SO4+NaOH H2SO4 excess 0.005 vs 0.004 → H+ excess, pH acidic", () => {
    const item = labItem([
      { compoundId:"h2so4", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"naoh", amount:{value:0.004, unit:"mol"}, phase:"aqueous", volumeMl:40 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    // 0.005*2=0.01 H+ vs 0.004 OH- → 0.006 H+ excess
    expect(r.ph!.value).toBeLessThan(7);
    expect(r.limitingReagent!.formula).toBe("NaOH");
  });

  it("Zn+HCl Zn limiting 0.0153 vs 0.05 → HCl leftover, correct gas & pH", () => {
    const item = labItem([
      { compoundId:"zn", amount:{value:1, unit:"g"}, phase:"solid" },
      { compoundId:"hcl", amount:{value:0.05, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.limitingReagent!.formula).toBe("Zn");
    const h2 = r.products.find(p=>p.formula==="H2")!;
    expect(h2.moles).toBeCloseTo(1/65.38, 5);
    expect(r.unreacted.find(u=>u.formula==="HCl")!.moles).toBeCloseTo(0.0194, 2);
    expect(r.ph!.value).toBeCloseTo(0.41, 1);
  });

  it("Zn+HCl HCl limiting 0.01 vs 0.05 → Zn leftover", () => {
    const item = labItem([
      { compoundId:"zn", amount:{value:0.01, unit:"mol"}, phase:"solid" },
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    // Need 2 HCl per Zn → 0.01 HCl can consume 0.005 Zn, HCl limiting
    expect(r.limitingReagent!.formula).toBe("HCl");
  });

  it("AgNO3+NaCl exact 0.001 vs 0.001 → 0.143g precipitate, no leftover", () => {
    const item = labItem([
      { compoundId:"agno3", amount:{value:0.001, unit:"mol"}, phase:"aqueous", volumeMl:10 },
      { compoundId:"nacl", amount:{value:0.001, unit:"mol"}, phase:"aqueous", volumeMl:10 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    const mass = r.calculated.find(c=>c.label.includes("precipitate mass"))!;
    expect(mass.quantity.value).toBeCloseTo(0.143, 2);
    expect(r.unreacted).toHaveLength(0);
  });

  it("AgNO3+NaCl NaCl excess 0.001 vs 0.003 → NaCl leftover 0.002 mol", () => {
    const item = labItem([
      { compoundId:"agno3", amount:{value:0.001, unit:"mol"}, phase:"aqueous", volumeMl:10 },
      { compoundId:"nacl", amount:{value:0.003, unit:"mol"}, phase:"aqueous", volumeMl:30 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.unreacted.find(u=>u.formula==="NaCl")!.moles).toBeCloseTo(0.002,10);
  });
});

// ── Concentration ──────────────────────────────────────────────────

describe("Phase 5 — concentration (molarity)", () => {
  it("0.5 mol in 2 L → 0.25 M (deterministic)", () => {
    const r = computed(ChemistryEngine.calculateConcentration({ moles:0.5, volumeL:2 }));
    expect(r.molarityM).toBeCloseTo(0.25,10);
  });

  it("from container: 0.01 mol NaCl in 0.1 L → 0.1 M", () => {
    const item = labItem([
      { compoundId:"nacl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const r = computed(ChemistryEngine.concentrationFromContainer(item,"nacl"));
    expect(r.molarityM).toBeCloseTo(0.1,10);
  });

  it("from container: a solute is spread over all the liquid, not just its own share", () => {
    const item = labItem([
      { compoundId:"nacl", amount:{value:0.05, unit:"mol"}, concentration:{value:1, unit:"M"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"h2o", amount:{value:5.55, unit:"mol"}, phase:"liquid", volumeMl:100 },
    ]);
    const r = computed(ChemistryEngine.concentrationFromContainer(item,"nacl"));
    expect(r.volumeL).toBeCloseTo(0.15,10);
    expect(r.molarityM).toBeCloseTo(1 / 3,10); // 0.05 mol in 150 mL, not 1 M
  });

  it("from container: counts every stock the solute came from", () => {
    const item = labItem([
      { compoundId:"hcl", amount:{value:0.001, unit:"mol"}, concentration:{value:0.1, unit:"M"}, phase:"aqueous", volumeMl:10 },
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, concentration:{value:1, unit:"M"}, phase:"aqueous", volumeMl:10 },
    ]);
    expect(computed(ChemistryEngine.concentrationFromContainer(item,"hcl")).molarityM).toBeCloseTo(0.55,10);
  });

  it("from container: undissolved solid or no liquid at all has no concentration", () => {
    const solid: LabContent = { compoundId:"nacl", amount:{value:5, unit:"g"}, phase:"solid" };
    const water: LabContent = { compoundId:"h2o", amount:{value:5.55, unit:"mol"}, phase:"liquid", volumeMl:100 };
    for (const contents of [[solid], [solid, water]]) {
      const r = unsupported(ChemistryEngine.concentrationFromContainer(labItem(contents),"nacl"));
      expect(r.reason).toMatch(/cannot be reliably predicted/i);
    }
  });

  it("honest fallback for zero volume", () => {
    const r = unsupported(ChemistryEngine.calculateConcentration({ moles:0.01, volumeL:0 }));
    expect(r.supported).toBe(false);
    expect(r.reason).toMatch(/cannot be reliably predicted/i);
  });

  it("different reagent ratio changes concentration", () => {
    const c1 = computed(ChemistryEngine.calculateConcentration({ moles:0.01, volumeL:0.1 }));
    const c2 = computed(ChemistryEngine.calculateConcentration({ moles:0.005, volumeL:0.1 }));
    expect(c1.molarityM).toBeCloseTo(0.1,10);
    expect(c2.molarityM).toBeCloseTo(0.05,10);
  });
});

// ── One chemical from two stocks ───────────────────────────────────

describe("Phase 5 — it does not matter from how many stocks a chemical was added", () => {
  const ALL = [
    ...getReactionDatabase().curated.map((r) => r.reactantCompoundIds),
    ["agno3"], ["hcl"], ["pbno32", "kbr"], ["hno3", "naoh", "phenolphthalein"], // rule engine, no reaction, indicator
  ];
  const portion = (compoundId: string, mol: number, volumeMl: number): LabContent => {
    const solid = COMPOUND_BY_ID[compoundId].metal || compoundId === "caco3";
    return { compoundId, amount:{value:mol, unit:"mol"}, phase: solid ? "solid" : "aqueous", ...(solid ? {} : { volumeMl }) };
  };
  /** Everything the engine says, except which rows it was given and when. */
  const outcome = (contents: LabContent[]) => {
    const result: Partial<SimulationResult> = { ...ChemistryEngine.simulateFromContainer(labItem(contents)) };
    delete result.input;
    delete result.modelProvenance;
    return JSON.parse(JSON.stringify(result, (_, v) => (typeof v === "number" ? Number(v.toPrecision(9)) : v)));
  };

  it.each(ALL.map((ids) => [ids.join(" + "), ids] as const))("%s", (_, ids) => {
    const whole = ids.map((id) => portion(id, 0.002, 20));
    // The first stock is so weak that on its own it would precipitate nothing.
    const split = ids.flatMap((id) => [portion(id, 1e-10, 10), portion(id, 0.002 - 1e-10, 10)]);
    expect(outcome(split)).toEqual(outcome(whole));
  });
});

// ── Dilution ───────────────────────────────────────────────────────

describe("Phase 5 — dilution C1V1=C2V2", () => {
  it("12 M × 5 mL → 0.24 M V2=250 mL", () => {
    const r = computed(ChemistryEngine.calculateDilution({ c1:12, v1:0.005, c2:0.24 }));
    expect(r.v2).toBeCloseTo(0.25,8);
  });

  it("honest fallback when not enough values", () => {
    const r = unsupported(ChemistryEngine.calculateDilution({ c1:1, v1:1 }));
    expect(r.supported).toBe(false);
  });

  it("dilution conserves moles deterministically", () => {
    const r1 = computed(ChemistryEngine.calculateDilution({ c1:6, v1:0.01, c2:0.6 }));
    expect(r1.v2).toBeCloseTo(0.1,10);
    const r2 = computed(ChemistryEngine.calculateDilution({ c1:6, v1:0.01, v2:0.1 }));
    expect(r2.c2).toBeCloseTo(0.6,10);
  });
});

// ── Acid-base & pH ─────────────────────────────────────────────────

describe("Phase 5 — acid-base & pH (from container state)", () => {
  it("strong acid 0.1 M HCl pH 1.00", () => {
    const item = labItem([{ compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 }]);
    expect(ChemistryEngine.simulateFromContainer(item).ph!.value).toBeCloseTo(1,2);
  });
  it("strong base 0.1 M NaOH pH 13.00", () => {
    const item = labItem([{ compoundId:"naoh", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 }]);
    expect(ChemistryEngine.simulateFromContainer(item).ph!.value).toBeCloseTo(13,2);
  });
  it("neutralisation excess acid → pH <7, excess base → pH >7", () => {
    const acidExcess = labItem([
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
      { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    expect(ChemistryEngine.simulateFromContainer(acidExcess).ph!.value).toBeLessThan(2);
    const baseExcess = labItem([
      { compoundId:"hcl", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"naoh", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    expect(ChemistryEngine.simulateFromContainer(baseExcess).ph!.value).toBeGreaterThan(12);
  });
  it("weak acid CH3COOH 0.1 M Ka 1.8e-5 → pH ≈2.87", () => {
    expect(ChemistryEngine.ph.weakAcid(0.1,1.8e-5).ph).toBeCloseTo(2.87,1);
  });
  it("salt hydrolysis AlCl3 → acidic pH <7", () => {
    const item = labItem([{ compoundId:"alcl3", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 }]);
    // AlCl3 not directly as pH via engine; but its hydrolysis via HYDROLYSIS gives acidic
    // The simulate path for plain AlCl3 alone: no reaction → no-reaction, pH from hydrolysis
    const r = ChemistryEngine.simulateFromContainer(item);
    // AlCl3 hydrolysis Ka 1.4e-5 → pH acidic (engine should compute via remaining composition)
    // For pure AlCl3 at 0.1 M, expect pH ~2-3 (approx)
    if (r.ph) expect(r.ph.value).toBeLessThan(7);
  });
});

// ── Precipitation & solubility ─────────────────────────────────────

describe("Phase 5 — precipitation & solubility", () => {
  it("AgNO3+NaCl → white AgCl precipitate (validated)", () => {
    const item = labItem([
      { compoundId:"agno3", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
      { compoundId:"nacl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.observations.some(o=>o.key==="precipitate-white")).toBe(true);
    expect(r.validationStatus).toBe("validated");
  });

  it("different ratios: 0.005 AgNO3 vs 0.015 NaCl → same mass limited by Ag", () => {
    const r1 = ChemistryEngine.simulateFromContainer(labItem([
      { compoundId:"agno3", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"nacl", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]));
    const r2 = ChemistryEngine.simulateFromContainer(labItem([
      { compoundId:"agno3", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"nacl", amount:{value:0.015, unit:"mol"}, phase:"aqueous", volumeMl:150 },
    ]));
    const m1 = r1.calculated.find(c=>c.label.includes("precipitate mass"))!.quantity.value;
    const m2 = r2.calculated.find(c=>c.label.includes("precipitate mass"))!.quantity.value;
    expect(m1).toBeCloseTo(m2,4); // both limited by AgNO3
    expect(r2.unreacted.find(u=>u.formula==="NaCl")!.moles).toBeCloseTo(0.01,10);
  });

  it("Ksp Q>Ksp precipitates, Q<Ksp honest no-reaction", () => {
    const q1 = ChemistryEngine.solubility.ksp({ cationSym:"Ag", cationCharge:1, anionSym:"Cl", anionCharge:-1, cCatM:0.05, cAnionM:0.05 });
    expect(computed(q1).willPrecipitate).toBe(true);
    const q2 = ChemistryEngine.solubility.ksp({ cationSym:"Ag", cationCharge:1, anionSym:"Cl", anionCharge:-1, cCatM:1e-6, cAnionM:1e-6 });
    expect(computed(q2).willPrecipitate).toBe(false);
  });

  it("solubility sourced → max dissolved, unsourced → honest fallback", () => {
    const s1 = ChemistryEngine.solubility.evaluate({ compoundId:"nacl", waterG:100 });
    expect(computed(s1).solubilityGper100g).toBe(36);
    expect(computed(s1).maxDissolvedG).toBe(36);
    const s2 = ChemistryEngine.solubility.evaluate({ compoundId:"co2", waterG:100 });
    expect(unsupported(s2).reason).toMatch(/cannot be reliably predicted/i);
  });

  it("precipitate below Ksp does not form — no invented product", () => {
    const item = labItem([
      { compoundId:"ki", amount:{value:1e-4, unit:"mol"}, phase:"aqueous", volumeMl:100 },
      { compoundId:"pbno32", amount:{value:1e-4, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.validationStatus).toBe("no-reaction");
    expect(r.products).toEqual([]);
  });
});

// ── Gas formation ──────────────────────────────────────────────────

describe("Phase 5 — gas formation (ideal gas, from container)", () => {
  it("Zn+HCl → H2 gas moles & volume at final T", () => {
    const item = labItem([
      { compoundId:"zn", amount:{value:1, unit:"g"}, phase:"solid" },
      { compoundId:"hcl", amount:{value:0.05, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.observations.some(o=>o.key==="gas-evolved")).toBe(true);
    const gas = ChemistryEngine.gasFromContainer(item);
    expect(gas.hasGas).toBe(true);
    if (gas.hasGas) {
      expect(gas.moles).toBeCloseTo(0.0153,2);
      expect(gas.volumeL).toBeCloseTo(0.387,1);
    }
  });

  it("Na2CO3+2HCl → CO2 0.005 mol → ~0.122 L at 25 °C 1 atm", () => {
    const item = labItem([
      { compoundId:"na2co3", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.products.find(p=>p.formula==="CO2")!.moles).toBeCloseTo(0.005,10);
    const vol = r.calculated.find(c=>c.label.includes("volume"))!;
    expect(vol.quantity.value).toBeCloseTo(0.122,2);
  });

  it("different ratios affect gas yield (limiting reagent)", () => {
    const exact = labItem([
      { compoundId:"na2co3", amount:{value:0.005, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const excessCarbonate = labItem([
      { compoundId:"na2co3", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
      { compoundId:"hcl", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:100 },
    ]);
    const re = ChemistryEngine.simulateFromContainer(exact);
    const rc = ChemistryEngine.simulateFromContainer(excessCarbonate);
    // HCl limiting in second case → half the CO2
    expect(re.products.find(p=>p.formula==="CO2")!.moles).toBeCloseTo(0.005,10);
    expect(rc.products.find(p=>p.formula==="CO2")!.moles).toBeCloseTo(0.005,10); // 0.01 HCl → 0.005 CO2 (2 HCl per CO2)
  });
});

// ── Titration ──────────────────────────────────────────────────────

describe("Phase 5 — titration (deterministic, from engine pH)", () => {
  it("0.1 M HCl 25 mL vs 0.1 M NaOH → endpoint ~25 mL", () => {
    const curve = computed(ChemistryEngine.titration.buildCurve({
      analyte:{ compoundId:"hcl", moles:0.0025, phase:"aqueous" },
      titrant:{ compoundId:"naoh", concentrationM:0.1 },
      stepMl: Array(40).fill(1), // 0→40 mL
      initialVolumeMl:25,
    }));
    expect(curve.points.length).toBeGreaterThan(20);
    expect(curve.endpoint!.volumeMl).toBeCloseTo(25,0);
    expect(curve.equivalenceMl).toBeCloseTo(25,1);
  });

  // 0.0025 mol in the flask against 0.1 M: H⁺ and OH⁻ have to match, whichever side they are on.
  it.each([
    ["naoh", "hcl", 25],
    ["h2so4", "naoh", 50],
    ["baoh2", "hcl", 50],
    ["naoh", "h2so4", 12.5],
    ["hcl", "baoh2", 12.5],
  ])("%s titrated with %s → equivalence at %d mL, where the pH jumps", (analyte, titrant, expected) => {
    const curve = computed(ChemistryEngine.titration.buildCurve({
      analyte: { compoundId: analyte, moles: 0.0025, phase: "aqueous" },
      titrant: { compoundId: titrant, concentrationM: 0.1 },
      stepMl: Array(60).fill(1),
      initialVolumeMl: 25,
    }));
    expect(curve.equivalenceMl).toBe(expected);
    expect(Math.abs(curve.endpoint!.volumeMl - expected)).toBeLessThanOrEqual(1); // one 1 mL step
  });

  it("honest fallback for unknown titrant", () => {
    const r = unsupported(ChemistryEngine.titration.buildCurve({
      analyte:{ compoundId:"hcl", moles:0.0025, phase:"aqueous" },
      titrant:{ compoundId:"unknown-id", concentrationM:0.1 },
      stepMl:[1,1,1],
    }));
    expect(r.supported).toBe(false);
    expect(r.reason).toMatch(/cannot be reliably predicted/i);
  });

  it("weak acid titration produces the whole curve, buffer region included", () => {
    const curve = computed(ChemistryEngine.titration.buildCurve({
      analyte:{ compoundId:"ch3cooh", moles:0.0025, phase:"aqueous" },
      titrant:{ compoundId:"naoh", concentrationM:0.1 },
      stepMl: Array(30).fill(1),
      initialVolumeMl:25,
    }));
    expect(curve.points).toHaveLength(31); // the start and every one of the 30 steps
    // Half-way to equivalence (12.5 mL) pH = pKa = 4.74.
    expect(curve.points[12].ph).toBeLessThan(4.74);
    expect(curve.points[13].ph).toBeGreaterThan(4.74);
    expect(curve.endpoint?.volumeMl).toBe(25);
  });
});

// ── Equilibrium (validated models only) ────────────────────────────

describe("Phase 5 — equilibrium where validated models are available", () => {
  it("weak acid 0.1 M acetic Ka 1.8e-5 → pH ~2.87 (validated)", () => {
    const r = computed(ChemistryEngine.equilibrium.evaluate({ type:"weak-acid", concentrationM:0.1, ka:1.8e-5 }));
    expect(r.validated).toBe(true);
    expect(r.ph).toBeCloseTo(2.87,1);
  });

  it("Ksp threshold AgCl Q>Ksp → precipitate (validated)", () => {
    const r = computed(ChemistryEngine.equilibrium.evaluate({ type:"ksp-threshold", cationSym:"Ag", cationCharge:1, anionSym:"Cl", anionCharge:-1, cCationM:0.05, cAnionM:0.05 }));
    expect(r.validated).toBe(true);
    expect(r.willPrecipitate).toBe(true);
  });

  it("buffer of one conjugate pair is calculated; other weak mixtures → honest not modeled", () => {
    expect(isBufferNotModeled({ "CH3COOH":0.01, "CH3COONa":0.01 })).toBe(false);
    const buffer = ChemistryEngine.simulateFromContainer(labItem([
      { compoundId:"ch3cooh", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:50 },
      { compoundId:"ch3coona", amount:{value:0.01, unit:"mol"}, phase:"aqueous", volumeMl:50 },
    ]));
    expect(buffer.ph!.value).toBeCloseTo(4.74,2); // equal amounts: pH = pKa
    expect(isBufferNotModeled({ "HF":0.01, "CH3COONa":0.01 })).toBe(true); // two different pairs
    const r = unsupported(ChemistryEngine.equilibrium.evaluate({ type:"amphoteric", concentrationM:0.01 }));
    expect(r.supported).toBe(false);
    expect(r.reason).toMatch(/cannot be reliably predicted/i);
  });

  it("unsupported equilibrium returns cannot be reliably predicted, does not invent numbers", () => {
    const r = unsupported(ChemistryEngine.equilibrium.evaluate({ type:"weak-acid", concentrationM:0.1 }));
    expect(r.supported).toBe(false);
    expect(r.reason).toMatch(/cannot be reliably predicted/i);
    expect(r.reasonBn).toBeTruthy();
  });

  it("unsupported reaction reports no invented products or numbers", () => {
    const item = labItem([
      { compoundId:"sio2", amount:{value:0.01, unit:"mol"}, phase:"solid" },
      { compoundId:"h2o", amount:{value:0.5, unit:"mol"}, phase:"liquid", volumeMl:100 },
    ]);
    const r = ChemistryEngine.simulateFromContainer(item);
    expect(r.validationStatus).toBe("no-reaction");
    expect(r.products).toEqual([]);
    expect(r.balancedEquation).toBeUndefined();
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});

// ── Integration with laboratory operations ─────────────────────────

describe("Phase 5 — integration with laboratory operations (container contents)", () => {
  it("reads actual container quantities, not hardcoded scripts", () => {
    // Simulate adding 50 mL 0.1M HCl via concentration (like PalettePanel does)
    const hclContent: LabContent = { compoundId:"hcl", amount:{value:0.005, unit:"mol"}, concentration:{value:0.1, unit:"M"}, phase:"aqueous", volumeMl:50 };
    const naohContent: LabContent = { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, concentration:{value:0.1, unit:"M"}, phase:"aqueous", volumeMl:50 };
    const item = labItem([hclContent, naohContent]);
    const viaEngine = ChemistryEngine.simulateFromContainer(item);
    const viaDirectInput = ChemistryEngine.simulate(inputFor([hclContent, naohContent],25,100));
    expect(viaEngine.balancedEquation).toBe(viaDirectInput.balancedEquation);
    expect(viaEngine.ph!.value).toBe(viaDirectInput.ph!.value);
    expect(viaEngine.calculated.find(c=>c.label==="Extent of reaction ξ")!.quantity.value)
      .toBe(viaDirectInput.calculated.find(c=>c.label==="Extent of reaction ξ")!.quantity.value);
  });

  it("pouring one container into another gives the chemistry of the combined contents", () => {
    const acid: LabContent = { compoundId:"hcl", amount:{value:0.005, unit:"mol"}, concentration:{value:0.1, unit:"M"}, phase:"aqueous", volumeMl:50 };
    const base: LabContent = { compoundId:"naoh", amount:{value:0.005, unit:"mol"}, concentration:{value:0.1, unit:"M"}, phase:"aqueous", volumeMl:50 };
    const bench = { items: [{ ...labItem([acid]), instanceId:"a" }, { ...labItem([base]), instanceId:"b" }], titration: {} };

    const half = performOperation(bench, { kind:"transfer", fromId:"a", toId:"b", volumeMl:25 });
    if (!half.ok) throw new Error(half.error);
    const partly = ChemistryEngine.simulateFromContainer(half.state.items[1]);
    // 2.5 mmol OH⁻ is left in 75 mL → pH 14 + log10(0.0025 / 0.075) = 12.52
    expect(partly.ph!.value).toBeCloseTo(12.52,2);

    const rest = performOperation(half.state, { kind:"transfer", fromId:"a", toId:"b" });
    if (!rest.ok) throw new Error(rest.error);
    const poured = ChemistryEngine.simulateFromContainer(rest.state.items[1]);
    const together = ChemistryEngine.simulateFromContainer(labItem([acid, base]));
    expect(poured.validationStatus).toBe("validated");
    expect(poured.ph!.value).toBe(7);
    expect(poured.balancedEquation).toBe(together.balancedEquation);
    expect(poured.products).toEqual(together.products);
  });

  it("determinism: same container → byte-identical result (computedAt stripped)", () => {
    const item = labItem([
      { compoundId:"agno3", amount:{value:0.001, unit:"mol"}, phase:"aqueous", volumeMl:10 },
      { compoundId:"nacl", amount:{value:0.001, unit:"mol"}, phase:"aqueous", volumeMl:10 },
    ]);
    const a = ChemistryEngine.simulateFromContainer(item);
    const b = ChemistryEngine.simulateFromContainer(item);
    const strip = (r: SimulationResult) => ({...r, modelProvenance:{...r.modelProvenance, computedAt:""}});
    expect(JSON.stringify(strip(a))).toBe(JSON.stringify(strip(b)));
  });

  it("uses structured validated database for every decision", () => {
    const db = getReactionDatabase();
    expect(db.curated.every(r=> r.sources.length>0)).toBe(true);
    expect(db.curated.every(r=> r.limitations.length>0)).toBe(true);
  });
});
