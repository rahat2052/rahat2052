/**
 * What is physically possible on the bench: which forms a chemical comes in,
 * how strong a solution can be, how hot a vessel may get, and what a scale can
 * be read to. Every refusal says what the limit is and what to do instead.
 */
import type {
  AddSubstancePayload,
  CompoundRecord,
  ContainerAction,
  DispenseMode,
  LabContent,
  LabItem,
  VolumeReading,
} from "@/domain/types";
import {
  MAX_CONCENTRATION_M,
  concentrationWarning,
  solubilityMaxMolarity,
} from "@/domain/chemical-management";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { EQUIPMENT_BY_ID } from "@/data/equipment";
import { formatNumber } from "./format";
import {
  TRACE_ML,
  capacityOf,
  liquidMl,
  liquidVolumeMl,
  solidFormOf,
  solubilityOf,
  tidy,
  waterEntry,
} from "./contents";

export interface Refusal {
  ok: false;
  error: string;
  errorBn: string;
}

export function refuse(error: string, errorBn: string): Refusal {
  return { ok: false, error, errorBn };
}

/** Smallest volume that can be handled: about a fifth of a drop. */
const MIN_VOLUME_ML = 0.01;
/** Indicators come as a 1% (w/v) solution. */
const INDICATOR_G_PER_ML = 0.01;
/** Used when no limit is on record. A ceiling for the lab, not a measured value. */
export const UNRECORDED_MAX_MOLARITY = 10;

/* ------------------------------------------------------------------ */
/* Chemicals                                                           */
/* ------------------------------------------------------------------ */

export type SolutionLimit =
  | { possible: false; reason: "metal" | "insoluble" | "reacts" | "pure-only" }
  | { possible: true; molarity: number; basis: "reagent" | "solubility" | "pure-liquid" | "unrecorded" };

/**
 * Strongest aqueous solution on record, mol/L. On the basis of solubility this
 * is not a ceiling: warm and supersaturated solutions are stronger, so up to
 * MAX_CONCENTRATION_M they are accepted with a warning.
 */
export function solutionLimit(rec: CompoundRecord): SolutionLimit {
  if (rec.metal) return { possible: false, reason: "metal" };
  if (rec.id === "h2o" || rec.indicator) return { possible: false, reason: "pure-only" };
  if (rec.maxMolarity) return { possible: true, molarity: rec.maxMolarity, basis: "reagent" };
  if (rec.reactsWithWater) return { possible: false, reason: "reacts" };
  if (solubilityOf(rec) === 0) return { possible: false, reason: "insoluble" };
  const saturated = solubilityMaxMolarity(rec);
  if (saturated !== null) {
    return { possible: true, molarity: Math.min(saturated, MAX_CONCENTRATION_M), basis: "solubility" };
  }
  if (rec.liquidRangeC && rec.densityGcm3 && rec.molarMassGmol) {
    return { possible: true, molarity: (rec.densityGcm3 * 1000) / rec.molarMassGmol, basis: "pure-liquid" };
  }
  return { possible: true, molarity: UNRECORDED_MAX_MOLARITY, basis: "unrecorded" };
}

/** Forms this chemical can be taken in, most natural first. */
export function dispenseModes(rec: CompoundRecord): DispenseMode[] {
  if (rec.indicator) return ["liquid"];
  const modes: DispenseMode[] = [];
  if (rec.phase === "solid") modes.push("solid");
  if (rec.liquidRangeC) modes.push("liquid");
  if (solutionLimit(rec).possible) modes.push("solution");
  return modes;
}

/** Round a limit down so that typing the number shown is always accepted. */
export function shownLimit(x: number): string {
  if (x >= 100) return String(Math.floor(x));
  const digits = 2 - Math.floor(Math.log10(x));
  const factor = 10 ** digits;
  return formatNumber(Math.floor(x * factor + 1e-9) / factor, 9);
}

