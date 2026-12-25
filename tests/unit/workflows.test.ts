import { describe, it, expect, beforeEach } from "vitest";
import { parseIonCounts } from "@/engines/chemistry/ions";
import {
  useWorkspace,
  evaporateContents,
  buildWorkspaceInput,
  liquidVolumeMl,
} from "@/state/workspace-store";
import { runSimulation, MODEL_VERSION } from "@/engines/chemistry/simulate";
import { titrationEndpoint } from "@/components/lab/TitrationCurve";
import { COMPOUND_BY_ID, COMPOUNDS } from "@/data/compounds";
import type { LabContent, TitrationPoint } from "@/domain/types";

function reset() {
  useWorkspace.setState({
    items: [],
    past: [],
    future: [],
    selectedId: null,
    titration: {},
  });
}

function add(equipmentId: string): string {
  return useWorkspace.getState().addEquipment(equipmentId as never);
}

function addSol(id: string, compoundId: string, m: number, vol: number) {
  const res = useWorkspace.getState().addSubstance(id, {
    compoundId,
    mode: "solution",
    concentrationM: m,
    volumeMl: vol,
  });
  expect(res.ok).toBe(true);
}

function item(id: string) {
  const it = useWorkspace.getState().items.find((i) => i.instanceId === id);
  expect(it).toBeTruthy();
  return it!;
}

beforeEach(reset);

/* ------------------------------------------------------------------ */
/* ion tokeniser                                                       */
/* ------------------------------------------------------------------ */

describe("parseIonCounts (filtration ion matching)", () => {
  it("parses elements, polyatomics and parenthesised groups", () => {
    expect(parseIonCounts("AgCl")).toEqual({ Ag: 1, Cl: 1 });
    expect(parseIonCounts("NaOH")).toEqual({ Na: 1, OH: 1 });
    expect(parseIonCounts("Ca(OH)2")).toEqual({ Ca: 1, OH: 2 });
    expect(parseIonCounts("Al2(SO4)3")).toEqual({ Al: 2, SO4: 3 });
    expect(parseIonCounts("Pb(NO3)2")).toEqual({ Pb: 1, NO3: 2 });
    expect(parseIonCounts("Na2CO3")).toEqual({ Na: 2, CO3: 1 });
    expect(parseIonCounts("KI")).toEqual({ K: 1, I: 1 });
    expect(parseIonCounts("NH4Cl")).toEqual({ NH4: 1, Cl: 1 });
  });
});

/* ------------------------------------------------------------------ */
/* evaporation + crystallisation (pure)                                */
/* ------------------------------------------------------------------ */

