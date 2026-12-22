/** Helpers for tests that check the chemistry bookkeeping of whole mixtures. */
import type { LabContent } from "@/domain/types";
import { WATER_ID, WATER_MOLAR_MASS, contentMoles } from "@/engines/chemistry/container";
import { parseFormula } from "@/engines/chemistry/formula";
import { isInsoluble, resolveSpecies } from "@/engines/chemistry/species";

type Amounts = Record<string, number>;

/** A reagent as it stands in a beaker: insoluble ones and metals as solids. */
export function reagent(id: string, moles: number, volumeMl = 50): LabContent {
  if (id === WATER_ID) {
    return {
      compoundId: id,
      amount: { value: volumeMl / WATER_MOLAR_MASS, unit: "mol" },
      phase: "liquid",
      volumeMl,
    };
  }
  return isInsoluble(resolveSpecies(id)!)
    ? { compoundId: id, amount: { value: moles, unit: "mol" }, phase: "solid" }
    : { compoundId: id, amount: { value: moles, unit: "mol" }, phase: "aqueous", volumeMl };
}

/** A solid weighed in grams. */
export const solid = (id: string, grams: number): LabContent => ({
  compoundId: id,
  amount: { value: grams, unit: "g" },
  phase: "solid",
});

/** Moles of every element in the contents (solvent included) and in escaped gas. */
export function elementTotals(
  contents: LabContent[],
  gases: Array<{ formula: string; moles: number }> = [],
): Amounts {
  const total: Amounts = {};
  const add = (formula: string, moles: number) => {
    for (const [el, n] of Object.entries(parseFormula(formula).composition)) {
      total[el] = (total[el] ?? 0) + n * moles;
    }
  };
  for (const c of contents) {
    add(resolveSpecies(c.compoundId)!.formula, contentMoles(c));
    if (c.phase === "aqueous") add("H2O", (c.volumeMl ?? 0) / WATER_MOLAR_MASS);
  }
  for (const g of gases) add(g.formula, g.moles);
  return total;
}

/**
 * Composition down to dissolved ions, undissolved solids and molecules. Two
 * descriptions of one solution (NaNO3 + KCl, KNO3 + NaCl) come out equal.
 */
export function ionTotals(contents: LabContent[]): Amounts {
  const total: Amounts = {};
  const add = (key: string, moles: number) => {
    total[key] = (total[key] ?? 0) + moles;
  };
  for (const c of contents) {
    const rec = resolveSpecies(c.compoundId)!;
    const ions = [...(rec.ions?.cations ?? []), ...(rec.ions?.anions ?? [])];
    if (c.phase === "solid" || ions.length === 0) add(`${rec.formula}(${c.phase})`, contentMoles(c));
    else for (const i of ions) add(`${i.sym}${i.charge}`, contentMoles(c) * (i.count ?? 1));
  }
  return total;
}

/** Keys whose amounts differ by more than `tolerance` mol. */
export function differences(a: Amounts, b: Amounts, tolerance = 1e-8): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > tolerance)
    .map((k) => `${k}: ${a[k] ?? 0} vs ${b[k] ?? 0}`);
}

/** Small seeded random generator (mulberry32): same mixtures on every run. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
