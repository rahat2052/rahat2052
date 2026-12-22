/**
 * Phase 3 (chemical selection & management): searchable inventory,
 * categories, quantity validation, unit conversion, container content
 * tracking. Pure helpers + real workspace store; engine numbers unchanged.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  allowedModes,
  checkAddRequest,
  concentrationWarning,
  contentMoles,
  defaultMode,
  mergeContent,
  quantityToMoles,
} from "@/domain/chemical-management";
import { convert, convertQuantity } from "@/domain/units";
import { COMPOUNDS, COMPOUND_BY_ID, categoryOf, searchCompounds } from "@/data/compounds";
import {
  buildWorkspaceInput,
  evaporateContents,
  massG,
  useWorkspace,
} from "@/state/workspace-store";
import type { LabContent } from "@/domain/types";

function reset() {
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null, titration: {} });
}
beforeEach(reset);

const add = (eq: string) => useWorkspace.getState().addEquipment(eq as never);
const item = (id: string) => useWorkspace.getState().items.find((i) => i.instanceId === id)!;
const st = () => useWorkspace.getState();

/* ------------------------------------------------------------------ */
/* inventory search + categories                                       */
/* ------------------------------------------------------------------ */

describe("chemical search (Phase 3)", () => {
  const ids = (q: string) => searchCompounds(q).map((c) => c.id);

  it("finds formulas typed with unicode subscripts", () => {
    expect(ids("H₂SO₄")).toContain("h2so4");
    expect(ids("h2so4")).toContain("h2so4");
  });

  it("matches multi-word queries token-wise in any order", () => {
    expect(ids("chloride sodium")).toContain("nacl");
    expect(ids("acid hydrochloric")).toContain("hcl");
  });

  it("ignores doubled/leading/trailing spaces", () => {
    expect(ids("  sodium   chloride ")).toContain("nacl");
    expect(ids("")).toHaveLength(68);
  });

  it("unifies aluminium/aluminum spellings both ways", () => {
    expect(ids("aluminium")).toContain("al2so43");
    expect(ids("aluminum")).toContain("aloh3");
    expect(ids("aluminium sulfate")).toContain("al2so43");
  });

  it("only returns real inventory records", () => {
    for (const c of searchCompounds("acid")) {
      expect(COMPOUND_BY_ID[c.id]).toBe(c);
    }
    expect(ids("no-such-chemical-zzz")).toEqual([]);
  });
});

describe("derived categories (Phase 3)", () => {
  it("groups solution records with their salt twin (nacl-aq → salt)", () => {
    expect(categoryOf(COMPOUND_BY_ID["nacl-aq"])).toBe("salt");
    expect(categoryOf(COMPOUND_BY_ID["nacl"])).toBe("salt");
    expect(categoryOf(COMPOUND_BY_ID["h2o"])).toBe("solvent");
    expect(categoryOf(COMPOUND_BY_ID["zn"])).toBe("metal");
    expect(categoryOf(COMPOUND_BY_ID["phenolphthalein"])).toBe("indicator");
  });

  it("never needs stored inventoryCategory (engine reads that field directly)", () => {
    // nacl/agno3 intentionally carry no stored category; derivation covers the UI.
    expect(COMPOUND_BY_ID["nacl"].inventoryCategory).toBeUndefined();
    expect(categoryOf(COMPOUND_BY_ID["nacl"])).toBe("salt");
  });
});

/* ------------------------------------------------------------------ */
/* modes that suit the chemical                                        */
/* ------------------------------------------------------------------ */

