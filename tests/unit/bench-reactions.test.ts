/**
 * Bench state: adding chemicals, pouring, mixing, titrating and filtering
 * through the real store, and what the containers hold afterwards.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { LabItem } from "@/domain/types";
import { contentGrams, contentMoles } from "@/engines/chemistry/container";
import { resolveSpecies } from "@/engines/chemistry/species";
import { containerView } from "@/state/container-view";
import {
  liquidVolumeMl,
  massG,
  useWorkspace,
  type AddSubstancePayload,
} from "@/state/workspace-store";

const store = () => useWorkspace.getState();
const item = (id: string): LabItem => store().items.find((i) => i.instanceId === id)!;
const place = (id: string) => store().addEquipment(id as never);
/** Formula → moles in a container. */
const inside = (id: string): Record<string, number> =>
  Object.fromEntries(
    item(id).contents.map((c) => [resolveSpecies(c.compoundId)!.formula, contentMoles(c)]),
  );
const add = (id: string, payload: AddSubstancePayload, react = true) =>
  store().addSubstance(id, payload, { react });
const solution = (compoundId: string, concentrationM: number, volumeMl: number) =>
  ({ compoundId, mode: "solution", concentrationM, volumeMl }) as const;
const weighed = (compoundId: string, solidValue: number, solidUnit: "g" | "mol" | "mmol" = "g") =>
  ({ compoundId, mode: "solid", solidValue, solidUnit }) as const;
const water = (volumeMl: number) => ({ compoundId: "h2o", mode: "liquid", volumeMl }) as const;

beforeEach(() => {
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null, titration: {} });
});

describe("adding chemicals", () => {
  it("stores the amount that molarity and volume give", () => {
    const a = place("beaker");
    expect(add(a, solution("hcl", 0.25, 40)).ok).toBe(true);
    expect(inside(a)).toEqual({ HCl: 0.01 });
    expect(liquidVolumeMl(item(a))).toBe(40);
  });

  it("adds up the same solid, in grams and in mixed units", () => {
    const a = place("beaker");
    add(a, weighed("nacl", 2));
    add(a, weighed("nacl", 3));
    expect(item(a).contents).toHaveLength(1);
    expect(contentGrams(item(a).contents[0])).toBeCloseTo(5, 9);
    add(a, weighed("nacl", 10, "mmol"));
    expect(inside(a).NaCl).toBeCloseTo(5 / 58.443 + 0.01, 9);
    expect(massG(item(a))).toBeCloseTo(5 + 0.58443, 3);
  });

  it("carries out the reaction with what is already there", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    const res = add(a, solution("naoh", 0.1, 50));
    expect(res.reaction?.status).toBe("reacted");
    expect(Object.keys(inside(a)).sort()).toEqual(["H2O", "NaCl"]);
    expect(item(a).temperatureC).toBeCloseTo(25.68, 2);
    // One undo takes back the addition and its reaction together.
    store().undo();
    expect(inside(a)).toEqual({ HCl: 0.005 });
    expect(item(a).temperatureC).toBe(25);
  });

  it("refuses impossible additions in both languages and changes nothing", () => {
    const a = place("beaker");
    const tool = place("thermometer");
    const before = JSON.stringify(store().items);
    const refused = [
      add(a, solution("hcl", 0, 50)),
      add(a, solution("hcl", Number.NaN, 50)),
      add(a, weighed("nacl", -1)),
      add(a, water(251)),
      add(tool, water(10)),
      store().addSubstance(a, { compoundId: "unobtainium", mode: "solid", solidValue: 1 }),
    ];
    for (const r of refused) {
      expect(r.ok).toBe(false);
      expect(r.error).toBeTruthy();
      expect(r.errorBn).toBeTruthy();
    }
    expect(refused[3].error).toBe("Not enough space for 251 mL: 250 mL free of 250 mL");
    expect(JSON.stringify(store().items)).toBe(before);
  });

  it("gives equal vessels different names", () => {
    const names = [place("beaker"), place("beaker"), place("beaker")].map((id) => item(id).label);
    expect(names).toEqual(["Beaker (250 mL)", "Beaker (250 mL) #2", "Beaker (250 mL) #3"]);
  });
});

