import { describe, expect, it } from 'vitest';
import { simulateReaction } from '../chemistry/engine';
import { chemistryEngine, engineRegistry, listEngineDescriptors } from './registry';
import type { ChemistrySimulationInput } from './registry';

const input: ChemistrySimulationInput = {
  reagents: [
    { uid: 'acid', chemicalId: 'hcl', amount: 50, unit: 'mL', concentration: 0.5 },
    { uid: 'base', chemicalId: 'naoh', amount: 50, unit: 'mL', concentration: 0.5 },
  ],
  initialTemperatureC: 25,
  pressureKPA: 101.325,
};

describe('discipline engine registry', () => {
  it('registers only Chemistry as runnable and labels future disciplines honestly', () => {
    expect(engineRegistry.chemistry).toBe(chemistryEngine);
    const descriptors = listEngineDescriptors();
    expect(descriptors.find((engine) => engine.discipline === 'chemistry')?.status).toBe('implemented');
    for (const discipline of ['physics', 'biology'] as const) {
      const descriptor = descriptors.find((engine) => engine.discipline === discipline);
      expect(descriptor?.status).toBe('planned');
      expect(descriptor && 'simulate' in descriptor).toBe(false);
    }
  });

  it('is deterministic and agrees with the underlying chemistry engine', () => {
    const first = chemistryEngine.simulate(input);
    const second = chemistryEngine.simulate(input);
    expect(first).toEqual(second);
    expect(first).toEqual(simulateReaction(input.reagents, 25, 101.325));
    expect(first.pH).toBeCloseTo(7, 8);
  });

  it('rejects unsupported chemicals and invalid physical inputs', () => {
    expect(chemistryEngine.validateInput({
      reagents: [{ uid: 'bad', chemicalId: 'unknown', amount: -1, unit: 'mL', concentration: -2 }],
      initialTemperatureC: -273.15,
      pressureKPA: 0,
    }).length).toBeGreaterThanOrEqual(5);
    expect(() => chemistryEngine.simulate({ reagents: [] , initialTemperatureC: Number.NaN })).toThrow(/temperature/);
  });

  it('does not depend on method-call this binding', () => {
    const simulate = chemistryEngine.simulate;
    expect(simulate(input).steps[0]?.rule.id).toBe('hcl-naoh');
  });
});
