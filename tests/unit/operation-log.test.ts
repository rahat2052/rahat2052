import { beforeEach, describe, expect, it } from "vitest";
import type { LabOperation, LabWorkspace, OperationRecord } from "@/domain/types";
import { EQUIPMENT } from "@/data/equipment";
import { MODEL_ASSUMPTIONS, describeOperation, describeResult } from "@/engines/bench/describe";
import { formatAmount, formatMl, formatNumber } from "@/engines/bench/format";
import { itemName } from "@/engines/bench/names";
import { liquidVolumeMl, massG, useWorkspace } from "@/state/workspace-store";

const st = () => useWorkspace.getState();
const item = (id: string) => st().items.find((i) => i.instanceId === id)!;
const run = (op: LabOperation, session?: string) => {
  const result = st().operate(op, session);
  expect(result.error).toBeUndefined();
  return result;
};
const water = (itemId: string, volumeMl: number) =>
  run({ kind: "add", itemId, substance: { compoundId: "h2o", mode: "liquid", volumeMl } });

beforeEach(() => {
  st().clearWorkspace();
  useWorkspace.setState({ past: [], future: [] });
});

describe("lab notebook", () => {
  it("writes one numbered line per operation and none for a refusal", () => {
    const a = st().addEquipment("beaker");
    const b = st().addEquipment("measuring-cylinder");
    water(a, 100);
    run({ kind: "transfer", fromId: a, toId: b, volumeMl: 25 });
    expect(st().operate({ kind: "transfer", fromId: a, toId: b, volumeMl: 500 }).ok).toBe(false);
    run({ kind: "measure", itemId: b });

    expect(st().log.map((r) => [r.n, r.op.kind])).toEqual([
      [1, "add"],
      [2, "transfer"],
      [3, "measure"],
    ]);
    expect(describeOperation(st().log[1], "en")).toBe(
      "Poured 25 mL from Beaker (250 mL) into Measuring cylinder (100 mL).",
    );
    expect(describeOperation(st().log[2], "en")).toBe("Measuring cylinder (100 mL) holds 25 ± 0.5 mL.");
  });

  it("a refused operation changes nothing: no undo step, no line", () => {
    const a = st().addEquipment("beaker");
    const before = st().getSnapshot();
    const steps = st().past.length;
    expect(st().operate({ kind: "stir", itemId: a }).ok).toBe(false);
    expect(st().getSnapshot()).toEqual(before);
    expect(st().past).toHaveLength(steps);
  });

  it("undo takes the operation and its line back, redo returns both", () => {
    const a = st().addEquipment("beaker");
    const b = st().addEquipment("beaker");
    water(a, 100);
    run({ kind: "combine", fromId: a, toId: b });
    st().undo();
    expect(liquidVolumeMl(item(a))).toBe(100);
    expect(liquidVolumeMl(item(b))).toBe(0);
    expect(st().log).toHaveLength(1);
    st().redo();
    expect(liquidVolumeMl(item(a))).toBe(0);
    expect(liquidVolumeMl(item(b))).toBe(100);
    expect(st().log.map((r) => r.op.kind)).toEqual(["add", "combine"]);
  });

  it("undo keeps the selected container selected as long as it exists", () => {
    const a = st().addEquipment("beaker");
    water(a, 10);
    st().undo();
    expect(st().selectedId).toBe(a);
    st().undo(); // removes the beaker itself
    expect(st().items).toHaveLength(0);
    expect(st().selectedId).toBeNull();
  });

  it("names survive the container being removed", () => {
    const a = st().addEquipment("beaker");
    water(a, 10);
    st().removeItem(a);
    expect(describeOperation(st().log[0], "en")).toBe("Added Water (10 mL) to Beaker (250 mL).");
  });
});