describe("allowed addition modes", () => {
  it("metals are weighable solids only", () => {
    expect(allowedModes(COMPOUND_BY_ID["zn"])).toEqual(["solid"]);
    expect(allowedModes(COMPOUND_BY_ID["na"])).toEqual(["solid"]);
  });

  it("water is a neat liquid only; indicators are trace liquids", () => {
    expect(allowedModes(COMPOUND_BY_ID["h2o"])).toEqual(["liquid"]);
    expect(allowedModes(COMPOUND_BY_ID["phenolphthalein"])).toEqual(["liquid"]);
  });

  it("solids can be weighed or dissolved; gases are solutions only", () => {
    expect(allowedModes(COMPOUND_BY_ID["nacl"])).toEqual(["solid", "solution"]);
    expect(allowedModes(COMPOUND_BY_ID["hcl"])).toEqual(["solution"]);
    expect(allowedModes(COMPOUND_BY_ID["co2"])).toEqual(["solution"]);
  });

  it("liquids with recorded density offer neat + solution; density-less liquids are solution-only", () => {
    expect(allowedModes(COMPOUND_BY_ID["ethanol"])).toEqual(["liquid", "solution"]);
    expect(allowedModes(COMPOUND_BY_ID["nacl-aq"])).toEqual(["solution"]);
    expect(allowedModes(COMPOUND_BY_ID["hno2"])).toEqual(["solution"]);
  });

  it("solids that do not dissolve are weighed, never offered as a solution", () => {
    for (const id of ["caco3", "sio2", "cao", "mgoh2", "aloh3"]) {
      expect(allowedModes(COMPOUND_BY_ID[id]), id).toEqual(["solid"]);
    }
    expect(allowedModes(COMPOUND_BY_ID["caoh2"])).toEqual(["solid", "solution"]);
  });

  it("acids and ammonia are offered by molarity, because their density is that of the reagent", () => {
    for (const id of ["h2so4", "hno3", "hbr", "hf", "h3po4", "ch3cooh", "nh3"]) {
      expect(allowedModes(COMPOUND_BY_ID[id]), id).toEqual(["solution"]);
    }
  });

  it("every chemical on the shelf can be added somehow", () => {
    for (const c of COMPOUNDS) expect(allowedModes(c).length, c.id).toBeGreaterThan(0);
  });

  it("defaultMode preselects the sensible mode", () => {
    expect(defaultMode(COMPOUND_BY_ID["nacl"])).toBe("solid");
    expect(defaultMode(COMPOUND_BY_ID["hcl"])).toBe("solution");
    expect(defaultMode(COMPOUND_BY_ID["h2o"])).toBe("liquid");
    expect(defaultMode(COMPOUND_BY_ID["phenolphthalein"])).toBe("liquid");
    expect(defaultMode(COMPOUND_BY_ID["zn"])).toBe("solid");
  });
});

/* ------------------------------------------------------------------ */
/* the entry check, with its reason in both languages                  */
/* ------------------------------------------------------------------ */

