/**
 * Centralized structured validated reaction database.
 *
 * All chemistry decisions come from this module — never from hardcoded
 * experiment scripts or AI guesses. Every entry carries provenance,
 * validation status, and explicit limitations.
 *
 * Sources: CRC Handbook (s1), IUPAC Gold Book (s2), RSC ChemEdu (s3),
 * solubility products (s4), NIST WebBook (s5) — see docs/DATA_SOURCES.md.
 */
import { REACTIONS, findReactionsForReactants, findReactionForReactants } from "@/data/reactions";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import {
  ACTIVITY_E0,
  KSP_TABLE,
  HYDROLYSIS,
  WATER_METALS,
  ALKALI,
  DISPLACEMENT_METALS,
  METAL_ACID_ACIDS,
  GAS_ACIDS,
} from "./rules/data";
import { MODEL_VERSION } from "./simulate";
import type { ReactionRecord, PrecipitateModel } from "@/domain/types";

/** Engine version pinned to the deterministic simulation. */
export const DB_VERSION = MODEL_VERSION;

export interface ReactionDatabase {
  version: typeof DB_VERSION;
  curated: ReactionRecord[];
  byId: Map<string, ReactionRecord>;
  compoundCount: number;
  kspEntries: number;
  hydrolysisEntries: number;
  activityEntries: number;
}

/** Structured validated database snapshot — deterministic, read-only. */
export function getReactionDatabase(): ReactionDatabase {
  return {
    version: DB_VERSION,
    curated: REACTIONS,
    byId: new Map(REACTIONS.map((r) => [r.id, r])),
    compoundCount: COMPOUNDS.length,
    kspEntries: Object.keys(KSP_TABLE).length,
    hydrolysisEntries: Object.keys(HYDROLYSIS).length,
    activityEntries: Object.keys(ACTIVITY_E0).length,
  };
}

/** All curated reaction ids — stable, sorted. */
export function curatedReactionIds(): string[] {
  return REACTIONS.map((r) => r.id).sort();
}

/** Ksp lookup key helper: cation|anion with absolute charges. */
export function kspKey(cationSym: string, cationCharge: number, anionSym: string, anionCharge: number): string {
  return `${cationSym}${Math.abs(cationCharge)}|${anionSym}${Math.abs(anionCharge)}`;
}

/** Whether a reaction is validated (textbook, sourced) vs educational approximation. */
export function isValidatedReaction(id: string): boolean {
  const r = REACTIONS.find((x) => x.id === id);
  return r ? r.validated === true : false;
}

