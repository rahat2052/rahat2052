/**
 * Pure chemical selection & quantity logic (Phase 3: chemical selection
 * and management).
 *
 * Single source of truth shared by the workspace store (which enforces it
 * when a substance is added, poured, filtered or restored), the engine's
 * container arithmetic and the properties form (which uses the same rules
 * to offer only sensible modes and to preview warnings). Nothing here
 * imports React or zustand, so every rule is unit-testable in isolation.
 *
 * Quantity rules:
 *  - amounts must be finite and > 0;
 *  - concentrations are capped at the strength of the concentrated reagent
 *    (HCl 12.1 M …), and at 30 mol/L where none is recorded — absurd
 *    entries such as 1000 M are rejected;
 *  - concentrations above the sourced aqueous solubility are accepted
 *    with a warning, never silently blocked (classroom stocks are often
 *    prepared warm / supersaturated);
 *  - liquid-mode ("neat liquid") needs the density of the pure substance,
 *    except for indicators, which are used as trace solutions (their mole
 *    count is presentational; the engine only needs the species present).
 */
import { isInsoluble } from "@/engines/chemistry/species";
import type { CompoundRecord, LabContent, Quantity } from "./types";

export type AddMode = "solid" | "solution" | "liquid";
export type SolidUnit = "g" | "mg" | "kg" | "mol" | "mmol";
export type VolumeUnitChoice = "mL" | "L";
export type ConcentrationUnitChoice = "M" | "mM";

/** Concentrated reagents (mol/L, docs/DATA_SOURCES.md): nothing stronger exists. */
const CONCENTRATED_M: Record<string, number> = {
  HCl: 12.1,
  HNO3: 15.9,
  H2SO4: 18,
  HF: 28.9,
  H3PO4: 14.8,
  HBr: 8.9,
  NH3: 14.5,
  CH3COOH: 17.4,
};
/** Above the molarity of the strongest common reagent (HF ≈ 28.9 M). */
export const MAX_CONCENTRATION_M = 30;
/** Sanity ceilings — far above any bench-scale entry, far below nonsense. */
export const MAX_SOLID_GRAMS = 100_000;
export const MAX_MOLES = 10_000;
export const MAX_VOLUME_ML = 100_000;

/** Strip binary rounding noise without losing real precision. */
export const tidy = (x: number): number => (x === 0 ? 0 : Number(x.toPrecision(12)));

/* ------------------------------------------------------------------ */
/* Modes and defaults                                                  */
/* ------------------------------------------------------------------ */

/**
 * Which addition modes make physical sense for a chemical:
 *  - elemental metals: weighable solid only (never a "solution");
 *  - water: neat liquid only;
 *  - indicators: trace liquid only;
 *  - other solids: weigh it, or dissolve it (aqueous stock) if it dissolves;
 *  - gases (stored phase "gas", e.g. HCl): aqueous stock only;
 *  - acids and ammonia: aqueous stock only, up to the concentrated reagent.
 *    Their recorded density is that of the concentrated solution, so a plain
 *    volume would give a wrong amount (10 mL of ammonia: 0.53 mol, not 0.145);
 *  - other liquids: neat liquid (needs density) and/or aqueous stock.
 */
export function allowedModes(rec: CompoundRecord): AddMode[] {
  if (rec.metal) return ["solid"];
  if (rec.id === "h2o") return ["liquid"];
  if (rec.indicator) return ["liquid"];
  if (rec.phase === "solid") return isInsoluble(rec) ? ["solid"] : ["solid", "solution"];
  if (rec.phase === "gas") return ["solution"];
  if (rec.phase === "liquid") {
    if (rec.acidBase && rec.acidBase !== "neutral") return ["solution"];
    // A liquid with no recorded density (e.g. dilute brine, nitrous acid)
    // exists only as a solution of unstated strength — neat-liquid moles
    // cannot be derived honestly.
    return rec.densityGcm3 != null ? ["liquid", "solution"] : ["solution"];
  }
  return ["solid", "solution", "liquid"];
}

/** The mode the UI should preselect (mirrors the long-standing behaviour). */
export function defaultMode(rec: CompoundRecord): AddMode {
  const allowed = allowedModes(rec);
  const preferred: AddMode =
    rec.indicator || rec.id === "h2o" || rec.phase === "liquid"
      ? "liquid"
      : rec.phase === "solid"
        ? "solid"
        : "solution";
  return allowed.includes(preferred) ? preferred : allowed[0];
}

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