describe("checks before adding", () => {
  const rec = (id: string) => COMPOUND_BY_ID[id];

  it("accepts ordinary amounts", () => {
    expect(checkAddRequest(rec("hcl"), { mode: "solution", concentrationM: 0.1, volumeMl: 50 })).toBeNull();
    expect(checkAddRequest(rec("nacl"), { mode: "solution", concentrationM: 6, volumeMl: 20 })).toBeNull();
    expect(checkAddRequest(rec("zn"), { mode: "solid", solidValue: 1 })).toBeNull();
  });

  it("allows the concentrated reagent itself, and nothing stronger", () => {
    const hcl = (concentrationM: number) =>
      checkAddRequest(rec("hcl"), { mode: "solution", concentrationM, volumeMl: 5 });
    expect(hcl(12.1)).toBeNull();
    expect(hcl(12.2)?.en).toMatch(/about 12\.1 M/);
  });

  it("lets a solution above the solubility through, with a warning", () => {
    expect(checkAddRequest(rec("nacl"), { mode: "solution", concentrationM: 10, volumeMl: 5 })).toBeNull();
    const warning = concentrationWarning(rec("nacl"), 10);
    expect(warning?.en).toMatch(/≈6\.16 M/); // 36.0 g per 100 g ≈ 360 g/L ÷ 58.443 g/mol
    expect(warning?.bn).toBeTruthy();
    expect(concentrationWarning(rec("nacl"), 6)).toBeNull();
  });

  it.each([
    ["hcl", { mode: "solution", concentrationM: 0.1, volumeMl: 0 }, /volume greater than zero/],
    ["hcl", { mode: "solution", concentrationM: Number.NaN, volumeMl: 5 }, /concentration greater than zero/],
    ["hcl", { mode: "solution", concentrationM: 0.1, volumeMl: 1e9 }, /more than fits on a lab bench/],
    ["nacl", { mode: "solution", concentrationM: 40, volumeMl: 5 }, /at most 30 M/],
    ["zn", { mode: "solid", solidValue: -2 }, /amount greater than zero/],
    ["zn", { mode: "solution", concentrationM: 1, volumeMl: 5 }, /only be added as a solid/],
    ["nh3", { mode: "liquid", volumeMl: 10 }, /only be added as a solution/],
  ] as const)("refuses %s %o", (id, request, reason) => {
    const problem = checkAddRequest(rec(id), request);
    expect(problem?.en).toMatch(reason);
    expect(problem?.bn).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ */
/* quantity conversion + unit conversion guards                        */
/* ------------------------------------------------------------------ */

describe("quantity → moles conversion", () => {
  const nacl = COMPOUND_BY_ID["nacl"];
  it("converts mol/mmol/g/mg/kg through molar mass", () => {
    expect(quantityToMoles({ value: 2, unit: "mol" }, nacl)).toBe(2);
    expect(quantityToMoles({ value: 250, unit: "mmol" }, nacl)).toBe(0.25);
    expect(quantityToMoles({ value: 58.443, unit: "g" }, nacl)).toBeCloseTo(1, 9);
    expect(quantityToMoles({ value: 58443, unit: "mg" }, nacl)).toBeCloseTo(1, 9);
    expect(quantityToMoles({ value: 0.058443, unit: "kg" }, nacl)).toBeCloseTo(1, 9);
  });
  it("returns null instead of NaN/0 for unresolvable quantities", () => {
    expect(quantityToMoles({ value: Number.NaN, unit: "mol" }, nacl)).toBeNull();
    expect(quantityToMoles({ value: 1, unit: "g" }, null)).toBeNull();
    // "M" amount without a solution volume cannot resolve.
    expect(quantityToMoles({ value: 0.1, unit: "M" }, nacl)).toBeNull();
    expect(
      quantityToMoles({ value: 0.1, unit: "M" }, nacl, { value: 50, unit: "mL" }),
    ).toBeCloseTo(0.005, 12);
  });
});

describe("unit conversion guards (units.ts)", () => {
  it("rejects non-finite values instead of passing NaN through", () => {
    expect(() => convert(Number.NaN, "g", "kg")).toThrow(/non-finite/);
    expect(() => convert(Number.POSITIVE_INFINITY, "mL", "L")).toThrow(/non-finite/);
  });

  it("rejects temperatures below absolute zero", () => {
    expect(() => convert(-300, "C", "K")).toThrow(/absolute zero/);
    expect(() => convert(-1, "K", "C")).toThrow(/absolute zero/);
    expect(convert(25, "C", "K")).toBeCloseTo(298.15, 9);
    expect(convert(0, "K", "C")).toBe(-273.15);
  });

  it("converts uncertainty as a difference (no 273.15 offset on ±°C)", () => {
    const q = convertQuantity({ value: 0.5, unit: "C", uncertainty: 0.5 }, "K");
    expect(q.value).toBeCloseTo(273.65, 9);
    expect(q.uncertainty).toBe(0.5);
    expect(() => convertQuantity({ value: 1, unit: "g", uncertainty: -1 }, "kg")).toThrow();
  });
});

/* ------------------------------------------------------------------ */
/* store: quantity entry validation                                    */
/* ------------------------------------------------------------------ */

describe("addSubstance validation (Phase 3)", () => {
  it("rejects non-finite and non-positive amounts", () => {
    const b = add("beaker");
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY, 0, -1]) {
      expect(st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: v, solidUnit: "g" }).ok).toBe(false);
    }
    expect(item(b).contents).toHaveLength(0);
    expect(
      st().addSubstance(b, { compoundId: "hcl", mode: "solution", concentrationM: Number.POSITIVE_INFINITY, volumeMl: 10 }).ok,
    ).toBe(false);
  });

  it("rejects unattainable concentrations and implausible amounts", () => {
    const b = add("beaker");
    expect(st().addSubstance(b, { compoundId: "nacl", mode: "solution", concentrationM: 1000, volumeMl: 10 }).ok).toBe(false);
    expect(st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 1e9, solidUnit: "g" }).ok).toBe(false);
    expect(st().addSubstance(b, { compoundId: "hcl", mode: "solution", concentrationM: 0.1, volumeMl: 300 }).ok).toBe(false); // over 250 mL capacity
  });

  it("rejects modes that do not suit the chemical", () => {
    const b = add("beaker");
    // NaCl as a neat liquid, ethanol as a solid, Zn/water as "solutions", HCl neat.
    expect(st().addSubstance(b, { compoundId: "nacl", mode: "liquid", volumeMl: 10 }).ok).toBe(false);
    expect(st().addSubstance(b, { compoundId: "ethanol", mode: "solid", solidValue: 1, solidUnit: "g" }).ok).toBe(false);
    expect(st().addSubstance(b, { compoundId: "zn", mode: "solution", concentrationM: 1, volumeMl: 10 }).ok).toBe(false);
    expect(st().addSubstance(b, { compoundId: "h2o", mode: "solution", concentrationM: 1, volumeMl: 10 }).ok).toBe(false);
    expect(st().addSubstance(b, { compoundId: "hcl", mode: "liquid", volumeMl: 10 }).ok).toBe(false);
    expect(item(b).contents).toHaveLength(0);
  });

  it("rejects a solid that cannot fit the vessel at its recorded density", () => {
    const b = add("beaker"); // 250 mL; 600 g NaCl ≈ 276 mL at 2.17 g/cm³
    const res = st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 600, solidUnit: "g" });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Not enough space");
  });

  it("warns (but allows) concentrations above recorded solubility", () => {
    const b = add("beaker");
    const over = st().addSubstance(b, { compoundId: "kno3", mode: "solution", concentrationM: 4, volumeMl: 20 });
    expect(over.ok).toBe(true);
    expect(over.warning).toContain("solubility");
    const under = st().addSubstance(b, { compoundId: "nacl", mode: "solution", concentrationM: 1, volumeMl: 10 });
    expect(under.ok).toBe(true);
    expect(under.warning).toBeUndefined();
    expect(concentrationWarning(COMPOUND_BY_ID["kno3"], 4)).not.toBeNull();
    expect(concentrationWarning(COMPOUND_BY_ID["kno3"], 1)).toBeNull();
  });

  it("accepts indicator trace liquids (density fallback) with a real mole amount", () => {
    const b = add("beaker");
    const res = st().addSubstance(b, { compoundId: "phenolphthalein", mode: "liquid", volumeMl: 1 });
    expect(res.ok).toBe(true);
    const row = item(b).contents[0];
    expect(contentMoles(row, COMPOUND_BY_ID["phenolphthalein"])).toBeGreaterThan(0);
  });
});

