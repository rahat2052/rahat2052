import elementData from '../data/elements.json';
import type { ElementData } from '../types/chemistry';

export const elements = elementData as ElementData[];
export const atomicMasses: Record<string, number> = Object.fromEntries(elements.map((element) => [element.symbol, element.atomicMass]));
export const R_L_KPA = 8.31446261815324; // L·kPa·mol⁻¹·K⁻¹
export const KW_25C = 1.0e-14;

const subscripts: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
export const normalizeFormula = (formula: string) => formula.replace(/[₀-₉]/g, (digit) => subscripts[digit]).replace(/\s/g, '');

/** Parse neutral chemical formulae, including nested groups and hydrate dots. */
export function parseFormula(formula: string): Record<string, number> {
  const normalized = normalizeFormula(formula)
    .replace(/\((?:aq|s|l|g)\)$/i, '')
    .replace(/[↓↑]/g, '');
  if (!normalized) throw new Error('Enter a chemical formula.');

  const parseSegment = (source: string): Record<string, number> => {
    let index = 0;
    const leading = source.match(/^\d+/)?.[0];
    const multiplier = leading ? Number(leading) : 1;
    if (leading) index = leading.length;

    const parseGroup = (closing?: string): Record<string, number> => {
      const counts: Record<string, number> = {};
      const add = (symbol: string, count: number) => { counts[symbol] = (counts[symbol] ?? 0) + count; };
      while (index < source.length) {
        const char = source[index];
        if (closing && char === closing) { index += 1; return counts; }
        if (char === '(' || char === '[') {
          const close = char === '(' ? ')' : ']';
          index += 1;
          const group = parseGroup(close);
          const number = source.slice(index).match(/^\d+/)?.[0];
          if (number) index += number.length;
          const times = number ? Number(number) : 1;
          Object.entries(group).forEach(([symbol, count]) => add(symbol, count * times));
          continue;
        }
        if (/[A-Z]/.test(char)) {
          let symbol = char;
          index += 1;
          while (index < source.length && /[a-z]/.test(source[index])) { symbol += source[index]; index += 1; }
          if (!atomicMasses[symbol]) throw new Error(`Unknown element symbol “${symbol}”.`);
          const number = source.slice(index).match(/^\d+/)?.[0];
          if (number) index += number.length;
          add(symbol, number ? Number(number) : 1);
          continue;
        }
        throw new Error(`Cannot parse “${source}” near “${source.slice(index)}”. Use neutral formulae such as Ca(OH)2.`);
      }
      if (closing) throw new Error(`Missing ${closing} in “${source}”.`);
      return counts;
    };

    const result = parseGroup();
    if (index < source.length) throw new Error(`Unexpected “${source[index]}” in formula.`);
    return Object.fromEntries(Object.entries(result).map(([symbol, count]) => [symbol, count * multiplier]));
  };

  const parts = normalized.split(/[·*]/);
  const total: Record<string, number> = {};
  parts.forEach((part) => {
    const counts = parseSegment(part);
    Object.entries(counts).forEach(([symbol, count]) => { total[symbol] = (total[symbol] ?? 0) + count; });
  });
  return total;
}

export function molarMass(formula: string): number {
  return Object.entries(parseFormula(formula)).reduce((mass, [symbol, count]) => mass + atomicMasses[symbol] * count, 0);
}

