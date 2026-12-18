/**
 * Stoichiometry: mole conversions, limiting reagent, theoretical yield,
 * percentage yield, molarity and dilution calculations.
 */
import { AVOGADRO } from "@/domain/units";
import { molarMass } from "./molar-mass";
import { parseEquation, type ParsedEquation } from "./equation";

/* ----------------------- basic conversions ----------------------- */

/** moles → mass (g) */
export function molesToMass(moles: number, formula: string): number {
  return moles * molarMass(formula).molarMassGmol;
}

/** mass (g) → moles */
export function massToMoles(massG: number, formula: string): number {
  return massG / molarMass(formula).molarMassGmol;
}

/** moles → number of particles */
export function molesToParticles(moles: number): number {
  return moles * AVOGADRO;
}

/** particles → moles */
export function particlesToMoles(particles: number): number {
  return particles / AVOGADRO;
}

/* ----------------------- solutions ------------------------------- */

/** Molarity (mol/L) from moles and volume in L. */
export function molarity(moles: number, volumeL: number): number {
  if (volumeL <= 0) throw new Error("Volume must be positive");
  return moles / volumeL;
}

/** Moles of solute from molarity and volume. */
export function molesFromMolarity(concentrationM: number, volumeL: number): number {
  return concentrationM * volumeL;
}

/** Dilution: C1·V1 = C2·V2. Returns the unknown of the four given three. */
export function dilution(params: {
  c1?: number;
  v1?: number;
  c2?: number;
  v2?: number;
}): { c1?: number; v1?: number; c2?: number; v2?: number } {
  const { c1, v1, c2, v2 } = params;
  const given = [c1, v1, c2, v2].filter((x) => x !== undefined).length;
  if (given !== 3) throw new Error("Dilution requires exactly three of C1, V1, C2, V2");
  if (c1 !== undefined && v1 !== undefined && c2 !== undefined) {
    if (c2 === 0) throw new Error("C2 must be non-zero");
    return { c1, v1, c2, v2: (c1 * v1) / c2 };
  }
  if (c1 !== undefined && v1 !== undefined && v2 !== undefined) {
    if (v2 === 0) throw new Error("V2 must be non-zero");
    return { c1, v1, c2: (c1 * v1) / v2, v2 };
  }
  if (c1 !== undefined && c2 !== undefined && v2 !== undefined) {
    if (c1 === 0) throw new Error("C1 must be non-zero");
    return { c1, v1: (c2 * v2) / c1, c2, v2 };
  }
  if (v1 !== undefined && c2 !== undefined && v2 !== undefined) {
    if (c2 === 0) throw new Error("C2 must be non-zero");
    return { c1: (c2 * v2) / v1, v1, c2, v2 };
  }
  throw new Error("Insufficient valid parameters for dilution");
}

/* ----------------------- stoichiometry --------------------------- */

export interface ReactionCoefficients {
  parsed: ParsedEquation;
  reactantCoefficients: number[];
  productCoefficients: number[];
}

export interface LimitingReagentResult {
  limitingFormula: string;
  limitingMoles: number;
  excessFormula: string;
  excessMoles: number;
  /** Extent of reaction ξ in mol (moles of reaction as written). */
  extentOfReaction: number;
  /** Moles of each product formed at completion. */
  productMoles: Array<{ formula: string; moles: number }>;
  /** Unreacted moles of the excess reagent. */
  unreacted: Array<{ formula: string; moles: number }>;
}

/**
 * Determine the limiting reagent and compute completion quantities.
 * Assumes the reaction goes to completion under the stated conditions —
 * this assumption is surfaced to users in the UI.
 */
export function limitingReagent(
  rxn: ReactionCoefficients,
  reactantMoles: Record<string, number>,
): LimitingReagentResult {
  const { parsed, reactantCoefficients, productCoefficients } = rxn;

  // Map by formula string
  const ratios: Array<{ formula: string; moles: number; coeff: number; xi: number }> = [];
  parsed.reactants.forEach((s, i) => {
    const coeff = reactantCoefficients[i];
    const moles = reactantMoles[s.formula];
    if (moles === undefined || moles < 0) {
      throw new Error(`Missing or negative amount for reactant ${s.formula}`);
    }
    ratios.push({ formula: s.formula, moles, coeff, xi: moles / coeff });
  });

  // A reactant with zero moles means no reaction occurs.
  const zero = ratios.find((r) => r.moles === 0);
  if (zero) {
    return {
      limitingFormula: zero.formula,
      limitingMoles: 0,
      excessFormula: ratios.find((r) => r.formula !== zero.formula)?.formula ?? zero.formula,
      excessMoles: 0,
      extentOfReaction: 0,
      productMoles: parsed.products.map((p, i) => ({
        formula: p.formula,
        moles: 0,
      })),
      unreacted: ratios.map((r) => ({ formula: r.formula, moles: r.moles })),
    };
  }

  const limiting = ratios.reduce((a, b) => (a.xi <= b.xi ? a : b));
  const xi = limiting.xi;

  const productMoles = parsed.products.map((p, i) => ({
    formula: p.formula,
    moles: productCoefficients[i] * xi,
  }));

  const unreacted = ratios.map((r) => ({
    formula: r.formula,
    moles: r.moles - r.coeff * xi,
  }));

  const excess = ratios.find((r) => r.formula !== limiting.formula);

  return {
    limitingFormula: limiting.formula,
    limitingMoles: limiting.moles,
    excessFormula: excess?.formula ?? limiting.formula,
    excessMoles: excess ? excess.moles - excess.coeff * xi : 0,
    extentOfReaction: xi,
    productMoles,
    unreacted,
  };
}

/** Theoretical yield in grams of a target product. */
export function theoreticalYieldG(
  rxn: ReactionCoefficients,
  reactantMoles: Record<string, number>,
  productFormula: string,
): number {
  const result = limitingReagent(rxn, reactantMoles);
  const found = result.productMoles.find((p) => p.formula === productFormula);
  if (!found) throw new Error(`Product ${productFormula} not in reaction`);
  return molesToMass(found.moles, productFormula);
}

/** Percentage yield given actual yield in grams. */
export function percentageYield(actualG: number, theoreticalG: number): number {
  if (theoreticalG <= 0) throw new Error("Theoretical yield must be positive");
  return (actualG / theoreticalG) * 100;
}

/** Convenience: build ReactionCoefficients from a balanced equation string. */
export function reactionFromEquation(
  equation: string,
  reactantCoefficients: number[],
  productCoefficients: number[],
): ReactionCoefficients {
  return {
    parsed: parseEquation(equation),
    reactantCoefficients,
    productCoefficients,
  };
}