/* ------------------------------------------------------------------ */
/* store: exact content tracking (merging, units, totals)              */
/* ------------------------------------------------------------------ */

describe("container content tracking (Phase 3)", () => {
  it("adding the same solid twice conserves quantity across units", () => {
    const b = add("beaker");
    expect(st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 5, solidUnit: "g" }).ok).toBe(true);
    expect(st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 3, solidUnit: "g" }).ok).toBe(true);
    const rows = item(b).contents.filter((c) => c.compoundId === "nacl");
    expect(rows).toHaveLength(1);
    expect(contentMoles(rows[0], COMPOUND_BY_ID["nacl"])).toBeCloseTo(8 / 58.443, 9);
  });

  it("merges g + mol and mmol additions without losing quantity", () => {
    const b = add("beaker");
    st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 5, solidUnit: "g" });
    st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 0.1, solidUnit: "mol" });
    st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 443, solidUnit: "mmol" });
    const rows = item(b).contents.filter((c) => c.compoundId === "nacl");
    expect(rows).toHaveLength(1);
    expect(contentMoles(rows[0], COMPOUND_BY_ID["nacl"])).toBeCloseTo(5 / 58.443 + 0.1 + 0.443, 9);
  });

  it("keeps distinct stock concentrations as distinct rows with exact amounts", () => {
    const b = add("beaker");
    st().addSubstance(b, { compoundId: "hcl", mode: "solution", concentrationM: 0.1, volumeMl: 10 });
    st().addSubstance(b, { compoundId: "hcl", mode: "solution", concentrationM: 1, volumeMl: 10 });
    const rows = item(b).contents.filter((c) => c.compoundId === "hcl");
    expect(rows).toHaveLength(2);
    const total = rows.reduce((a, c) => a + (contentMoles(c, COMPOUND_BY_ID["hcl"]) ?? 0), 0);
    expect(total).toBeCloseTo(0.011, 9);
  });

  it("mmol/kg/mg solid entries reach the engine input (not silently dropped)", () => {
    const b = add("beaker");
    st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 5, solidUnit: "mmol" });
    const input = buildWorkspaceInput(item(b));
    expect(input.substances).toHaveLength(1);
    expect(input.substances[0].amount).toEqual({ value: 5, unit: "mmol" });
  });

  it("mergeContent preserves exact totals when units cannot combine", () => {
    const a: LabContent = { compoundId: "nacl", amount: { value: 1, unit: "g" }, phase: "solid" };
    const b: LabContent = { compoundId: "nacl", amount: { value: 1, unit: "particles" }, phase: "solid" };
    const out = mergeContent([a], b, (id) => COMPOUND_BY_ID[id] ?? null);
    expect(out).toHaveLength(2); // kept separate rather than guessed
  });

  it("massG uses recorded density for neat liquids (ethanol 100 mL ≈ 78.9 g)", () => {
    const b = add("beaker");
    st().addSubstance(b, { compoundId: "ethanol", mode: "liquid", volumeMl: 100 });
    expect(massG(item(b))).toBeCloseTo(78.9, 6);
    const b2 = add("beaker");
    st().addSubstance(b2, { compoundId: "h2o", mode: "liquid", volumeMl: 25 });
    expect(massG(item(b2))).toBeCloseTo(25, 6);
  });

  it("partial pours conserve moles and volume across vessels and units", () => {
    const a = add("beaker");
    const b = add("test-tube"); // 30 mL cap
    st().addSubstance(a, { compoundId: "nacl", mode: "solution", concentrationM: 0.1, volumeMl: 50 }); // 0.005 mol
    st().addSubstance(a, { compoundId: "h2o", mode: "liquid", volumeMl: 50 });
    const before = (it: typeof a) =>
      item(it).contents.map((c) => `${c.compoundId}:${contentMoles(c, COMPOUND_BY_ID[c.compoundId]) ?? 0}`);
    const molOf = (it: typeof a, id: string) =>
      item(it).contents
        .filter((c) => c.compoundId === id)
        .reduce((s, c) => s + (contentMoles(c, COMPOUND_BY_ID[id]) ?? 0), 0);
    void before;
    const res = st().transfer(a, b);
    expect(res.ok).toBe(true);
    expect(res.movedMl).toBe(30); // capped by receiver
    expect(molOf(a, "nacl") + molOf(b, "nacl")).toBeCloseTo(0.005, 9);
    expect(molOf(a, "h2o") + molOf(b, "h2o")).toBeCloseTo(50 / 18.015, 6);
  });
});