describe("evaporateContents (Phase 4 open-vessel boiling)", () => {
  const naclSolution = (mol: number, vol: number): LabContent[] => [
    { compoundId: "nacl", amount: { value: mol, unit: "mol" }, phase: "aqueous", volumeMl: vol },
  ];
  const MM_NACL = COMPOUND_BY_ID.nacl!.molarMassGmol!;
  const saltG = (contents: LabContent[]) =>
    contents
      .filter((c) => c.compoundId === "nacl")
      .reduce((a, c) => {
        const mm = MM_NACL;
        return (
          a +
          (c.amount.unit === "g"
            ? c.amount.value
            : c.amount.unit === "mol"
              ? c.amount.value * mm
              : (c.amount.value / 1000) * mm)
        );
      }, 0);

  it("shrinks volume and crystallises beyond solubility, conserving mass", () => {
    // NaCl solubility 36 g/100 g water: 0.12 mol (7.0128 g) in 20 mL holds
    // up to 7.2 g — evaporate 5 mL → limit 5.4 g → crystals appear.
    const totalSalt = 0.12 * MM_NACL; // ≈7.013 g
    const before = naclSolution(0.12, 20);
    const once = evaporateContents(before, 5);
    expect(liquidVolumeOf(once)).toBe(15);
    expect(saltG(before)).toBeCloseTo(saltG(once), 6); // mass conserved
    const crystals = once.find((c) => c.phase === "solid");
    expect(crystals).toBeTruthy();
    expect(crystals!.amount.unit).toBe("g");
    expect(crystals!.amount.value).toBeCloseTo(totalSalt - 5.4, 4); // 36 g/100 mL ×15
    const remain = once.find((c) => c.phase === "aqueous")!;
    expect(remain.amount.value).toBeCloseTo(0.12 - (totalSalt - 5.4) / MM_NACL, 6);

    const twice = evaporateContents(once, 5);
    expect(liquidVolumeOf(twice)).toBe(10);
    expect(saltG(twice)).toBeCloseTo(totalSalt, 6); // conserved overall
    const solidTwice = twice.find((c) => c.phase === "solid")!;
    expect(solidTwice.amount.value).toBeCloseTo(totalSalt - 3.6, 4); // crystals
  });

  it("crystallises EVERYTHING once the solvent is gone (no data needed)", () => {
    const dry = evaporateContents(naclSolution(0.1, 4), 50);
    expect(liquidVolumeOf(dry)).toBe(0);
    expect(dry.every((c) => c.phase === "solid")).toBe(true);
    expect(saltG(dry)).toBeCloseTo(5.844, 3);
  });

  it("unknown solubility stays honest: no fabricated crystals while wet", () => {
    // A solid that dissolves, but with no figure on record (urea today:
    // every salt now has a recorded solubility, and urea's is pinned null
    // by the Phase-5 data test).
    const unknown = COMPOUNDS.find(
      (c) =>
        (c.solubilityG100g ?? null) === null &&
        c.phase === "solid" &&
        (c.inventoryCategory === "salt" || c.inventoryCategory === "organic"),
    )!;
    const contents: LabContent[] = [
      { compoundId: unknown.id, amount: { value: 0.05, unit: "mol" }, phase: "aqueous", volumeMl: 10 },
    ];
    const out = evaporateContents(contents, 4);
    expect(liquidVolumeOf(out)).toBeCloseTo(6, 6);
    expect(out.find((c) => c.phase === "aqueous")!.amount.value).toBeCloseTo(0.05, 9);
    expect(out.find((c) => c.phase === "solid")).toBeUndefined();
    // …but a dry vessel cannot hold dissolved matter — it becomes solid.
    const dried = evaporateContents(contents, 40);
    const drySolid = dried.find((c) => c.phase === "solid")!;
    expect(drySolid.amount.unit).toBe("g");
    expect(drySolid.amount.value).toBeCloseTo(0.05 * unknown.molarMassGmol!, 6);
  });

  it("a dissolved gas leaves with the water instead of turning into a solid", () => {
    const acid: LabContent[] = [
      { compoundId: "hcl", amount: { value: 0.05, unit: "mol" }, phase: "aqueous", volumeMl: 10 },
    ];
    const wet = evaporateContents(acid, 4); // 8.3 M: still below concentrated acid
    expect(wet).toHaveLength(1);
    expect(wet[0].amount.value).toBeCloseTo(0.05, 9);
    const strong = evaporateContents(acid, 8); // 2 mL cannot hold more than 12.1 M
    expect(strong[0].amount.value).toBeCloseTo(12.1 * 0.002, 9);
    expect(evaporateContents(acid, 40)).toEqual([]);
  });

  function liquidVolumeOf(contents: LabContent[]): number {
    return contents.reduce((a, c) => a + (c.phase !== "solid" ? (c.volumeMl ?? 0) : 0), 0);
  }
});

/* ------------------------------------------------------------------ */
/* store: burner heat + evaporation                                   */
/* ------------------------------------------------------------------ */