describe("pouring", () => {
  const pair = () => {
    const a = place("beaker");
    const b = place("beaker");
    return { a, b };
  };

  it("combines two beakers, reacts, and empties the source", () => {
    const { a, b } = pair();
    add(a, solution("agno3", 0.1, 20));
    add(b, solution("nacl", 0.2, 20));
    const res = store().transfer(a, b);
    expect(res).toMatchObject({ ok: true, movedMl: 20 });
    expect(res.reaction?.steps[0].balancedEquation).toBe("AgNO3 + NaCl → AgCl(s) + NaNO3");
    expect(item(a).contents).toEqual([]);
    expect(inside(b).AgCl).toBeCloseTo(0.002, 10);
    expect(inside(b).NaNO3).toBeCloseTo(0.002, 10);
    expect(inside(b).NaCl).toBeCloseTo(0.002, 10);
    expect(liquidVolumeMl(item(b))).toBe(40);
    // One step back restores both vessels.
    store().undo();
    expect(inside(a)).toEqual({ AgNO3: 0.002 });
    expect(inside(b)).toEqual({ NaCl: 0.004 });
  });

  it("pours a measured part and keeps the rest", () => {
    const { a, b } = pair();
    add(a, solution("hcl", 0.1, 50));
    add(b, solution("naoh", 0.1, 50));
    expect(store().transfer(a, b, 20).movedMl).toBe(20);
    expect(inside(a).HCl).toBeCloseTo(0.003, 12);
    expect(liquidVolumeMl(item(a))).toBe(30);
    expect(inside(b).NaCl).toBeCloseTo(0.002, 12);
    expect(inside(b).NaOH).toBeCloseTo(0.003, 12);
  });

  it("tips a dry solid into a solution", () => {
    const { a, b } = pair();
    add(a, weighed("nahco3", 0.42));
    add(b, solution("hcl", 0.1, 100));
    const res = store().transfer(a, b);
    expect(res.ok).toBe(true);
    expect(res.reaction?.gases[0].formula).toBe("CO2");
    expect(item(a).contents).toEqual([]);
  });

  it("takes a suspended precipitate along, but a pipette draws only the liquid", () => {
    const { a, b } = pair();
    add(a, solution("agno3", 0.1, 50));
    add(a, solution("nacl", 0.1, 50));
    store().transfer(a, b, 50);
    expect(inside(b).AgCl).toBeCloseTo(0.0025, 10);
    const pipette = place("pipette");
    store().transfer(b, pipette);
    expect(inside(pipette).AgCl).toBeUndefined();
    expect(inside(pipette).NaNO3).toBeGreaterThan(0);
    expect(inside(b).AgCl).toBeCloseTo(0.0025, 10);
  });

  it("mixes temperatures by heat balance, not by the hotter vessel", () => {
    const { a, b } = pair();
    add(a, water(50));
    add(b, water(150));
    store().setTemperature(a, 80);
    store().transfer(a, b);
    expect(item(b).temperatureC).toBeCloseTo((50 * 80 + 150 * 25) / 200, 2); // 38.75 °C
    const cold = place("beaker");
    store().setTemperature(b, 5);
    store().transfer(b, cold);
    expect(item(cold).temperatureC).toBe(5);
  });

  it("explains every refused pour and changes nothing", () => {
    const { a, b } = pair();
    const tube = place("test-tube");
    add(a, solution("hcl", 0.1, 50));
    add(tube, water(20));
    const before = JSON.stringify(store().items);
    expect(store().transfer(a, a).error).toMatch(/same container/);
    expect(store().transfer(b, a).error).toMatch(/empty/);
    expect(store().transfer(a, b, 60).error).toBe("Source holds only 50 mL");
    expect(store().transfer(a, b, 0).error).toMatch(/greater than zero/);
    expect(store().transfer(a, tube, 15).error).toBe("Receiving container has only 10 mL free");
    expect(store().transfer(a, place("burner")).error).toMatch(/must be containers/);
    store().undo(); // the burner
    expect(JSON.stringify(store().items)).toBe(before);
  });
});

