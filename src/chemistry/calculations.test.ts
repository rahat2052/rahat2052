import { describe, expect, it } from 'vitest';
import { balanceEquation, idealGasVolumeML, molarMass, parseFormula, dilutionVolume, percentYield, solveGasLaw } from './calculations';
import { elements } from './calculations';

describe('element reference data', () => {
  it('contains each of the 118 known elements exactly once', () => {
    expect(elements).toHaveLength(118);
    expect(new Set(elements.map((element) => element.number)).size).toBe(118);
    expect(elements.map((element) => element.number)).toEqual(Array.from({ length: 118 }, (_, index) => index + 1));
  });
  it('has electron shell counts consistent with atomic number', () => {
    elements.forEach((element) => expect(element.shells.reduce((a, b) => a + b, 0)).toBe(element.number));
  });
});

describe('formula and calculation tools', () => {
  it('parses groups, nested formulae, and hydrates', () => {
    expect(parseFormula('Ca(OH)2')).toEqual({ Ca: 1, O: 2, H: 2 });
    expect(parseFormula('CuSO4·5H2O')).toEqual({ Cu: 1, S: 1, O: 9, H: 10 });
    expect(molarMass('Ca(OH)2')).toBeCloseTo(74.0924, 4);
    expect(molarMass('CuSO4·5H2O')).toBeCloseTo(249.68, 2);
    expect(molarMass('CH3COOH')).toBeCloseTo(60.052, 3);
  });
  it('balances equations with smallest integer coefficients', () => {
    expect(balanceEquation('H2 + O2 -> H2O').coefficients).toEqual([2, 1, 2]);
    expect(balanceEquation('CH4 + O2 -> CO2 + H2O').coefficients).toEqual([1, 2, 1, 2]);
    expect(balanceEquation('Fe + CuSO4 -> FeSO4 + Cu').coefficients).toEqual([1, 1, 1, 1]);
    expect(balanceEquation('HCl + NaOH -> NaCl + H2O').equation).toBe('HCl + NaOH → NaCl + H2O');
  });
  it('rejects unsupported or impossible balancing systems', () => {
    expect(() => balanceEquation('H2 + O2 -> H2O + CO2')).toThrow();
    expect(() => balanceEquation('H2 + O2')).toThrow();
  });
  it('computes dilution, yield, and gas laws', () => {
    expect(dilutionVolume(2, 25, 0.5)).toBe(100);
    expect(percentYield(8, 10)).toBe(80);
    expect(idealGasVolumeML(1, 0, 101.325)).toBeCloseTo(22413.97, 1);
    expect(solveGasLaw({ pressure: 101.325, volume: 22.41397, temperature: 273.15 }, 'moles')).toBeCloseTo(1, 3);
  });
});