function refuseMode(rec: CompoundRecord, mode: DispenseMode): Refusal {
  const name = rec.name;
  const nameBn = rec.nameBn ?? rec.name;
  if (mode === "solution") {
    const limit = solutionLimit(rec);
    if (!limit.possible && limit.reason === "metal") {
      return refuse(
        `${name} is a metal and does not dissolve in water. Add it as a solid.`,
        `${nameBn} একটি ধাতু, পানিতে দ্রবীভূত হয় না। কঠিন হিসেবে যোগ করুন।`,
      );
    }
    if (!limit.possible && limit.reason === "insoluble") {
      return refuse(
        `${name} is practically insoluble in water, so there is no solution of it. Add it as a solid.`,
        `${nameBn} পানিতে কার্যত অদ্রবণীয়, তাই এর দ্রবণ হয় না। কঠিন হিসেবে যোগ করুন।`,
      );
    }
    if (!limit.possible && limit.reason === "reacts") {
      return refuse(
        `${name} reacts with water, so there is no solution of it. Add it as a solid.`,
        `${nameBn} পানির সঙ্গে বিক্রিয়া করে, তাই এর দ্রবণ হয় না। কঠিন হিসেবে যোগ করুন।`,
      );
    }
    return refuse(`${name} is added as a liquid, in mL.`, `${nameBn} তরল হিসেবে mL-এ যোগ করুন।`);
  }
  const useSolution = dispenseModes(rec).includes("solution");
  if (mode === "solid") {
    return refuse(
      `${name} is not a solid at room temperature. Add it as a ${useSolution ? "solution" : "liquid"}.`,
      `${nameBn} ঘরের তাপমাত্রায় কঠিন নয়। ${useSolution ? "দ্রবণ" : "তরল"} হিসেবে যোগ করুন।`,
    );
  }
  return rec.phase === "solid"
    ? refuse(
        `${name} is a solid at room temperature. Weigh it, or add it as a solution.`,
        `${nameBn} ঘরের তাপমাত্রায় কঠিন। ওজন করে যোগ করুন, অথবা দ্রবণ হিসেবে দিন।`,
      )
    : refuse(
        `${name} comes as a solution in water, not as a pure liquid. Choose Solution and set its concentration.`,
        `${nameBn} পানিতে দ্রবণ হিসেবে পাওয়া যায়, বিশুদ্ধ তরল হিসেবে নয়। "দ্রবণ" বেছে ঘনমাত্রা দিন।`,
      );
}

/** A usable volume in mL, or the reason it is not one. */
export function checkVolume(ml: number | undefined): Refusal | null {
  if (ml === undefined || !Number.isFinite(ml)) {
    return refuse("Enter the volume as a number of mL.", "আয়তন mL-এ একটি সংখ্যা হিসেবে লিখুন।");
  }
  if (ml <= 0) return refuse("Volume must be greater than zero.", "আয়তন শূন্যের বেশি হতে হবে।");
  if (ml < MIN_VOLUME_ML) {
    return refuse(
      `The smallest volume you can handle here is ${MIN_VOLUME_ML} mL.`,
      `এখানে সবচেয়ে কম ${MIN_VOLUME_ML} mL নেওয়া যায়।`,
    );
  }
  return null;
}