describe("workspace store: heating & evaporation", () => {
  it("an evaporating dish boils off while heated and crystallises", () => {
    const dish = add("evaporating-dish");
    addSol(dish, "nacl", 6, 20); // 0.12 mol, 7.01 g — near saturation
    const st = () => useWorkspace.getState();

    st().adjustTemperature(dish, 25);
    expect(item(dish).temperatureC).toBe(50);
    expect(liquidVolumeMl(item(dish))).toBe(15);
    expect(item(dish).contents.find((c) => c.phase === "solid")).toBeTruthy();

    st().adjustTemperature(dish, 25);
    expect(item(dish).temperatureC).toBe(75);
    expect(liquidVolumeMl(item(dish))).toBe(10);
    const solid = item(dish).contents.find((c) => c.phase === "solid")!;
    expect(solid.amount.value).toBeCloseTo(0.12 * COMPOUND_BY_ID.nacl!.molarMassGmol! - 3.6, 4);

    // Still boiling at the aqueous cap: +10 °C stays at 100, water keeps leaving.
    st().adjustTemperature(dish, 30); // → clamped to 100, evap 6 mL
    expect(item(dish).temperatureC).toBe(100);
    expect(liquidVolumeMl(item(dish))).toBe(4);
  });

  it("a plain beaker does NOT evaporate (only open evaporation surfaces)", () => {
    const beaker = add("beaker");
    addSol(beaker, "nacl", 6, 20);
    useWorkspace.getState().adjustTemperature(beaker, 25);
    expect(item(beaker).temperatureC).toBe(50);
    expect(liquidVolumeMl(item(beaker))).toBe(20);
    expect(item(beaker).contents.find((c) => c.phase === "solid")).toBeUndefined();
  });

  it("watch glass evaporates like the dish", () => {
    const wg = add("watch-glass");
    addSol(wg, "kno3", 3, 20); // 31.6 g/100 g water → 3.12 M is the most that dissolves
    useWorkspace.getState().adjustTemperature(wg, 25);
    expect(liquidVolumeMl(item(wg))).toBe(15);
  });
});

/* ------------------------------------------------------------------ */
/* store: filtration                                                   */
/* ------------------------------------------------------------------ */

describe("workspace store: filtration (funnel)", () => {
  function precipitationPair() {
    const src = add("beaker");
    const dst = add("beaker");
    addSol(src, "agno3", 0.1, 10); // 0.001 mol
    addSol(src, "nacl", 0.1, 10); // 0.001 mol → AgCl 0.143 g
    return { src, dst };
  }

  it("passes the liquid, keeps the precipitate, clears the filtrate", () => {
    const { src, dst } = precipitationPair();
    const res = useWorkspace.getState().filter(src, dst);
    expect(res.ok).toBe(true);
    expect(res.movedMl).toBe(20);
    expect(res.retainedSolidG).toBeCloseTo(0.1433, 4);

    // Source: liquid gone, the precipitate is all that is left.
    expect(liquidVolumeMl(item(src))).toBe(0);
    expect(item(src).contents.map((c) => c.compoundId)).toEqual(["formed:AgCl"]);

    // Receiving vessel: the water passed through with the dissolved by-product…
    expect(liquidVolumeMl(item(dst))).toBe(20);
    const nitrate = item(dst).contents.find((c) => c.compoundId === "nano3");
    expect(nitrate!.amount.value).toBeCloseTo(0.001, 9);
    const dstRes = runSimulation(buildWorkspaceInput(item(dst)));
    // …and the filtrate no longer contains the precipitating ions.
    expect(dstRes.observations.some((o) => o.key.startsWith("precipitate-"))).toBe(false);
    expect(dstRes.validationStatus).toBe("no-reaction");
  });

  it("keeps excess reagent in the filtrate", () => {
    const src = add("beaker");
    const dst = add("beaker");
    addSol(src, "agno3", 0.2, 20); // 0.002 mol — double
    addSol(src, "nacl", 0.1, 10); // 0.001 mol — limiting
    const res = useWorkspace.getState().filter(src, dst);
    expect(res.ok).toBe(true);
    expect(res.retainedSolidG).toBeCloseTo(0.1433, 4);
    // Source: only the precipitate remains (liquid + excess passed through).
    expect(item(src).contents.map((c) => c.compoundId)).toEqual(["formed:AgCl"]);
    // Filtrate keeps the unreacted AgNO3 (0.001 mol) — it did not precipitate.
    const agno3Filtrate = item(dst).contents.find((c) => c.compoundId === "agno3");
    expect(agno3Filtrate).toBeTruthy();
    expect(agno3Filtrate!.amount.value).toBeCloseTo(0.003, 9); // 0.004 − 0.001 precipitated
  });

  it("filters a plain suspension mechanically (no reaction involved)", () => {
    const src = add("beaker");
    const dst = add("beaker");
    useWorkspace.getState().addSubstance(src, {
      compoundId: "caco3",
      mode: "solid",
      solidValue: 2,
      solidUnit: "g",
    });
    // water so there is liquid to filter
    useWorkspace.getState().addSubstance(src, {
      compoundId: "h2o",
      mode: "liquid",
      volumeMl: 30,
    });
    const res = useWorkspace.getState().filter(src, dst);
    expect(res.ok).toBe(true);
    expect(res.reaction).toBeUndefined();
    expect(item(src).contents.filter((c) => c.phase === "solid")).toHaveLength(1); // CaCO3 stays
    expect(liquidVolumeMl(item(src))).toBe(0);
    expect(liquidVolumeMl(item(dst))).toBeCloseTo(30, 5);
  });

  it("separates the precipitate whichever chloride it came from", () => {
    const src = add("beaker");
    const dst = add("beaker");
    addSol(src, "agno3", 0.1, 10);
    addSol(src, "nacl", 0.1, 10);
    addSol(src, "kcl", 0.1, 10); // a second source of chloride
    const res = useWorkspace.getState().filter(src, dst);
    expect(res.retainedSolidG).toBeCloseTo(0.1433, 4); // all of the silver
    expect(item(src).contents.map((c) => c.compoundId)).toEqual(["formed:AgCl"]);
    expect(item(dst).contents.map((c) => c.compoundId)).not.toContain("agno3");
  });

  it("rejects bad targets", () => {
    const { src } = precipitationPair();
    expect(useWorkspace.getState().filter(src, src).ok).toBe(false);
    const burner = add("burner");
    expect(useWorkspace.getState().filter(src, burner).error).toContain("containers");
    const empty = add("beaker");
    expect(useWorkspace.getState().filter(empty, src).error).toContain("no liquid");
  });
});