describe("mixing", () => {
  it("carries out what was only put together, once", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50), false);
    add(a, solution("naoh", 0.1, 50), false);
    expect(Object.keys(inside(a)).sort()).toEqual(["HCl", "NaOH"]);
    expect(containerView(item(a))?.unmixed).toBe(true);

    expect(store().mix(a).reaction?.status).toBe("reacted");
    expect(Object.keys(inside(a)).sort()).toEqual(["H2O", "NaCl"]);
    expect(containerView(item(a))?.unmixed).toBe(false);

    const undoSteps = store().past.length;
    expect(store().mix(a).reaction?.steps).toHaveLength(0); // nothing left to do
    expect(store().past).toHaveLength(undoSteps);
  });

  it("dissolves a soluble solid", () => {
    const a = place("beaker");
    add(a, weighed("nacl", 5), false);
    add(a, water(100), false);
    store().mix(a);
    expect(item(a).contents.some((c) => c.phase === "solid")).toBe(false);
    expect(inside(a).NaCl).toBeCloseTo(5 / 58.443, 9);
  });

  it("refuses an empty container", () => {
    expect(store().mix(place("beaker")).error).toMatch(/empty/);
  });
});

describe("the results a container shows", () => {
  it("cover everything that went in while the same reaction continues", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(a, solution("naoh", 0.1, 20));
    add(a, solution("naoh", 0.1, 30));
    const view = containerView(item(a))!;
    const initial = (f: string) =>
      view.result.calculated.find((c) => c.label === `Initial ${f}`)?.quantity.value;
    expect(initial("HCl")).toBeCloseTo(0.005, 10);
    expect(initial("NaOH")).toBeCloseTo(0.005, 10);
    expect(view.live.ph?.value).toBe(7);
    // The heat of both steps: the same 25.68 °C as adding it in one go.
    expect(item(a).temperatureC).toBeCloseTo(25.68, 1);
  });

  it("start afresh once gas has escaped, because the order then matters", () => {
    const a = place("beaker");
    add(a, solution("hcl", 1, 20)); // 0.02 mol
    add(a, weighed("nahco3", 10, "mmol")); // 0.01 mol CO2 leaves, 0.01 mol HCl stays
    add(a, solution("naoh", 1, 15)); // meets only the 0.01 mol HCl
    expect(inside(a).NaOH).toBeCloseTo(0.005, 10);
    expect(inside(a).NaHCO3).toBeUndefined();
    const view = containerView(item(a))!;
    expect(view.result.balancedEquation).toBe("HCl + NaOH → NaCl + H2O");
    expect(view.live.ph!.value).toBeGreaterThan(12);
  });

  it("are marked as past once the container is changed otherwise", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(a, solution("naoh", 0.1, 50));
    expect(containerView(item(a))?.changedSince).toBe(false);
    store().adjustTemperature(a, 10);
    expect(containerView(item(a))).toMatchObject({ changedSince: true });
    expect(containerView(item(a))?.result.balancedEquation).toMatch(/NaCl/);
  });

  it("disappear with the contents, residue and titration log", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, solution("agno3", 0.1, 10));
    add(a, solution("nacl", 0.1, 10));
    store().filter(a, b);
    expect(item(a).residue).toEqual([{ formula: "AgCl", massG: 0.143 }]);
    store().clearContents(a);
    expect(item(a)).toMatchObject({ contents: [], temperatureC: 25 });
    expect(item(a).residue).toBeUndefined();
    expect(containerView(item(a))).toBeNull();
  });

  it("survive saving and reopening", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(a, solution("naoh", 0.1, 50));
    const saved = JSON.parse(JSON.stringify(store().getSnapshot()));
    store().clearWorkspace();
    store().loadWorkspace(saved);
    expect(containerView(item(a))?.result.balancedEquation).toBe("HCl + NaOH → NaCl + H2O");
    expect(Object.keys(inside(a)).sort()).toEqual(["H2O", "NaCl"]);
  });
});

