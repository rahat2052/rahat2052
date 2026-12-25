/**
 * Concentration & dilution — deterministic, validated calculations.
 *
 * All results come from explicit formulas with stated assumptions;
 * unsupported cases return an honest "not modeled" rather than a guess.
 *
 * Used by the centralized engine and by calculators (same code path).
 */
import type { CalculatedQuantity } from "@/domain/types";
import { MODEL_VERSION } from "./simulate";

export const CONCENTRATION_MODEL_VERSION = MODEL_VERSION;

export interface ConcentrationInput {
  /** Moles of solute (mol). Must be finite, >=0. */
  moles: number;
  /** Total solution volume in litres (L). Must be >0. */
  volumeL: number;
}

export interface ConcentrationResult {
  molarityM: number;
  moles: number;
  volumeL: number;
  method: string;
  assumptions: string[];
  calculated: CalculatedQuantity[];
}

export interface DilutionInput {
  c1?: number; // M
  v1?: number; // L
  c2?: number; // M
  v2?: number; // L
}

export interface DilutionResult {
  c1: number;
  v1: number;
  c2: number;
  v2: number;
  method: string;
  assumptions: string[];
  calculated: CalculatedQuantity[];
}

export interface DilutionHonestFallback {
  supported: false;
  reason: string;
  reasonBn: string;
}

const BASE_ASSUMPTIONS = [
  "Dilute aqueous solution (activity ≈ concentration, 25 °C)",
  "Volumes are additive (ideal mixing)",
  "No reaction, precipitation, or volume contraction modeled",
];

function isValidNumber(n: number): boolean {
  return Number.isFinite(n) && n >= 0;
}

/**
 * Molarity M = n / V (mol/L) — deterministic, validated.
 * Returns honest error when inputs are invalid instead of guessing.
 */
export function calculateConcentration(input: ConcentrationInput): ConcentrationResult | DilutionHonestFallback {
  const { moles, volumeL } = input;
  if (!Number.isFinite(moles) || moles < 0) {
    return {
      supported: false,
      reason: "Moles must be a finite non-negative number — outcome cannot be reliably predicted with invalid input.",
      reasonBn: "মোল একটি সসীম অ-ঋণাত্মক সংখ্যা হতে হবে — অবৈধ ইনপুটে ফল নির্ভরযোগ্যভাবে অনুমান করা যায় না।",
    };
  }
  if (!Number.isFinite(volumeL) || volumeL <= 0) {
    return {
      supported: false,
      reason: "Volume must be a finite positive number — concentration cannot be reliably predicted.",
      reasonBn: "আয়তন একটি সসীম ধনাত্মক সংখ্যা হতে হবে — ঘনমাত্রা নির্ভরযোগ্যভাবে অনুমান করা যায় না।",
    };
  }
  const molarityM = moles / volumeL;
  return {
    molarityM,
    moles,
    volumeL,
    method: "Molarity: M = n / V (moles of solute per litre of solution)",
    assumptions: [...BASE_ASSUMPTIONS],
    calculated: [
      { label: "Molarity", quantity: { value: molarityM, unit: "M" }, derivation: "M = n / V" },
      { label: "Solute amount", quantity: { value: moles, unit: "mol" }, derivation: "from input amount" },
      { label: "Solution volume", quantity: { value: volumeL, unit: "L" }, derivation: "from container totalVolumeMl" },
    ],
  };
}

/**
 * Moles from molarity: n = M × V
 */
export function molesFromConcentration(molarityM: number, volumeL: number): number {
  if (!isValidNumber(molarityM) || !Number.isFinite(volumeL) || volumeL <= 0) {
    throw new Error("Invalid concentration/volume for molesFromConcentration");
  }
  return molarityM * volumeL;
}

/**
 * Dilution: C1·V1 = C2·V2 — exactly one unknown, deterministic.
 * Uses the same validated formula as stoichiometry.ts but with honest fallback instead of throw.
 */
export function calculateDilution(input: DilutionInput): DilutionResult | DilutionHonestFallback {
  const { c1, v1, c2, v2 } = input;
  const given = [c1, v1, c2, v2].filter((x) => x !== undefined).length;
  if (given !== 3) {
    return {
      supported: false,
      reason: "Dilution requires exactly three of C1, V1, C2, V2 — outcome cannot be reliably predicted with missing values.",
      reasonBn: "Dilution-এর জন্য C1, V1, C2, V2-এর ঠিক তিনটি মান লাগে — মান অসম্পূর্ণ হলে ফল অনুমান করা যায় না।",
    };
  }
  // Validate known values are finite non-negative / positive where needed
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined && (!Number.isFinite(v) || v < 0)) {
      return {
        supported: false,
        reason: `Invalid ${k}: must be finite non-negative — dilution cannot be reliably predicted.`,
        reasonBn: `অবৈধ ${k}: সসীম অ-ঋণাত্মক হতে হবে — dilution অনুমান করা যায় না।`,
      };
    }
  }
  try {
    // Reuse the validated stoichiometry dilution (throws on invalid, we convert to honest fallback above)
    let result: { c1?: number; v1?: number; c2?: number; v2?: number };
    if (c1 !== undefined && v1 !== undefined && c2 !== undefined) {
      if (c2 === 0) throw new Error("C2 must be non-zero");
      result = { c1, v1, c2, v2: (c1 * v1) / c2 };
    } else if (c1 !== undefined && v1 !== undefined && v2 !== undefined) {
      if (v2 === 0) throw new Error("V2 must be non-zero");
      result = { c1, v1, c2: (c1 * v1) / v2, v2 };
    } else if (c1 !== undefined && c2 !== undefined && v2 !== undefined) {
      if (c1 === 0) throw new Error("C1 must be non-zero");
      result = { c1, v1: (c2 * v2) / c1, c2, v2 };
    } else if (v1 !== undefined && c2 !== undefined && v2 !== undefined) {
      if (v1 === 0) throw new Error("V1 must be non-zero");
      result = { c1: (c2 * v2) / v1, v1, c2, v2 };
    } else {
      throw new Error("Insufficient valid parameters");
    }
    const final = result as Required<DilutionInput>;
    return {
      c1: final.c1,
      v1: final.v1,
      c2: final.c2,
      v2: final.v2,
      method: "Dilution: C₁·V₁ = C₂·V₂ (conservation of solute moles, no reaction)",
      assumptions: [...BASE_ASSUMPTIONS, "Solute does not react or precipitate during dilution"],
      calculated: [
        { label: "C₁·V₁ = C₂·V₂", quantity: { value: final.c1 * final.v1, unit: "mol" }, derivation: "solute moles conserved" },
      ],
    };
  } catch (e) {
    return {
      supported: false,
      reason: `Dilution cannot be reliably predicted: ${e instanceof Error ? e.message : String(e)}`,
      reasonBn: `Dilution নির্ভরযোগ্যভাবে অনুমান করা যায় না।`,
    };
  }
}

/** Whether a concentration result is honest fallback. */
export function isConcentrationFallback(r: ConcentrationResult | DilutionHonestFallback): r is DilutionHonestFallback {
  return (r as DilutionHonestFallback).supported === false;
}
