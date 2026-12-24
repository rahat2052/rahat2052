/**
 * Invariants of the execution function over the whole inventory: every pair of
 * chemicals, and a few thousand random mixtures of three and four. Whatever is
 * combined, matter is conserved, the outcome is final and chemically possible,
 * and it does not depend on the order in which the substances were added.
 */
import { describe, expect, it } from "vitest";
import { COMPOUNDS } from "@/data/compounds";
import type { LabContent } from "@/domain/types";
import { executeExperiment, type ExperimentOutcome } from "@/engines/chemistry/execute";
import { resolveSpecies } from "@/engines/chemistry/species";
import {
  differences,
  elementTotals,
  ionTotals,
  reagent,
  seededRandom,
} from "../helpers/mixtures";

const ids = COMPOUNDS.map((c) => c.id);
const equations = (o: ExperimentOutcome) => o.steps.map((s) => s.balancedEquation).join("; ");

/** Everything that is wrong with one execution (empty = all fine). */
function faults(contents: LabContent[], label: string): { found: string[]; outcome: ExperimentOutcome } {
  const outcome = executeExperiment(contents, 25);
  const found: string[] = [];
  const lost = differences(elementTotals(contents), elementTotals(outcome.contents, outcome.gases));
  if (lost.length > 0) found.push(`${label}: elements not conserved (${lost}) [${equations(outcome)}]`);
  if (outcome.contents.some((c) => !(c.amount.value > 0) || (c.volumeMl ?? 0) < 0)) {
    found.push(`${label}: empty or negative content`);
  }
  const again = executeExperiment(outcome.contents, outcome.temperatureC);
  if (again.steps.length > 0 || again.contents !== outcome.contents) {
    found.push(`${label}: still changes when stirred again [${equations(again)}]`);
  }
  return { found, outcome };
}

/** Partners that cannot be left side by side, and a pH on the wrong side of 7. */
function impossible(outcome: ExperimentOutcome, label: string): string[] {
  if (outcome.final?.validationStatus === "not-modeled") return []; // stopped, and says so
  const has = (kind: string) =>
    outcome.contents.some((c) => resolveSpecies(c.compoundId)?.acidBase === kind);
  const carbonate = outcome.contents.some((c) =>
    resolveSpecies(c.compoundId)?.ions?.anions?.some((a) => a.sym === "CO3" || a.sym === "HCO3"),
  );
  const ph = outcome.final?.ph?.value;
  const left = `[${equations(outcome)}]`;
  return [
    ...(has("strong-acid") && has("strong-base") ? [`${label}: acid and base left ${left}`] : []),
    ...(has("strong-acid") && carbonate ? [`${label}: acid and carbonate left ${left}`] : []),
    ...(has("strong-acid") && ph !== undefined && ph >= 7 ? [`${label}: acid, but pH ${ph}`] : []),
    ...(has("strong-base") && ph !== undefined && ph <= 7 ? [`${label}: base, but pH ${ph}`] : []),
  ];
}

function compareOrders(contents: LabContent[], label: string): string[] {
  const forward = faults(contents, label);
  const backward = faults([...contents].reverse(), `${label} (reversed)`);
  const d = differences(ionTotals(forward.outcome.contents), ionTotals(backward.outcome.contents));
  return [
    ...forward.found,
    ...backward.found,
    ...impossible(forward.outcome, label),
    ...(d.length > 0
      ? [
          `${label}: depends on the order (${d}) [${equations(forward.outcome)}] vs [${equations(backward.outcome)}]`,
        ]
      : []),
  ];
}

describe("execution invariants", () => {
  it("hold for every pair of inventory chemicals", () => {
    const problems: string[] = [];
    let reacting = 0;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const pair = [reagent(ids[i], 0.01), reagent(ids[j], 0.004)];
        problems.push(...compareOrders(pair, `${ids[i]} + ${ids[j]}`));
        if (executeExperiment(pair, 25).status === "reacted") reacting += 1;
      }
    }
    expect(problems).toEqual([]);
    expect(reacting).toBeGreaterThan(250); // the sweep really exercises reactions
  }, 60000);

  it("hold for random mixtures of three and four chemicals", () => {
    const random = seededRandom(20520);
    const problems: string[] = [];
    let multiStep = 0;
    for (let k = 0; k < 3000; k++) {
      const chosen = new Set<string>();
      while (chosen.size < 3 + (k % 2)) chosen.add(ids[Math.floor(random() * ids.length)]);
      const mixture = [...chosen].map((id) => reagent(id, Math.round(1 + random() * 20) / 1000));
      const label = mixture.map((c) => `${c.compoundId} ${c.amount.value}`).join(" + ");
      problems.push(...compareOrders(mixture, label));
      if (executeExperiment(mixture, 25).steps.length > 1) multiStep += 1;
    }
    expect(problems.slice(0, 5)).toEqual([]);
    expect(problems).toHaveLength(0);
    expect(multiStep).toBeGreaterThan(100);
  }, 60000);
});