export const massToMoles = (massG: number, molarMassG: number) => {
  if (massG < 0 || molarMassG <= 0) throw new Error('Mass must be ≥ 0 and molar mass must be > 0.');
  return massG / molarMassG;
};
export const solutionMoles = (volumeML: number, molarity: number) => {
  if (volumeML < 0 || molarity < 0) throw new Error('Volume and concentration must be non-negative.');
  return (volumeML / 1000) * molarity;
};
export const molarity = (moles: number, volumeML: number) => {
  if (volumeML <= 0) throw new Error('Final volume must be greater than zero.');
  return moles / (volumeML / 1000);
};
export const dilutionVolume = (c1: number, v1: number, c2: number) => {
  if (c1 <= 0 || v1 < 0 || c2 <= 0) throw new Error('Concentrations must be positive and volume non-negative.');
  if (c2 > c1) throw new Error('Dilution cannot increase concentration. Check C₁ and C₂.');
  return (c1 * v1) / c2;
};
export const dilutionConcentration = (c1: number, v1: number, v2: number) => {
  if (v2 <= 0) throw new Error('Final volume must be greater than zero.');
  return (c1 * v1) / v2;
};
export const percentYield = (actual: number, theoretical: number) => {
  if (theoretical <= 0 || actual < 0) throw new Error('Actual yield must be ≥ 0 and theoretical yield must be > 0.');
  return (actual / theoretical) * 100;
};
export const phFromHydrogen = (concentration: number) => {
  if (concentration <= 0) throw new Error('Hydrogen-ion concentration must be positive.');
  return -Math.log10(concentration);
};
export const pohFromHydroxide = (concentration: number) => {
  if (concentration <= 0) throw new Error('Hydroxide concentration must be positive.');
  return -Math.log10(concentration);
};
export const weakAcidHydrogen = (concentration: number, ka: number) => {
  if (concentration < 0 || ka <= 0) throw new Error('Concentration must be ≥ 0 and Ka must be > 0.');
  if (concentration === 0) return 0;
  return (-ka + Math.sqrt(ka * ka + 4 * ka * concentration)) / 2;
};
export const weakBaseHydroxide = (concentration: number, kb: number) => weakAcidHydrogen(concentration, kb);
export const idealGasVolumeML = (moles: number, temperatureC: number, pressureKPA = 101.325) => {
  if (moles < 0 || temperatureC <= -273.15 || pressureKPA <= 0) throw new Error('Check moles, temperature, and pressure.');
  return moles * R_L_KPA * (temperatureC + 273.15) / pressureKPA * 1000;
};

export function solveGasLaw(values: { pressure?: number; volume?: number; moles?: number; temperature?: number }, unknown: 'pressure' | 'volume' | 'moles' | 'temperature') {
  const v = { ...values };
  if (unknown === 'pressure') {
    if (!v.volume || !v.moles || !v.temperature) throw new Error('V, n, and T are required.');
    return v.moles * R_L_KPA * v.temperature / v.volume;
  }
  if (unknown === 'volume') {
    if (!v.pressure || !v.moles || !v.temperature) throw new Error('P, n, and T are required.');
    return v.moles * R_L_KPA * v.temperature / v.pressure;
  }
  if (unknown === 'moles') {
    if (!v.pressure || !v.volume || !v.temperature) throw new Error('P, V, and T are required.');
    return v.pressure * v.volume / (R_L_KPA * v.temperature);
  }
  if (!v.pressure || !v.volume || !v.moles) throw new Error('P, V, and n are required.');
  return v.pressure * v.volume / (v.moles * R_L_KPA);
}

class Fraction {
  constructor(public n: number, public d = 1) {
    if (d === 0) throw new Error('Zero denominator.');
    if (d < 0) { this.n = -this.n; this.d = -this.d; }
    const divisor = Fraction.gcd(Math.abs(this.n), Math.abs(this.d)) || 1;
    this.n /= divisor; this.d /= divisor;
  }
  static gcd(a: number, b: number): number { return b ? Fraction.gcd(b, a % b) : a; }
  add(other: Fraction) { return new Fraction(this.n * other.d + other.n * this.d, this.d * other.d); }
  sub(other: Fraction) { return this.add(new Fraction(-other.n, other.d)); }
  mul(other: Fraction) { return new Fraction(this.n * other.n, this.d * other.d); }
  div(other: Fraction) { return new Fraction(this.n * other.d, this.d * other.n); }
  neg() { return new Fraction(-this.n, this.d); }
  get zero() { return this.n === 0; }
  value() { return this.n / this.d; }
}