/* ------------------------------------------------------------------ */
/* evaporation / filtration exactness                                  */
/* ------------------------------------------------------------------ */

describe("evaporation & filtration quantities (Phase 3)", () => {
  it("evaporating a neat liquid scales its amount with its volume", () => {
    const contents: LabContent[] = [
      { compoundId: "h2o", amount: { value: 10 / 18.015, unit: "mol" }, phase: "liquid", volumeMl: 10 },
    ];
    const out = evaporateContents(contents, 5);
    expect(out).toHaveLength(1);
    expect(out[0].volumeMl).toBeCloseTo(5, 9);
    expect(contentMoles(out[0], COMPOUND_BY_ID["h2o"])).toBeCloseTo(5 / 18.015, 6);
  });

  it("boiling dry leaves no zero-volume rows for the engine", () => {
    const dish = add("evaporating-dish");
    st().addSubstance(dish, { compoundId: "h2o", mode: "liquid", volumeMl: 4 });
    st().adjustTemperature(dish, 100);
    for (const c of item(dish).contents) {
      expect(c.volumeMl ?? 0).toBeGreaterThan(1e-6);
    }
    expect(buildWorkspaceInput(item(dish)).totalVolumeMl).toBe(0);
  });

  it("filtrate solvent water keeps its true mole amount (not 1000× too small)", () => {
    const src = add("beaker");
    const dst = add("beaker");
    st().addSubstance(src, { compoundId: "agno3", mode: "solution", concentrationM: 0.1, volumeMl: 10 });
    st().addSubstance(src, { compoundId: "nacl", mode: "solution", concentrationM: 0.1, volumeMl: 10 });
    const res = st().filter(src, dst);
    expect(res.ok).toBe(true);
    const waterMol = item(dst).contents
      .filter((c) => c.compoundId === "h2o")
      .reduce((s, c) => s + (contentMoles(c, COMPOUND_BY_ID["h2o"]) ?? 0), 0);
    expect(waterMol).toBeCloseTo(20 / 18.015, 6); // 20 mL of solvent water
  });
});

/* ------------------------------------------------------------------ */
/* clear + restore                                                     */
/* ------------------------------------------------------------------ */

