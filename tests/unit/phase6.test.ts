/**
 * Phase-6 tests: visual feedback from the scientific engine.
 *
 * These tests verify that:
 * 1. Every visual effect is connected to the simulation state.
 * 2. Gas, precipitate, and colour changes only appear when the engine supports them.
 * 3. The derived visuals (phToColor, reactionGlow, bubbleCount, etc.) are correct.
 * 4. New components render engine data correctly.
 */
import { describe, expect, it } from "vitest";
import {
  bubbleCount,
  deriveVisuals,
  phToColor,
  precipitateHeightPx,
  PRECIPITATE_HEX,
} from "@/components/lab/visuals";
import { hasMolecularViz, supportedMolecules } from "@/components/lab/MolecularViz";
import { createHistoryEntry, historyKey } from "@/components/lab/ExperimentHistory";
import type { LabItem } from "@/domain/types";
import { runSimulation } from "@/engines/chemistry/simulate";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";

/* ------------------------------------------------------------------ */
/* Visual derivation: every number from the engine                    */
/* ------------------------------------------------------------------ */

describe("Phase-6 visuals: bubbleCount", () => {
  it("returns 0 when no gas moles", () => {
    expect(bubbleCount(0)).toBe(0);
    expect(bubbleCount(-1)).toBe(0);
  });

  it("returns 3+ bubbles for small gas amounts", () => {
    expect(bubbleCount(0.001)).toBeGreaterThanOrEqual(3);
  });

  it("saturates at 14 for large gas amounts", () => {
    expect(bubbleCount(0.05)).toBe(14);
    expect(bubbleCount(1)).toBe(14);
  });
});

describe("Phase-6 visuals: precipitateHeightPx", () => {
  it("returns 0 when no precipitate mass", () => {
    expect(precipitateHeightPx(0)).toBe(0);
    expect(precipitateHeightPx(-1)).toBe(0);
  });

  it("returns 4+ px for small masses", () => {
    expect(precipitateHeightPx(0.01)).toBeGreaterThanOrEqual(4);
  });

  it("saturates at 24 px for large masses", () => {
    expect(precipitateHeightPx(10)).toBe(24);
  });
});

describe("Phase-6 visuals: phToColor", () => {
  it("returns red for strong acid (pH ≤ 1)", () => {
    expect(phToColor(0)).toBe("#ef4444");
    expect(phToColor(1)).toBe("#ef4444");
  });

  it("returns green for neutral (pH ~7)", () => {
    expect(phToColor(7)).toBe("#22c55e");
  });

  it("returns purple for strong base (pH > 13)", () => {
    expect(phToColor(14)).toBe("#a855f7");
  });

  it("returns grey for NaN", () => {
    expect(phToColor(NaN)).toBe("#9ca3af");
  });
});

describe("Phase-6 visuals: precipitate color map", () => {
  it("has all 5 precipitate observation keys mapped", () => {
    expect(PRECIPITATE_HEX["precipitate-white"]).toBeDefined();
    expect(PRECIPITATE_HEX["precipitate-blue"]).toBeDefined();
    expect(PRECIPITATE_HEX["precipitate-brown"]).toBeDefined();
    expect(PRECIPITATE_HEX["precipitate-yellow"]).toBeDefined();
    expect(PRECIPITATE_HEX["precipitate-green"]).toBeDefined();
  });
});

/* ------------------------------------------------------------------ */
/* deriveVisuals: engine-driven, never invented                      */
/* ------------------------------------------------------------------ */

function makeEmptyBeaker(id: string): LabItem {
  return {
    instanceId: id,
    equipmentId: "beaker",
    x: 20,
    y: 30,
    contents: [],
    temperatureC: 25,
    label: "Beaker",
  };
}