/* ------------------------------------------------------------------ */
/* store: titration (burette → flask, engine-pH curve)                */
/* ------------------------------------------------------------------ */

describe("workspace store: titration deliveries", () => {
  function setup() {
    const flask = add("conical-flask");
    const burette = add("burette");
    addSol(flask, "hcl", 0.1, 25); // 0.0025 mol in 25 mL
    addSol(burette, "naoh", 0.1, 50); // titrant
    return { flask, burette };
  }

  it("records a baseline point and engine pH after every delivery", () => {
    const { flask, burette } = setup();
    const st = () => useWorkspace.getState();

    const first = st().deliverTitrant(burette, flask, 5);
    expect(first.ok).toBe(true);
    // excess acid after5 mL: 0.002 mol in30 mL → pH ≈1.18
    expect(first.ph!).toBeGreaterThan(1);
    expect(first.ph!).toBeLessThan(1.4);
    const log1 = st().titration[flask];
    expect(log1.points).toHaveLength(2);
    expect(log1.points[0]).toEqual({ volumeMl: 0, ph: expect.closeTo(1, 6) });
    expect(log1.deliveredMl).toBe(5);
    expect(liquidVolumeMl(item(flask))).toBe(30);
    expect(liquidVolumeMl(item(burette))).toBe(45);

    for (let i = 0; i < 25; i++) {
      expect(st().deliverTitrant(burette, flask, 1).ok).toBe(true);
    }
    const log = st().titration[flask];
    expect(log.points).toHaveLength(27); // baseline + 5 mL + 25 × 1 mL
    expect(log.deliveredMl).toBe(30);

    const ep = titrationEndpoint(log.points)!;
    expect(ep.volumeMl).toBe(25); // equivalence: 0.0025 mol / 0.1 M
    expect(ep.phBefore).toBeLessThan(4); // still acidic one step before
    expect(ep.phAfter).toBeGreaterThanOrEqual(7); // neutral-or-beyond after
  });

  it("enforces burette contents and receiver capacity", () => {
    const { flask, burette } = setup();
    const st = () => useWorkspace.getState();
    for (let i = 0; i < 50; i++) st().deliverTitrant(burette, flask, 1);
    const over = st().deliverTitrant(burette, flask, 1);
    expect(over.ok).toBe(false);
    expect(over.error).toContain("Burette holds only");
    // Not a burette:
    expect(st().deliverTitrant(flask, burette, 1).error).toContain("burette");
  });

  it("reset clears the log; undo restores both contents and log", () => {
    const { flask, burette } = setup();
    const st = () => useWorkspace.getState();
    st().deliverTitrant(burette, flask, 5);
    st().deliverTitrant(burette, flask, 5);
    expect(st().titration[flask].points).toHaveLength(3);

    st().undo(); // undo second delivery
    expect(st().titration[flask].points).toHaveLength(2);
    expect(liquidVolumeMl(item(flask))).toBe(30);

    st().resetTitration(flask);
    expect(st().titration[flask]).toBeUndefined();

    // fresh log after reset
    st().deliverTitrant(burette, flask, 1);
    expect(st().titration[flask].points).toHaveLength(2); // baseline + 1
  });

  it("save snapshot round-trips the titration log", () => {
    const { flask, burette } = setup();
    useWorkspace.getState().deliverTitrant(burette, flask, 5);
    const snap = useWorkspace.getState().getSnapshot();
    expect(snap.titration?.[flask]?.points).toHaveLength(2);
    useWorkspace.getState().clearWorkspace();
    useWorkspace.getState().loadWorkspace(snap);
    expect(useWorkspace.getState().titration[flask]?.points).toHaveLength(2);
    expect(useWorkspace.getState().items).toHaveLength(2);
  });
});

