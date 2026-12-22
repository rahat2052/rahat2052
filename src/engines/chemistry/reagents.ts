/**
 * How a reagent from the shelf can be measured out, and which amounts make
 * sense. Used by the "Add substance" form to offer only valid choices and to
 * explain why an entry is refused.
 */
import type { CompoundRecord } from "@/domain/types";
import { isInsoluble, solubilityLimit } from "./species";

/** solid = weighed; solution = molarity × volume; liquid = plain volume. */
export type AddMode = "solid" | "solution" | "liquid";

export interface AddRequest {
  mode: AddMode;
  solidValue?: number;
  concentrationM?: number;
  volumeMl?: number;
}

/** Commercial concentrated reagents (mol/L); nothing stronger is on the shelf. */
const CONCENTRATED_M: Record<string, number> = {
  HCl: 12.1,
  HBr: 8.9,
  HNO3: 15.8,
  H2SO4: 18,
  H3PO4: 14.8,
  CH3COOH: 17.4,
  HF: 28.9,
  NH3: 14.8,
};

/**
 * Forms a reagent is available in, the usual one first. Metals and insoluble
 * solids can only be weighed; acids, ammonia and gases come as solutions
 * (their density is not that of the pure substance, so a plain volume would
 * give a wrong amount); water, ethanol and indicators are measured by volume.
 */
export function addModes(rec: CompoundRecord): AddMode[] {
  if (rec.metal) return ["solid"];
  if (rec.indicator || rec.formula === "H2O" || rec.inventoryCategory === "solvent") {
    return ["liquid"];
  }
  if (rec.phase !== "solid") return ["solution"];
  if (isInsoluble(rec)) return ["solid"];
  const limit = solubilityLimit(rec);
  return limit !== null && limit < 1 ? ["solid", "solution"] : ["solution", "solid"];
}

/** Highest concentration this reagent can have in water at 25 °C, if known. */
export function maxConcentrationM(rec: CompoundRecord): number | null {
  if (CONCENTRATED_M[rec.formula]) return CONCENTRATED_M[rec.formula];
  const limit = solubilityLimit(rec); // g per 100 g of water ≈ g per 100 mL
  if (limit === null || !rec.molarMassGmol) return null;
  return (limit * 10) / rec.molarMassGmol;
}

/** Why this amount cannot be added, or null when it is fine. */
export function checkAddRequest(
  rec: CompoundRecord,
  request: AddRequest,
): { en: string; bn: string } | null {
  const positive = (x: number | undefined) => x !== undefined && Number.isFinite(x) && x > 0;
  const bnName = rec.nameBn ?? rec.name;

  if (!addModes(rec).includes(request.mode)) {
    const forms = addModes(rec)
      .map((m) => (m === "solid" ? "a solid" : m === "solution" ? "a solution" : "a liquid"))
      .join(" or ");
    return {
      en: `${rec.name} can only be added as ${forms}.`,
      bn: `${bnName} এভাবে যোগ করা যায় না — অন্য ধরন বেছে নিন।`,
    };
  }
  if (request.mode === "solid") {
    return positive(request.solidValue)
      ? null
      : { en: "Enter an amount greater than zero.", bn: "শূন্যের বেশি একটি পরিমাণ লিখুন।" };
  }
  if (!positive(request.volumeMl)) {
    return { en: "Enter a volume greater than zero.", bn: "শূন্যের বেশি একটি আয়তন লিখুন।" };
  }
  if (request.mode === "solution") {
    if (!positive(request.concentrationM)) {
      return {
        en: "Enter a concentration greater than zero.",
        bn: "শূন্যের বেশি একটি ঘনমাত্রা লিখুন।",
      };
    }
    const max = maxConcentrationM(rec);
    if (max !== null && request.concentrationM! > max * 1.005) {
      const shown = Number(max.toPrecision(2));
      return CONCENTRATED_M[rec.formula]
        ? {
            en: `Concentrated ${rec.name.toLowerCase()} is about ${shown} M. Enter a lower concentration.`,
            bn: `গাঢ় ${bnName}-এর ঘনমাত্রা প্রায় ${shown} M। আরও কম ঘনমাত্রা লিখুন।`,
          }
        : {
            en: `${rec.name} dissolves only up to about ${shown} M at 25 °C. Enter a lower concentration, or add it as a solid.`,
            bn: `২৫ °C-তে ${bnName} সর্বোচ্চ প্রায় ${shown} M পর্যন্ত দ্রবীভূত হয়। কম ঘনমাত্রা লিখুন, অথবা কঠিন হিসেবে যোগ করুন।`,
          };
    }
  }
  return null;
}
