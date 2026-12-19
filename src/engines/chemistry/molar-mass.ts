/**
 * Molar mass computation from parsed formulas, using the element dataset.
 */
import { ELEMENT_BY_SYMBOL } from "@/data/elements";
import { parseFormula, type ParsedFormula } from "./formula";

export interface MolarMassResult {
  molarMassGmol: number;
  /** Per-element breakdown for display. */
  breakdown: Array<{ symbol: string; count: number; weight: number; subtotal: number }>;
  /** Element symbols that were not found in the dataset. */
  missing: string[];
  display: string;
}

export class MolarMassError extends Error {}

/**
 * Compute molar mass (g/mol) for a formula string.
 * Uses standard atomic weights from the element dataset.
 * Throws if an element symbol is unknown or any weight is unavailable.
 */
export function molarMass(formula: string | ParsedFormula): MolarMassResult {
  const parsed = typeof formula === "string" ? parseFormula(formula) : formula;
  const breakdown: MolarMassResult["breakdown"] = [];
  const missing: string[] = [];
  let total = 0;

  for (const [symbol, count] of Object.entries(parsed.composition)) {
    const el = ELEMENT_BY_SYMBOL[symbol];
    if (!el || el.atomicMass === null) {
      missing.push(symbol);
      continue;
    }
    const subtotal = el.atomicMass * count;
    total += subtotal;
    breakdown.push({ symbol, count, weight: el.atomicMass, subtotal });
  }

  if (missing.length > 0) {
    throw new MolarMassError(
      `Atomic weight unavailable for: ${missing.join(", ")}`,
    );
  }

  breakdown.sort((a, b) => b.subtotal - a.subtotal);
  return {
    molarMassGmol: total,
    breakdown,
    missing,
    display: parsed.display,
  };
}

/** Convenience: return just the number, throwing on error. */
export function molarMassValue(formula: string): number {
  return molarMass(formula).molarMassGmol;
}
