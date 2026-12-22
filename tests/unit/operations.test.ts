import { describe, it, expect } from "vitest";
import type {
  AddSubstancePayload,
  EquipmentId,
  LabItem,
  LabOperation,
  OperationOutcome,
} from "@/domain/types";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { EQUIPMENT, isContainer } from "@/data/equipment";
import {
  amountToG,
  amountToMol,
  capacityOf,
  currentMolarity,
  exactMassG,
  liquidVolumeMl,
  massG,
  solidVolumeMl,
  stockMolarity,
} from "@/engines/bench/contents";
import {
  UNRECORDED_MAX_MOLARITY,
  contentFromShelf,
  dispenseModes,
  shownLimit,
  solutionLimit,
} from "@/engines/bench/limits";
import { buildWorkspaceInput } from "@/engines/bench/engine-input";
import { performOperation, type BenchState } from "@/engines/bench/operations";
import { runSimulation } from "@/engines/chemistry/simulate";

/* ------------------------------------------------------------------ */
/* A bench driven only through performOperation                         */
/* ------------------------------------------------------------------ */

function bench(...equipment: EquipmentId[]) {
  const letters = "abcdefghij";
  let state: BenchState = {
    items: equipment.map((equipmentId, i) => ({
      instanceId: letters[i],
      equipmentId,
      x: 10,
      y: 10,
      contents: [],
      temperatureC: 25,
    })),
    titration: {},
  };
  return {
    get state() {
      return state;
    },
    item: (id: string): LabItem => state.items.find((i) => i.instanceId === id)!,
    /** Perform an operation that must succeed. */
    do(op: LabOperation): OperationOutcome {
      const result = performOperation(state, op);
      if (!result.ok) throw new Error(`refused: ${result.error}`);
      state = result.state;
      return result.outcome;
    },
    /** Perform an operation that must be refused without touching the bench. */
    refuse(op: LabOperation): string {
      const before = structuredClone(state);
      const result = performOperation(state, op);
      if (result.ok) throw new Error(`should have been refused: ${JSON.stringify(op)}`);
      expect(state).toEqual(before);
      expect(result.errorBn.length).toBeGreaterThan(5);
      expect(result.errorBn).not.toBe(result.error);
      return result.error;
    },
    solution(itemId: string, compoundId: string, concentrationM: number, volumeMl: number) {
      return this.do({
        kind: "add",
        itemId,
        substance: { compoundId, mode: "solution", concentrationM, volumeMl },
      });
    },
    water(itemId: string, volumeMl: number) {
      return this.do({ kind: "add", itemId, substance: { compoundId: "h2o", mode: "liquid", volumeMl } });
    },
    solid(itemId: string, compoundId: string, grams: number) {
      return this.do({
        kind: "add",
        itemId,
        substance: { compoundId, mode: "solid", solidValue: grams, solidUnit: "g" },
      });
    },
    setT(itemId: string, celsius: number) {
      return this.do({ kind: "set-temperature", itemId, celsius });
    },
  };
}

const molOf = (item: LabItem, compoundId: string) =>
  item.contents.filter((c) => c.compoundId === compoundId).reduce((sum, c) => sum + amountToMol(c), 0);

/* ------------------------------------------------------------------ */
/* Pouring                                                             */
/* ------------------------------------------------------------------ */

describe("transfer: pouring liquid between containers", () => {
  it("moves exactly the chosen volume, and the same share of every dissolved substance", () => {
    const b = bench("beaker", "conical-flask");
    b.solution("a", "nacl", 1, 50);
    b.solution("a", "kcl", 0.5, 50);
    const out = b.do({ kind: "transfer", fromId: "a", toId: "b", volumeMl: 25 });

    expect(out.movedMl).toBe(25);
    expect(liquidVolumeMl(b.item("a"))).toBe(75);
    expect(liquidVolumeMl(b.item("b"))).toBe(25);
    expect(molOf(b.item("b"), "nacl")).toBeCloseTo(0.05 / 4, 12);
    expect(molOf(b.item("b"), "kcl")).toBeCloseTo(0.025 / 4, 12);
    expect(molOf(b.item("a"), "nacl")).toBeCloseTo((0.05 * 3) / 4, 12);
    // Pouring does not change strength: both vessels hold the same mixture.
    const nacl = (id: string) => b.item(id).contents.find((c) => c.compoundId === "nacl")!;
    expect(currentMolarity(b.item("a").contents, nacl("a"))).toBeCloseTo(0.5, 12);
    expect(currentMolarity(b.item("b").contents, nacl("b"))).toBeCloseTo(0.5, 12);
  });

  it("without a volume pours everything that fits, and no more", () => {
    const b = bench("beaker", "test-tube");
    b.water("a", 90);
    expect(b.do({ kind: "transfer", fromId: "a", toId: "b" }).movedMl).toBe(30);
    expect(liquidVolumeMl(b.item("a"))).toBe(60);
    expect(b.refuse({ kind: "transfer", fromId: "a", toId: "b" })).toContain("full");
  });

  it("leaves undissolved solids behind", () => {
    const b = bench("beaker", "beaker");
    b.solid("a", "caco3", 2);
    b.water("a", 50);
    b.do({ kind: "transfer", fromId: "a", toId: "b" });
    expect(b.item("a").contents).toEqual([
      { compoundId: "caco3", amount: { value: 2, unit: "g" }, phase: "solid" },
    ]);
    expect(b.item("b").contents.map((c) => c.compoundId)).toEqual(["h2o"]);
  });

  it("refuses impossible pours and says what the limit is", () => {
    const b = bench("beaker", "test-tube", "burner");
    expect(b.refuse({ kind: "transfer", fromId: "a", toId: "b" })).toContain("no liquid");
    b.water("a", 50);
    const pour = (volumeMl: number, toId = "b") =>
      b.refuse({ kind: "transfer", fromId: "a", toId, volumeMl });
    expect(pour(0)).toContain("greater than zero");
    expect(pour(-5)).toContain("greater than zero");
    expect(pour(Number.NaN)).toContain("number of mL");
    expect(pour(Number.POSITIVE_INFINITY)).toContain("number of mL");
    expect(pour(0.001)).toContain("0.01 mL");
    expect(pour(50.5)).toContain("Only 50 mL is available");
    expect(pour(40)).toContain("Only 30 mL more fits");
    expect(pour(10, "a")).toContain("two different containers");
    expect(pour(10, "c")).toContain("must be containers");
    expect(pour(10, "missing")).toContain("no longer on the bench");
    expect(pour(10, "")).toContain("Choose a source and a receiving container");
  });
});