describe("repeating operations", () => {
  it("repeats the latest operation with the same amounts", () => {
    const a = st().addEquipment("beaker");
    const b = st().addEquipment("beaker");
    water(a, 100);
    run({ kind: "transfer", fromId: a, toId: b, volumeMl: 30 });
    expect(st().repeatOperation().ok).toBe(true);
    expect(st().repeatOperation().ok).toBe(true);
    expect(liquidVolumeMl(item(b))).toBe(90);
    expect(liquidVolumeMl(item(a))).toBe(10);

    // The fourth pour of 30 mL is impossible, and says so instead of pouring 10.
    const refused = st().repeatOperation();
    expect(refused.ok).toBe(false);
    expect(refused.error).toContain("Only 10 mL is available");
    expect(liquidVolumeMl(item(b))).toBe(90);
    expect(st().log).toHaveLength(4);
  });

  it("repeats any earlier line by its number", () => {
    const a = st().addEquipment("beaker");
    water(a, 20);
    run({ kind: "heat", itemId: a, deltaC: 10 });
    expect(st().repeatOperation(1).ok).toBe(true);
    expect(liquidVolumeMl(item(a))).toBe(40);
    expect(st().log.at(-1)).toMatchObject({ n: 3, op: { kind: "add" } });
  });

  it("says so when there is nothing to repeat or the container is gone", () => {
    expect(st().repeatOperation().error).toContain("no operation to repeat");
    const a = st().addEquipment("beaker");
    water(a, 20);
    st().removeItem(a);
    expect(st().repeatOperation().error).toContain("no longer on the bench");
    expect(st().repeatOperation(99).error).toContain("no operation to repeat");
  });
});

describe("a burner left on", () => {
  it("is one undo step and one line, however long it runs", () => {
    const a = st().addEquipment("beaker");
    water(a, 50);
    const steps = st().past.length;
    for (let i = 0; i < 60; i++) run({ kind: "heat", itemId: a, deltaC: 1 }, "s1");
    expect(item(a).temperatureC).toBe(85);
    expect(st().past).toHaveLength(steps + 1);
    expect(st().log).toHaveLength(2);
    expect(st().log[1].op).toEqual({ kind: "heat", itemId: a, deltaC: 60 });
    st().undo();
    expect(item(a).temperatureC).toBe(25);
  });

  it("adds up what a dish lost, and a second session is a new line", () => {
    const a = st().addEquipment("evaporating-dish");
    water(a, 40);
    for (let i = 0; i < 10; i++) run({ kind: "heat", itemId: a, deltaC: 1 }, "s1");
    expect(st().log.at(-1)!.outcome.evaporatedMl).toBeCloseTo(2, 9);
    for (let i = 0; i < 5; i++) run({ kind: "heat", itemId: a, deltaC: 1 }, "s2");
    expect(st().log).toHaveLength(3);
    expect(liquidVolumeMl(item(a))).toBeCloseTo(37, 9);
  });

  it("two vessels heated in one session stay two lines", () => {
    const a = st().addEquipment("beaker");
    const b = st().addEquipment("beaker");
    water(a, 10);
    water(b, 10);
    run({ kind: "heat", itemId: a, deltaC: 1 }, "s1");
    run({ kind: "heat", itemId: b, deltaC: 1 }, "s1");
    expect(st().log).toHaveLength(4);
    st().undo();
    expect([item(a).temperatureC, item(b).temperatureC]).toEqual([26, 25]);
  });
});

describe("undo history", () => {
  it("dragging an item is one step, so it cannot push operations out of the history", () => {
    const a = st().addEquipment("beaker");
    water(a, 10);
    const steps = st().past.length;
    st().select(a);
    for (let x = 20; x < 80; x++) st().moveItem(a, x, 40);
    expect(st().past).toHaveLength(steps + 1);
    st().select(a); // second drag
    st().moveItem(a, 10, 40);
    expect(st().past).toHaveLength(steps + 2);
    st().undo();
    expect(item(a).x).toBe(79);
  });
});

describe("where new items stand", () => {
  /** Pairs that stand too close to see both, with the room one takes in percent of the bench. */
  const crowded = () =>
    st().items.flatMap((a, i) =>
      st().items.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < 21 && Math.abs(a.y - b.y) < 34),
    );

  it("the first eight do not cover each other", () => {
    for (let i = 0; i < 8; i++) st().addEquipment("beaker");
    expect(crowded()).toEqual([]);
  });

  it("the place of a removed item is used again, not the place of one that is still there", () => {
    const [a] = ["beaker", "conical-flask", "test-tube"].map((id) => st().addEquipment(id as "beaker"));
    const { x, y } = item(a);
    st().removeItem(a);
    expect(item(st().addEquipment("burette"))).toMatchObject({ x, y });
    st().addEquipment("beaker");
    expect(crowded()).toEqual([]);
  });

  it("an item dragged away leaves room, and past eight no place is used twice", () => {
    const a = st().addEquipment("beaker");
    st().moveItem(a, 78, 65);
    for (let i = 0; i < 7; i++) st().addEquipment("beaker");
    expect(crowded()).toEqual([]);
    for (let i = 0; i < 8; i++) st().addEquipment("beaker");
    expect(new Set(st().items.map((i) => `${i.x},${i.y}`)).size).toBe(16);
  });
});

