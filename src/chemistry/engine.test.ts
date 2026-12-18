import { describe, expect, it } from 'vitest';
import { chemicalRegistry, getChemical } from '../data/chemicals';
import { reactionRules } from '../data/reactions';
import type { Reagent } from '../types/chemistry';
import { parseFormula } from './calculations';
import { molesForReagent, simulateReaction } from './engine';

let uid = 0;
const r = (chemicalId: string, amount: number, concentration = 0.5, unit: 'mL' | 'g' = 'mL'): Reagent => ({
  uid: `test-${uid++}`, chemicalId, amount, concentration, unit: getChemical(chemicalId).form === 'solid' ? 'g' : unit,
});
const amount = (result: ReturnType<typeof simulateReaction>, id: string) => result.finalSpecies.find((species) => species.chemicalId === id)?.moles ?? 0;
const product = (result: ReturnType<typeof simulateReaction>, id: string) => result.products.find((item) => item.chemicalId === id)?.moles ?? 0;

describe('reaction data conservation', () => {
  it.each(reactionRules.map((rule) => [rule.id, rule] as const))('%s conserves every element', (_id, rule) => {
    const totals = (participants: typeof rule.reactants) => participants.reduce<Record<string, number>>((atoms, participant) => {
      const counts = parseFormula(getChemical(participant.id).formula);
      Object.entries(counts).forEach(([symbol, count]) => { atoms[symbol] = (atoms[symbol] ?? 0) + count * participant.coefficient; });
      return atoms;
    }, {});
    expect(totals(rule.products)).toEqual(totals(rule.reactants));
  });
  it.each(reactionRules.map((rule) => [rule.id, rule] as const))('%s conserves mass within data rounding', (_id, rule) => {
    const mass = (participants: typeof rule.reactants) => participants.reduce((sum, item) => sum + item.coefficient * getChemical(item.id).molarMass, 0);
    expect(mass(rule.products)).toBeCloseTo(mass(rule.reactants), 1);
  });
});