/* ------------------------------------------------------------------ */
/* Combining                                                           */
/* ------------------------------------------------------------------ */

describe("combine: tipping one container into another", () => {
  it("two independently prepared containers: volume, moles, mass and temperature all add up", () => {
    const b = bench("beaker", "beaker");
    // Container A: 50 mL of 1 M NaCl at 25 °C. Container B: 100 mL of water at 70 °C.
    b.solution("a", "nacl", 1, 50);
    b.water("b", 100);
    b.setT("b", 70);
    const massBefore = exactMassG(b.item("a")) + exactMassG(b.item("b"));

    const out = b.do({ kind: "combine", fromId: "a", toId: "b" });

    expect(b.item("a").contents).toEqual([]);
    expect(b.item("a").temperatureC).toBe(25);
    expect(liquidVolumeMl(b.item("b"))).toBe(150);
    expect(molOf(b.item("b"), "nacl")).toBeCloseTo(0.05, 12);
    expect(currentMolarity(b.item("b").contents, b.item("b").contents.find((c) => c.compoundId === "nacl")!)).toBeCloseTo(
      1 / 3,
      10,
    );
    expect(b.item("b").temperatureC).toBeCloseTo((50 * 25 + 100 * 70) / 150, 10); // 55 °C
    expect(exactMassG(b.item("b"))).toBeCloseTo(massBefore, 9);
    expect(massG(b.item("b"))).toBe(152.922); // 150 g water + 0.05 mol × 58.443 g/mol
    expect(out).toMatchObject({ movedMl: 50, volumeMl: 150, massG: 152.922 });
  });

  it("moves solids and filter residue too, unlike pouring", () => {
    const b = bench("beaker", "beaker", "beaker");
    b.solid("a", "zn", 1);
    b.water("a", 20);
    b.do({ kind: "combine", fromId: "a", toId: "b" });
    expect(b.item("a").contents).toEqual([]);
    expect(b.item("b").contents.map((c) => c.compoundId).sort()).toEqual(["h2o", "zn"]);

    b.solution("a", "agno3", 0.1, 10);
    b.solution("a", "nacl", 0.1, 10);
    b.do({ kind: "filter", fromId: "a", toId: "c" });
    expect(b.item("a").residue).toEqual([{ formula: "AgCl", massG: 0.143 }]);
    const out = b.do({ kind: "combine", fromId: "a", toId: "b" });
    expect(out.movedSolidG).toBeCloseTo(0.143, 10);
    expect(b.item("a").residue).toBeUndefined();
    expect(b.item("b").residue).toEqual([{ formula: "AgCl", massG: 0.143 }]);
  });

  it("two strengths of one compound stay apart until stirred, and count as one all along", () => {
    const b = bench("beaker", "beaker");
    b.solution("a", "hcl", 0.1, 50);
    b.solution("b", "hcl", 0.2, 50);
    b.do({ kind: "combine", fromId: "a", toId: "b" });
    const ph = () => runSimulation(buildWorkspaceInput(b.item("b"))).ph!.value;
    const apart = b.item("b").contents;
    expect(apart.map((c) => c.concentration?.value)).toEqual([0.2, 0.1]);
    expect(b.item("b").mixed).toBe(false);
    for (const c of apart) expect(currentMolarity(apart, c)).toBeCloseTo(0.15, 12);
    expect(ph()).toBeCloseTo(-Math.log10(0.15), 6);

    b.do({ kind: "stir", itemId: "b" });
    const [hcl, ...rest] = b.item("b").contents;
    expect(rest).toEqual([]);
    expect(hcl.amount.value).toBeCloseTo(0.015, 12);
    expect(hcl.volumeMl).toBe(100);
    expect(hcl.concentration).toBeUndefined(); // no single stock strength is left
    expect(ph()).toBeCloseTo(-Math.log10(0.15), 6);
  });

  it("the same stock added twice is one line", () => {
    const b = bench("beaker");
    b.solution("a", "hcl", 0.1, 10);
    b.solution("a", "hcl", 0.1, 20);
    expect(b.item("a").contents).toHaveLength(1);
    expect(b.item("a").contents[0]).toMatchObject({ volumeMl: 30, concentration: { value: 0.1, unit: "M" } });
    expect(b.item("a").mixed).toBeUndefined(); // one liquid: nothing to stir
  });

  it("is all or nothing when it does not fit", () => {
    const b = bench("beaker", "test-tube", "burette");
    b.water("a", 50);
    expect(b.refuse({ kind: "combine", fromId: "a", toId: "b" })).toMatch(/needs 50 mL.*only 30 mL is free/);
    b.solid("a", "nacl", 1);
    expect(b.refuse({ kind: "combine", fromId: "a", toId: "c" })).toContain("cannot take solids");
    expect(b.refuse({ kind: "combine", fromId: "b", toId: "a" })).toContain("empty");
  });

  it("does not run a reaction: the contents stay what was put in", () => {
    const b = bench("beaker", "beaker");
    b.solution("a", "hcl", 0.1, 50);
    b.solution("b", "naoh", 0.1, 50);
    const out = b.do({ kind: "combine", fromId: "a", toId: "b" });
    expect(b.item("b").contents.map((c) => [c.compoundId, c.amount.value])).toEqual([
      ["naoh", 0.005],
      ["hcl", 0.005],
    ]);
    expect(b.item("b").temperatureC).toBe(25); // reaction heat is not applied here
    expect(out).not.toHaveProperty("ph");
  });
});

