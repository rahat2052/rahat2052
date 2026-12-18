import { getChemical } from '../data/chemicals';
import type { ExperimentDefinition, EquipmentId, Reagent } from '../types/chemistry';
import { makeId } from './storage';

export const vesselCapacities: Partial<Record<EquipmentId, number>> = {
  beaker: 250, flask: 250, 'test-tube': 20, cylinder: 100,
};

export const makeReagent = (chemicalId: string, amount?: number, concentration?: number): Reagent => {
  const chemical = getChemical(chemicalId);
  return {
    uid: makeId(), chemicalId,
    amount: amount ?? chemical.defaultAmount,
    concentration: concentration ?? chemical.defaultConcentration ?? 0,
    unit: chemical.form === 'solid' ? 'g' : 'mL',
  };
};

export const reagentsFromExperiment = (experiment: ExperimentDefinition): Reagent[] =>
  experiment.reagents.map((item) => ({ ...item, uid: makeId() }));