/** Grams contributed by one content row. */
export function contentMassG(c: LabContent, rec: CompoundRecord): number {
  if (c.phase === "solid") return quantityToGrams(c.amount, rec) ?? 0;
  // Neat liquids weigh by their recorded density; aqueous solutions are
  // dilute and counted at ≈1 g/mL (the documented bench model). What a
  // reaction left dissolved has no volume of its own: the water carries it.
  const density = c.phase === "liquid" ? (rec.densityGcm3 ?? 1) : 1;
  return (c.volumeMl ?? 0) * density;
}

/* ------------------------------------------------------------------ */
/* Content identity, merging and scaling                               */
/* ------------------------------------------------------------------ */

/** Two contents are the same "slot" iff compound, form and stock concentration match. */
function sameContentSlot(a: LabContent, b: LabContent): boolean {
  return (
    a.compoundId === b.compoundId &&
    a.phase === b.phase &&
    !a.precipitate === !b.precipitate &&
    (a.concentration?.value ?? null) === (b.concentration?.value ?? null) &&
    (a.concentration?.unit ?? null) === (b.concentration?.unit ?? null)
  );
}

type RecLookup = (compoundId: string) => CompoundRecord | null | undefined;

/**
 * Add `incoming` to a contents list, merging into the matching slot when
 * one exists. Merging always converts through moles, so g + g, g + mol
 * and mmol + mol all conserve the exact total (the pre-Phase-3 merge
 * counted only "mol" rows and silently dropped gram additions).
 */
export function mergeContent(
  contents: LabContent[],
  incoming: LabContent,
  recOf: RecLookup,
): LabContent[] {
  const idx = contents.findIndex((c) => sameContentSlot(c, incoming));
  if (idx < 0) return [...contents, incoming];
  const prev = contents[idx];
  const rec = recOf(prev.compoundId);
  const prevMol = contentMoles(prev, rec);
  const incMol = contentMoles(incoming, rec);
  const volumeMl =
    prev.volumeMl === undefined && incoming.volumeMl === undefined
      ? undefined
      : tidy((prev.volumeMl ?? 0) + (incoming.volumeMl ?? 0));
  let amount: Quantity;
  if (prevMol !== null && incMol !== null) {
    amount = { value: tidy(prevMol + incMol), unit: "mol" };
  } else if (prev.amount.unit === incoming.amount.unit) {
    amount = { value: tidy(prev.amount.value + incoming.amount.value), unit: prev.amount.unit };
  } else {
    // Cannot be combined honestly — keep both rows exactly as they are.
    return [...contents, incoming];
  }
  const out = [...contents];
  out[idx] = { ...prev, amount, volumeMl };
  return out;
}

/** The `fraction` slice of a content (for pours): amount and volume scale together. */
export function scaledContent(
  c: LabContent,
  rec: MolarMassRef,
  fraction: number,
): LabContent {
  const moles = contentMoles(c, rec);
  const amount: Quantity =
    moles !== null
      ? { value: tidy(moles * fraction), unit: "mol" }
      : { value: tidy(c.amount.value * fraction), unit: c.amount.unit };
  return {
    ...c,
    amount,
    ...(c.volumeMl === undefined ? {} : { volumeMl: tidy(c.volumeMl * fraction) }),
  };
}

/** Total moles of one compound across a container's rows (all phases/stocks). */
export function totalMolesFor(
  contents: LabContent[],
  compoundId: string,
  recOf: RecLookup,
): number {
  const rec = recOf(compoundId);
  return contents
    .filter((c) => c.compoundId === compoundId)
    .reduce((acc, c) => acc + (contentMoles(c, rec) ?? 0), 0);
}

/* ------------------------------------------------------------------ */
/* Solubility                                                          */
/* ------------------------------------------------------------------ */

/**
 * Approximate ceiling molarity from the recorded solubility
 * (g per 100 g water ≈ g per 100 mL for dilute stocks), or null when
 * solubility/molar mass is not recorded.
 */
export function solubilityMaxMolarity(rec: CompoundRecord): number | null {
  const sol = rec.solubilityG100g ?? null;
  const mm = rec.molarMassGmol ?? null;
  if (sol === null || !mm) return null;
  return (sol * 10) / mm;
}

/** A message in both interface languages. */
export interface Bilingual {
  en: string;
  bn: string;
}

/**
 * Warning when a requested stock concentration exceeds the recorded
 * solubility. The addition is still allowed (warm or supersaturated
 * stocks exist); the caller surfaces the warning.
 */