/** Honest support check — does the database cover this combination? */
export function isSupportedPair(a: string, b: string): { supported: boolean; reason: string; validated: boolean } {
  const matches = findReactionsForReactants([a, b]);
  if (matches.length > 0) {
    return {
      supported: true,
      reason: `Curated match: ${matches[0].id} (${matches[0].type})`,
      validated: matches[0].validated,
    };
  }
  // Check rule families presence (without executing — just database lookup)
  const ca = COMPOUND_BY_ID[a];
  const cb = COMPOUND_BY_ID[b];
  if (!ca || !cb) return { supported: false, reason: "Unknown compound id", validated: false };
  // Alkali / oxidising guard
  if (ca.metal && ALKALI.has(ca.metal.cation) || cb.metal && ALKALI.has(cb.metal.cation)) {
    return { supported: false, reason: "not-modeled: alkali metal pathway", validated: false };
  }
  if (ca.oxidizing || cb.oxidizing) {
    // oxidising + metal => not-modeled
    const hasMetal = !!ca.metal || !!cb.metal;
    if (hasMetal) return { supported: false, reason: "not-modeled: oxidising acid pathway", validated: false };
  }
  // Ksp table lookup
  const ionsA = ca.ions;
  const ionsB = cb.ions;
  if (ionsA && ionsB) {
    for (const cat of ionsA.cations ?? []) {
      for (const an of ionsB.anions ?? []) {
        if (KSP_TABLE[kspKey(cat.sym, cat.charge, an.sym, an.charge)]) {
          return { supported: true, reason: `Rule: precipitation Q>Ksp (${KSP_TABLE[kspKey(cat.sym, cat.charge, an.sym, an.charge)].solid})`, validated: true };
        }
      }
    }
    for (const cat of ionsB.cations ?? []) {
      for (const an of ionsA.anions ?? []) {
        if (KSP_TABLE[kspKey(cat.sym, cat.charge, an.sym, an.charge)]) {
          return { supported: true, reason: `Rule: precipitation Q>Ksp`, validated: true };
        }
      }
    }
  }
  // Carbonate + acid
  const isCarbonate = (c: typeof ca) => (c.ions?.anions ?? []).some((a) => a.sym === "CO3" || a.sym === "HCO3");
  const isRealAcid = (c: typeof ca) => (c.acidBase === "strong-acid" || c.acidBase === "weak-acid") && c.inventoryCategory !== "salt";
  if ((isCarbonate(ca) && isRealAcid(cb) && GAS_ACIDS.has(cb.formula)) ||
      (isCarbonate(cb) && isRealAcid(ca) && GAS_ACIDS.has(ca.formula))) {
    return { supported: true, reason: "Rule: carbonate + acid → CO₂", validated: true };
  }
  // Metal + acid
  const metalAcidCheck = (metal: typeof ca, acid: typeof ca) =>
    !!metal.metal && ACTIVITY_E0[`${metal.metal.cation}${metal.metal.charge}`] !== undefined &&
    ACTIVITY_E0[`${metal.metal.cation}${metal.metal.charge}`] < 0 &&
    !ALKALI.has(metal.metal.cation) &&
    isRealAcid(acid) && METAL_ACID_ACIDS.has(acid.formula);
  if (metalAcidCheck(ca, cb) || metalAcidCheck(cb, ca)) {
    return { supported: true, reason: "Rule: metal + dilute non-oxidising acid → H₂", validated: true };
  }
  // Single displacement
  const dispCheck = (m: typeof ca, salt: typeof ca) => {
    if (!m.metal || !DISPLACEMENT_METALS.has(m.metal.cation)) return false;
    const eM = ACTIVITY_E0[`${m.metal.cation}${m.metal.charge}`];
    if (eM === undefined) return false;
    const target = salt.ions?.cations?.[0];
    if (!target || ALKALI.has(target.sym)) return false;
    const eT = ACTIVITY_E0[`${target.sym}${Math.abs(target.charge)}`];
    return eT !== undefined && eM < eT;
  };
  if (dispCheck(ca, cb) || dispCheck(cb, ca)) {
    return { supported: true, reason: "Rule: single displacement (activity series)", validated: false };
  }
  // Acid-base
  const hasAcid = isRealAcid(ca) || isRealAcid(cb);
  const hasBase = (c: typeof ca) => (c.ions?.anions?.some(a=>a.sym==="OH") || !!c.conjugateCation);
  if (hasAcid && (hasBase(ca) || hasBase(cb))) {
    return { supported: true, reason: "Rule: acid–base neutralisation", validated: true };
  }
  return { supported: false, reason: "No curated or rule coverage — honest no-reaction / not-modeled", validated: false };
}

/** Structured export for UI honesty — never empty, never guessed. */
export function describeDatabase(): {
  curatedReactions: number;
  compounds: number;
  ksp: number;
  hydrolysis: number;
  validated: number;
  educational: number;
} {
  const validated = REACTIONS.filter(r=>r.validated).length;
  return {
    curatedReactions: REACTIONS.length,
    compounds: COMPOUNDS.length,
    ksp: Object.keys(KSP_TABLE).length,
    hydrolysis: Object.keys(HYDROLYSIS).length,
    validated,
    educational: REACTIONS.length - validated,
  };
}

export { REACTIONS, findReactionsForReactants, findReactionForReactants, KSP_TABLE, HYDROLYSIS, ACTIVITY_E0, WATER_METALS };
export type { ReactionRecord, PrecipitateModel };