/* ------------------------------------------------------------------ */
/* Stirring                                                            */
/* ------------------------------------------------------------------ */

describe("stir: mixing and dissolving", () => {
  it("dissolves a solid, keeping mass and volume", () => {
    const b = bench("beaker");
    b.water("a", 100);
    b.solid("a", "nacl", 5);
    expect(b.item("a").mixed).toBe(false);
    const before = exactMassG(b.item("a"));

    const out = b.do({ kind: "stir", itemId: "a" });
    expect(out.dissolved).toEqual([{ compoundId: "nacl", massG: 5 }]);
    expect(out.undissolved).toEqual([]);
    expect(b.item("a").contents.some((c) => c.phase === "solid")).toBe(false);
    expect(b.item("a").mixed).toBe(true);
    expect(liquidVolumeMl(b.item("a"))).toBe(100);
    expect(exactMassG(b.item("a"))).toBeCloseTo(before, 9);
    expect(massG(b.item("a"))).toBe(105);
    const salt = b.item("a").contents.find((c) => c.compoundId === "nacl")!;
    expect(currentMolarity(b.item("a").contents, salt)).toBeCloseTo(5 / 58.443 / 0.1, 9);
  });

  it("stops at saturation, and more water dissolves the rest", () => {
    const b = bench("beaker");
    b.water("a", 50);
    b.solid("a", "nacl", 20); // 36 g/100 g water → 18 g fits in 50 mL
    const first = b.do({ kind: "stir", itemId: "a" });
    expect(first.dissolved![0].massG).toBeCloseTo(18, 9);
    expect(first.undissolved).toEqual([{ compoundId: "nacl", massG: 2, reason: "saturated" }]);

    // Stirring again changes nothing: the solution is full.
    const again = b.do({ kind: "stir", itemId: "a" });
    expect(again.dissolved).toEqual([]);
    expect(again.undissolved![0].massG).toBeCloseTo(2, 9);

    b.water("a", 10);
    const last = b.do({ kind: "stir", itemId: "a" });
    expect(last.dissolved![0].massG).toBeCloseTo(2, 9);
    expect(last.undissolved).toEqual([]);
    expect(molOf(b.item("a"), "nacl") * 58.443).toBeCloseTo(20, 9);
  });

  it("a dissolved solid is carried along when the solution is poured", () => {
    const b = bench("beaker", "beaker");
    b.water("a", 100);
    b.solid("a", "nacl", 5);
    b.do({ kind: "stir", itemId: "a" });
    b.do({ kind: "transfer", fromId: "a", toId: "b", volumeMl: 20 });
    expect(molOf(b.item("b"), "nacl") * 58.443).toBeCloseTo(1, 9);
    expect(massG(b.item("b"))).toBe(21);
    expect(b.item("b").mixed).toBe(true); // it came from a stirred vessel
  });

  it("says why something stays solid", () => {
    const b = bench("beaker");
    b.water("a", 100);
    b.solid("a", "zn", 1);
    b.solid("a", "caco3", 1);
    b.solid("a", "nabr", 1);
    const { undissolved, dissolved } = b.do({ kind: "stir", itemId: "a" });
    expect(dissolved).toEqual([]);
    expect(Object.fromEntries(undissolved!.map((u) => [u.compoundId, u.reason]))).toEqual({
      zn: "insoluble",
      caco3: "insoluble",
      nabr: "no-data",
    });
  });

  it("does not dissolve a salt in pure ethanol", () => {
    const b = bench("beaker");
    b.do({ kind: "add", itemId: "a", substance: { compoundId: "ethanol", mode: "liquid", volumeMl: 50 } });
    b.solid("a", "nacl", 1);
    expect(b.do({ kind: "stir", itemId: "a" }).undissolved![0].reason).toBe("no-water");
  });

  it("refuses where there is nothing to stir or no room to do it", () => {
    const b = bench("beaker", "burette");
    expect(b.refuse({ kind: "stir", itemId: "a" })).toContain("no liquid to stir");
    b.solid("a", "nacl", 1);
    expect(b.refuse({ kind: "stir", itemId: "a" })).toContain("no liquid to stir");
    b.water("b", 10);
    expect(b.refuse({ kind: "stir", itemId: "b" })).toContain("too narrow");
  });

  it("marks a vessel unmixed only when there is something to mix", () => {
    const b = bench("beaker", "beaker");
    b.water("a", 50);
    expect(b.item("a").mixed).toBeUndefined();
    b.water("a", 10);
    expect(b.item("a").mixed).toBeUndefined(); // water into water
    b.solution("a", "hcl", 0.1, 10);
    expect(b.item("a").mixed).toBe(false);
    b.do({ kind: "stir", itemId: "a" });
    expect(b.item("a").mixed).toBe(true);
    b.solution("b", "nacl", 0.1, 10);
    b.do({ kind: "transfer", fromId: "b", toId: "a", volumeMl: 5 });
    expect(b.item("a").mixed).toBe(false); // needs stirring again
  });
});

/* ------------------------------------------------------------------ */
/* Measuring                                                           */
/* ------------------------------------------------------------------ */

