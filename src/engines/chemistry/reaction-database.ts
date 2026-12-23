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
import { ACTIVITY_E0, KSP_TABLE, HYDROLYSIS, WATER_METALS } from "./rules/data";
import { MODEL_VERSION, runSimulation } from "./simulate";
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

/**
 * Honest support check: does the engine have an outcome for this combination?
 * It asks the engine itself (0.01 mol of each in 100 mL), so the two agree.
 */
export function isSupportedPair(a: string, b: string): { supported: boolean; reason: string; validated: boolean } {
  const records = [...new Set([a, b])].map((id) => COMPOUND_BY_ID[id]);
  if (records.some((rec) => !rec)) return { supported: false, reason: "Unknown compound id", validated: false };
  const { reactionId, reactionType, validationStatus, warnings } = runSimulation({
    substances: records.map((rec) => ({
      compoundId: rec.id,
      amount: { value: 0.01, unit: "mol" },
      phase: rec.metal ? "solid" : rec.formula === "H2O" ? "liquid" : "aqueous",
    })),
    temperatureC: 25,
    totalVolumeMl: 100,
    modelVersion: MODEL_VERSION,
  });
  if (!reactionId) {
    return { supported: false, reason: warnings[0]?.message ?? "No reaction", validated: false };
  }
  const source = REACTIONS.some((r) => r.id === reactionId) ? "Curated match" : "Rule";
  return {
    supported: true,
    reason: `${source}: ${reactionId} (${reactionType})`,
    validated: validationStatus === "validated",
  };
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
