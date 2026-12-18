import { describe, expect, it } from 'vitest';
import type { Reagent } from '../types/chemistry';
import { combineReagentLists, transferBetweenVessels, transferConservationDelta } from './transfers';

const reagent = (uid: string, chemicalId: string, amount: number, concentration = 0): Reagent => ({
  uid, chemicalId, amount, concentration, unit: ['zn', 'mg', 'fe', 'cu'].includes(chemicalId) ? 'g' : 'mL',
});
const ids = () => { let index = 0; return () => `transfer-${++index}`; };

describe('two-vessel transfer calculations', () => {
  it('splits a uniform solution aliquot while conserving mass, moles, and volume', () => {
    const source = [reagent('a', 'hcl', 50, 0.5), reagent('b', 'naoh', 50, 0.5)];
    const outcome = transferBetweenVessels({ source, destination: [], amountML: 25, destinationCapacityML: 250, createUid: ids() });
    expect(outcome.source.map((item) => item.amount)).toEqual([37.5, 37.5]);
    expect(outcome.destination.map((item) => item.amount)).toEqual([12.5, 12.5]);
    expect(outcome.destination.map((item) => item.concentration)).toEqual([0.5, 0.5]);
    expect(outcome.sourceVolumeAfterML).toBeCloseTo(75, 8);
    expect(outcome.destinationVolumeAfterML).toBeCloseTo(25, 8);
    const delta = transferConservationDelta(source, [], outcome.source, outcome.destination);
    expect(delta.massG).toBeCloseTo(0, 8);
    expect(delta.volumeML).toBeCloseTo(0, 8);
    expect(delta.moles).toBeCloseTo(0, 8);
  });

  it('combines identical solutions using amount-weighted concentration', () => {
    const destination = [reagent('old', 'hcl', 25, 0.2)];
    const incoming = [reagent('new', 'hcl', 50, 0.5)];
    const combined = combineReagentLists(destination, incoming);
    expect(combined).toHaveLength(1);
    expect(combined[0].amount).toBe(75);
    expect(combined[0].concentration).toBeCloseTo(0.4, 10);
    expect(combined[0].uid).toBe('old');
    const outcome = transferBetweenVessels({ source: incoming, destination, amountML: 50, destinationCapacityML: 250, createUid: ids() });
    expect(outcome.source).toEqual([]);
    expect(outcome.destination[0].concentration).toBeCloseTo(0.4, 10);
    expect(transferConservationDelta(incoming, destination, outcome.source, outcome.destination).moles).toBeCloseTo(0, 10);
  });

  it('conserves solid and liquid quantities under the disclosed uniform-mixture approximation', () => {
    const source = [reagent('water', 'h2o', 50), reagent('zinc', 'zn', 3)];
    const outcome = transferBetweenVessels({ source, destination: [], amountML: 10, destinationCapacityML: 20, createUid: ids() });
    expect(outcome.destination.find((item) => item.chemicalId === 'zn')?.amount).toBeGreaterThan(0);
    const delta = transferConservationDelta(source, [], outcome.source, outcome.destination);
    expect(delta.massG).toBeCloseTo(0, 8);
    expect(delta.volumeML).toBeCloseTo(0, 8);
    expect(delta.moles).toBeCloseTo(0, 8);
  });

  it('rejects empty, excessive, non-finite, and over-capacity transfers without mutating inputs', () => {
    const source = [reagent('a', 'hcl', 50, 0.5)];
    const snapshot = structuredClone(source);
    expect(() => transferBetweenVessels({ source, destination: [], amountML: 0, destinationCapacityML: 250, createUid: ids() })).toThrow(/greater than zero/);
    expect(() => transferBetweenVessels({ source, destination: [], amountML: 51, destinationCapacityML: 250, createUid: ids() })).toThrow(/exceeds/);
    expect(() => transferBetweenVessels({ source, destination: [], amountML: Number.NaN, destinationCapacityML: 250, createUid: ids() })).toThrow(/greater than zero/);
    expect(() => transferBetweenVessels({ source, destination: [], amountML: 25, destinationCapacityML: 20, createUid: ids() })).toThrow(/exceeding/);
    expect(source).toEqual(snapshot);
  });

  it('creates distinct IDs for transferred aliquots', () => {
    const source = [reagent('a', 'hcl', 50, 0.5), reagent('b', 'naoh', 50, 0.5)];
    const outcome = transferBetweenVessels({ source, destination: [], amountML: 10, destinationCapacityML: 250, createUid: ids() });
    expect(new Set(outcome.aliquot.map((item) => item.uid)).size).toBe(2);
    expect(outcome.aliquot.some((item) => ['a', 'b'].includes(item.uid))).toBe(false);
  });
});