/** Turn a portion from the shelf into container contents, or say why it cannot exist. */
export function contentFromShelf(
  rec: CompoundRecord,
  portion: AddSubstancePayload,
): { ok: true; content: LabContent; caution?: { en: string; bn: string } } | Refusal {
  if (!dispenseModes(rec).includes(portion.mode)) return refuseMode(rec, portion.mode);

  if (portion.mode === "solid") {
    const value = portion.solidValue;
    if (value === undefined || !Number.isFinite(value)) {
      return refuse("Enter the amount as a number.", "পরিমাণ একটি সংখ্যা হিসেবে লিখুন।");
    }
    if (value <= 0) return refuse("Amount must be greater than zero.", "পরিমাণ শূন্যের বেশি হতে হবে।");
    return {
      ok: true,
      content: {
        compoundId: rec.id,
        amount: { value: tidy(value), unit: portion.solidUnit ?? "g" },
        phase: "solid",
      },
    };
  }

  const badVolume = checkVolume(portion.volumeMl);
  if (badVolume) return badVolume;
  const ml = tidy(portion.volumeMl!);

  if (portion.mode === "liquid") {
    if (rec.indicator) {
      const mol = rec.molarMassGmol ? (ml * INDICATOR_G_PER_ML) / rec.molarMassGmol : 0;
      return {
        ok: true,
        content: {
          compoundId: rec.id,
          amount: { value: tidy(mol), unit: "mol" },
          phase: "aqueous",
          volumeMl: ml,
        },
      };
    }
    if (rec.id === "h2o") return { ok: true, content: waterEntry(ml) };
    return {
      ok: true,
      content: {
        compoundId: rec.id,
        amount: { value: tidy((ml * (rec.densityGcm3 ?? 1)) / (rec.molarMassGmol ?? 1)), unit: "mol" },
        phase: "liquid",
        volumeMl: ml,
      },
    };
  }

  if (portion.concentrationM === undefined || !Number.isFinite(portion.concentrationM)) {
    return refuse("Enter the concentration as a number of mol/L.", "ঘনমাত্রা mol/L-এ একটি সংখ্যা হিসেবে লিখুন।");
  }
  const molarity = tidy(portion.concentrationM);
  if (molarity <= 0) return refuse("Concentration must be greater than zero.", "ঘনমাত্রা শূন্যের বেশি হতে হবে।");
  const limit = solutionLimit(rec);
  if (limit.possible && molarity > limit.molarity * (1 + 1e-9)) {
    const max = shownLimit(limit.molarity);
    const name = rec.name;
    const nameBn = rec.nameBn ?? rec.name;
    switch (limit.basis) {
      case "solubility":
        if (molarity <= MAX_CONCENTRATION_M) break;
        return refuse(
          `No solution of ${name} is that strong. This lab stops at ${MAX_CONCENTRATION_M} M.`,
          `${nameBn}-এর এত ঘন দ্রবণ হয় না। এই ল্যাবে সর্বোচ্চ ${MAX_CONCENTRATION_M} M।`,
        );
      case "unrecorded":
        return refuse(
          `No solubility is on record for ${name}, so this lab stops at ${max} M.`,
          `${nameBn}-এর দ্রাব্যতার তথ্য নথিভুক্ত নেই, তাই এই ল্যাবে সর্বোচ্চ ${max} M।`,
        );
      default:
        return refuse(
          `The strongest ${name} available is ${max} M.`,
          `${nameBn}-এর সর্বোচ্চ ঘনমাত্রা ${max} M।`,
        );
    }
  }
  return {
    ok: true,
    caution: concentrationWarning(rec, molarity) ?? undefined,
    content: {
      // A bottle of salt solution holds the same substance as the salt you dissolve yourself.
      compoundId: solidFormOf(rec).id,
      amount: { value: tidy((molarity * ml) / 1000), unit: "mol" },
      concentration: { value: molarity, unit: "M" },
      phase: "aqueous",
      volumeMl: ml,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Containers                                                          */
/* ------------------------------------------------------------------ */

/** Whether this vessel can be heated or cooled, stirred, or hold solids. */
export function supports(item: LabItem, action: ContainerAction): boolean {
  return EQUIPMENT_BY_ID[item.equipmentId]?.supportedActions?.includes(action) ?? false;
}

/** The vessels that lose water when heated. */
export function isOpenDish(item: LabItem): boolean {
  return item.equipmentId === "evaporating-dish" || item.equipmentId === "watch-glass";
}

/**
 * Temperatures this lab can represent for these contents. Freezing, boiling
 * over, melting and decomposition are not modelled, so everything stays within
 * 0–100 °C, and a pure liquid within the range where it is a liquid.
 */
export function temperatureRange(contents: LabContent[]): { minC: number; maxC: number } {
  let minC = 0;
  let maxC = 100;
  const hasWater = contents.some((c) => c.phase === "aqueous" || c.compoundId === "h2o");
  if (liquidMl(contents) > TRACE_ML && !hasWater) {
    for (const c of contents) {
      const range = c.phase === "liquid" ? COMPOUND_BY_ID[c.compoundId]?.liquidRangeC : undefined;
      if (!range) continue;
      minC = Math.max(minC, range.min);
      maxC = Math.min(maxC, range.max);
    }
  }
  return { minC, maxC };
}

/**
 * Read the liquid volume off the vessel's own scale, to the nearest mark. The
 * uncertainty is half a division, so the true volume always lies inside it.
 */
export function readVolume(item: LabItem): { ok: true; reading: VolumeReading } | Refusal {
  const division = EQUIPMENT_BY_ID[item.equipmentId]?.graduationStepMl;
  const ml = liquidVolumeMl(item);
  if (!division) {
    return refuse(
      "This vessel has no volume scale. Pour the liquid into a measuring cylinder to measure it.",
      "এই পাত্রে আয়তনের দাগ নেই। মাপতে তরলটি মাপকাঠি সিলিন্ডারে ঢালুন।",
    );
  }
  if (ml <= TRACE_ML) return refuse("There is no liquid to measure.", "মাপার মতো কোনো তরল নেই।");
  const valueMl = tidy(Math.round(ml / division) * division);
  if (valueMl <= 0) {
    return refuse(
      `The liquid does not reach the first mark (${division} mL). Use a vessel with a finer scale.`,
      `তরল প্রথম দাগ (${division} mL) পর্যন্ত পৌঁছায়নি। আরও সূক্ষ্ম দাগের পাত্র ব্যবহার করুন।`,
    );
  }
  return {
    ok: true,
    reading: {
      valueMl,
      uncertaintyMl: tidy(division / 2),
      divisionMl: division,
      // A burette is numbered downwards from 0 at the top.
      ...(item.equipmentId === "burette" ? { scaleMl: tidy(capacityOf(item) - valueMl) } : {}),
    },
  };
}