describe("container names", () => {
  it("numbers containers of the same kind, and the numbers never shift", () => {
    const a = st().addEquipment("beaker");
    const b = st().addEquipment("beaker");
    const flask = st().addEquipment("conical-flask");
    expect([a, b, flask].map((id) => item(id).label)).toEqual([
      "Beaker (250 mL)",
      "Beaker (250 mL) #2",
      "Conical flask (250 mL)",
    ]);
    st().removeItem(a);
    expect(item(b).label).toBe("Beaker (250 mL) #2");
    expect(item(st().addEquipment("beaker")).label).toBe("Beaker (250 mL) #3");
  });

  it("automatic names are translated, custom ones are left alone", () => {
    st().addEquipment("beaker");
    const b = st().addEquipment("beaker");
    expect(itemName(item(b), "bn")).toBe("বিকার (২৫০ মিলি) #2");
    st().setLabel(b, "Beaker of acid");
    expect(itemName(item(b), "bn")).toBe("Beaker of acid");
  });
});

describe("saving and loading", () => {
  it("the notebook and mixing state survive a save", () => {
    const a = st().addEquipment("beaker");
    water(a, 50);
    run({
      kind: "add",
      itemId: a,
      substance: { compoundId: "nacl", mode: "solid", solidValue: 5, solidUnit: "g" },
    });
    run({ kind: "stir", itemId: a });
    const saved = structuredClone(st().getSnapshot());
    st().clearWorkspace();
    expect(st().log).toEqual([]);
    st().loadWorkspace(saved);
    expect(st().log).toHaveLength(3);
    expect(item(a).mixed).toBe(true);
    expect(massG(item(a))).toBe(55);
    expect(st().repeatOperation(1).ok).toBe(true); // still replayable
    expect(liquidVolumeMl(item(a))).toBe(100);
  });

  it("a bench saved before the notebook existed still works", () => {
    const old: LabWorkspace = {
      version: 1,
      items: [
        {
          instanceId: "old",
          equipmentId: "beaker",
          x: 40,
          y: 40,
          temperatureC: 25,
          label: "Beaker",
          contents: [
            { compoundId: "hcl", amount: { value: 0.005, unit: "mol" }, phase: "aqueous", volumeMl: 50 },
            { compoundId: "naoh", amount: { value: 0.005, unit: "mol" }, phase: "aqueous", volumeMl: 50 },
          ],
        },
      ],
    };
    st().loadWorkspace(old);
    expect(st().log).toEqual([]);
    const b = st().addEquipment("beaker");
    run({ kind: "transfer", fromId: "old", toId: b, volumeMl: 20 });
    expect(liquidVolumeMl(item("old"))).toBe(80);
    // The acid and base of the old bench react as they are poured together.
    expect(item(b).contents.map((c) => c.compoundId)).toEqual(["nacl", "h2o"]);
    expect(item(b).contents[0].amount.value).toBeCloseTo(0.001, 12);
  });
});

