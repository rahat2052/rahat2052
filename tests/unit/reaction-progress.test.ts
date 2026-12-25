/**
 * Playing a reaction out: the bench shows the change over a couple of seconds,
 * but the chemistry must stay the engine's. These tests pin the two engine
 * answers at the ends, the straight line between them, and the honesty flags
 * (no rate is modelled; the pace is bounded).
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { EquipmentId, LabContent, LabItem } from "@/domain/types";
import {
  MAX_DURATION_MS,
  MIN_DURATION_MS,
  RATE_IS_MODELED,
  blendColor,
  interpolateContents,
  parseColor,
  progressAt,
  reactionDurationMs,
  reactionStepFor,
  solidGOf,
  type ReactionStep,
} from "@/engines/bench/progress";
import { amountToMol, liquidMl } from "@/engines/bench/contents";
import { observedGasMoles, withReactionFrames, deriveVisuals } from "@/components/lab/visuals";
import { useWorkspace } from "@/state/workspace-store";
import { containerView } from "@/state/container-view";

const store = () => useWorkspace.getState();
const place = (equipmentId: EquipmentId) => store().addEquipment(equipmentId);
const item = (id: string): LabItem => store().items.find((i) => i.instanceId === id)!;
const solution = (compoundId: string, concentrationM: number, volumeMl: number) =>
  ({ compoundId, mode: "solution", concentrationM, volumeMl }) as const;
const add = (id: string, substance: ReturnType<typeof solution>) => {
  const result = store().operate({ kind: "add", itemId: id, substance });
  if (!result.ok) throw new Error(result.error);
  return result;
};

const aqueous = (compoundId: string, mol: number, volumeMl: number): LabContent => ({
  compoundId,
  amount: { value: mol, unit: "mol" },
  phase: "aqueous",
  volumeMl,
});

beforeEach(() => {
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null, titration: {}, log: [] });
});

describe("the line between the two engine answers", () => {
  const before = [aqueous("hcl", 0.005, 100), aqueous("naoh", 0.005, 100)];
  const after = [aqueous("nacl", 0.005, 200), aqueous("h2o", 0.005, 0)];

  it("starts exactly at the mixture that went in and ends exactly at the result", () => {
    expect(interpolateContents(before, after, 0)).toEqual(
      before.map((c) => ({ ...c, amount: { value: Math.round(c.amount.value * 1e12) / 1e12, unit: "mol" } })),
    );
    const end = interpolateContents(before, after, 1);
    expect(Object.fromEntries(end.map((c) => [c.compoundId, amountToMol(c)]))).toEqual({
      nacl: 0.005,
      h2o: 0.005,
    });
  });

  it("half-way, every substance is half-way and the liquid volume is unchanged", () => {
    const half = interpolateContents(before, after, 0.5);
    const mol = Object.fromEntries(half.map((c) => [c.compoundId, amountToMol(c)]));
    expect(mol.hcl).toBeCloseTo(0.0025, 12);
    expect(mol.nacl).toBeCloseTo(0.0025, 12);
    expect(liquidMl(half)).toBeCloseTo(200, 9);
  });

  it("clamps a share outside 0..1 instead of overshooting the engine", () => {
    expect(interpolateContents(before, after, -3)).toEqual(interpolateContents(before, after, 0));
    expect(interpolateContents(before, after, 4)).toEqual(interpolateContents(before, after, 1));
  });

  it("keeps a precipitate's flag and grows its solid mass", () => {
    const mix = (mol: number): LabContent[] => [
      { compoundId: "agcl", amount: { value: mol, unit: "mol" }, phase: "solid", precipitate: true },
    ];
    const half = interpolateContents([], mix(0.002), 0.5);
    expect(half[0]).toMatchObject({ compoundId: "agcl", phase: "solid", precipitate: true });
    expect(amountToMol(half[0])).toBeCloseTo(0.001, 12);
  });
});

describe("colour", () => {
  it("reads hex and rgba", () => {
    expect(parseColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor("#3a9fd8")).toMatchObject({ r: 0x3a, g: 0x9f, b: 0xd8 });
    expect(parseColor("rgba(10, 20, 30, 0.4)")).toEqual({ r: 10, g: 20, b: 30, a: 0.4 });
    expect(parseColor("not a colour")).toBeNull();
  });

  it("blends from one solution colour to the other", () => {
    expect(blendColor("#000000", "#ffffff", 0.5)).toBe("rgba(128, 128, 128, 1)");
    expect(blendColor("#123456", "#123456", 0.7)).toBe("rgba(18, 52, 86, 1)");
    expect(blendColor(null, "#123456", 0.5)).toBe("#123456");
    expect(blendColor("rgba(0, 0, 0, 0.4)", null, 0.5)).toBe("rgba(0, 0, 0, 0.4)");
  });
});

describe("the pace is a display pace", () => {
  it("says plainly that no rate is modelled", () => {
    expect(RATE_IS_MODELED).toBe(false);
  });

  it("stays inside the bounds for any mixture", () => {
    for (const moles of [0, 1e-9, 0.005, 5, 1e3]) {
      for (const temperatureC of [-20, 0, 25, 90, 400]) {
        const ms = reactionDurationMs({ moles, temperatureC });
        expect(ms).toBeGreaterThanOrEqual(MIN_DURATION_MS);
        expect(ms).toBeLessThanOrEqual(MAX_DURATION_MS);
      }
    }
  });

  it("takes longer for more material, and shorter when the mixture is hot", () => {
    const small = reactionDurationMs({ moles: 0.005, temperatureC: 25 });
    const big = reactionDurationMs({ moles: 0.05, temperatureC: 25 });
    expect(big).toBeGreaterThan(small);

    const cold = reactionDurationMs({ moles: 0.005, temperatureC: 0 });
    const hot = reactionDurationMs({ moles: 0.005, temperatureC: 70 });
    expect(cold).toBeGreaterThan(hot);
  });

  it("gives a solid reactant and a fizzing reaction a little longer", () => {
    const plain = reactionDurationMs({ moles: 0.005, temperatureC: 25 });
    expect(reactionDurationMs({ moles: 0.005, temperatureC: 25, solidConsumed: true })).toBeGreaterThan(plain);
    expect(reactionDurationMs({ moles: 0.005, temperatureC: 25, gasMoles: 0.005 })).toBeGreaterThan(plain);
  });
});

describe("frames", () => {
  const step = (over: Partial<ReactionStep> = {}): ReactionStep => ({
    before: [aqueous("hcl", 0.005, 100), aqueous("naoh", 0.005, 100)],
    after: [aqueous("nacl", 0.005, 200)],
    beforeTemperatureC: 25,
    afterTemperatureC: 25.68,
    moles: 0.005,
    gasMoles: 0,
    precipitating: false,
    solidConsumed: false,
    startedAt: 1_000,
    durationMs: 2_000,
    ...over,
  });

  it("runs from the reagents to the result and then stops", () => {
    const run = step();
    const start = progressAt(run, 1_000);
    expect(start.t).toBe(0);
    expect(start.done).toBe(false);
    expect(start.contents.map((c) => c.compoundId).sort()).toEqual(["hcl", "naoh"]);
    expect(start.temperatureC).toBeCloseTo(25, 12);

    const middle = progressAt(run, 2_000);
    expect(middle.progress).toBeGreaterThan(0.5);
    expect(middle.temperatureC).toBeGreaterThan(25);
    expect(middle.temperatureC).toBeLessThan(25.68);

    const end = progressAt(run, 3_000);
    expect(end.done).toBe(true);
    expect(end.progress).toBe(1);
    expect(end.contents).toBe(run.after); // the engine's own array, not a copy
    expect(end.temperatureC).toBe(25.68);

    const after = progressAt(run, 60_000);
    expect(after.done).toBe(true);
    expect(after.t).toBe(1);
  });

  it("warms steadily, never past the engine's final temperature", () => {
    const run = step();
    let last = run.beforeTemperatureC;
    for (let at = 1_000; at <= 3_000; at += 100) {
      const temperature = progressAt(run, at).temperatureC;
      expect(temperature).toBeGreaterThanOrEqual(last);
      expect(temperature).toBeLessThanOrEqual(run.afterTemperatureC);
      last = temperature;
    }
  });

  it("fizzes in the middle, not at either end", () => {
    const run = step({ gasMoles: 0.005 });
    expect(progressAt(run, 500).fizzing).toBe(0); // before it started
    expect(progressAt(run, 2_000).fizzing).toBeGreaterThan(0.9);
    expect(progressAt(run, 3_000).fizzing).toBeCloseTo(0, 6);
  });

  it("does not fizz when the engine reports no gas", () => {
    const run = step({ gasMoles: 0 });
    for (const at of [1_000, 1_500, 2_000, 2_500, 3_000]) {
      expect(progressAt(run, at).fizzing).toBe(0);
    }
  });
});

describe("from a real bench reaction", () => {
  it("takes both engine answers from the container, with the engine's own temperature", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(a, solution("naoh", 0.1, 50));
    const container = item(a);

    const step = reactionStepFor(container, 5_000, 0)!;
    expect(step).not.toBeNull();
    expect(step.before).toEqual(container.run!.input);
    expect(step.after).toEqual(container.contents);
    expect(step.beforeTemperatureC).toBe(25);
    expect(step.afterTemperatureC).toBeCloseTo(container.temperatureC, 12);
    expect(step.afterTemperatureC).toBeGreaterThan(25);
    expect(step.moles).toBeCloseTo(0.005, 12);
    expect(step.durationMs).toBeGreaterThanOrEqual(MIN_DURATION_MS);

    const end = progressAt(step, 5_000 + step.durationMs);
    expect(end.done).toBe(true);
    expect(end.temperatureC).toBeCloseTo(container.temperatureC, 12);
    expect(Object.fromEntries(end.contents.map((c) => [c.compoundId, amountToMol(c)]))).toEqual(
      Object.fromEntries(container.contents.map((c) => [c.compoundId, amountToMol(c)])),
    );
  });

  it("reports gas for the fizz and a solid that is being eaten away", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 100));
    store().operate({ kind: "add", itemId: a, substance: { compoundId: "zn", mode: "solid", solidValue: 0.5, solidUnit: "g" } });
    const container = item(a);
    const view = containerView(container)!;
    const gas = observedGasMoles([view.result]);
    expect(gas).toBeGreaterThan(0);
    const step = reactionStepFor(container, 0, gas)!;
    expect(step.gasMoles).toBeCloseTo(gas, 12);
    expect(step.solidConsumed).toBe(true);
  });

  it("has nothing to play for a container that never reacted", () => {
    const a = place("beaker");
    add(a, solution("nacl", 0.1, 50));
    expect(reactionStepFor(item(a), 0)).toBeNull();
  });

  it("shows no bench change at the end, because the store already holds the result", () => {
    const a = place("beaker");
    add(a, solution("hcl", 0.1, 50));
    add(a, solution("naoh", 0.1, 50));
    const container = item(a);
    const view = containerView(container)!;
    const base = deriveVisuals([container], { [a]: view.result }, { [a]: view.live });
    const step = reactionStepFor(container, 0)!;

    const mid = withReactionFrames(base, { [a]: progressAt(step, step.durationMs * 0.5) });
    expect(mid[a].gasMoles).toBe(0); // no gas in this reaction
    expect(mid[a].volumeMl).toBeCloseTo(100, 6);

    const done = withReactionFrames(base, { [a]: progressAt(step, step.durationMs) });
    expect(done).toBe(base); // finished frames are not applied at all
  });
});

describe("solid and liquid arithmetic", () => {
  it("counts pieces but not the precipitate layer", () => {
    const pieces: LabContent = { compoundId: "zn", amount: { value: 0.002, unit: "mol" }, phase: "solid" };
    const layer: LabContent = {
      compoundId: "agcl",
      amount: { value: 0.002, unit: "mol" },
      phase: "solid",
      precipitate: true,
    };
    const grams = solidGOf([pieces, layer]);
    expect(grams).toBeCloseTo(0.002 * 65.38, 2);
    expect(solidGOf([layer])).toBe(0);
  });
});