describe('quantity-based reaction engine', () => {
  it('neutralizes equal moles of HCl and NaOH to pH 7', () => {
    const result = simulateReaction([r('hcl', 50), r('naoh', 50)]);
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].extent).toBeCloseTo(0.025, 8);
    expect(result.steps[0].limitingReagents).toEqual(['hcl', 'naoh']);
    expect(product(result, 'nacl')).toBeCloseTo(0.025, 8);
    expect(result.pH).toBeCloseTo(7, 8);
    expect(result.temperatureChangeC).toBeGreaterThan(3);
    expect(result.temperatureChangeC).toBeLessThan(3.6);
  });
  it('applies the overall CaCO3 equation at an exact acid/carbonate tie', () => {
    const carbonateMoles = molesForReagent(r('caco3', 3, 0, 'g'));
    const acidVolume = carbonateMoles * 2 / 0.5 * 1000;
    const result = simulateReaction([r('caco3', 3, 0, 'g'), r('hcl', acidVolume, 0.5)]);
    expect(result.steps).toHaveLength(1);
    expect(result.steps[0].limitingReagents).toEqual(['caco3', 'hcl']);
    expect(product(result, 'co2')).toBeCloseTo(carbonateMoles, 8);
  });
  it('uses the overall 1:2 sulfuric acid equation only when sufficient base is present', () => {
    const result = simulateReaction([r('h2so4', 25, 0.25), r('naoh', 50, 0.25)]);
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].extent).toBeCloseTo(result.steps[1].extent, 8);
    expect(result.overallEquation).toContain('2NaOH');
    expect(result.overallEquation).toContain('Na₂SO₄');
    expect(amount(result, 'nahso4')).toBe(0);
    expect(product(result, 'na2so4')).toBeCloseTo(0.00625, 8);
  });
  it('retains hydrogen sulfate when sulfuric acid has only one equivalent of base', () => {
    const result = simulateReaction([r('h2so4', 25, 0.25), r('naoh', 25, 0.25)]);
    expect(result.steps).toHaveLength(1);
    expect(amount(result, 'nahso4')).toBeCloseTo(0.00625, 8);
    expect(product(result, 'na2so4')).toBe(0);
  });
  it('shows a sulfate buffer at intermediate base stoichiometry', () => {
    const result = simulateReaction([r('h2so4', 25, 0.25), r('naoh', 37.5, 0.25)]);
    expect(result.steps).toHaveLength(2);
    expect(amount(result, 'nahso4')).toBeCloseTo(0.003125, 8);
    expect(amount(result, 'na2so4')).toBeCloseTo(0.003125, 8);
    expect(result.pH).toBeCloseTo(1.92, 5);
  });
  it('uses HCl as limiting reagent for zinc and calculates hydrogen', () => {
    const zinc = r('zn', 3, 0, 'g');
    const result = simulateReaction([zinc, r('hcl', 50)]);
    expect(result.steps[0].limitingReagent).toBe('hcl');
    expect(result.steps[0].extent).toBeCloseTo(0.0125, 8);
    expect(product(result, 'h2')).toBeCloseTo(0.0125, 8);
    expect(result.gasVolumeML).toBeGreaterThan(250);
    expect(amount(result, 'zn')).toBeCloseTo(molesForReagent(zinc) - 0.0125, 8);
  });
  it('forms silver chloride precipitate with limiting silver nitrate', () => {
    const result = simulateReaction([r('agno3', 25, 0.2), r('nacl', 50)]);
    expect(result.steps[0].limitingReagent).toBe('agno3');
    expect(product(result, 'agcl')).toBeCloseTo(0.005, 8);
    expect(result.products.find((item) => item.chemicalId === 'agcl')?.isPrecipitate).toBe(true);
    expect(result.precipitateMoles).toBeCloseTo(0.005, 8);
  });
  it('forms copper hydroxide and tracks excess strong base', () => {
    const result = simulateReaction([r('cuso4', 50, 0.2), r('naoh', 50)]);
    expect(product(result, 'cuoh2')).toBeCloseTo(0.01, 8);
    expect(amount(result, 'naoh')).toBeCloseTo(0.005, 8);
    expect(result.pH).toBeCloseTo(12.699, 2);
  });
  it('models iron displacement as copper deposition', () => {
    const result = simulateReaction([r('fe', 3, 0, 'g'), r('cuso4', 50, 0.2)]);
    expect(product(result, 'cu')).toBeCloseTo(0.01, 8);
    expect(result.products.find((item) => item.chemicalId === 'cu')?.isDeposition).toBe(true);
    expect(amount(result, 'cuso4')).toBe(0);
  });
  it('derives the overall sodium carbonate equation across two steps', () => {
    const result = simulateReaction([r('na2co3', 50, 0.25), r('hcl', 50)]);
    expect(result.steps).toHaveLength(2);
    expect(product(result, 'co2')).toBeCloseTo(0.0125, 8);
    expect(result.overallEquation).toContain('2HCl');
    expect(result.overallEquation).toContain('CO₂');
  });
  it('does not apply the calcium carbonate overall rule when acid is limiting', () => {
    const blocked = simulateReaction([r('caco3', 3, 0, 'g'), r('hcl', 50)]);
    expect(blocked.steps).toHaveLength(0);
    expect(product(blocked, 'co2')).toBe(0);
    expect(blocked.warnings.join(' ')).toContain('Acid-limited');
    const valid = simulateReaction([r('caco3', 3, 0, 'g'), r('hcl', 100, 1)]);
    expect(valid.steps).toHaveLength(1);
    expect(product(valid, 'co2')).toBeCloseTo(molesForReagent(r('caco3', 3, 0, 'g')), 8);
  });
  it('blocks hazardous hypochlorite mixtures', () => {
    const result = simulateReaction([r('hcl', 50), r('naocl', 20, 0.2)]);
    expect(result.hasReaction).toBe(false);
    expect(result.steps).toHaveLength(0);
    expect(result.message).toContain('blocked');
  });
  it('does not invent products for unmatched mixtures', () => {
    const result = simulateReaction([r('cu', 3, 0, 'g'), r('hcl', 50)]);
    expect(result.steps).toHaveLength(0);
    expect(result.products).toHaveLength(0);
  });
  it('calculates weak-acid equivalence and buffer pH', () => {
    const equivalence = simulateReaction([r('acetic-acid', 50), r('naoh', 50)]);
    expect(equivalence.pH!).toBeGreaterThan(8.5);
    expect(equivalence.pH!).toBeCloseTo(9.071, 3);
    const buffer = simulateReaction([r('acetic-acid', 50), r('naoh', 25)]);
    expect(buffer.pH).toBeCloseTo(4.745, 5);
  });
});

describe('registry integrity', () => {
  it('has unique IDs and positive molar masses', () => {
    const values = Object.values(chemicalRegistry);
    expect(new Set(values.map((chemical) => chemical.id)).size).toBe(values.length);
    values.forEach((chemical) => expect(chemical.molarMass).toBeGreaterThan(0));
  });
});
