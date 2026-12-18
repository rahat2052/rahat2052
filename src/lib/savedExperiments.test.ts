import { describe, expect, it } from 'vitest';
import type { SavedExperiment } from '../types/chemistry';
import { filterValidSavedExperiments, isSavedExperiment, isSavedExperimentArray, mergeSavedExperiments } from './savedExperiments';

const makeSaved = (id: string, createdAt = '2026-12-18T12:00:00.000Z'): SavedExperiment => ({
  id,
  title: `Experiment ${id}`,
  createdAt,
  reagents: [{ uid: `reagent-${id}`, chemicalId: 'hcl', amount: 50, concentration: 0.5, unit: 'mL' }],
  vessel: 'beaker',
  initialTemperatureC: 25,
  result: null,
});

describe('saved experiment validation and migration', () => {
  it('accepts legacy primary-vessel records and versioned two-vessel records', () => {
    const legacy = makeSaved('legacy');
    expect(isSavedExperiment(legacy)).toBe(true);
    const versioned: SavedExperiment = {
      ...legacy,
      schemaVersion: 2,
      secondaryVessel: {
        reagents: [{ uid: 'secondary-reagent', chemicalId: 'naoh', amount: 20, concentration: 0.5, unit: 'mL' }],
        vessel: 'flask', initialTemperatureC: 30, result: null,
      },
    };
    expect(isSavedExperiment(versioned)).toBe(true);
    expect(isSavedExperimentArray([legacy, versioned])).toBe(true);
  });

  it('rejects malformed, unknown, negative, and invalid-date records instead of trusting JSON casts', () => {
    expect(isSavedExperiment(null)).toBe(false);
    expect(isSavedExperiment({ ...makeSaved('bad'), reagents: [{ uid: 'x', chemicalId: 'unknown', amount: 1, concentration: 0, unit: 'mL' }] })).toBe(false);
    expect(isSavedExperiment({ ...makeSaved('bad'), reagents: [{ uid: 'x', chemicalId: 'hcl', amount: -1, concentration: 0, unit: 'mL' }] })).toBe(false);
    expect(isSavedExperiment({ ...makeSaved('bad'), createdAt: 'not-a-date' })).toBe(false);
    expect(isSavedExperiment({ ...makeSaved('bad'), result: { pH: 7 } })).toBe(false);
    expect(isSavedExperimentArray([makeSaved('good'), null])).toBe(false);
    expect(filterValidSavedExperiments([makeSaved('good'), null, { id: 'bad' }]).map((item) => item.id)).toEqual(['good']);
    expect(filterValidSavedExperiments({ id: 'not-an-array' })).toEqual([]);
  });

  it('merges by ID with later lists winning, sorts newest first, and enforces 20 records', () => {
    const original = makeSaved('same', '2026-12-18T10:00:00.000Z');
    const updated = { ...original, title: 'Updated cache record' };
    const merged = mergeSavedExperiments([original], [updated, makeSaved('new', '2026-12-18T13:00:00.000Z')]);
    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe('new');
    expect(merged.find((item) => item.id === 'same')?.title).toBe('Updated cache record');
    const many = Array.from({ length: 25 }, (_, index) => makeSaved(`id-${index}`, new Date(Date.UTC(2026, 0, index + 1)).toISOString()));
    expect(mergeSavedExperiments(many)).toHaveLength(20);
    expect(mergeSavedExperiments(many)[0].id).toBe('id-24');
  });
});
