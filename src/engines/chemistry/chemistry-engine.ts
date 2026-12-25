/**
 * Centralized deterministic chemistry simulation engine — Phase 5.
 *
 * Single entry point for all chemistry; every calculation comes from
 * validated data and deterministic formulas, never from hardcoded
 * experiment scripts or AI guesses.
 *
 * Supported models (from the Phase 5 brief):
 *  - Chemical reaction detection
 *  - Balanced chemical equations
 *  - Stoichiometry
 *  - Limiting reagents
 *  - Concentration
 *  - Dilution
 *  - Acid-base reactions
 *  - pH
 *  - Precipitation
 *  - Solubility
 *  - Gas formation
 *  - Titration
 *  - Equilibrium where validated models are available
 *
 * Honesty: unsupported combinations return explicit "cannot be reliably
 * predicted" with bilingual reasons; no products or numbers are invented.
 */

import type {
  ExperimentInput,
  SimulationResult,
  LabItem,
  LabContent,
} from "@/domain/types";
import { isContainer } from "@/data/equipment";

// Core engine
import { MODEL_VERSION, runSimulation, validateInput } from "./simulate";
import { runSimulationCached, clearSimulationCache } from "./memo";
import { executeExperiment } from "./execute";
import { resolveSpecies } from "./species";
import { balanceEquation, parseEquation, verifyBalance } from "./equation";
import {
  limitingReagent,
  molarity,
  molesFromMolarity,
  dilution,
  molesToMass,
  massToMoles,
  theoreticalYieldG,
} from "./stoichiometry";
import {
  phStrongAcid,
  phStrongBase,
  phNeutralization,
  phWeakAcid,
  phWeakBase,
} from "./ph";
import { solveIdealGasLaw, molarVolumeSTPL } from "./gas-laws";

// Structured database
import {
  getReactionDatabase,
  isSupportedPair,
  curatedReactionIds,
  describeDatabase,
} from "./reaction-database";

// Validated sub-engines
import {
  calculateConcentration,
  calculateDilution,
  molesFromConcentration as concMolesFromConc,
  CONCENTRATION_MODEL_VERSION,
} from "./concentration";
import {
  evaluateSolubility,
  evaluateKsp,
  SOLUBILITY_MODEL_VERSION,
} from "./solubility";
import {
  buildTitrationCurve,
  findEndpoint,
  TITRATION_MODEL_VERSION,
} from "./titration";
import {
  evaluateEquilibrium,
  EQUILIBRIUM_MODEL_VERSION,
} from "./equilibrium";
import { amountToMol, liquidVolumeMl } from "@/engines/bench/contents";
import { buildWorkspaceInput } from "@/engines/bench/engine-input";
import { molarMassValue } from "./molar-mass";

export const CHEMISTRY_ENGINE_VERSION = MODEL_VERSION;
export const SUPPORTED_MODELS = [
  "reaction-detection",
  "balanced-equations",
  "stoichiometry",
  "limiting-reagents",
  "concentration",
  "dilution",
  "acid-base",
  "ph",
  "precipitation",
  "solubility",
  "gas-formation",
  "titration",
  "equilibrium-validated",
] as const;

export type SupportedModel = typeof SUPPORTED_MODELS[number];

