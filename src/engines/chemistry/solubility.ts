/**
 * Solubility & precipitation — deterministic, validated models.
 *
 * - Ksp / Q comparison with proper exponents (from reaction-database.ts)
 * - Solubility g/100g water lookup (from compounds.ts)
 * - Honest fallback when data is insufficient (never guessed)
 */
import { COMPOUND_BY_ID } from "@/data/compounds";
import { KSP_TABLE } from "./rules/data";
import type { CalculatedQuantity } from "@/domain/types";
import { MODEL_VERSION } from "./simulate";

export const SOLUBILITY_MODEL_VERSION = MODEL_VERSION;

export interface SolubilityQuery {
  compoundId: string;
  /** Solvent water mass in grams (often ≈ volume mL for dilute aqueous). */
  waterG: number;
  /** Temperature °C (informational; model valid 15–35 °C for Ksp). */
  temperatureC?: number;
}

export interface SolubilityResult {
  compoundId: string;
  formula: string;
  solubilityGper100g: number | null;
  maxDissolvedG: number | null;
  maxDissolvedMol: number | null;
  method: string;
  assumptions: string[];
  limitations: string[];
  calculated: CalculatedQuantity[];
}

export interface SolubilityHonestFallback {
  supported: false;
  reason: string;
  reasonBn: string;
  compoundId: string;
}

/**
 * Maximum dissolved amount before crystallisation, via sourced solubilityG100g.
 * Returns honest fallback when solubility is not sourced (never guessed).
 */
export function evaluateSolubility(query: SolubilityQuery): SolubilityResult | SolubilityHonestFallback {
  const rec = COMPOUND_BY_ID[query.compoundId];
  if (!rec) {
    return {
      supported: false,
      compoundId: query.compoundId,
      reason: `Unknown compound ${query.compoundId} — solubility cannot be reliably predicted.`,
      reasonBn: `অজানা যৌগ ${query.compoundId} — দ্রাব্যতা নির্ভরযোগ্যভাবে অনুমান করা যায় না।`,
    };
  }
  if (!Number.isFinite(query.waterG) || query.waterG < 0) {
    return {
      supported: false,
      compoundId: query.compoundId,
      reason: "Water amount must be a finite non-negative number — solubility cannot be reliably predicted.",
      reasonBn: "পানির পরিমাণ সসীম অ-ঋণাত্মক হতে হবে — দ্রাব্যতা অনুমান করা যায় না।",
    };
  }
  const sol = rec.solubilityG100g ?? null;
  if (sol === null || sol === undefined) {
    return {
      supported: false,
      compoundId: query.compoundId,
      reason: `Solubility of ${rec.name} (${rec.formula}) is not sourced in this release — outcome cannot be reliably predicted. The engine reports that explicitly instead of guessing.`,
      reasonBn: `${rec.name} (${rec.formula})-এর দ্রাব্যতা এই রিলিজে উৎস-সমর্থিত নয় — ফল অনুমান করা যায় না। ইঞ্জিন সেটা স্পষ্ট জানিয়ে দেয়।`,
    };
  }
  const maxG = (sol * query.waterG) / 100;
  const molarMass = rec.molarMassGmol ?? null;
  const maxMol = molarMass ? maxG / molarMass : null;

  const temp = query.temperatureC ?? 25;
  const tempLimitation = temp < 15 || temp > 35
    ? `Temperature ${temp} °C is outside the 15–35 °C validity range for this solubility model.`
    : null;

  return {
    compoundId: query.compoundId,
    formula: rec.formula,
    solubilityGper100g: sol,
    maxDissolvedG: maxG,
    maxDissolvedMol: maxMol,
    method: `Solubility limit: max dissolved = solubilityG100g × waterG / 100 (sourced data, 20–25 °C)`,
    assumptions: [
      "Dilute aqueous, ideal mixing",
      `Solubility sourced at ~20–25 °C (record: ${sol} g/100g water)`,
      "No common-ion effect modeled beyond the single-solute limit",
    ],
    limitations: [
      ...(tempLimitation ? [tempLimitation] : []),
      "Solubility varies with temperature and ionic strength — this is an educational estimate.",
      "Hydrates, polymorphs, and co-precipitation are not modeled.",
    ],
    calculated: [
      { label: `Max dissolved ${rec.formula}`, quantity: { value: maxG, unit: "g" }, derivation: `solubilityG100g × waterG / 100 = ${sol} × ${query.waterG} / 100` },
      ...(maxMol !== null ? [{ label: `Max dissolved ${rec.formula}`, quantity: { value: maxMol, unit: "mol" as const }, derivation: "maxG / molarMass" }] : []),
    ],
  };
}

/**
 * Ksp / Q check — does the ion product exceed Ksp?
 * Deterministic, uses sourced Ksp table; unknown pairs → honest fallback.
 */
export interface KspQuery {
  cationSym: string;
  cationCharge: number;
  anionSym: string;
  anionCharge: number;
  /** Concentration of cation (M). */
  cCatM: number;
  /** Concentration of anion (M). */
  cAnionM: number;
}

export interface KspResult {
  key: string;
  ksp: number;
  Q: number;
  willPrecipitate: boolean;
  solid: string;
  method: string;
  assumptions: string[];
  limitations: string[];
}

export function evaluateKsp(query: KspQuery): KspResult | SolubilityHonestFallback {
  const key = `${query.cationSym}${Math.abs(query.cationCharge)}|${query.anionSym}${Math.abs(query.anionCharge)}`;
  const entry = KSP_TABLE[key];
  if (!entry) {
    return {
      supported: false,
      compoundId: key,
      reason: `Ksp for ${query.cationSym}/${query.anionSym} is not in the validated table — precipitation cannot be reliably predicted.`,
      reasonBn: `${query.cationSym}/${query.anionSym}-এর Ksp যাচাইকৃত তালিকায় নেই — অবক্ষেপণ অনুমান করা যায় না।`,
    };
  }
  const catExp = entry.catExp ?? 1;
  const anExp = entry.anExp ?? 1;
  const Q = Math.pow(query.cCatM, catExp) * Math.pow(query.cAnionM, anExp);
  return {
    key,
    ksp: entry.ksp,
    Q,
    willPrecipitate: Q > entry.ksp,
    solid: entry.solid,
    method: `Q = [cation]^${catExp} × [anion]^${anExp} vs Ksp = ${entry.ksp.toExponential(1)} at ~25 °C`,
    assumptions: [
      "Activities ≈ concentrations (ideal dilute, 25 °C)",
      "Complete dissolution of soluble reactants before Q test",
    ],
    limitations: [
      "Ksp values are for ~25 °C in ideal solution; real solubility shifts with temperature and ionic strength.",
      "Residual solubility after precipitation is not solved — mass is stoichiometric.",
    ],
  };
}

/** Whether result is honest fallback. */
export function isSolubilityFallback(r: SolubilityResult | SolubilityHonestFallback): r is SolubilityHonestFallback {
  return (r as SolubilityHonestFallback).supported === false;
}
