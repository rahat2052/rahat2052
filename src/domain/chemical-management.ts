/**
 * Quantities as they are entered on the bench: unit choices, conversion to
 * moles and grams, and the recorded solubility limit of a solution.
 *
 * Shared by the add form and the bench engine. Which forms a chemical comes
 * in (`dispenseModes`) and what happens to it in a container (merging,
 * pouring, dissolving, mass) is decided in `src/engines/bench`.
 */
import type { CompoundRecord, LabContent, Quantity } from "./types";

export type VolumeUnitChoice = "mL" | "L";
export type ConcentrationUnitChoice = "M" | "mM";

/**
 * No solution is accepted above this, mol/L: the strongest common reagent is
 * hydrofluoric acid at about 28.9 M.
 */
export const MAX_CONCENTRATION_M = 30;

/* ------------------------------------------------------------------ */
/* Quantity conversions (amount → moles / grams)                       */
/* ------------------------------------------------------------------ */

type MolarMassRef = Pick<CompoundRecord, "molarMassGmol"> | null | undefined;

/**
 * Moles represented by a quantity of a compound, or null when the unit
 * cannot be resolved (unknown molar mass, unsupported unit, "M" without
 * a solution volume). Never returns NaN/Infinity.
 */
export function quantityToMoles(
  q: Quantity,
  rec: MolarMassRef,
  concentration?: Quantity,
): number | null {
  if (!Number.isFinite(q.value)) return null;
  const mm = rec?.molarMassGmol ?? null;
  switch (q.unit) {
    case "mol":
      return q.value;
    case "mmol":
      return q.value / 1000;
    case "g":
      return mm ? q.value / mm : null;
    case "mg":
      return mm ? q.value / 1000 / mm : null;
    case "kg":
      return mm ? (q.value * 1000) / mm : null;
    case "M": {
      if (!concentration || (concentration.unit !== "mL" && concentration.unit !== "L")) {
        return null;
      }
      const volL = concentration.unit === "mL" ? concentration.value / 1000 : concentration.value;
      return Number.isFinite(volL) ? q.value * volL : null;
    }
    default:
      return null;
  }
}

/** Grams represented by a quantity (mass units direct; amount units via molar mass). */
export function quantityToGrams(q: Quantity, rec: MolarMassRef): number | null {
  if (!Number.isFinite(q.value)) return null;
  switch (q.unit) {
    case "g":
      return q.value;
    case "mg":
      return q.value / 1000;
    case "kg":
      return q.value * 1000;
    default: {
      const moles = quantityToMoles(q, rec);
      const mm = rec?.molarMassGmol ?? null;
      return moles !== null && mm ? moles * mm : null;
    }
  }
}

/** Moles of one stored container content (null when unresolvable). */
export function contentMoles(c: LabContent, rec: MolarMassRef): number | null {
  return quantityToMoles(c.amount, rec, c.concentration);
}

/* ------------------------------------------------------------------ */
/* Solubility                                                          */
/* ------------------------------------------------------------------ */

/**
 * Molarity of a saturated solution from the recorded solubility
 * (g per 100 g water ≈ g per 100 mL of solution), or null when
 * solubility/molar mass is not recorded.
 */
export function solubilityMaxMolarity(rec: CompoundRecord): number | null {
  const sol = rec.solubilityG100g ?? null;
  const mm = rec.molarMassGmol ?? null;
  if (sol === null || !mm) return null;
  return (sol * 10) / mm;
}

/**
 * Caution for a solution stronger than the recorded solubility, or null. Such
 * a stock is still accepted: warm and supersaturated solutions exist.
 */
export function concentrationWarning(
  rec: CompoundRecord,
  concentrationM: number,
): { en: string; bn: string } | null {
  const maxM = solubilityMaxMolarity(rec);
  if (maxM === null || !(maxM > 0) || concentrationM <= maxM * (1 + 1e-9)) return null;
  const max = Number(maxM.toPrecision(3));
  return {
    en:
      `${concentrationM} M is above the recorded solubility of ${rec.name} ` +
      `(about ${max} M at room temperature). In a real lab the excess would stay undissolved or crystallise.`,
    bn:
      `${concentrationM} M ${rec.nameBn ?? rec.name}-এর নথিভুক্ত দ্রাব্যতার চেয়ে বেশি ` +
      `(ঘরের তাপমাত্রায় প্রায় ${max} M)। বাস্তবে বাড়তি অংশ অদ্রবীভূত থাকত বা স্ফটিক হয়ে যেত।`,
  };
}

/* ------------------------------------------------------------------ */
/* Reading the form                                                    */
/* ------------------------------------------------------------------ */

/** Convert a UI volume entry (mL/L) to mL. */
export function toMl(value: number, unit: VolumeUnitChoice): number {
  return unit === "L" ? value * 1000 : value;
}

/** Convert a UI concentration entry (M/mM) to mol/L. */
export function toMolarity(value: number, unit: ConcentrationUnitChoice): number {
  return unit === "mM" ? value / 1000 : value;
}
