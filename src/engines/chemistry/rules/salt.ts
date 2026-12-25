/**
 * Salt-formula construction from ion charges (Phase 1 rule engine).
 *
 * The cation/anion amounts follow from the charge least-common-multiple:
 *   Ca²⁺ + Cl⁻  → g = gcd(2,1) = 1 → nCat = 1/1, nAn = 2/1 → CaCl₂
 *   Al³⁺ + SO₄²⁻ → g = gcd(3,2) = 1 → nCat = 2,   nAn = 3 → Al₂(SO₄)₃
 * Polyatomic ions get parentheses when their count exceeds one.
 *
 * Two pairs do not follow the cation-first pattern and are written the way the
 * inventory writes them, so a formed product is recognised as that chemical:
 *   H⁺ + OH⁻ → H2O, and M⁺ + CH3COO⁻ → CH3COOM (CH3COONa, CH3COOH …).
 */
import type { IonSpec } from "@/domain/types";

/** Polyatomic ions that need parentheses when subscripted. */
const POLYATOMIC = new Set([
  "OH",
  "NO3",
  "NO2",
  "SO4",
  "SO3",
  "CO3",
  "HCO3",
  "NH4",
  "PO4",
  "CH3COO",
]);

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export interface SaltFormula {
  /** Neutral salt formula, e.g. "CaCl2", "Al2(SO4)3". */
  formula: string;
  /** Cation formula units per salt formula unit. */
  nCat: number;
  /** Anion formula units per salt formula unit. */
  nAn: number;
}

/**
 * Build the neutral salt formula for a cation/anion pair.
 * Returns null when charges are missing or of the same sign.
 */
export function buildSaltFormula(cation: IonSpec, anion: IonSpec): SaltFormula | null {
  const catQ = Math.abs(cation.charge);
  const anQ = Math.abs(anion.charge);
  if (!catQ || !anQ) return null;
  if ((cation.charge > 0) === (anion.charge > 0)) return null;
  const g = gcd(catQ, anQ);
  const nCat = anQ / g;
  const nAn = catQ / g;

  if (cation.sym === "H" && anion.sym === "OH") return { formula: "H2O", nCat: 1, nAn: 1 };
  if (anion.sym === "CH3COO" && nCat === 1 && nAn === 1) {
    return { formula: `CH3COO${cation.sym}`, nCat, nAn };
  }

  const cat =
    nCat > 1 && POLYATOMIC.has(cation.sym)
      ? `(${cation.sym})${nCat}`
      : `${cation.sym}${nCat > 1 ? nCat : ""}`;
  const an =
    nAn > 1 && POLYATOMIC.has(anion.sym)
      ? `(${anion.sym})${nAn}`
      : `${anion.sym}${nAn > 1 ? nAn : ""}`;
  return { formula: `${cat}${an}`, nCat, nAn };
}