describe("filtering after a reaction", () => {
  it("keeps the precipitate back and lets the dissolved product through", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, solution("agno3", 0.1, 10));
    add(a, solution("nacl", 0.1, 10));
    const res = store().filter(a, b);
    expect(res).toMatchObject({ ok: true, movedMl: 20 });
    expect(res.residueG).toBeCloseTo(0.143, 3);
    expect(inside(b).NaNO3).toBeCloseTo(0.001, 10);
    expect(inside(b).AgCl).toBeUndefined();
    expect(item(a).contents).toEqual([]);
  });

  it("reacts with what the receiving vessel already holds", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, solution("nacl", 0.1, 20));
    add(b, solution("agno3", 0.1, 10));
    expect(store().filter(a, b).reaction?.status).toBe("reacted");
    expect(inside(b).AgCl).toBeCloseTo(0.001, 10);
  });
});

describe("titration of a weak acid", () => {
  it("records the whole curve: buffer region, half-equivalence and endpoint", () => {
    const flask = place("conical-flask");
    const burette = place("burette");
    add(flask, solution("ch3cooh", 0.1, 20)); // 0.002 mol: equivalence at 20 mL
    add(burette, solution("naoh", 0.1, 50));
    for (let i = 0; i < 24; i++) expect(store().deliverTitrant(burette, flask, 1).ok).toBe(true);
    const { points } = store().titration[flask];
    expect(points).toHaveLength(25);
    const at = (mL: number) => points.find((p) => p.volumeMl === mL)!.ph;
    expect(at(0)).toBeCloseTo(2.88, 1);
    expect(at(10)).toBeCloseTo(4.74, 1); // half-way: pH = pKa
    expect(at(20)).toBeGreaterThan(8); // acetate solution
    expect(at(24)).toBeGreaterThan(11.5);
    for (let i = 1; i < points.length; i++) expect(points[i].ph).toBeGreaterThan(points[i - 1].ph);
  });
});

describe("other bench actions", () => {
  it("boiling down a neutralised solution leaves the salt", () => {
    const beaker = place("beaker");
    const dish = place("evaporating-dish");
    add(beaker, solution("hcl", 1, 10));
    add(beaker, solution("naoh", 1, 10));
    store().transfer(beaker, dish);
    store().setTemperature(dish, 25);
    for (let i = 0; i < 60 && liquidVolumeMl(item(dish)) > 0; i++) store().adjustTemperature(dish, 25);
    expect(item(dish).contents).toHaveLength(1);
    expect(item(dish).contents[0]).toMatchObject({ compoundId: "nacl", phase: "solid" });
    expect(contentGrams(item(dish).contents[0])).toBeCloseTo(0.01 * 58.443, 4);
  });

  it("one drag is one undo step", () => {
    const a = place("beaker");
    const steps = store().past.length;
    const { x } = item(a);
    store().moveItem(a, x + 5, 40);
    for (let i = 6; i < 30; i++) store().moveItem(a, x + i, 40, true);
    expect(store().past).toHaveLength(steps + 1);
    store().undo();
    expect(item(a).x).toBe(x);
  });

  it("steady heating is one undo step", () => {
    const a = place("beaker");
    add(a, water(50));
    const steps = store().past.length;
    for (let tick = 0; tick < 60; tick++) store().adjustTemperature(a, 1, tick > 0);
    expect(item(a).temperatureC).toBe(85);
    expect(store().past).toHaveLength(steps + 1);
    store().undo();
    expect(item(a).temperatureC).toBe(25);
  });

  it("undo keeps the selection while the item is still there", () => {
    const a = place("beaker");
    add(a, water(10));
    store().select(a);
    store().undo();
    expect(store().selectedId).toBe(a);
  });
});
