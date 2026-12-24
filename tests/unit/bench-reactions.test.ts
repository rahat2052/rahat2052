/**
 * Reactions on the bench: what containers hold after an operation has brought
 * substances together. How operations move matter is tested in operations.test.ts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { EquipmentId, LabItem, LabOperation } from "@/domain/types";
import { amountToG, amountToMol, exactMassG } from "@/engines/bench/contents";
import { describeOperation } from "@/engines/bench/describe";
import { resolveSpecies } from "@/engines/chemistry/species";
import { containerView } from "@/state/container-view";
import { liquidVolumeMl, useWorkspace, type AddSubstancePayload } from "@/state/workspace-store";

const store = () => useWorkspace.getState();
const item = (id: string): LabItem => store().items.find((i) => i.instanceId === id)!;
const place = (id: EquipmentId) => store().addEquipment(id);
/** Formula → moles in a container. */
const inside = (id: string): Record<string, number> =>
  Object.fromEntries(
    item(id).contents.map((c) => [resolveSpecies(c.compoundId)!.formula, amountToMol(c)]),
  );
const run = (op: LabOperation) => {
  const result = store().operate(op);
  if (!result.ok) throw new Error(`refused: ${result.error}`);
  return result;
};
const add = (itemId: string, substance: AddSubstancePayload) => run({ kind: "add", itemId, substance });
const combine = (fromId: string, toId: string) => run({ kind: "combine", fromId, toId });
const stir = (itemId: string) => run({ kind: "stir", itemId });
const filter = (fromId: string, toId: string) => run({ kind: "filter", fromId, toId });
const solution = (compoundId: string, concentrationM: number, volumeMl: number) =>
  ({ compoundId, mode: "solution", concentrationM, volumeMl }) as const;
const weighed = (compoundId: string, solidValue: number, solidUnit: "g" | "mmol" = "g") =>
  ({ compoundId, mode: "solid", solidValue, solidUnit }) as const;

/** A bench as saved before reactions were carried out: 0.005 mol HCl and NaOH side by side. */
function openUnmixed(): string {
  store().loadWorkspace({
    version: 1,
    items: [
      {
        instanceId: "old",
        equipmentId: "beaker",
        x: 40,
        y: 40,
        temperatureC: 25,
        contents: [
          { compoundId: "hcl", amount: { value: 0.005, unit: "mol" }, phase: "aqueous", volumeMl: 50 },
          { compoundId: "naoh", amount: { value: 0.005, unit: "mol" }, phase: "aqueous", volumeMl: 50 },
        ],
      },
    ],
  });
  return "old";
}

beforeEach(() => {
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null, titration: {}, log: [] });
});