describe("clearContents and loadWorkspace hygiene (Phase 3)", () => {
  it("clearContents removes contents, residue and the titration log", () => {
    const flask = add("conical-flask");
    const burette = add("burette");
    st().addSubstance(flask, { compoundId: "hcl", mode: "solution", concentrationM: 0.1, volumeMl: 25 });
    st().addSubstance(burette, { compoundId: "naoh", mode: "solution", concentrationM: 0.1, volumeMl: 50 });
    expect(st().deliverTitrant(burette, flask, 5).ok).toBe(true);
    expect(st().titration[flask]).toBeTruthy();
    st().clearContents(flask);
    expect(item(flask).contents).toHaveLength(0);
    expect(item(flask).residue).toBeUndefined();
    expect(st().titration[flask]).toBeUndefined();
  });

  it("loadWorkspace drops unknown/invalid rows and clamps over-capacity volumes", () => {
    st().loadWorkspace({
      version: 1,
      items: [
        {
          instanceId: "bad-1",
          equipmentId: "beaker",
          x: 10,
          y: 20,
          temperatureC: 25,
          contents: [
            { compoundId: "no-such-chemical", amount: { value: 1, unit: "mol" }, phase: "solid" },
            { compoundId: "nacl", amount: { value: -5, unit: "g" }, phase: "solid" },
            { compoundId: "nacl", amount: { value: Number.NaN, unit: "mol" }, phase: "aqueous", volumeMl: 10 },
            { compoundId: "hcl", amount: { value: 0.01, unit: "mol" }, phase: "aqueous", volumeMl: 9999 },
          ],
        },
      ],
    });
    const rows = item("bad-1").contents;
    expect(rows).toHaveLength(1);
    expect(rows[0].compoundId).toBe("hcl");
    expect(rows[0].volumeMl).toBeLessThanOrEqual(250); // beaker capacity
    expect(rows[0].amount.value).toBe(0.01); // exact quantity preserved
  });

  it("loadWorkspace keeps valid workspaces verbatim (round-trip)", () => {
    const b = add("beaker");
    st().addSubstance(b, { compoundId: "nacl", mode: "solid", solidValue: 5, solidUnit: "g" });
    st().addSubstance(b, { compoundId: "hcl", mode: "solution", concentrationM: 0.1, volumeMl: 50 });
    const snap = st().getSnapshot();
    const before = JSON.stringify(item(b).contents);
    st().clearWorkspace();
    st().loadWorkspace(snap);
    expect(JSON.stringify(item(b).contents)).toBe(before);
  });
});

/* ------------------------------------------------------------------ */
/* recorded data completeness (Phase 3 inventory)                      */
/* ------------------------------------------------------------------ */

describe("inventory data (Phase 3 fills)", () => {
  it("concentrated-reagent densities are recorded for the strong liquid reagents", () => {
    expect(COMPOUND_BY_ID["hcl"].densityGcm3).toBe(1.19);
    expect(COMPOUND_BY_ID["h2so4"].densityGcm3).toBe(1.84);
    expect(COMPOUND_BY_ID["hno3"].densityGcm3).toBe(1.42);
    expect(COMPOUND_BY_ID["hf"].densityGcm3).toBe(1.19);
    expect(COMPOUND_BY_ID["h3po4"].densityGcm3).toBe(1.71);
    expect(COMPOUND_BY_ID["hbr"].densityGcm3).toBe(1.49);
  });

  it("pure-solid densities are recorded for common salts and metals", () => {
    for (const id of ["nacl", "kcl", "kno3", "na2co3", "agno3", "zn", "mg", "fe", "cu", "caoh2", "naoh"]) {
      expect(COMPOUND_BY_ID[id].densityGcm3, id).toBeGreaterThan(0);
    }
    expect(COMPOUND_BY_ID["naoh"].densityGcm3).toBe(2.13);
  });

  it("newly sourced solubilities are present (25 °C); pinned unknowns stay null", () => {
    expect(COMPOUND_BY_ID["ki"].solubilityG100g).toBe(148);
    expect(COMPOUND_BY_ID["kbr"].solubilityG100g).toBe(67.8);
    expect(COMPOUND_BY_ID["pbno32"].solubilityG100g).toBe(59.7);
    for (const id of ["co2", "cao", "sio2", "urea"]) {
      expect(COMPOUND_BY_ID[id].solubilityG100g ?? null, id).toBeNull();
    }
  });

  it("every compound still has a name, formula, molar mass and safety data", () => {
    for (const c of Object.values(COMPOUND_BY_ID)) {
      expect(c.name, c.id).toBeTruthy();
      expect(c.formula, c.id).toBeTruthy();
      expect(c.molarMassGmol, c.id).toBeGreaterThan(0);
      expect(c.safety.hazardStatements.length, c.id).toBeGreaterThan(0);
      expect(c.sources.length, c.id).toBeGreaterThan(0);
    }
  });
});
