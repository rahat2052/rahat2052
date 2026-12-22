/**
 * Experiment execution — the one place where the contents of a container react.
 *
 * `executeExperiment` takes what is actually in a vessel and carries the
 * chemistry through to the end:
 *
 *   1. read the contents: identify each substance, its amount and the volume
 *   2. ask the engine which supported reaction runs first and how far
 *   3. take the consumed reactants out, put the products in, let gas escape
 *   4. repeat until nothing supported reacts any more
 *   5. dissolve remaining soluble solids, then evaluate the final mixture
 *
 * Every number comes from `runSimulation`; this module only does the
 * bookkeeping. It is pure and deterministic: the bench state calls it and
 * stores what it returns.
 */
import type {
  ExperimentInput,
  LabContent,
  SimulationResult,
  SubstancePhase,
  Warning,
} from "@/domain/types";
import { tidy } from "@/domain/chemical-management";
import {
  WATER_ID,
  WATER_MOLAR_MASS,
  contentMoles,
  dissolveSolids,
  isAqueousLiquid,
  liquidMl,
  type DissolvedAmount,
} from "./container";
import { runSimulationCached } from "./memo";
import { MODEL_VERSION, MOLE_EPS, isGasProduct, substanceMoles } from "./simulate";
import { resolveSpecies, speciesByFormula } from "./species";

/** More steps than any mixture of this inventory needs; a guard, not a limit. */
const MAX_STEPS = 12;
/** Water-based mixtures are held at the boiling point (boiling is not modeled). */
const BOILING_C = 100;

export interface ExperimentOutcome {
  /**
   * reacted      at least one supported reaction took place
   * no-reaction  the substances mix (or dissolve) without a supported reaction
   * not-modeled  they do react in reality, but this release does not cover it
   * empty        nothing to evaluate
   */
  status: "reacted" | "no-reaction" | "not-modeled" | "empty";
  /** Result to show for this mixture: the leading reaction, or its properties. */
  result: SimulationResult | null;
  /** Every reaction that took place, in order. */
  steps: SimulationResult[];
  /** The engine's evaluation of what is in the vessel afterwards. */
  final: SimulationResult | null;
  /** Contents afterwards; the input array itself when nothing changed. */
  contents: LabContent[];
  /** Temperature afterwards (°C). */
  temperatureC: number;
  /** Gases that left the vessel. */
  gases: Array<{ formula: string; moles: number }>;
  /** Solids that went into solution without reacting. */
  dissolved: DissolvedAmount[];
}

/** Engine input for a container's contents: the bridge between bench and engine. */
export function engineInputFor(contents: LabContent[], temperatureC: number): ExperimentInput {
  return {
    substances: contents
      .filter((c) => contentMoles(c) > MOLE_EPS)
      .map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        concentration: c.concentration,
        phase: c.phase as SubstancePhase,
      })),
    temperatureC,
    totalVolumeMl: liquidMl(contents),
    modelVersion: MODEL_VERSION,
  };
}

/** Carry out every supported reaction between the contents of one container. */
export function executeExperiment(
  contents: LabContent[],
  temperatureC: number,
): ExperimentOutcome {
  const steps: SimulationResult[] = [];
  const gases = new Map<string, number>();
  let current = contents;
  let temperature = temperatureC;
  let boils = false;

  for (let i = 0; i < MAX_STEPS; i++) {
    const input = engineInputFor(current, temperature);
    if (input.substances.length === 0) break;
    const step = runSimulationCached(input);
    if (!step.consumed?.some((c) => c.moles > MOLE_EPS)) break;
    steps.push(step);
    for (const p of step.products) {
      if (isGasProduct(p) && p.moles > MOLE_EPS) {
        gases.set(p.formula, (gases.get(p.formula) ?? 0) + p.moles);
      }
    }
    current = applyReaction(current, step);
    const computed = step.temperatureC?.value ?? temperature;
    boils ||= computed > BOILING_C;
    temperature = Math.min(BOILING_C, computed);
  }

  const { contents: settled, dissolved } = dissolveSolids(current);
  const finalInput = engineInputFor(settled, temperature);
  const final = finalInput.substances.length > 0 ? runSimulationCached(finalInput) : null;

  return {
    status:
      steps.length > 0
        ? "reacted"
        : !final
          ? "empty"
          : final.validationStatus === "not-modeled"
            ? "not-modeled"
            : "no-reaction",
    result: headline(steps, final, boils),
    steps,
    final,
    contents: settled,
    temperatureC: temperature,
    gases: [...gases].map(([formula, moles]) => ({ formula, moles: tidy(moles) })),
    dissolved,
  };
}