describe("measure: reading a volume off the vessel's scale", () => {
  it.each([
    ["measuring-cylinder", 63.4, 63, 0.5],
    ["beaker", 63.4, 75, 12.5],
    ["conical-flask", 60, 50, 12.5],
    ["pipette", 7.26, 7.3, 0.05],
  ] as const)("%s holding %d mL reads %d ± %d mL", (equipment, ml, value, uncertainty) => {
    const b = bench(equipment);
    b.water("a", ml);
    const { reading } = b.do({ kind: "measure", itemId: "a" });
    expect(reading).toMatchObject({ valueMl: value, uncertaintyMl: uncertainty });
  });

  it("a burette is read from the top down", () => {
    const b = bench("burette");
    b.water("a", 45);
    expect(b.do({ kind: "measure", itemId: "a" }).reading).toEqual({
      valueMl: 45,
      uncertaintyMl: 0.05,
      divisionMl: 0.1,
      scaleMl: 5,
    });
  });

  it("the true volume always lies inside the stated uncertainty", () => {
    for (const eq of EQUIPMENT.filter((e) => e.graduationStepMl)) {
      for (let k = 1; k <= 97; k++) {
        const ml = (eq.capacityMl! * k) / 97;
        const b = bench(eq.id);
        b.water("a", ml);
        const result = performOperation(b.state, { kind: "measure", itemId: "a" });
        if (!result.ok) {
          expect(ml, eq.id).toBeLessThan(eq.graduationStepMl!); // below the first mark
          continue;
        }
        const { valueMl, uncertaintyMl } = result.outcome.reading!;
        expect(Math.abs(valueMl - ml), `${eq.id} ${ml}`).toBeLessThanOrEqual(uncertaintyMl + 1e-9);
      }
    }
  });

  it("refuses vessels without a scale, empty vessels and volumes below the first mark", () => {
    const b = bench("test-tube", "measuring-cylinder", "beaker");
    b.water("a", 10);
    expect(b.refuse({ kind: "measure", itemId: "a" })).toContain("no volume scale");
    expect(b.refuse({ kind: "measure", itemId: "b" })).toContain("no liquid");
    b.water("c", 5);
    expect(b.refuse({ kind: "measure", itemId: "c" })).toContain("first mark (25 mL)");
  });

  it("reading does not disturb the contents", () => {
    const b = bench("measuring-cylinder");
    b.water("a", 40);
    const before = b.state;
    b.do({ kind: "measure", itemId: "a" });
    expect(b.state).toBe(before);
  });
});

/* ------------------------------------------------------------------ */
/* Heating and cooling                                                 */
/* ------------------------------------------------------------------ */

describe("heat, cool and set temperature", () => {
  it("heats and cools in steps and stops at the supported limits", () => {
    const b = bench("beaker");
    b.water("a", 50);
    expect(b.do({ kind: "heat", itemId: "a", deltaC: 10 }).temperatureC).toBe(35);
    expect(b.do({ kind: "heat", itemId: "a", deltaC: -20 }).temperatureC).toBe(15);
    expect(b.do({ kind: "heat", itemId: "a", deltaC: 500 }).temperatureC).toBe(100);
    expect(b.refuse({ kind: "heat", itemId: "a", deltaC: 10 })).toContain("Already at 100 °C");
    expect(b.do({ kind: "heat", itemId: "a", deltaC: -500 }).temperatureC).toBe(0);
    expect(b.refuse({ kind: "heat", itemId: "a", deltaC: -1 })).toContain("Already at 0 °C");
    expect(liquidVolumeMl(b.item("a"))).toBe(50); // a beaker loses nothing in this model
  });

  it("sets an exact temperature inside the range only", () => {
    const b = bench("beaker");
    b.water("a", 50);
    expect(b.setT("a", 62.5).temperatureC).toBe(62.5);
    const set = (celsius: number) => b.refuse({ kind: "set-temperature", itemId: "a", celsius });
    expect(set(101)).toContain("from 0 to 100 °C");
    expect(set(-1)).toContain("from 0 to 100 °C");
    expect(set(Number.NaN)).toContain("number of °C");
    expect(set(62.5)).toContain("already at 62.5 °C");
  });

  it("keeps a pure liquid within the range where it is a liquid", () => {
    const b = bench("beaker", "beaker");
    b.do({ kind: "add", itemId: "a", substance: { compoundId: "ethanol", mode: "liquid", volumeMl: 50 } });
    expect(b.refuse({ kind: "set-temperature", itemId: "a", celsius: 90 })).toContain("0 to 78.2 °C");
    b.do({ kind: "add", itemId: "b", substance: { compoundId: "ch3cooh", mode: "liquid", volumeMl: 50 } });
    expect(b.do({ kind: "heat", itemId: "b", deltaC: -20 }).temperatureC).toBe(16.6); // glacial acid freezes there
    b.water("a", 50); // with water in it the ordinary range applies
    expect(b.setT("a", 90).temperatureC).toBe(90);
  });

  it("refuses measuring glassware and empty containers", () => {
    const b = bench("measuring-cylinder", "beaker", "burette", "pipette", "dropper");
    for (const id of ["a", "c", "d", "e"]) {
      b.water(id, 5);
      expect(b.refuse({ kind: "heat", itemId: id, deltaC: 10 }), id).toContain("Measuring glassware");
    }
    expect(b.refuse({ kind: "heat", itemId: "b", deltaC: 10 })).toContain("empty");
    expect(b.refuse({ kind: "set-temperature", itemId: "b", celsius: 50 })).toContain("empty");
    b.water("b", 5);
    expect(b.refuse({ kind: "heat", itemId: "b", deltaC: 0 })).toContain("how many degrees");
    expect(b.refuse({ kind: "heat", itemId: "b", deltaC: Number.NaN })).toContain("how many degrees");
  });

  it("a stock from the shelf (25 °C) cools a hot solution", () => {
    const b = bench("beaker");
    b.water("a", 50);
    b.setT("a", 75);
    b.solution("a", "nacl", 1, 50);
    expect(b.item("a").temperatureC).toBeCloseTo(50, 10);
    b.solid("a", "nacl", 1);
    expect(b.item("a").temperatureC).toBeCloseTo(50, 10); // a solid's heat is neglected
  });

  it("a small hot portion barely warms a large cold one", () => {
    const b = bench("beaker", "beaker");
    b.water("a", 5);
    b.setT("a", 90);
    b.water("b", 200);
    b.do({ kind: "transfer", fromId: "a", toId: "b" });
    expect(b.item("b").temperatureC).toBeCloseTo((5 * 90 + 200 * 25) / 205, 10); // 26.6 °C, not 90
  });

  it("many small additions add up to the same temperature as one large one", () => {
    const drops = bench("beaker", "beaker");
    const once = bench("beaker", "beaker");
    for (const b of [drops, once]) {
      b.water("a", 100);
      b.setT("a", 30);
      b.water("b", 100);
    }
    for (let i = 0; i < 500; i++) drops.do({ kind: "transfer", fromId: "b", toId: "a", volumeMl: 0.2 });
    once.do({ kind: "transfer", fromId: "b", toId: "a" });
    expect(drops.item("a").temperatureC).toBeCloseTo(once.item("a").temperatureC, 6); // 27.5 °C
    expect(liquidVolumeMl(drops.item("a"))).toBeCloseTo(200, 6);
  });
});

