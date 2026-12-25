import { describe, it, expect, beforeEach } from "vitest";
import { runSimulation, MODEL_VERSION } from "@/engines/chemistry/simulate";
import { runSimulationCached, clearSimulationCache } from "@/engines/chemistry/memo";
import { reactionWhy } from "@/components/visualization/why";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import type { ExperimentInput, ReactionType, SimulationResult } from "@/domain/types";

/**
 * Phase-5: palette categories (oxides/organics), the honest oxide guard,
 * bilingual "why this happened" explanations, and the engine memo cache.
 */

function inputOf(...ids: string[]): ExperimentInput {
  return {
    substances: ids.map((id) => {
      const c = COMPOUND_BY_ID[id];
      return {
        compoundId: id,
        amount: { value: 0.01, unit: "mol" as const },
        phase: (c.metal ? "solid" : c.formula === "H2O" ? "liquid" : "aqueous") as
          | "solid"
          | "liquid"
          | "aqueous",
      };
    }),
    temperatureC: 25,
    totalVolumeMl: 100,
    modelVersion: MODEL_VERSION,
  };
}

describe("Phase-5 palette categories", () => {
  it("oxide and organic categories exist with ≥3 sourced records each", () => {
    const oxides = COMPOUNDS.filter((c) => c.inventoryCategory === "oxide");
    const organics = COMPOUNDS.filter((c) => c.inventoryCategory === "organic");
    expect(oxides.length).toBeGreaterThanOrEqual(3);
    expect(organics.length).toBeGreaterThanOrEqual(3);
    expect(oxides.map((c) => c.id).sort()).toEqual(["cao", "co2", "sio2"]);
    expect(organics.map((c) => c.id).sort()).toEqual(["glucose", "sucrose", "urea"]);
  });

  it("every new record carries nameBn + honest solubility (null never guessed)", () => {
    for (const id of ["co2", "cao", "sio2", "glucose", "sucrose", "urea"]) {
      const c = COMPOUND_BY_ID[id];
      expect(c, id).toBeDefined();
      expect(c.nameBn, id).toBeTruthy();
      expect(c.sources.length, id).toBeGreaterThan(0);
      // CO2/CaO/SiO2/urea solubility is deliberately not recorded here.
      if (["co2", "cao", "sio2", "urea"].includes(id)) {
        expect(c.solubilityG100g ?? null, id).toBeNull();
      }
    }
  });
});

describe("Phase-5 honest oxide guard", () => {
  it("CO2 + water stays not-modeled (carbonic acid not in this release)", () => {
    const r = runSimulation(inputOf("co2", "h2o"));
    expect(r.validationStatus).toBe("not-modeled");
    expect(r.warnings[0]?.message).toContain("Oxide chemistry is not modeled");
    expect(r.warnings[0]?.messageBn).toContain("অক্সাইড");
  });

  it("CaO + water slakes; CaO + HCl and CO2 + NaOH are calculated", () => {
    const slaked = runSimulation(inputOf("cao", "h2o"));
    expect(slaked.validationStatus).toBe("validated");
    expect(slaked.balancedEquation).toMatch(/CaO.*H2O.*Ca\(OH\)2/);
    const acid = runSimulation(inputOf("cao", "hcl"));
    expect(acid.validationStatus).toBe("validated");
    expect(acid.balancedEquation).toMatch(/CaO.*HCl.*CaCl2/);
    const soda = runSimulation(inputOf("co2", "naoh"));
    expect(soda.validationStatus).toBe("validated");
    expect(soda.balancedEquation).toMatch(/CO2.*NaOH.*Na2CO3/);
  });

  it("SiO2 + NaCl → honest no-reaction (nothing happens at 25 °C)", () => {
    const r = runSimulation(inputOf("sio2", "nacl"));
    expect(r.validationStatus).toBe("no-reaction");
  });

  it("SiO2 does not react with water → no-reaction, not a fake not-modeled", () => {
    expect(runSimulation(inputOf("sio2", "h2o")).validationStatus).toBe("no-reaction");
  });

  it("curated reactions still win: HCl + NaOH stays validated", () => {
    const r = runSimulation(inputOf("hcl", "naoh"));
    expect(r.validationStatus).toBe("validated");
    expect(r.balancedEquation).toBe("HCl + NaOH → NaCl + H2O");
  });

  it("organics are honest no-reaction at canonical conditions", () => {
    for (const other of ["nacl", "h2o"]) {
      expect(runSimulation(inputOf("glucose", other)).validationStatus).toBe("no-reaction");
    }
  });
});

describe("Phase-5 why-this-happened block", () => {
  const fake = (t: ReactionType, id = "hcl-naoh-neutralization") =>
    ({
      balancedEquation: "HCl + NaOH → NaCl + H2O",
      reactionType: t,
      reactionId: id,
    }) as SimulationResult;

  it("covers every reaction type with EN + BN text", () => {
    const types: ReactionType[] = [
      "acid-base-neutralization",
      "precipitation",
      "metal-acid",
      "single-displacement",
      "gas-evolution",
      "synthesis",
      "decomposition",
      "redox",
    ];
    for (const t of types) {
      const why = reactionWhy(fake(t));
      expect(why, t).not.toBeNull();
      expect(why!.en.length, t).toBeGreaterThan(20);
      expect(why!.bn.length, t).toBeGreaterThan(10);
      expect(why!.bn, t).not.toBe(why!.en);
    }
  });

  it("names the source: curated list vs rule engine", () => {
    expect(reactionWhy(fake("precipitation", "agno3-nacl"))!.sourceEn).toContain(
      "curated reaction list",
    );
    expect(reactionWhy(fake("precipitation", "rule-precip-agno3-nacl"))!.sourceEn).toContain(
      "rule engine",
    );
    expect(reactionWhy(fake("precipitation", "rule-precip-agno3-nacl"))!.sourceBn).toContain(
      "রুল ইঞ্জিন",
    );
  });

  it("no matched reaction → null (no-reaction keeps its own honest copy)", () => {
    const none = { validationStatus: "no-reaction", products: [] } as unknown as SimulationResult;
    expect(reactionWhy(none)).toBeNull();
  });
});

describe("Phase-5 engine memo (deterministic, identity fast-path)", () => {
  beforeEach(() => clearSimulationCache());

  it("same input → same object identity; fresh run → equal values", () => {
    const input = inputOf("hcl", "naoh");
    const a = runSimulationCached(input);
    const b = runSimulationCached(input);
    expect(a).toBe(b);
    const fresh = runSimulation(input);
    expect(a.validationStatus).toBe(fresh.validationStatus);
    expect(a.balancedEquation).toBe(fresh.balancedEquation);
    expect(a.ph?.value).toBe(fresh.ph?.value);
  });

  it("different inputs get different results", () => {
    const a = runSimulationCached(inputOf("hcl", "naoh"));
    const b = runSimulationCached(inputOf("agno3", "nacl"));
    expect(a).not.toBe(b);
    expect(b.balancedEquation).toContain("AgCl");
  });

  it("clearSimulationCache drops identity (new object, same values)", () => {
    const input = inputOf("hcl", "naoh");
    const a = runSimulationCached(input);
    clearSimulationCache();
    const b = runSimulationCached(input);
    expect(b).not.toBe(a);
    expect(b.balancedEquation).toBe(a.balancedEquation);
  });
});