const cache = new Map<string, ExperimentOutcome>();

/** Same outcome object for the same contents, so views can recompute freely. */
export function executeExperimentCached(
  contents: LabContent[],
  temperatureC: number,
): ExperimentOutcome {
  const key = `${MODEL_VERSION}|${temperatureC}|${JSON.stringify(contents)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const outcome = executeExperiment(contents, temperatureC);
  if (cache.size >= 256) cache.clear();
  cache.set(key, outcome);
  return outcome;
}

/** Contents after one reaction: reactants out, products in, gas gone. */
function applyReaction(contents: LabContent[], step: SimulationResult): LabContent[] {
  // One stirred solution: a single amount of water, solutes listed by amount.
  let waterMl = 0;
  let waterMol = 0;
  const solutes = new Map<string, number>();
  const solids: LabContent[] = [];
  const otherLiquids: LabContent[] = [];
  for (const c of contents) {
    if (c.phase === "solid") {
      solids.push(c);
    } else if (c.compoundId === WATER_ID) {
      waterMl += c.volumeMl ?? 0;
      waterMol += contentMoles(c);
    } else if (isAqueousLiquid(c)) {
      waterMl += c.volumeMl ?? 0;
      waterMol += (c.volumeMl ?? 0) / WATER_MOLAR_MASS;
      solutes.set(c.compoundId, (solutes.get(c.compoundId) ?? 0) + contentMoles(c));
    } else {
      otherLiquids.push(c);
    }
  }

  const formulaOf = (id: string) => resolveSpecies(id)?.formula;
  for (const used of step.consumed ?? []) {
    let need = used.moles;
    if (used.formula === "H2O") {
      waterMol = Math.max(0, waterMol - need);
      continue;
    }
    // What is dissolved reacts first, then the undissolved solid.
    for (const [id, moles] of solutes) {
      if (formulaOf(id) !== used.formula) continue;
      const take = Math.min(need, moles);
      solutes.set(id, moles - take);
      need -= take;
    }
    for (let i = 0; i < solids.length; i++) {
      if (!(need > 0) || formulaOf(solids[i].compoundId) !== used.formula) continue;
      const moles = contentMoles(solids[i]);
      const take = Math.min(need, moles);
      solids[i] = { ...solids[i], amount: { value: moles - take, unit: "mol" } };
      need -= take;
    }
  }

  const formed: LabContent[] = [];
  for (const p of step.products) {
    if (!(p.moles > MOLE_EPS) || isGasProduct(p)) continue;
    if (p.formula === "H2O") {
      waterMol += p.moles; // counted in moles; its volume (≪ 1 mL) is neglected
      continue;
    }
    const rec = speciesByFormula(p.formula);
    if (!rec) throw new Error(`No species record for product ${p.formula}`);
    if (p.phase === "s") {
      formed.push({
        compoundId: rec.id,
        amount: { value: p.moles, unit: "mol" },
        phase: "solid",
        precipitate: true,
      });
    } else {
      solutes.set(rec.id, (solutes.get(rec.id) ?? 0) + p.moles);
    }
  }

  const out: LabContent[] = [];
  for (const [compoundId, moles] of solutes) {
    if (moles > MOLE_EPS) {
      out.push({
        compoundId,
        amount: { value: tidy(moles), unit: "mol" },
        phase: "aqueous",
        volumeMl: 0,
      });
    }
  }
  for (const s of [...solids, ...formed]) {
    if (!(contentMoles(s) > MOLE_EPS)) continue;
    const same = out.findIndex(
      (x) => x.phase === "solid" && x.compoundId === s.compoundId && !x.precipitate === !s.precipitate,
    );
    const amount = { value: tidy(contentMoles(s)), unit: "mol" as const };
    if (same >= 0) {
      amount.value = tidy(contentMoles(out[same]) + amount.value);
      out[same] = { ...out[same], amount };
    } else {
      out.push({ ...s, amount: s.amount.unit === "mol" ? amount : s.amount });
    }
  }
  out.push(...otherLiquids);
  if (waterMl > 0 || waterMol > MOLE_EPS) {
    out.push({
      compoundId: WATER_ID,
      amount: { value: tidy(waterMol), unit: "mol" },
      phase: "liquid",
      volumeMl: tidy(waterMl),
    });
  }
  return out;
}

/**
 * The result the learner sees. With a reaction it is the engine's report of
 * the leading one, while pH, colour and final temperature describe the whole
 * mixture after all of them. When further reactions follow, so do the lists of
 * products and leftovers.
 */
function headline(
  steps: SimulationResult[],
  final: SimulationResult | null,
  boils: boolean,
): SimulationResult | null {
  if (steps.length === 0) return final;
  const main = steps[0];
  const warnings: Warning[] = [...main.warnings];
  if (final?.validationStatus === "not-modeled") {
    warnings.unshift({
      severity: "caution",
      message: `What is left in the container reacts further in reality, but that is not modeled: ${final.warnings[0]?.message ?? ""}`,
      messageBn: `পাত্রে যা অবশিষ্ট আছে তা বাস্তবে আরও বিক্রিয়া করে, কিন্তু তা মডেল করা হয়নি: ${final.warnings[0]?.messageBn ?? ""}`,
    });
  }
  if (boils) {
    warnings.unshift({
      severity: "caution",
      message:
        "The computed temperature is above 100 °C. The mixture would boil; boiling is not modeled, so the container is held at 100 °C.",
      messageBn:
        "গণনা করা তাপমাত্রা ১০০ °C-এর উপরে। মিশ্রণটি ফুটত; ফুটন মডেল করা হয়নি, তাই পাত্রটি ১০০ °C-তে রাখা হয়েছে।",
    });
  }

  const samePh =
    main.ph && final?.ph ? Math.abs(main.ph.value - final.ph.value) < 0.005 : main.ph === final?.ph;
  const result: SimulationResult = {
    ...main,
    warnings,
    ph: samePh ? main.ph : final?.ph,
    solutionColor: final?.solutionColor,
  };
  if (steps.length === 1) return result;

  const later = steps.slice(1);
  const unique = <T,>(list: T[], key: (x: T) => string) => [
    ...new Map(list.map((x) => [key(x), x])).values(),
  ];
  // Heat of the later steps adds up on top of the first one.
  const heated = steps.filter((s) => s.temperatureC && s.temperatureC.value !== s.input.temperatureC);
  const lastHeated = heated[heated.length - 1]?.temperatureC;
  return {
    ...result,
    ...endState(steps),
    followedBy: later,
    temperatureC: lastHeated ?? main.temperatureC,
    warnings: unique([...warnings, ...later.flatMap((s) => s.warnings)], (w) => w.message),
    limitations: unique([...main.limitations, ...later.flatMap((s) => s.limitations)], (l) => l),
  };
}

/** What a series of reactions has formed and left over, taken together. */
function endState(
  steps: SimulationResult[],
): Pick<SimulationResult, "products" | "unreacted" | "graphSeries"> {
  const net = new Map<string, number>();
  const formed = new Map<string, SimulationResult["products"][number]>();
  const used = new Set<string>();
  const add = (formula: string, moles: number) =>
    net.set(formula, (net.get(formula) ?? 0) + moles);
  for (const step of steps) {
    for (const c of step.consumed ?? []) {
      add(c.formula, -c.moles);
      used.add(c.formula);
    }
    for (const p of step.products) {
      add(p.formula, p.moles);
      formed.set(p.formula, p);
    }
  }
  const start = new Map<string, number>();
  const phaseOf = new Map<string, "s" | "aq">();
  for (const sub of steps[0].input.substances) {
    const formula = resolveSpecies(sub.compoundId)?.formula ?? sub.compoundId;
    start.set(formula, (start.get(formula) ?? 0) + substanceMoles(sub));
    phaseOf.set(formula, sub.phase === "solid" ? "s" : "aq");
  }

  const products = [...formed.values()]
    .map((p) => ({ ...p, moles: tidy(net.get(p.formula) ?? 0) }))
    .filter((p) => p.moles > MOLE_EPS);
  const leftovers = [...used]
    .filter((f) => f !== "H2O" && start.has(f))
    .map((formula) => ({
      formula,
      // Of a substance that is formed as well, only the original part counts.
      moles: tidy(Math.max(0, (start.get(formula) ?? 0) + Math.min(0, net.get(formula) ?? 0))),
      phase: phaseOf.get(formula) ?? ("aq" as const),
    }));
  const bars = [...leftovers, ...products].map(({ formula, moles }) => ({ formula, moles }));
  return {
    products,
    unreacted: leftovers.filter((u) => u.moles > MOLE_EPS),
    graphSeries: steps[0].graphSeries.map((g) => ({
      ...g,
      points: bars.map((b, i) => ({ x: i + 1, y: b.moles, label: b.formula })),
    })),
  };
}