/* ------------------------------------------------------------------ */
/* store: pipette/dropper draw → dispense (explicit two steps)         */
/* ------------------------------------------------------------------ */

describe("pipette & dropper: draw then dispense", () => {
  it("draws at most the tool's capacity and dispenses it into another vessel", () => {
    const beaker = add("beaker");
    const dropper = add("dropper");
    const tube = add("test-tube");
    useWorkspace.getState().addSubstance(beaker, {
      compoundId: "h2o",
      mode: "liquid",
      volumeMl: 50,
    });

    // draw: pour FROM beaker INTO dropper (cap 10 mL)
    expect(useWorkspace.getState().transfer(beaker, dropper).ok).toBe(true);
    expect(liquidVolumeMl(item(dropper))).toBe(10);
    expect(liquidVolumeMl(item(beaker))).toBe(40);

    // dispense: pour FROM dropper INTO test tube
    expect(useWorkspace.getState().transfer(dropper, tube).ok).toBe(true);
    expect(liquidVolumeMl(item(tube))).toBe(10);
    expect(liquidVolumeMl(item(dropper))).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* endpoint helper (pure)                                              */
/* ------------------------------------------------------------------ */

describe("titrationEndpoint", () => {
  it("finds the steepest step; first maximum wins", () => {
    const pts: TitrationPoint[] = [
      { volumeMl: 0, ph: 3 },
      { volumeMl: 10, ph: 4 },
      { volumeMl: 11, ph: 7 },
      { volumeMl: 12, ph: 10 },
      { volumeMl: 20, ph: 11 },
    ];
    const ep = titrationEndpoint(pts)!;
    expect(ep.volumeMl).toBe(11); // tie3 → first max
    expect(ep.slope).toBeCloseTo(3, 6);
    expect(titrationEndpoint([{ volumeMl: 0, ph: 7 }])).toBeNull();
    expect(titrationEndpoint([])).toBeNull();
  });

  it("never divides by zero-volume steps", () => {
    const ep = titrationEndpoint([
      { volumeMl: 5, ph: 1 },
      { volumeMl: 5, ph: 12 }, // skipped
      { volumeMl: 6, ph: 2 },
    ])!;
    expect(ep.volumeMl).toBe(6);
  });
});

/* ------------------------------------------------------------------ */
/* engine determinism guard: same input → same titration pH            */
/* ------------------------------------------------------------------ */

describe("titration pH comes from the shared engine", () => {
  it("flask pH after delivery equals a direct runSimulation of the contents", () => {
    const flask = add("conical-flask");
    const burette = add("burette");
    addSol(flask, "hcl", 0.1, 25);
    addSol(burette, "naoh", 0.1, 10);
    useWorkspace.getState().deliverTitrant(burette, flask, 5);
    const logged = useWorkspace.getState().titration[flask].points.at(-1)!;
    const direct = runSimulation(buildWorkspaceInput(item(flask)));
    expect(direct.ph).toBeTruthy();
    expect(logged.ph).toBeCloseTo(direct.ph!.value, 9);
    expect(logged.volumeMl).toBe(5);
    // sanity: MODEL_VERSION is the engine's own
    expect(buildWorkspaceInput(item(flask)).modelVersion).toBe(MODEL_VERSION);
  });
});