describe("substances react when they meet", () => {
  it("added to one container; one undo takes back both", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    const res = add(a, solution("naoh", 0.1, 50));
    expect(res.reaction).toEqual({ equations: ["HCl + NaOH → NaCl + H2O"], gases: [] });
    expect(res.temperatureC).toBeCloseTo(25.68, 2);
    expect(Object.keys(inside(a)).sort()).toEqual(["H2O", "NaCl"]);
    expect(inside(a).NaCl).toBeCloseTo(0.005, 12);
    expect(item(a)).toMatchObject({ temperatureC: res.temperatureC, mixed: true });
    store().undo();
    expect(inside(a)).toEqual({ HCl: 0.005 });
    expect(item(a).temperatureC).toBe(25);
  });

  it("combined: the precipitate forms and the excess stays", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, solution("agno3", 0.1, 20));
    add(b, solution("nacl", 0.2, 20));
    const res = combine(a, b);
    expect(res.reaction?.equations).toEqual(["AgNO3 + NaCl → AgCl(s) + NaNO3"]);
    expect(item(a).contents).toEqual([]);
    expect(inside(b).AgCl).toBeCloseTo(0.002, 10);
    expect(inside(b).NaNO3).toBeCloseTo(0.002, 10);
    expect(inside(b).NaCl).toBeCloseTo(0.002, 10);
    expect(liquidVolumeMl(item(b))).toBe(40);
  });

  it("poured: only the measured part reacts", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(b, solution("naoh", 0.1, 50));
    run({ kind: "transfer", fromId: a, toId: b, volumeMl: 20 });
    expect(inside(a).HCl).toBeCloseTo(0.003, 12);
    expect(inside(b).NaCl).toBeCloseTo(0.002, 12);
    expect(inside(b).NaOH).toBeCloseTo(0.003, 12);
  });

  it("a solid tipped into acid: the gas leaves", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, weighed("nahco3", 0.42));
    add(b, solution("hcl", 0.1, 100));
    const [gas] = combine(a, b).reaction!.gases;
    expect(gas.formula).toBe("CO2");
    expect(gas.moles).toBeCloseTo(0.42 / 84.006, 5);
  });

  it("two stocks of the same salt count together", () => {
    const a = place("beaker");
    add(a, solution("agno3", 0.1, 10));
    add(a, solution("agno3", 0.2, 10));
    add(a, solution("nacl", 0.1, 30));
    expect(inside(a).AgCl).toBeCloseTo(0.003, 12);
    expect(inside(a).AgNO3).toBeUndefined();
  });

  it("no mass appears or disappears, apart from the gas", () => {
    const a = place("beaker");
    const mass = () => exactMassG(item(a));
    add(a, solution("agno3", 0.1, 20));
    add(a, solution("nacl", 0.2, 20));
    expect(mass()).toBeCloseTo(40 + 0.002 * 169.87 + 0.004 * 58.443, 2);
    const before = mass();
    const res = add(a, weighed("nahco3", 1));
    expect(mass()).toBeCloseTo(before + 1, 6);
    expect(res.reaction).toBeUndefined();
    const { reaction } = add(a, solution("hcl", 0.1, 50));
    expect(reaction!.gases).toEqual([{ formula: "CO2", moles: 0.005 }]);
    expect(mass()).toBeCloseTo(before + 1 + 50 + 0.005 * 36.46 - 0.005 * 44.009, 2);
  });

  it("says so when a known reaction is not calculated, and leaves the contents alone", () => {
    const a = place("beaker");
    add(a, solution("hno3", 1, 50));
    const res = add(a, weighed("cu", 1));
    expect(res).toMatchObject({ notModeled: true });
    expect(res.reaction).toBeUndefined();
    expect(Object.keys(inside(a)).sort()).toEqual(["Cu", "HNO3"]);
  });

  it("repeating an operation reacts again", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(a, solution("naoh", 0.1, 20));
    store().repeatOperation();
    expect(inside(a).NaCl).toBeCloseTo(0.004, 12);
    expect(inside(a).HCl).toBeCloseTo(0.001, 12);
  });
});

describe("stirring", () => {
  it("carries out what was only put together, once", () => {
    const a = openUnmixed();
    expect(containerView(item(a))?.unmixed).toBe(true);
    expect(stir(a).reaction?.equations).toEqual(["HCl + NaOH → NaCl + H2O"]);
    expect(containerView(item(a))?.unmixed).toBe(false);
    const { contents, temperatureC } = item(a);
    expect(stir(a).reaction).toBeUndefined();
    expect(item(a)).toMatchObject({ contents, temperatureC });
  });

  it("does not dissolve a precipitate again", () => {
    const a = place("beaker");
    add(a, solution("pbno32", 0.5, 20));
    add(a, solution("nacl", 1, 20));
    const before = inside(a).PbCl2;
    expect(before).toBeCloseTo(0.01, 10);
    expect(stir(a).undissolved).toMatchObject([{ compoundId: "pbcl2", reason: "saturated" }]);
    expect(inside(a).PbCl2).toBe(before);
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
    stir(a);
    expect(containerView(item(a))?.changedSince).toBe(false);
    store().adjustTemperature(a, 10);
    expect(containerView(item(a))?.changedSince).toBe(true);
    expect(containerView(item(a))?.result.balancedEquation).toMatch(/NaCl/);
  });

  it("disappear with the contents", () => {
    const a = place("beaker");
    add(a, solution("agno3", 0.1, 10));
    add(a, solution("nacl", 0.1, 10));
    run({ kind: "empty", itemId: a });
    expect(item(a).run).toBeUndefined();
    expect(containerView(item(a))).toBeNull();
  });

  it("survive saving and reopening", () => {
    const a = place("beaker");
    add(a, solution("agno3", 0.1, 20));
    add(a, solution("nacl", 0.2, 20));
    const before = item(a);
    const saved = JSON.parse(JSON.stringify(store().getSnapshot()));
    store().clearWorkspace();
    store().loadWorkspace(saved);
    expect(item(a)).toEqual(before); // AgCl has no record on the shelf
    expect(inside(a).AgCl).toBeCloseTo(0.002, 10);
    expect(containerView(item(a))?.result.balancedEquation).toBe("AgNO3 + NaCl → AgCl(s) + NaNO3");
    // A report whose starting point is damaged is dropped, the contents stay.
    saved.items[0].run.input[0].amount.value = "x";
    store().loadWorkspace(saved);
    expect(item(a).run).toBeUndefined();
    expect(item(a).contents).toEqual(before.contents);
  });
});