/**
 * Algebraic balancer for neutral formulae. It solves the atom-conservation nullspace.
 * Charged ionic equations and multiple simultaneous independent reactions are rejected.
 */
export function balanceEquation(input: string): { equation: string; coefficients: number[]; warning: string } {
  const sides = input.split(/→|->|=/).map((side) => side.trim());
  if (sides.length !== 2 || sides.some((side) => !side)) throw new Error('Use one arrow, for example: H2 + O2 -> H2O.');
  const rawSpecies = sides.map((side) => side.split('+').map((item) => item.trim()).filter(Boolean));
  if (rawSpecies.some((side) => side.length === 0)) throw new Error('Both sides need at least one formula.');
  const formulas = rawSpecies.flat().map((formula) => formula.replace(/^\d+(?=[A-Z(])/, '').replace(/[↓↑]/g, ''));
  const parsed = formulas.map(parseFormula);
  const symbols = [...new Set(parsed.flatMap((counts) => Object.keys(counts)))].sort();
  const speciesCount = formulas.length;
  const reactantCount = rawSpecies[0].length;
  const matrix = symbols.map((symbol) => formulas.map((_, column) => {
    const count = parsed[column][symbol] ?? 0;
    return new Fraction(column < reactantCount ? count : -count);
  }));

  let row = 0;
  const pivots: number[] = [];
  for (let column = 0; column < speciesCount && row < matrix.length; column += 1) {
    let pivot = row;
    while (pivot < matrix.length && matrix[pivot][column].zero) pivot += 1;
    if (pivot === matrix.length) continue;
    [matrix[row], matrix[pivot]] = [matrix[pivot], matrix[row]];
    const divisor = matrix[row][column];
    matrix[row] = matrix[row].map((value) => value.div(divisor));
    for (let other = 0; other < matrix.length; other += 1) {
      if (other === row || matrix[other][column].zero) continue;
      const factor = matrix[other][column];
      matrix[other] = matrix[other].map((value, index) => value.sub(factor.mul(matrix[row][index])));
    }
    pivots.push(column);
    row += 1;
  }
  const free = Array.from({ length: speciesCount }, (_, index) => index).filter((index) => !pivots.includes(index));
  if (free.length !== 1) {
    throw new Error(free.length > 1
      ? 'This system has multiple independent balances. Split simultaneous reactions into separate equations.'
      : 'No non-zero balance was found. Check the formulas and arrow.');
  }
  const freeColumn = free[0];
  const solution = Array.from({ length: speciesCount }, () => new Fraction(0));
  solution[freeColumn] = new Fraction(1);
  pivots.forEach((column, index) => { solution[column] = matrix[index][freeColumn].neg(); });
  if (solution.every((value) => value.n < 0)) solution.forEach((value, index) => { solution[index] = value.neg(); });
  if (solution.some((value) => value.n <= 0)) throw new Error('The formulas do not give a physically meaningful positive coefficient balance.');

  const lcm = (a: number, b: number) => a * b / Fraction.gcd(a, b);
  const denominator = solution.map((value) => value.d).reduce(lcm, 1);
  let integers = solution.map((value) => value.n * (denominator / value.d));
  const divisor = integers.map(Math.abs).reduce(Fraction.gcd);
  integers = integers.map((value) => value / divisor);
  const balancedSides = rawSpecies.map((side, sideIndex) => side.map((original, index) => {
    const flatIndex = sideIndex === 0 ? index : reactantCount + index;
    const coefficient = integers[flatIndex];
    const formula = formulas[flatIndex];
    return `${coefficient > 1 ? coefficient : ''}${formula}`;
  }).join(' + '));
  return {
    equation: `${balancedSides[0]} → ${balancedSides[1]}`,
    coefficients: integers,
    warning: 'Atom balance is algebraic. Net charge is not parsed; review ionic equations and states separately.',
  };
}