describe("evaporation from an open dish", () => {
  it("only the water leaves: the mass lost is the mass evaporated", () => {
    const b = bench("evaporating-dish");
    b.solution("a", "nacl", 6, 20);
    const before = exactMassG(b.item("a"));
    const out = b.do({ kind: "heat", itemId: "a", deltaC: 50 });
    expect(out.evaporatedMl).toBeCloseTo(10, 10);
    expect(out.evaporatedG).toBeCloseTo(10, 9);
    expect(exactMassG(b.item("a"))).toBeCloseTo(before - 10, 9);
    expect(molOf(b.item("a"), "nacl")).toBeCloseTo(0.12, 10); // crystals + solution
  });

  it("setting a temperature loses as much liquid as heating there in steps", () => {
    const steps = bench("evaporating-dish");
    const jump = bench("evaporating-dish");
    for (const b of [steps, jump]) b.solution("a", "nacl", 6, 20);
    for (let i = 0; i < 5; i++) steps.do({ kind: "heat", itemId: "a", deltaC: 10 });
    jump.setT("a", 75);
    expect(liquidVolumeMl(jump.item("a"))).toBeCloseTo(liquidVolumeMl(steps.item("a")), 9);
    expect(massG(jump.item("a"))).toBe(massG(steps.item("a")));
  });

  it("boiling pure water away takes its moles with it", () => {
    const b = bench("evaporating-dish");
    b.water("a", 10);
    b.do({ kind: "heat", itemId: "a", deltaC: 25 }); // 5 mL
    expect(molOf(b.item("a"), "h2o")).toBeCloseTo(5 / 18.015, 9);
    b.do({ kind: "heat", itemId: "a", deltaC: 25 });
    expect(b.item("a").contents).toEqual([]);
    expect(b.item("a").temperatureC).toBe(25); // an empty dish is just an empty dish
  });

  it("sulfuric acid stays behind as concentrated acid", () => {
    const b = bench("evaporating-dish");
    b.solution("a", "h2so4", 1, 18);
    b.do({ kind: "heat", itemId: "a", deltaC: 75 });
    for (let i = 0; i < 5; i++) {
      if (!performOperation(b.state, { kind: "heat", itemId: "a", deltaC: 25 }).ok) break;
      b.do({ kind: "heat", itemId: "a", deltaC: 25 });
    }
    const [acid] = b.item("a").contents;
    expect(acid.compoundId).toBe("h2so4");
    expect(acid.amount.value).toBeCloseTo(0.018, 12);
    expect(currentMolarity([acid], acid)).toBeCloseTo(18, 6);
  });

  it("two stocks of one acid share the same limit: the excess leaves as vapour", () => {
    const b = bench("evaporating-dish");
    b.solution("a", "hcl", 6, 10);
    b.solution("a", "hcl", 12, 10);
    b.do({ kind: "heat", itemId: "a", deltaC: 75 }); // 15 of 20 mL
    const { contents } = b.item("a");
    expect(liquidVolumeMl(b.item("a"))).toBeCloseTo(5, 9);
    expect(currentMolarity(contents, contents[0])).toBeCloseTo(12.1, 9);
  });
});

/* ------------------------------------------------------------------ */
/* Emptying                                                            */
/* ------------------------------------------------------------------ */

describe("filtering and emptying", () => {
  it("filtering a plain suspension reports the solid it held back", () => {
    const b = bench("beaker", "beaker");
    b.solid("a", "caco3", 2);
    b.water("a", 30);
    expect(b.do({ kind: "filter", fromId: "a", toId: "b" })).toMatchObject({
      movedMl: 30,
      residueG: 0,
      retainedSolidG: 2,
    });
  });

  it("takes a precipitate out of a liquid mixed from two stocks of the same salt", () => {
    const b = bench("beaker", "beaker");
    b.solution("a", "agno3", 0.1, 10);
    b.solution("a", "agno3", 0.2, 10);
    b.solution("a", "nacl", 0.1, 30);
    b.do({ kind: "filter", fromId: "a", toId: "b" });
    expect(b.item("a").residue).toEqual([{ formula: "AgCl", massG: 0.43 }]); // 0.003 mol × 143.32 g/mol
    expect(molOf(b.item("b"), "agno3")).toBe(0);
    expect(liquidVolumeMl(b.item("b"))).toBeCloseTo(50, 9);
  });

  it("removes liquid, solids and residue, and reports what was thrown away", () => {
    const b = bench("beaker", "beaker");
    b.solution("a", "agno3", 0.1, 10);
    b.solution("a", "nacl", 0.1, 10);
    b.do({ kind: "filter", fromId: "a", toId: "b" });
    expect(massG(b.item("a"))).toBe(0.143);
    expect(b.do({ kind: "empty", itemId: "a" })).toMatchObject({ discardedMl: 0, discardedG: 0.143 });
    expect(b.item("a")).toMatchObject({ contents: [], temperatureC: 25 });
    expect(b.item("a").residue).toBeUndefined();
    expect(massG(b.item("a"))).toBe(0);
    expect(b.refuse({ kind: "empty", itemId: "a" })).toContain("already empty");
  });

  it("clears the titration log of an emptied flask", () => {
    const b = bench("conical-flask", "burette");
    b.solution("a", "hcl", 0.1, 25);
    b.solution("b", "naoh", 0.1, 50);
    b.do({ kind: "deliver", fromId: "b", toId: "a", volumeMl: 5 });
    expect(b.state.titration.a.points).toHaveLength(2);
    b.do({ kind: "empty", itemId: "a" });
    expect(b.state.titration).toEqual({});
  });
});

