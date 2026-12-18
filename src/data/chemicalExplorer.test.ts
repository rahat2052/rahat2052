import { describe, expect, it } from 'vitest';
import { parseFormula } from '../chemistry/calculations';
import { chemicals } from './chemicals';
import { chemicalExplorerEntries, chemicalMatches, experimentsForChemical, reactionsForChemical } from './chemicalExplorer';

describe('Chemical Explorer records', () => {
  it('contains each bench substance once with honest source states', () => {
    expect(chemicalExplorerEntries).toHaveLength(chemicals.length);
    expect(new Set(chemicalExplorerEntries.map((chemical) => chemical.id)).size).toBe(chemicals.length);
    for (const chemical of chemicalExplorerEntries) {
      expect(chemical.sources.some((source) => source.status === 'editorial-review-required')).toBe(true);
      expect(chemical.sources.some((source) => source.status === 'external-lookup-not-imported')).toBe(true);
      expect(() => parseFormula(chemical.formula), chemical.id).not.toThrow();
    }
  });

  it('searches names, formulae, IDs, and common names case-insensitively', () => {
    expect(chemicalMatches(chemicalExplorerEntries.find((chemical) => chemical.id === 'acetic-acid')!, 'ETHANOIC')).toBe(true);
    expect(chemicalMatches(chemicalExplorerEntries.find((chemical) => chemical.id === 'nahco3')!, 'baking soda')).toBe(true);
    expect(chemicalMatches(chemicalExplorerEntries.find((chemical) => chemical.id === 'hcl')!, 'hcl')).toBe(true);
    expect(chemicalMatches(chemicalExplorerEntries[0], 'not-a-real-chemical')).toBe(false);
  });

  it('derives only real reaction and experiment links', () => {
    for (const chemical of chemicalExplorerEntries) {
      for (const { rule, role } of reactionsForChemical(chemical.id)) {
        const participants = role === 'reactant' ? rule.reactants : rule.products;
        expect(participants.some((item) => item.id === chemical.id), `${chemical.id}/${rule.id}`).toBe(true);
      }
      for (const experiment of experimentsForChemical(chemical.id)) {
        expect(experiment.chemicals).toContain(chemical.id);
      }
    }
    expect(reactionsForChemical('hcl').some(({ rule }) => rule.id === 'hcl-naoh')).toBe(true);
    expect(experimentsForChemical('hcl').some((experiment) => experiment.id === 'neutralization')).toBe(true);
  });
});