describe("operation texts", () => {
  const beaker = { en: "Beaker A", bn: "Beaker A" };
  const flask = { en: "Beaker B", bn: "Beaker B" };
  const line = (op: LabOperation, outcome: OperationRecord["outcome"] = {}): OperationRecord => ({
    n: 1,
    op,
    outcome,
    item: beaker,
    ...("toId" in op ? { target: flask } : {}),
  });

  it.each<[OperationRecord, string]>([
    [
      line({ kind: "add", itemId: "a", substance: { compoundId: "hcl", mode: "solution", concentrationM: 0.1, volumeMl: 50 } }),
      "Added Hydrochloric acid (50 mL of 0.1 M solution) to Beaker A.",
    ],
    [
      line({ kind: "add", itemId: "a", substance: { compoundId: "zn", mode: "solid", solidValue: 1, solidUnit: "g" } }),
      "Added Zinc (1 g) to Beaker A.",
    ],
    [
      line({ kind: "combine", fromId: "a", toId: "b" }, { volumeMl: 150, temperatureC: 55 }),
      "Combined Beaker A into Beaker B, now 150 mL, 55 °C.",
    ],
    [
      line(
        { kind: "stir", itemId: "a" },
        {
          dissolved: [{ compoundId: "nacl", massG: 18 }],
          undissolved: [{ compoundId: "nacl", massG: 2, reason: "saturated" }],
        },
      ),
      "Stirred Beaker A. The liquid is now homogeneous. 18 g of Sodium chloride dissolved. 2 g of Sodium chloride stayed solid: the solution is saturated.",
    ],
    [line({ kind: "heat", itemId: "a", deltaC: 10 }, { temperatureC: 35 }), "Heated Beaker A to 35 °C."],
    [line({ kind: "heat", itemId: "a", deltaC: -10 }, { temperatureC: 15 }), "Cooled Beaker A to 15 °C."],
    [
      line({ kind: "set-temperature", itemId: "a", celsius: 75 }, { temperatureC: 75, evaporatedMl: 10 }),
      "Set Beaker A to 75 °C. 10 mL evaporated.",
    ],
    [
      line({ kind: "measure", itemId: "a" }, { reading: { valueMl: 45, uncertaintyMl: 0.05, divisionMl: 0.1, scaleMl: 5 } }),
      "Beaker A holds 45 ± 0.05 mL (scale mark 5 mL).",
    ],
    [
      line({ kind: "filter", fromId: "a", toId: "b" }, { movedMl: 20, residueG: 0.143 }),
      "Filtered 20 mL from Beaker A into Beaker B, residue 0.143 g stayed behind.",
    ],
    [
      line({ kind: "filter", fromId: "a", toId: "b" }, { movedMl: 30, residueG: 0, retainedSolidG: 2 }),
      "Filtered 30 mL from Beaker A into Beaker B, 2 g of undissolved solid stayed behind.",
    ],
    [
      line({ kind: "filter", fromId: "a", toId: "b" }, { movedMl: 30, residueG: 0 }),
      "Filtered 30 mL from Beaker A into Beaker B, nothing was held back.",
    ],
    [
      line({ kind: "deliver", fromId: "a", toId: "b", volumeMl: 5 }, { movedMl: 5, ph: 1.176 }),
      "Delivered 5 mL from Beaker A into Beaker B, pH 1.18.",
    ],
    [
      line({ kind: "empty", itemId: "a" }, { discardedMl: 50, discardedG: 50.182 }),
      "Emptied Beaker A (50 mL, 50.182 g discarded).",
    ],
  ])("%#", (record, english) => {
    expect(describeOperation(record, "en")).toBe(english);
    const bangla = describeOperation(record, "bn");
    expect(bangla).toMatch(/[\u0980-\u09FF]/);
    expect(bangla).toContain("Beaker A");
  });

  it("refusals follow the reader's language and fall back to English", () => {
    const refused = { error: "Volume must be greater than zero.", errorBn: "আয়তন শূন্যের বেশি হতে হবে।" };
    expect(describeResult(refused, "en")).toBe(refused.error);
    expect(describeResult(refused, "bn")).toBe(refused.errorBn);
    expect(describeResult({ error: "x" }, "bn")).toBe("x");
  });

  it("every model assumption is stated in both languages", () => {
    expect(MODEL_ASSUMPTIONS.length).toBeGreaterThanOrEqual(8);
    for (const a of MODEL_ASSUMPTIONS) {
      expect(a.en.length).toBeGreaterThan(20);
      expect(a.bn).toMatch(/[\u0980-\u09FF]/);
    }
  });

  it("numbers read cleanly", () => {
    expect([formatMl(10), formatMl(0.05), formatMl(33.333333), formatMl(-0.0001)]).toEqual(["10", "0.05", "33.33", "0"]);
    expect([formatAmount(0.005), formatAmount(0.0009999999), formatAmount(0)]).toEqual(["0.005", "0.001", "0"]);
    expect(formatNumber(25, 1)).toBe("25");
  });

  it("containers declare what they support, and the scale is real", () => {
    for (const eq of EQUIPMENT.filter((e) => e.category === "container")) {
      expect(eq.supportedActions, eq.id).toBeDefined();
      if (eq.graduationStepMl) expect(eq.capacityMl! / eq.graduationStepMl).toBeGreaterThanOrEqual(10);
    }
  });
});
