/**
 * Chemistry engine — centralized deterministic simulation engine.
 * Re-exports all validated models under one versioned facade.
 */
export { ChemistryEngine, CHEMISTRY_ENGINE_VERSION, SUPPORTED_MODELS, buildInputFromContents } from "./chemistry-engine";
export type { SupportedModel } from "./chemistry-engine";

export { getReactionDatabase, curatedReactionIds, isSupportedPair, describeDatabase, DB_VERSION } from "./reaction-database";
export * from "./reaction-database";

export * from "./concentration";
export * from "./solubility";
export * from "./titration";
export * from "./equilibrium";

export { MODEL_VERSION, runSimulation, validateInput } from "./simulate";
export { runSimulationCached, clearSimulationCache } from "./memo";
export { balanceEquation, parseEquation, verifyBalance, splitSpecies } from "./equation";
export { parseFormula } from "./formula";
export { molarMass, molarMassValue } from "./molar-mass";
export { limitingReagent, molarity, molesFromMolarity, dilution, molesToMass, massToMoles, theoreticalYieldG, percentageYield } from "./stoichiometry";
export { phStrongAcid, phStrongBase, phNeutralization, phWeakAcid, phWeakBase } from "./ph";
export { solveIdealGasLaw, molarVolumeSTPL, toSTP } from "./gas-laws";
export { parseIonCounts } from "./ions";