/** Centralized chemistry engine — deterministic, versioned, honest. */
export const ChemistryEngine = {
  version: CHEMISTRY_ENGINE_VERSION,
  supportedModels: SUPPORTED_MODELS,
  modelVersions: {
    core: MODEL_VERSION,
    concentration: CONCENTRATION_MODEL_VERSION,
    solubility: SOLUBILITY_MODEL_VERSION,
    titration: TITRATION_MODEL_VERSION,
    equilibrium: EQUILIBRIUM_MODEL_VERSION,
  },

  // ── Core simulation: reads actual container contents ──────────

  /**
   * Simulate from a LabItem's actual contents (the lab bench path).
   * This is the integration point — NOT from hardcoded experiment scripts.
   */
  simulateFromContainer(item: LabItem): SimulationResult {
    if (!isContainer(item.equipmentId) && item.contents.length > 0) {
      // Honest: tools cannot run chemistry
      const baseInput = buildWorkspaceInput(item);
      return runSimulation(baseInput);
    }
    const input = buildWorkspaceInput(item);
    return runSimulationCached(input);
  },

  /** Simulate from multiple containers (e.g. whole bench snapshot). */
  simulateFromContainers(items: LabItem[]): Record<string, SimulationResult> {
    const out: Record<string, SimulationResult> = {};
    for (const item of items) {
      if (!isContainer(item.equipmentId)) continue;
      if (item.contents.length === 0) continue;
      out[item.instanceId] = this.simulateFromContainer(item);
    }
    return out;
  },

  /** Direct ExperimentInput path (still container-derived in bench use). */
  simulate(input: ExperimentInput): SimulationResult {
    return runSimulationCached(input);
  },

  validateInput,

  // ── Execution: the contents react, and what is left is returned ─

  /**
   * Carry out every supported reaction between a container's contents and
   * return the updated contents, temperature and released gases. The bench
   * uses this whenever substances meet; `simulate*` above only evaluates.
   */
  execute: executeExperiment,

  // ── Chemical reaction detection ───────────────────────────────

  reactionDatabase: getReactionDatabase,
  describeDatabase,
  curatedReactionIds,
  isSupportedPair,

  detectReaction(compoundIds: string[]) {
    const db = getReactionDatabase();
    const pairSupport = isSupportedPair(compoundIds[0], compoundIds[1] ?? compoundIds[0]);
    return {
      compoundIds,
      databaseVersion: db.version,
      ...pairSupport,
      curatedCount: db.curated.length,
    };
  },

  // ── Balanced chemical equations ───────────────────────────────

  balanceEquation,
  parseEquation,
  verifyBalance,

  // ── Stoichiometry & limiting reagents ─────────────────────────

  limitingReagent,
  molarity,
  molesFromMolarity,
  molesToMass,
  massToMoles,
  theoreticalYieldG,
  dilution,

  /** Limiting reagent from actual container amounts — different ratios covered. */
  limitingReagentFromContainers(items: LabItem[], equation: string) {
    // Build molesByFormula from all containers (lab bench integration)
    const molesByFormula: Record<string, number> = {};
    for (const item of items) {
      for (const c of item.contents) {
        const rec = resolveSpecies(c.compoundId);
        if (!rec) continue;
        molesByFormula[rec.formula] = (molesByFormula[rec.formula] ?? 0) + amountToMol(c);
      }
    }
    const b = balanceEquation(equation);
    return limitingReagent(
      { parsed: b.parsed, reactantCoefficients: b.reactantCoefficients, productCoefficients: b.productCoefficients },
      molesByFormula
    );
  },

  // ── Concentration / dilution ──────────────────────────────────

  calculateConcentration,
  calculateDilution,
  concentrationMolesFromConc: concMolesFromConc,

  /** Concentration of a solute: all of it over all the liquid in the container, whatever stocks it came from. */
  concentrationFromContainer(item: LabItem, compoundId: string) {
    const dissolved = item.contents.filter((c) => c.compoundId === compoundId && c.phase !== "solid");
    if (dissolved.length === 0) return { supported: false as const, reason: `No dissolved ${compoundId} in container — concentration cannot be reliably predicted.`, reasonBn: `পাত্রে দ্রবীভূত ${compoundId} নেই — ঘনমাত্রা অনুমান করা যায় না।` };
    const rec = resolveSpecies(compoundId);
    if (!rec) return { supported: false as const, reason: `Unknown ${compoundId}`, reasonBn: `অজানা ${compoundId}` };
    const moles = dissolved.reduce((sum, c) => sum + amountToMol(c), 0);
    return calculateConcentration({ moles, volumeL: liquidVolumeMl(item) / 1000 });
  },

  // ── Acid-base, pH, precipitation, gas, solubility, equilibrium ─

  ph: {
    strongAcid: phStrongAcid,
    strongBase: phStrongBase,
    neutralization: phNeutralization,
    weakAcid: phWeakAcid,
    weakBase: phWeakBase,
  },
  solubility: {
    evaluate: evaluateSolubility,
    ksp: evaluateKsp,
  },
  titration: {
    buildCurve: buildTitrationCurve,
    findEndpoint,
  },
  equilibrium: {
    evaluate: evaluateEquilibrium,
  },
  gas: {
    solve: solveIdealGasLaw,
    molarVolumeSTP: molarVolumeSTPL,
  },

  // ── Gas formation from container ──────────────────────────────

  gasFromContainer(item: LabItem) {
    const res = this.simulateFromContainer(item);
    const gasObs = res.observations.find((o) => o.key === "gas-evolved");
    if (!gasObs) return { hasGas: false as const, reason: "No gas-evolved observation for this container state." };
    const moles = Number(gasObs.params?.moles ?? 0);
    const formula = String(gasObs.params?.formula ?? "H2");
    const tempC = res.temperatureC?.value ?? item.temperatureC;
    const vol = solveIdealGasLaw({
      pressure: { value: 1, unit: "atm" },
      moles,
      temperature: { value: tempC, unit: "C" },
    });
    return {
      hasGas: true as const,
      formula,
      moles,
      volumeL: vol.volumeL,
      temperatureC: tempC,
      method: vol.method,
    };
  },

  // ── Honest unsupported handling ───────────────────────────────

  honestUnsupported(reason: string, reasonBn: string) {
    return {
      supported: false as const,
      reason: `${reason} The engine reports that explicitly instead of guessing products or numbers.`,
      reasonBn: `${reasonBn} ইঞ্জিন অনুমান না করে সেটা স্পষ্ট জানিয়ে দেয়।`,
      validationStatus: "not-modeled" as const,
    };
  },

  // ── Cache control (determinism) ───────────────────────────────

  clearCache: clearSimulationCache,

  // ── Molar mass (validated) ────────────────────────────────────

  molarMass: molarMassValue,
};

/** Type for integration: the engine reads actual container contents. */
export type ContainerContents = LabContent[];

/** Build ExperimentInput from raw container contents (bench integration). */
export function buildInputFromContents(
  contents: LabContent[],
  temperatureC: number,
  totalVolumeMl: number
): ExperimentInput {
  return {
    substances: contents.map((c) => ({
      compoundId: c.compoundId,
      amount: c.amount,
      concentration: c.concentration,
      phase: c.phase as ExperimentInput["substances"][number]["phase"],
    })),
    temperatureC,
    totalVolumeMl,
    modelVersion: MODEL_VERSION,
  };
}

export default ChemistryEngine;