/* ------------------------------------------------------------------ */
/* What can be taken from the shelf                                     */
/* ------------------------------------------------------------------ */

describe("add: only substances and quantities that can exist", () => {
  const add = (substance: AddSubstancePayload, equipment: EquipmentId = "beaker") => {
    const b = bench(equipment);
    return b.refuse({ kind: "add", itemId: "a", substance });
  };

  it("adding the same solid twice doubles it, in any unit", () => {
    const b = bench("beaker");
    b.solid("a", "zn", 1);
    b.solid("a", "zn", 1);
    expect(b.item("a").contents).toEqual([
      { compoundId: "zn", amount: { value: 2, unit: "g" }, phase: "solid" },
    ]);
    b.do({
      kind: "add",
      itemId: "a",
      substance: { compoundId: "zn", mode: "solid", solidValue: 10, solidUnit: "mmol" },
    });
    expect(massG(b.item("a"))).toBe(2.654); // 2 g + 0.01 mol × 65.38 g/mol
    expect(buildWorkspaceInput(b.item("a")).substances).toHaveLength(1);
  });

  it("millimoles weigh what they should and reach the engine", () => {
    const b = bench("beaker");
    b.do({
      kind: "add",
      itemId: "a",
      substance: { compoundId: "zn", mode: "solid", solidValue: 10, solidUnit: "mmol" },
    });
    expect(massG(b.item("a"))).toBe(0.654);
    expect(buildWorkspaceInput(b.item("a")).substances).toHaveLength(1);
  });

  it("milligrams and kilograms react like the same mass in grams", () => {
    const [g, mg, kg] = ([["g", 1], ["mg", 1000], ["kg", 0.001]] as const).map(([solidUnit, solidValue]) => {
      const b = bench("beaker");
      b.solution("a", "hcl", 1, 50);
      b.do({ kind: "add", itemId: "a", substance: { compoundId: "zn", mode: "solid", solidValue, solidUnit } });
      expect(exactMassG(b.item("a"))).toBeCloseTo(50 + 0.05 * 36.46 + 1, 9);
      return runSimulation(buildWorkspaceInput(b.item("a")));
    });
    expect(g.balancedEquation).toBe("Zn + 2HCl → ZnCl2 + H2");
    for (const same of [mg, kg]) {
      expect(same.products).toEqual(g.products);
      expect(same.temperatureC).toEqual(g.temperatureC);
    }
  });

  it("refuses quantities that are not usable numbers", () => {
    for (const solidValue of [0, -1]) {
      expect(add({ compoundId: "zn", mode: "solid", solidValue })).toContain("greater than zero");
    }
    for (const solidValue of [Number.NaN, Number.POSITIVE_INFINITY, undefined]) {
      expect(add({ compoundId: "zn", mode: "solid", solidValue })).toContain("as a number");
    }
    expect(add({ compoundId: "h2o", mode: "liquid", volumeMl: -3 })).toContain("greater than zero");
    expect(add({ compoundId: "hcl", mode: "solution", volumeMl: 10, concentrationM: 0 })).toContain("greater than zero");
    expect(add({ compoundId: "hcl", mode: "solution", volumeMl: 10 })).toContain("number of mol/L");
    expect(add({ compoundId: "nope", mode: "solid", solidValue: 1 })).toContain("Unknown chemical");
  });

  it("refuses more than fits, counting the space solids take", () => {
    const b = bench("test-tube");
    b.water("a", 25);
    expect(
      b.refuse({ kind: "add", itemId: "a", substance: { compoundId: "h2o", mode: "liquid", volumeMl: 6 } }),
    ).toMatch(/needs 6 mL and 5 of 30 mL is free/);
    // 100 g of copper is 100 / 8.96 = 11.2 mL.
    expect(
      b.refuse({ kind: "add", itemId: "a", substance: { compoundId: "cu", mode: "solid", solidValue: 100 } }),
    ).toContain("11.16 mL");
    b.solid("a", "cu", 40);
    expect(solidVolumeMl(b.item("a"))).toBeCloseTo(40 / 8.96, 6);
    expect(
      b.refuse({ kind: "add", itemId: "a", substance: { compoundId: "h2o", mode: "liquid", volumeMl: 1 } }),
    ).toContain("Not enough space");
    expect(add({ compoundId: "cu", mode: "solid", solidValue: 1e9 })).toContain("Not enough space");
  });

  it("refuses forms a chemical does not come in", () => {
    const solution = (compoundId: string) =>
      add({ compoundId, mode: "solution", concentrationM: 0.1, volumeMl: 10 });
    expect(solution("zn")).toContain("is a metal");
    expect(solution("caco3")).toContain("practically insoluble");
    expect(solution("sio2")).toContain("practically insoluble");
    expect(solution("cao")).toContain("reacts with water");
    expect(solution("h2o")).toContain("added as a liquid");
    expect(add({ compoundId: "h2o", mode: "solid", solidValue: 1 })).toContain("not a solid");
    expect(add({ compoundId: "nacl", mode: "liquid", volumeMl: 10 })).toContain("is a solid at room temperature");
    expect(add({ compoundId: "hcl", mode: "liquid", volumeMl: 10 })).toContain("comes as a solution");
    expect(add({ compoundId: "nacl", mode: "solid", solidValue: 1 }, "burette")).toContain("Solids cannot go");
    expect(add({ compoundId: "nacl", mode: "solid", solidValue: 1 }, "burner")).toContain("cannot hold substances");
  });

  it("refuses solutions stronger than can be made", () => {
    const max = (compoundId: string, concentrationM: number) =>
      add({ compoundId, mode: "solution", concentrationM, volumeMl: 10 });
    expect(max("hcl", 1000)).toContain("12.1 M");
    expect(max("nacl", 31)).toContain("stops at 30 M");
    expect(max("co2", 0.1)).toContain("0.034 M");
    expect(max("ethanol", 20)).toContain("17.1 M");
    expect(max("nabr", 11)).toContain("No solubility is on record");
  });

  it("accepts a stock above the recorded solubility, and says so in the notebook line", () => {
    const b = bench("beaker");
    const add = (concentrationM: number) =>
      b.do({ kind: "add", itemId: "a", substance: { compoundId: "nacl", mode: "solution", concentrationM, volumeMl: 10 } });
    expect(add(6)).not.toHaveProperty("warning");
    const { warning, warningBn } = add(7);
    expect(warning).toBe(
      "7 M is above the recorded solubility of Sodium chloride (about 6.16 M at room temperature). " +
        "In a real lab the excess would stay undissolved or crystallise.",
    );
    expect(warningBn).toContain("6.16 M");
    expect(molOf(b.item("a"), "nacl")).toBeCloseTo(0.13, 12);
  });

  it("every chemical can be added in each form it offers, up to the limit shown", () => {
    for (const rec of COMPOUNDS) {
      const modes = dispenseModes(rec);
      expect(modes.length, rec.id).toBeGreaterThan(0);
      for (const mode of modes) {
        const limit = solutionLimit(rec);
        const strongest = limit.possible ? Number(shownLimit(limit.molarity)) : undefined;
        const made = contentFromShelf(rec, {
          compoundId: rec.id,
          mode,
          solidValue: 1,
          volumeMl: 10,
          concentrationM: strongest,
        });
        expect(made.ok, `${rec.id} ${mode} ${strongest}`).toBe(true);
        if (!made.ok) continue;
        expect(amountToMol(made.content), `${rec.id} ${mode}`).toBeGreaterThan(0);
        expect(Number.isFinite(amountToG(made.content))).toBe(true);
      }
    }
  });

  it("pure liquids are weighed by their density, indicators as a 1% solution", () => {
    const b = bench("beaker", "beaker");
    b.do({ kind: "add", itemId: "a", substance: { compoundId: "ethanol", mode: "liquid", volumeMl: 100 } });
    expect(massG(b.item("a"))).toBe(78.9);
    expect(molOf(b.item("a"), "ethanol")).toBeCloseTo(78.9 / 46.07, 9);
    b.do({ kind: "add", itemId: "b", substance: { compoundId: "phenolphthalein", mode: "liquid", volumeMl: 1 } });
    expect(molOf(b.item("b"), "phenolphthalein")).toBeCloseTo(0.01 / 318.33, 12);
    expect(massG(b.item("b"))).toBe(1.01);
  });

  it("a ready-made salt solution is the same substance as the dissolved salt", () => {
    const b = bench("beaker", "beaker");
    b.solution("a", "nacl-aq", 0.1, 10);
    expect(b.item("a").contents[0]).toMatchObject({ compoundId: "nacl", phase: "aqueous" });
    // So the engine sees salt water and silver nitrate, whichever bottle was used.
    b.solution("a", "agno3", 0.1, 10);
    b.solution("b", "nacl", 0.1, 10);
    b.solution("b", "agno3", 0.1, 10);
    const [ready, dissolved] = ["a", "b"].map((id) => runSimulation(buildWorkspaceInput(b.item(id))));
    expect(ready.balancedEquation).toBe("AgNO3 + NaCl → AgCl(s) + NaNO3");
    expect(ready.products).toEqual(dissolved.products);
  });

  it("lists the chemicals whose strongest solution is not on record", () => {
    const unrecorded = COMPOUNDS.filter((c) => {
      const limit = solutionLimit(c);
      return limit.possible && limit.basis === "unrecorded";
    }).map((c) => c.id);
    // Known gaps in the data, listed so that a new record cannot join them unnoticed.
    expect(unrecorded.sort()).toEqual(["h2so3", "hno2", "nabr", "sncl2", "urea"]);
    expect(UNRECORDED_MAX_MOLARITY).toBe(10);
  });
});