export function concentrationWarning(
  rec: CompoundRecord,
  concentrationM: number,
): Bilingual | null {
  const maxM = solubilityMaxMolarity(rec);
  if (maxM === null || !(maxM > 0) || concentrationM <= maxM) return null;
  const max = Number(maxM.toPrecision(3));
  return {
    en: `Above the recorded solubility (≈${max} M at 20–25 °C): in a real lab the excess would stay undissolved.`,
    bn: `রেকর্ডকৃত দ্রাব্যতার (≈${max} M, ২০–২৫ °C) উপরে: বাস্তবে অতিরিক্ত অংশ দ্রবীভূত হবে না।`,
  };
}

/* ------------------------------------------------------------------ */
/* Validation helpers                                                  */
/* ------------------------------------------------------------------ */

export function isPositiveFinite(v: number | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/** Convert a UI volume entry (mL/L) to mL, or null when not finite/positive. */
export function toMl(value: number, unit: VolumeUnitChoice): number | null {
  if (!isPositiveFinite(value)) return null;
  return unit === "L" ? value * 1000 : value;
}

/** Convert a UI concentration entry (M/mM) to mol/L, or null when not finite/positive. */
export function toMolarity(value: number, unit: ConcentrationUnitChoice): number | null {
  if (!isPositiveFinite(value)) return null;
  return unit === "mM" ? value / 1000 : value;
}

/** What is asked for when a chemical is added. */
export interface AddRequest {
  /** solid = weighable; solution = molar stock; liquid = neat liquid (water etc.). */
  mode: AddMode;
  /** For solids. */
  solidValue?: number;
  solidUnit?: SolidUnit;
  /** For solutions. */
  concentrationM?: number;
  volumeMl?: number;
}

const MODE_NAME: Record<AddMode, Bilingual> = {
  solid: { en: "a solid", bn: "কঠিন" },
  solution: { en: "a solution", bn: "দ্রবণ" },
  liquid: { en: "a liquid", bn: "তরল" },
};

/** Why this amount cannot be added, or null when it is fine. */
export function checkAddRequest(rec: CompoundRecord, request: AddRequest): Bilingual | null {
  const { mode, solidValue, solidUnit = "g", concentrationM, volumeMl } = request;
  const nameBn = rec.nameBn ?? rec.name;
  const tooMuch = {
    en: "That is far more than fits on a lab bench.",
    bn: "এত বেশি পরিমাণ ল্যাবের বেঞ্চে রাখা সম্ভব নয়।",
  };

  const modes = allowedModes(rec);
  if (!modes.includes(mode)) {
    const list = (lang: keyof Bilingual, or: string) =>
      modes.map((m) => MODE_NAME[m][lang]).join(or);
    return {
      en: `${rec.name} can only be added as ${list("en", " or ")}.`,
      bn: `${nameBn} শুধু ${list("bn", " বা ")} হিসেবে যোগ করা যায়।`,
    };
  }

  if (mode === "solid") {
    if (!isPositiveFinite(solidValue)) {
      return { en: "Enter an amount greater than zero.", bn: "শূন্যের বেশি একটি পরিমাণ লিখুন।" };
    }
    const amount = { value: solidValue, unit: solidUnit };
    const grams = quantityToGrams(amount, rec) ?? 0;
    const moles = quantityToMoles(amount, rec) ?? 0;
    return grams > MAX_SOLID_GRAMS || moles > MAX_MOLES ? tooMuch : null;
  }

  if (!isPositiveFinite(volumeMl)) {
    return { en: "Enter a volume greater than zero.", bn: "শূন্যের বেশি একটি আয়তন লিখুন।" };
  }
  if (volumeMl > MAX_VOLUME_ML) return tooMuch;
  if (mode === "liquid") return null;

  if (!isPositiveFinite(concentrationM)) {
    return {
      en: "Enter a concentration greater than zero.",
      bn: "শূন্যের বেশি একটি ঘনমাত্রা লিখুন।",
    };
  }
  const strongest = CONCENTRATED_M[rec.formula];
  if (concentrationM > (strongest ?? MAX_CONCENTRATION_M)) {
    return strongest
      ? {
          en: `Concentrated ${rec.name.toLowerCase()} is about ${strongest} M. Enter a lower concentration.`,
          bn: `গাঢ় ${nameBn}-এর ঘনমাত্রা প্রায় ${strongest} M। আরও কম ঘনমাত্রা লিখুন।`,
        }
      : {
          en: `No solution is that strong. Enter at most ${MAX_CONCENTRATION_M} M.`,
          bn: `কোনো দ্রবণ এত গাঢ় হয় না। সর্বোচ্চ ${MAX_CONCENTRATION_M} M লিখুন।`,
        };
  }
  return null;
}