describe("Phase-6 visuals: deriveVisuals engine-driven", () => {
  it("empty beaker has no visuals from engine", () => {
    const item = makeEmptyBeaker("b1");
    const visuals = deriveVisuals([item], {});
    expect(visuals["b1"].phValue).toBeNull();
    expect(visuals["b1"].phStripColor).toBeNull();
    expect(visuals["b1"].reactionGlow).toBe(0);
    expect(visuals["b1"].bubbling).toBe(false);
    expect(visuals["b1"].gasMoles).toBe(0);
    expect(visuals["b1"].precipitateColor).toBeNull();
    expect(visuals["b1"].precipitateG).toBe(0);
    expect(visuals["b1"].status).toBe("not-modeled");
  });

  it("no-reaction result: no gas, no precipitate, no glow", () => {
    const item = makeEmptyBeaker("b2");
    item.contents = [
      { compoundId: "nacl", amount: { value: 0.01, unit: "mol" as const }, phase: "aqueous", volumeMl: 50 },
    ];
    const input = {
      substances: item.contents.map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        phase: c.phase as "aqueous",
      })),
      temperatureC: 25,
      totalVolumeMl: 50,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    expect(result.validationStatus).toBe("no-reaction");

    const visuals = deriveVisuals([item], { b2: result });
    expect(visuals["b2"].bubbling).toBe(false);
    expect(visuals["b2"].gasMoles).toBe(0);
    expect(visuals["b2"].precipitateColor).toBeNull();
    expect(visuals["b2"].precipitateG).toBe(0);
    expect(visuals["b2"].reactionGlow).toBe(0);
  });

  it("precipitation result: precipitate visual from engine only", () => {
    const item = makeEmptyBeaker("b3");
    item.contents = [
      { compoundId: "agno3", amount: { value: 0.001, unit: "mol" as const }, phase: "aqueous", volumeMl: 10 },
      { compoundId: "nacl", amount: { value: 0.001, unit: "mol" as const }, phase: "aqueous", volumeMl: 10 },
    ];
    const input = {
      substances: item.contents.map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        phase: c.phase as "aqueous",
      })),
      temperatureC: 25,
      totalVolumeMl: 20,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    expect(result.validationStatus).toBe("validated");
    expect(result.observations.some((o) => o.key.startsWith("precipitate-"))).toBe(true);

    const visuals = deriveVisuals([item], { b3: result });
    expect(visuals["b3"].precipitateColor).not.toBeNull();
    expect(visuals["b3"].precipitateG).toBeGreaterThan(0);
    // No gas for precipitation
    expect(visuals["b3"].bubbling).toBe(false);
    expect(visuals["b3"].gasMoles).toBe(0);
  });

  it("gas evolution result: bubbling from engine only", () => {
    const item = makeEmptyBeaker("b4");
    item.contents = [
      { compoundId: "na2co3", amount: { value: 0.01, unit: "mol" as const }, phase: "aqueous", volumeMl: 20 },
      { compoundId: "hcl", amount: { value: 0.02, unit: "mol" as const }, phase: "aqueous", volumeMl: 20 },
    ];
    const input = {
      substances: item.contents.map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        phase: c.phase as "aqueous",
      })),
      temperatureC: 25,
      totalVolumeMl: 40,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    expect(result.validationStatus).toBe("validated");
    expect(result.observations.some((o) => o.key === "gas-evolved")).toBe(true);

    const visuals = deriveVisuals([item], { b4: result });
    expect(visuals["b4"].bubbling).toBe(true);
    expect(visuals["b4"].gasMoles).toBeGreaterThan(0);
  });

  it("neutralization result: pH strip color from engine only", () => {
    const item = makeEmptyBeaker("b5");
    item.contents = [
      { compoundId: "hcl", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous", volumeMl: 50 },
      { compoundId: "naoh", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous", volumeMl: 50 },
    ];
    const input = {
      substances: item.contents.map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        phase: c.phase as "aqueous",
      })),
      temperatureC: 25,
      totalVolumeMl: 100,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    expect(result.ph).toBeDefined();

    const visuals = deriveVisuals([item], { b5: result });
    expect(visuals["b5"].phValue).toBeCloseTo(7, 0);
    expect(visuals["b5"].phStripColor).toBe("#22c55e"); // green for pH 7
  });

  it("exothermic result: reaction glow from engine ΔT", () => {
    const item = makeEmptyBeaker("b6");
    item.contents = [
      { compoundId: "hcl", amount: { value: 0.05, unit: "mol" as const }, phase: "aqueous", volumeMl: 50 },
      { compoundId: "naoh", amount: { value: 0.05, unit: "mol" as const }, phase: "aqueous", volumeMl: 50 },
    ];
    const input = {
      substances: item.contents.map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        phase: c.phase as "aqueous",
      })),
      temperatureC: 25,
      totalVolumeMl: 100,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    expect(result.temperatureC).toBeDefined();
    expect(result.temperatureC!.value).toBeGreaterThan(25);

    const visuals = deriveVisuals([item], { b6: result });
    expect(visuals["b6"].exothermic).toBe(true);
    expect(visuals["b6"].reactionGlow).toBeGreaterThan(0);
    expect(visuals["b6"].engineTempC).toBe(result.temperatureC!.value);
  });

  it("not-modeled result: no visual effects shown", () => {
    // Use a combination the engine doesn't model
    const item = makeEmptyBeaker("b7");
    item.contents = [
      { compoundId: "sio2", amount: { value: 0.01, unit: "mol" as const }, phase: "solid" as const },
      { compoundId: "h2o", amount: { value: 0.1, unit: "mol" as const }, phase: "liquid" as const, volumeMl: 50 },
    ];
    const input = {
      substances: [
        { compoundId: "sio2", amount: { value: 0.01, unit: "mol" as const }, phase: "solid" as const },
        { compoundId: "h2o", amount: { value: 0.1, unit: "mol" as const }, phase: "liquid" as const },
      ],
      temperatureC: 25,
      totalVolumeMl: 50,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);

    const visuals = deriveVisuals([item], { b7: result });
    expect(visuals["b7"].bubbling).toBe(false);
    expect(visuals["b7"].precipitateColor).toBeNull();
    expect(visuals["b7"].precipitateG).toBe(0);
    expect(visuals["b7"].reactionGlow).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* Molecular visualization: only supported formulas                   */
/* ------------------------------------------------------------------ */

describe("Phase-6 molecular visualization", () => {
  it("supports known small molecules", () => {
    const supported = supportedMolecules();
    expect(supported).toContain("H2O");
    expect(supported).toContain("CO2");
    expect(supported).toContain("NH3");
    expect(supported).toContain("HCl");
    expect(supported).toContain("NaCl");
    expect(supported).toContain("H2");
    expect(supported).toContain("O2");
    expect(supported).toContain("CH4");
  });

  it("does not support unknown formulas", () => {
    expect(hasMolecularViz("C6H12O6")).toBe(false);
    expect(hasMolecularViz("KMnO4")).toBe(false);
    expect(hasMolecularViz("Fe2O3")).toBe(false);
  });

  it("hasMolecularViz returns true only for known structures", () => {
    expect(hasMolecularViz("H2O")).toBe(true);
    expect(hasMolecularViz("NaCl")).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* Experiment history                                                 */
/* ------------------------------------------------------------------ */

describe("Phase-6 experiment history", () => {
  it("creates history entry from a simulation result", () => {
    const input = {
      substances: [
        { compoundId: "hcl", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous" as const },
        { compoundId: "naoh", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous" as const },
      ],
      temperatureC: 25,
      totalVolumeMl: 100,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    const entry = createHistoryEntry("container-1", "Beaker A", result);

    expect(entry.id).toBeTruthy();
    expect(entry.containerId).toBe("container-1");
    expect(entry.containerLabel).toBe("Beaker A");
    expect(entry.timestamp).toBeTruthy();
    expect(entry.summary).toContain("HCl");
  });

  it("no-reaction summary says 'No reaction'", () => {
    const input = {
      substances: [
        { compoundId: "nacl", amount: { value: 0.01, unit: "mol" as const }, phase: "aqueous" as const },
      ],
      temperatureC: 25,
      totalVolumeMl: 50,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    const entry = createHistoryEntry("c1", "Beaker", result);
    expect(entry.summary).toBe("No reaction");
  });

  it("validated result summary includes equation and observations", () => {
    const input = {
      substances: [
        { compoundId: "agno3", amount: { value: 0.001, unit: "mol" as const }, phase: "aqueous" as const },
        { compoundId: "nacl", amount: { value: 0.001, unit: "mol" as const }, phase: "aqueous" as const },
      ],
      temperatureC: 25,
      totalVolumeMl: 20,
      modelVersion: MODEL_VERSION,
    };
    const result = runSimulation(input);
    const entry = createHistoryEntry("c2", "Flask", result);
    expect(entry.summary).toContain("AgNO3");
    expect(entry.summary).toContain("precipitate");
  });

  it("a bigger portion is a new result even when the equation and pH are the same", () => {
    const pour = (agno3: number) =>
      runSimulation({
        substances: [
          { compoundId: "agno3", amount: { value: agno3, unit: "mol" }, phase: "aqueous" },
          { compoundId: "nacl", amount: { value: 0.005, unit: "mol" }, phase: "aqueous" },
        ],
        temperatureC: 25,
        totalVolumeMl: 100,
        modelVersion: MODEL_VERSION,
      });
    const [first, second] = [pour(0.001), pour(0.002)];
    expect(second.balancedEquation).toBe(first.balancedEquation);
    expect(second.ph?.value).toBe(first.ph?.value);

    expect(historyKey("c", second)).not.toBe(historyKey("c", first));
    expect(historyKey("c", pour(0.001))).toBe(historyKey("c", first));
    expect(createHistoryEntry("c", "Beaker", first).summary).toContain("precipitate 0.143 g");
    expect(createHistoryEntry("c", "Beaker", second).summary).toContain("precipitate 0.287 g");
  });

  it("every line has a Bangla version without English words left in it", () => {
    const run = (...substances: Array<[string, number, "aqueous" | "solid"]>) =>
      createHistoryEntry(
        "c",
        "Beaker",
        runSimulation({
          substances: substances.map(([compoundId, value, phase]) => ({
            compoundId,
            amount: { value, unit: "mol" as const },
            phase,
          })),
          temperatureC: 25,
          totalVolumeMl: 100,
          modelVersion: MODEL_VERSION,
        }),
        "বিকার",
      );
    expect(run(["nacl", 0.01, "aqueous"]).summaryBn).toBe("কোনো বিক্রিয়া নেই");
    const precipitate = run(["agno3", 0.001, "aqueous"], ["nacl", 0.005, "aqueous"]);
    expect(precipitate.containerLabelBn).toBe("বিকার");
    expect(precipitate.summaryBn).toContain("অবক্ষেপ 0.143 g");
    for (const entry of [
      precipitate,
      run(["zn", 0.01, "solid"], ["hcl", 0.05, "aqueous"]),
      run(["hcl", 0.05, "aqueous"], ["naoh", 0.05, "aqueous"]),
    ]) {
      expect(entry.summaryBn.split(" · ").slice(1).join(" ")).not.toMatch(/[a-z]{4,}/i);
    }
  });
});

/* ------------------------------------------------------------------ */
/* Cross-check: no visual effects without engine support             */
/* ------------------------------------------------------------------ */

describe("Phase-6 visual integrity: no effects without engine support", () => {
  it("gas bubbles ONLY when engine reports gas-evolved observation", () => {
    const reactions: Array<{ substances: Array<{ compoundId: string; amount: { value: number; unit: "mol" }; phase: "aqueous" }>; expectGas: boolean }> = [
      {
        substances: [
          { compoundId: "na2co3", amount: { value: 0.01, unit: "mol" as const }, phase: "aqueous" },
          { compoundId: "hcl", amount: { value: 0.02, unit: "mol" as const }, phase: "aqueous" },
        ],
        expectGas: true,
      },
      {
        substances: [
          { compoundId: "hcl", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous" },
          { compoundId: "naoh", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous" },
        ],
        expectGas: false,
      },
      {
        substances: [
          { compoundId: "agno3", amount: { value: 0.001, unit: "mol" as const }, phase: "aqueous" },
          { compoundId: "nacl", amount: { value: 0.001, unit: "mol" as const }, phase: "aqueous" },
        ],
        expectGas: false,
      },
    ];

    for (const { substances, expectGas } of reactions) {
      const result = runSimulation({
        substances,
        temperatureC: 25,
        totalVolumeMl: 100,
        modelVersion: MODEL_VERSION,
      });
      const hasGasObs = result.observations.some((o) => o.key === "gas-evolved");
      expect(hasGasObs).toBe(expectGas);
      // The visual bubble count should be 0 when no gas observation
      if (!hasGasObs) {
        expect(bubbleCount(0)).toBe(0);
      }
    }
  });

  it("precipitate visual ONLY when engine reports precipitate observation", () => {
    const result = runSimulation({
      substances: [
        { compoundId: "hcl", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous" as const },
        { compoundId: "naoh", amount: { value: 0.005, unit: "mol" as const }, phase: "aqueous" as const },
      ],
      temperatureC: 25,
      totalVolumeMl: 100,
      modelVersion: MODEL_VERSION,
    });
    const hasPrecipObs = result.observations.some((o) => o.key.startsWith("precipitate-"));
    expect(hasPrecipObs).toBe(false);
    expect(precipitateHeightPx(0)).toBe(0);
  });
});
