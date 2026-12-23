/**
 * Opening a saved bench: an intact save comes back exactly, a damaged one
 * comes back without the parts that cannot be there.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { LabContent, LabItem, LabWorkspace } from "@/domain/types";
import { restoreBench } from "@/engines/bench/restore";
import { amountToMol, liquidVolumeMl } from "@/engines/bench/contents";
import { useWorkspace } from "@/state/workspace-store";

const st = () => useWorkspace.getState();
beforeEach(() => {
  st().clearWorkspace();
  useWorkspace.setState({ past: [], future: [], log: [], titration: {} });
});

const beaker = (fields: Partial<LabItem> = {}): LabItem => ({
  instanceId: "a",
  equipmentId: "beaker",
  x: 20,
  y: 30,
  contents: [],
  temperatureC: 25,
  label: "Beaker (250 mL)",
  ...fields,
});
const salt = (fields: Partial<LabContent> = {}): LabContent => ({
  compoundId: "nacl",
  amount: { value: 1, unit: "g" },
  phase: "solid",
  ...fields,
});
const restoreItems = (...items: unknown[]) => restoreBench({ version: 1, items: items as LabItem[] }).items;

describe("an intact save", () => {
  it("comes back unchanged after every kind of operation", () => {
    const flask = st().addEquipment("conical-flask");
    const burette = st().addEquipment("burette");
    const dish = st().addEquipment("evaporating-dish");
    const spare = st().addEquipment("beaker");
    const must = (result: { ok: boolean; error?: string }) => expect(result.error ?? "").toBe("");
    const solution = (id: string, compoundId: string, concentrationM: number, volumeMl: number) =>
      must(st().addSubstance(id, { compoundId, mode: "solution", concentrationM, volumeMl }));
    solution(flask, "hcl", 0.1, 25);
    solution(burette, "naoh", 0.1, 50);
    must(st().deliverTitrant(burette, flask, 5));
    solution(dish, "nacl", 7, 20); // above its solubility
    solution(dish, "nacl", 0.1, 5); // a second stock
    must(st().addSubstance(dish, { compoundId: "zn", mode: "solid", solidValue: 5, solidUnit: "mg" }));
    must(st().adjustTemperature(dish, 40));
    solution(spare, "agno3", 0.1, 10);
    solution(spare, "nacl", 0.1, 10);
    must(st().filter(spare, flask));
    must(st().operate({ kind: "stir", itemId: flask }));
    st().addEquipment("burner");

    const saved = st().getSnapshot();
    expect(restoreBench(saved)).toEqual({ items: saved.items, titration: saved.titration, log: saved.log });
    expect(saved.log).toHaveLength(11);
  });

  it("does not share its objects with the opened bench", () => {
    const saved: LabWorkspace = { version: 1, items: [beaker({ contents: [salt()] })] };
    st().loadWorkspace(saved);
    expect(st().items[0].contents[0]).toEqual(saved.items[0].contents[0]);
    expect(st().items[0].contents[0]).not.toBe(saved.items[0].contents[0]);
  });
});

describe("a damaged save", () => {
  it("loses what is not a known thing", () => {
    expect(restoreItems(null, "beaker", { equipmentId: "cauldron" }, { equipmentId: "beaker" })).toEqual([
      { instanceId: "restored-3", equipmentId: "beaker", x: 12, y: 30, contents: [], temperatureC: 25 },
    ]);
    const contents = [
      null,
      { compoundId: "nacl" },
      salt({ compoundId: "unobtainium" }),
      salt({ phase: "plasma" as never }),
      salt({ amount: { value: 0, unit: "g" } }),
      salt({ amount: { value: Number.NaN, unit: "g" } }),
      salt({ amount: { value: 1, unit: "kPa" } }),
      salt({ amount: { value: 2, unit: "g" } }),
    ];
    expect(restoreItems(beaker({ contents: contents as LabContent[] }))[0].contents).toEqual([
      salt({ amount: { value: 2, unit: "g" } }),
    ]);
  });

  it("is brought back within the limits of the bench", () => {
    const [item] = restoreItems(
      beaker({
        x: 500,
        y: Number.NaN,
        temperatureC: 400,
        contents: [
          salt({ phase: "aqueous", amount: { value: 0.1, unit: "mol" }, volumeMl: 300 }),
          { compoundId: "h2o", phase: "liquid", amount: { value: 11, unit: "mol" }, volumeMl: 200 },
        ],
        residue: [{ formula: "AgCl", massG: Number.POSITIVE_INFINITY }],
      }),
    );
    expect(item).toMatchObject({ x: 94, y: 30, temperatureC: 100 });
    expect(liquidVolumeMl(item)).toBeCloseTo(250, 9);
    expect(item.contents.map((c) => c.volumeMl)).toEqual([150, 100]);
    expect(item.contents[0].amount.value).toBe(0.1); // the substance is not thrown away
    expect(item).not.toHaveProperty("residue");
    // Room temperature for a vessel with nothing in it.
    expect(restoreItems(beaker({ temperatureC: 80 }))[0].temperatureC).toBe(25);
  });

  it("keeps the amount of an entry written as molarity and volume", () => {
    const [item] = restoreItems(
      beaker({
        contents: [
          salt({ phase: "aqueous", amount: { value: 0.1, unit: "M" }, concentration: { value: 50, unit: "mL" }, volumeMl: 50 }),
        ],
      }),
    );
    expect(amountToMol(item.contents[0])).toBeCloseTo(0.005, 12);
    expect(item.contents[0]).not.toHaveProperty("concentration");
  });

  it("loses titration points and notebook lines that cannot be shown", () => {
    const good = { volumeMl: 5, ph: 2 };
    const item = { en: "Beaker", bn: "বিকার" };
    const line = { n: 1, op: { kind: "stir", itemId: "a" }, outcome: {}, item };
    const bench = restoreBench({
      version: 1,
      items: [],
      titration: {
        a: { points: [{ volumeMl: -1, ph: 3 }, { volumeMl: 1, ph: Number.NaN }, good], deliveredMl: Number.NaN },
        b: { points: [], deliveredMl: 3 },
        c: null as never,
      },
      log: [null, { n: 1 }, { ...line, op: { kind: "explode" } }, { ...line, op: { kind: "add" } }, line] as never,
    });
    expect(bench.titration).toEqual({ a: { points: [good], deliveredMl: 5 } });
    expect(bench.log).toEqual([line]);
  });
});