/* ------------------------------------------------------------------ */
/* Conservation under long random sequences                             */
/* ------------------------------------------------------------------ */

/** Small deterministic generator, so a failure can be replayed. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("conservation: any sequence of operations keeps the books balanced", () => {
  const VESSELS: EquipmentId[] = [
    "beaker",
    "conical-flask",
    "test-tube",
    "measuring-cylinder",
    "evaporating-dish",
    "burette",
    "dropper",
  ];
  const IDS = VESSELS.map((_, i) => "abcdefghij"[i]);
  const CHEMICALS = ["h2o", "nacl", "hcl", "naoh", "zn", "caco3", "cuso4", "ethanol", "kno3", "h2so4", "nabr"];

  /** Amount of a compound (by formula) on the whole bench, mol. */
  const onBench = (state: BenchState) => {
    const total: Record<string, number> = {};
    for (const item of state.items) {
      for (const c of item.contents) {
        const { formula } = COMPOUND_BY_ID[c.compoundId];
        total[formula] = (total[formula] ?? 0) + amountToMol(c);
      }
    }
    return total;
  };
  const benchMass = (state: BenchState) => state.items.reduce((sum, i) => sum + exactMassG(i), 0);

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("seed %i: 2000 operations", (seed) => {
    const random = mulberry32(seed);
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const between = (low: number, high: number) => low + random() * (high - low);

    /** Mostly sensible requests, with a tail of impossible ones. */
    const propose = (): LabOperation => {
      const itemId = pick(IDS);
      const toId = pick(IDS);
      const kind = pick([
        "add", "add", "add", "add", "transfer", "transfer", "transfer-all", "combine",
        "stir", "stir", "measure", "heat", "heat", "set-temperature", "empty",
      ] as const);
      switch (kind) {
        case "add": {
          const rec = COMPOUND_BY_ID[pick(CHEMICALS)];
          const mode = random() < 0.9 ? pick(dispenseModes(rec)) : pick(["solid", "solution", "liquid"] as const);
          const solidUnit = pick(["g", "mg", "kg", "mmol"] as const);
          const perUnit = { g: 1, mg: 1000, kg: 0.001, mmol: 10 }[solidUnit];
          return {
            kind: "add",
            itemId,
            substance: {
              compoundId: rec.id,
              mode,
              solidUnit,
              solidValue: between(-0.2, 4) * perUnit,
              // Half of them from two standard bottles, so that stocks meet again.
              concentrationM: random() < 0.5 ? pick([0.1, 1]) : between(-0.1, 4),
              volumeMl: between(-0.5, 12),
            },
          };
        }
        case "transfer":
          return { kind, fromId: itemId, toId, volumeMl: between(-0.5, 15) };
        case "transfer-all":
          return { kind: "transfer", fromId: itemId, toId };
        case "combine":
          return { kind, fromId: itemId, toId };
        case "heat":
          return { kind, itemId, deltaC: Math.round(between(-30, 30)) };
        case "set-temperature":
          return { kind, itemId, celsius: between(-10, 110) };
        default:
          return { kind, itemId };
      }
    };

    const b = bench(...VESSELS);
    let expectedMass = 0;
    let refused = 0;
    const accepted: Partial<Record<LabOperation["kind"], number>> = {};

    for (let step = 0; step < 2000; step++) {
      const op = propose();
      const before = b.state;
      const result = performOperation(before, op);
      const label = `seed ${seed} step ${step} ${op.kind}`;
      if (!result.ok) {
        refused++;
        expect(b.state, label).toBe(before);
        continue;
      }
      accepted[op.kind] = (accepted[op.kind] ?? 0) + 1;
      b.do(op);

      // Mass: only adding, emptying and evaporating may change the total.
      if (op.kind === "add") {
        const made = contentFromShelf(COMPOUND_BY_ID[op.substance.compoundId], op.substance);
        if (made.ok) expectedMass += exactMassG({ contents: [made.content] });
      }
      if (op.kind === "empty") {
        expectedMass -= exactMassG(before.items.find((i) => i.instanceId === op.itemId)!);
      }
      expectedMass -= result.outcome.evaporatedG ?? 0;
      expect(Math.abs(benchMass(b.state) - expectedMass), `${label}: mass`).toBeLessThan(1e-6);

      // Amounts: moving, mixing, measuring and heating a closed vessel change no substance.
      if (op.kind !== "add" && op.kind !== "empty" && !result.outcome.evaporatedMl) {
        const was = onBench(before);
        const now = onBench(b.state);
        for (const formula of new Set([...Object.keys(was), ...Object.keys(now)])) {
          expect(Math.abs((now[formula] ?? 0) - (was[formula] ?? 0)), `${label}: ${formula}`).toBeLessThan(1e-9);
        }
      }

      // Every container stays physically possible.
      for (const i of b.state.items) {
        const where = `${label}: ${i.equipmentId}`;
        expect(liquidVolumeMl(i) + solidVolumeMl(i), where).toBeLessThanOrEqual(capacityOf(i) + 1e-6);
        expect(i.temperatureC, where).toBeGreaterThanOrEqual(0);
        expect(i.temperatureC, where).toBeLessThanOrEqual(100);
        // One line per compound, phase and stock; one per compound and phase once stirred.
        const keys = i.contents.map((c) => `${c.compoundId}/${c.phase}${i.mixed ? "" : `/${stockMolarity(c)}`}`);
        expect(new Set(keys).size, where).toBe(keys.length);
        for (const c of i.contents) {
          expect(c.amount.value, `${where} ${c.compoundId}`).toBeGreaterThan(0);
          expect(c.amount.value, `${where} ${c.compoundId}`).toBeLessThan(1e4);
          expect(c.volumeMl ?? 0, where).toBeGreaterThanOrEqual(0);
        }
        if (i.contents.length === 0) expect(i.temperatureC, where).toBe(25);
      }
    }
    // The run must do real work with every kind of operation, and hit refusals too.
    for (const kind of ["add", "transfer", "combine", "stir", "measure", "heat", "set-temperature", "empty"] as const) {
      expect(accepted[kind] ?? 0, kind).toBeGreaterThan(20);
    }
    expect(Object.values(accepted).reduce((x, y) => x + y, 0)).toBeGreaterThan(700);
    expect(refused).toBeGreaterThan(200);
  });

  it("random sequences cover every container type in the lab", () => {
    const covered = new Set(VESSELS);
    const missing = EQUIPMENT.filter((e) => isContainer(e.id) && !covered.has(e.id)).map((e) => e.id);
    expect(missing).toEqual(["watch-glass", "pipette"]); // same rules as the dish and the burette
  });
});
