import { simulateReaction } from '../chemistry/engine';
import { chemicals } from '../data/chemicals';
import { reactionRules } from '../data/reactions';
import type { Reagent, SimulationResult } from '../types/chemistry';

export type Discipline = 'chemistry' | 'physics' | 'biology';
export type EngineStatus = 'implemented' | 'planned';

export interface EngineDescriptor {
  readonly id: string;
  readonly discipline: Discipline;
  readonly modelVersion: string;
  readonly status: EngineStatus;
  readonly supportedExperimentTypes: readonly string[];
}

export interface ChemistrySimulationInput {
  reagents: Reagent[];
  initialTemperatureC?: number;
  pressureKPA?: number;
}

export interface ChemistryEngine extends EngineDescriptor {
  readonly discipline: 'chemistry';
  readonly status: 'implemented';
  validateInput(input: ChemistrySimulationInput): string[];
  simulate(input: ChemistrySimulationInput): SimulationResult;
}

const benchChemicalIds = new Set(chemicals.map((chemical) => chemical.id));

/** The only runnable engine at this release. Future disciplines are descriptors, not fake solvers. */
export const chemistryEngine: ChemistryEngine = Object.freeze({
  id: 'chemistry.curated-aqueous',
  discipline: 'chemistry',
  modelVersion: '1.0.0',
  status: 'implemented',
  supportedExperimentTypes: Object.freeze([...new Set(reactionRules.map((rule) => rule.type))]),
  validateInput({ reagents, initialTemperatureC = 25, pressureKPA = 101.325 }: ChemistrySimulationInput) {
    const errors: string[] = [];
    if (!Array.isArray(reagents)) return ['Reagents must be an array.'];
    reagents.forEach((reagent, index) => {
      if (!benchChemicalIds.has(reagent.chemicalId)) errors.push(`Reagent ${index + 1} is not a supported bench chemical.`);
      if (!Number.isFinite(reagent.amount) || reagent.amount < 0) errors.push(`Reagent ${index + 1} has an invalid amount.`);
      if (!Number.isFinite(reagent.concentration) || reagent.concentration < 0) errors.push(`Reagent ${index + 1} has an invalid concentration.`);
    });
    if (!Number.isFinite(initialTemperatureC) || initialTemperatureC <= -273.15) errors.push('Initial temperature must be above absolute zero.');
    if (!Number.isFinite(pressureKPA) || pressureKPA <= 0) errors.push('Pressure must be positive.');
    return errors;
  },
  simulate(input: ChemistrySimulationInput) {
    const errors = chemistryEngine.validateInput(input);
    if (errors.length) throw new Error(errors.join(' '));
    return simulateReaction(input.reagents, input.initialTemperatureC ?? 25, input.pressureKPA ?? 101.325);
  },
});

export const engineRegistry: Readonly<{ chemistry: ChemistryEngine }> = Object.freeze({ chemistry: chemistryEngine });

export const plannedEngines: readonly EngineDescriptor[] = Object.freeze([
  Object.freeze({ id: 'physics.classical', discipline: 'physics', modelVersion: 'unassigned', status: 'planned', supportedExperimentTypes: Object.freeze([]) }),
  Object.freeze({ id: 'biology.exploratory', discipline: 'biology', modelVersion: 'unassigned', status: 'planned', supportedExperimentTypes: Object.freeze([]) }),
]);

export function listEngineDescriptors(): EngineDescriptor[] {
  return [chemistryEngine, ...plannedEngines];
}
