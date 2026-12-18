import { chemicalRegistry } from '../data/chemicals';
import type { Reagent, SavedExperiment, SimulationResult, VesselState } from '../types/chemistry';

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string';
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const numericRecord = (value: unknown) => record(value) && Object.values(value).every(finite);
const equipment = new Set(['beaker', 'flask', 'test-tube', 'cylinder', 'dropper', 'thermometer', 'ph-meter', 'balance', 'burner', 'stirrer']);
const chemicalIds = new Set(Object.keys(chemicalRegistry));

export function isReagent(value: unknown): value is Reagent {
  if (!record(value)) return false;
  return text(value.uid) && text(value.chemicalId) && chemicalIds.has(value.chemicalId) && finite(value.amount) && value.amount >= 0 && finite(value.concentration) && value.concentration >= 0 && (value.unit === 'mL' || value.unit === 'g');
}

function isSimulationResult(value: unknown): value is SimulationResult {
  if (!record(value)) return false;
  const scalarFields = ['totalVolumeML', 'totalMassG', 'temperatureC', 'temperatureChangeC', 'gasMoles', 'gasVolumeML', 'precipitateMoles'] as const;
  if (!scalarFields.every((field) => finite(value[field]))) return false;
  if (!(value.pH === null || finite(value.pH)) || !text(value.phModel) || !text(value.solutionColor) || !text(value.message)) return false;
  if (!(value.overallEquation === null || text(value.overallEquation)) || typeof value.hasReaction !== 'boolean') return false;
  if (!Array.isArray(value.warnings) || !value.warnings.every(text)) return false;
  if (!Array.isArray(value.finalSpecies) || !value.finalSpecies.every((species) => record(species) && text(species.chemicalId) && chemicalIds.has(species.chemicalId) && finite(species.moles) && finite(species.initialMoles))) return false;
  if (!Array.isArray(value.products) || !value.products.every((product) => record(product) && text(product.chemicalId) && chemicalIds.has(product.chemicalId) && finite(product.moles) && finite(product.mass) && ['solid', 'liquid', 'gas', 'aqueous'].includes(String(product.state)) && typeof product.isPrecipitate === 'boolean' && typeof product.isGas === 'boolean' && typeof product.isDeposition === 'boolean')) return false;
  if (!Array.isArray(value.steps)) return false;
  return value.steps.every((step) => {
    if (!record(step) || !record(step.rule)) return false;
    const rule = step.rule;
    const participants = (input: unknown) => Array.isArray(input) && input.every((participant) => record(participant) && text(participant.id) && chemicalIds.has(participant.id) && finite(participant.coefficient) && participant.coefficient > 0);
    return text(rule.id) && participants(rule.reactants) && participants(rule.products) && text(rule.type) && text(rule.explanation) && text(rule.observation) && text(rule.conditions) && text(rule.safety)
      && finite(step.extent) && text(step.limitingReagent) && (step.limitingReagents === undefined || (Array.isArray(step.limitingReagents) && step.limitingReagents.every(text)))
      && numericRecord(step.reactantMoles) && numericRecord(step.productMoles) && finite(step.energyKJ);
  });
}

export function isVesselState(value: unknown): value is VesselState {
  if (!record(value)) return false;
  return Array.isArray(value.reagents) && value.reagents.every(isReagent) && text(value.vessel) && equipment.has(value.vessel) && finite(value.initialTemperatureC) && (value.result === null || isSimulationResult(value.result));
}

export function isSavedExperiment(value: unknown): value is SavedExperiment {
  if (!record(value)) return false;
  const primaryResultValid = value.result === null || isSimulationResult(value.result);
  return text(value.id) && value.id.length > 0 && text(value.title) && text(value.createdAt) && !Number.isNaN(Date.parse(value.createdAt))
    && Array.isArray(value.reagents) && value.reagents.every(isReagent) && text(value.vessel) && equipment.has(value.vessel)
    && finite(value.initialTemperatureC) && primaryResultValid && (value.experimentId === undefined || text(value.experimentId))
    && (value.schemaVersion === undefined || value.schemaVersion === 2)
    && (value.secondaryVessel === undefined || isVesselState(value.secondaryVessel));
}

export function isSavedExperimentArray(value: unknown): value is SavedExperiment[] {
  return Array.isArray(value) && value.every(isSavedExperiment);
}

export function filterValidSavedExperiments(value: unknown): SavedExperiment[] {
  return Array.isArray(value) ? value.filter(isSavedExperiment) : [];
}

/** Merge IDB and cache records by ID; later lists win and the newest 20 are retained. */
export function mergeSavedExperiments(...lists: SavedExperiment[][]): SavedExperiment[] {
  const merged = new Map<string, SavedExperiment>();
  for (const list of lists) for (const saved of list) if (isSavedExperiment(saved)) merged.set(saved.id, saved);
  return [...merged.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 20);
}