describe("filtering", () => {
  it("holds the precipitate back and lets the dissolved product through", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, solution("agno3", 0.1, 10));
    add(a, solution("nacl", 0.1, 10));
    const mass = exactMassG(item(a));
    const res = filter(a, b);
    expect(res).toMatchObject({ movedMl: 20 });
    expect(res.retainedSolidG).toBeCloseTo(0.1433, 4);
    expect(Object.keys(inside(a))).toEqual(["AgCl"]);
    expect(inside(b).NaNO3).toBeCloseTo(0.001, 10);
    expect(exactMassG(item(a)) + exactMassG(item(b))).toBeCloseTo(mass, 9);
  });

  it("reacts with what the receiving vessel already holds", () => {
    const a = place("beaker");
    const b = place("beaker");
    add(a, solution("nacl", 0.1, 20));
    add(b, solution("agno3", 0.1, 10));
    expect(filter(a, b).reaction?.equations).toHaveLength(1);
    expect(inside(b).AgCl).toBeCloseTo(0.001, 10);
  });

  it("lets a mixture that has not reacted yet do so first", () => {
    const a = openUnmixed();
    const b = place("beaker");
    filter(a, b);
    expect(Object.keys(inside(b)).sort()).toEqual(["H2O", "NaCl"]);
  });
});

describe("titration of a weak acid", () => {
  it("records the whole curve: buffer region, half-equivalence and endpoint", () => {
    const flask = place("conical-flask");
    const burette = place("burette");
    add(flask, solution("ch3cooh", 0.1, 20)); // 0.002 mol: equivalence at 20 mL
    add(burette, solution("naoh", 0.1, 50));
    for (let i = 0; i < 24; i++) store().deliverTitrant(burette, flask, 1);
    const { points } = store().titration[flask];
    expect(points).toHaveLength(25);
    const at = (mL: number) => points.find((p) => p.volumeMl === mL)!.ph;
    expect(at(0)).toBeCloseTo(2.88, 1);
    expect(at(10)).toBeCloseTo(4.74, 1); // half-way: pH = pKa
    expect(at(20)).toBeGreaterThan(8); // acetate solution
    expect(at(24)).toBeGreaterThan(11.5);
    for (let i = 1; i < points.length; i++) expect(points[i].ph).toBeGreaterThan(points[i - 1].ph);
    // The panel shows the pH the curve ends with.
    expect(containerView(item(flask))!.live.ph!.value).toBeCloseTo(at(24), 6);
  });
});

describe("afterwards", () => {
  it("boiling down a neutralised solution leaves the salt", () => {
    const beaker = place("beaker");
    const dish = place("evaporating-dish");
    add(beaker, solution("hcl", 1, 10));
    add(beaker, solution("naoh", 1, 10));
    combine(beaker, dish);
    for (let i = 0; i < 30 && liquidVolumeMl(item(dish)) > 0; i++) {
      run({ kind: "heat", itemId: dish, deltaC: 25 });
    }
    expect(item(dish).contents).toHaveLength(1);
    expect(item(dish).contents[0]).toMatchObject({ compoundId: "nacl", phase: "solid" });
    expect(amountToG(item(dish).contents[0])).toBeCloseTo(0.01 * 58.443, 4);
  });

  it("the notebook says what reacted, in both languages", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(a, weighed("nahco3", 1));
    const line = store().log.at(-1)!;
    expect(describeOperation(line, "en")).toBe(
      "Added Sodium bicarbonate (1 g) to Beaker (250 mL). They reacted: NaHCO3 + HCl → NaCl + H2O + CO2. 0.005 mol CO2 escaped as gas.",
    );
    expect(describeOperation(line, "bn")).toContain("বিক্রিয়া হয়েছে: NaHCO3 + HCl → NaCl + H2O + CO2।");
    // Reopened, the notebook reads the same.
    const saved = JSON.parse(JSON.stringify(store().getSnapshot()));
    store().loadWorkspace(saved);
    expect(store().log.at(-1)).toEqual(line);
  });
});
