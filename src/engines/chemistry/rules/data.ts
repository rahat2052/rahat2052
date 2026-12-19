/**
 * Sourced numeric tables for the Phase 1 rule engine.
 *
 * - Activity series: standard reduction potentials E°(Mⁿ⁺/M) at 25 °C, 1 M
 *   (CRC Handbook–style values). Used for metal–acid (E° < 0) and
 *   single-displacement (E° of metal < E° of salt cation) decisions.
 * - Ksp table: solubility products at ~25 °C for the precipitation rule.
 *   Last-digit literature variance exists for several hydroxides — flagged
 *   in the reaction limitations shown to the user.
 * - Hydrolysis table: formula-keyed acid/base behaviour for product salts
 *   that have no CompoundRecord (or whose record does not carry Ka/Kb).
 */

/** E°(Mⁿ⁺/M) in volts, keyed by `${sym}${charge}` (charge positive int). */
export const ACTIVITY_E0: Record<string, number> = {
  Li1: -3.04,
  K1: -2.93,
  Ba2: -2.9,
  Ca2: -2.87,
  Na1: -2.71,
  Mg2: -2.37,
  Al3: -1.66,
  Zn2: -0.76,
  Fe2: -0.44,
  Ni2: -0.25,
  Sn2: -0.14,
  Pb2: -0.13,
  H1: 0.0,
  Cu2: 0.34,
  Ag1: 0.8,
};

/** Alkali metals: violent with water — routed to the honest fallback. */
export const ALKALI = new Set(["Li", "K", "Na"]);

/**
 * Metals that may take part in single displacement. Calcium is excluded:
 * it reacts with water itself, so a salt-solution displacement would be
 * misleading. Alkali metals never reach this rule (not-modeled guard).
 */
export const DISPLACEMENT_METALS = new Set(["Mg", "Al", "Zn", "Fe", "Ni", "Sn", "Pb", "Cu"]);

/** Acids allowed for the metal → H₂ rule (dilute, non-oxidising only). */
export const METAL_ACID_ACIDS = new Set(["HCl", "HBr", "H2SO4", "CH3COOH"]);

/** Carbonate + acid → CO₂: acid formulas allowed in this pathway. */
export const GAS_ACIDS = new Set(["HCl", "HBr", "H2SO4", "HNO3", "CH3COOH", "HF", "H3PO4"]);

/** Alkali metals that are modelled with cold water (metal–water rule). */
export const WATER_METALS = new Set(["Na", "Ca"]);

export interface KspEntry {
  /** Solid product formula, e.g. "PbI2". */
  solid: string;
  /** Solubility product at ~25 °C. */
  ksp: number;
  /** Cation exponent in Q (default 1). */
  catExp?: number;
  /** Anion exponent in Q (default 1). */
  anExp?: number;
  /** Observation key + visual colour for the precipitate. */
  color: "white" | "blue" | "brown" | "yellow" | "green";
}

/**
 * Ksp table keyed by `${cationSym}${|charge|}|${anionSym}${|charge|}`.
 * Amphoteric hydroxides (Zn(OH)₂, Sn(OH)₂, Pb? amphoteric) and fluorides /
 * phosphates are intentionally absent — they need side reactions this
 * release does not model, so those pairs fall through to the honest
 * no-reaction path instead of a wrong precipitate.
 */
export const KSP_TABLE: Record<string, KspEntry> = {
  "Ag1|Cl1": { solid: "AgCl", ksp: 1.8e-10, color: "white" },
  "Ag1|Br1": { solid: "AgBr", ksp: 5.0e-13, color: "yellow" },
  "Ag1|I1": { solid: "AgI", ksp: 8.5e-17, color: "yellow" },
  "Ag1|CO32": { solid: "Ag2CO3", ksp: 8.5e-12, catExp: 2, color: "yellow" },
  "Pb2|Cl1": { solid: "PbCl2", ksp: 1.7e-5, color: "white" },
  "Pb2|I1": { solid: "PbI2", ksp: 9.8e-9, anExp: 2, color: "yellow" },
  "Pb2|SO42": { solid: "PbSO4", ksp: 1.6e-8, color: "white" },
  "Pb2|OH1": { solid: "Pb(OH)2", ksp: 1.2e-15, anExp: 2, color: "white" },
  "Ba2|SO42": { solid: "BaSO4", ksp: 1.1e-10, color: "white" },
  "Ba2|CO31": { solid: "BaCO3", ksp: 5.1e-9, color: "white" },
  "Ca2|CO31": { solid: "CaCO3", ksp: 3.3e-9, color: "white" },
  "Ca2|OH1": { solid: "Ca(OH)2", ksp: 5.5e-6, anExp: 2, color: "white" },
  "Mg2|OH1": { solid: "Mg(OH)2", ksp: 1.8e-11, anExp: 2, color: "white" },
  "Al3|OH1": { solid: "Al(OH)3", ksp: 1.3e-33, anExp: 3, color: "white" },
  "Fe3|OH1": { solid: "Fe(OH)3", ksp: 4.0e-38, anExp: 3, color: "brown" },
  "Fe2|OH1": { solid: "Fe(OH)2", ksp: 4.9e-17, anExp: 2, color: "green" },
  "Cu2|OH1": { solid: "Cu(OH)2", ksp: 2.2e-20, anExp: 2, color: "blue" },
  "Ni2|OH1": { solid: "Ni(OH)2", ksp: 5.5e-16, anExp: 2, color: "green" },
};

/** Precipitate visual colours for generated reactions (curated uses white/blue). */
export const PRECIPITATE_COLOR_HEX: Record<string, string> = {
  white: "#f2f2f2",
  blue: "#4aa3c7",
  brown: "#9c6b3f",
  yellow: "#e6c453",
  green: "#74b58a",
};

export type HydrolysisEntry =
  | { kind: "acidic"; ka: number; per: number }
  | { kind: "basic"; kb: number; per: number }
  | { kind: "amphoteric"; pka1: number; pka2: number };

/**
 * Aqueous-phase behaviour of product salts keyed by formula.
 * `per` = number of hydrolysing ions per formula unit.
 * Aquo-ion constants (Zn²⁺, Fe²⁺, Ni²⁺, Cu²⁺, Al³⁺, Fe³⁺) are approximate
 * pKa values — stated as assumptions in the pH model output.
 */
export const HYDROLYSIS: Record<string, HydrolysisEntry> = {
  // acidic metal-ion hydrolysis (M(H2O)ₙ ⇌ M(OH)… + H⁺)
  AlCl3: { kind: "acidic", ka: 1.4e-5, per: 1 },
  "Al2(SO4)3": { kind: "acidic", ka: 1.4e-5, per: 2 },
  "Al(NO3)3": { kind: "acidic", ka: 1.4e-5, per: 1 },
  AlBr3: { kind: "acidic", ka: 1.4e-5, per: 1 },
  ZnCl2: { kind: "acidic", ka: 1.6e-10, per: 1 },
  ZnSO4: { kind: "acidic", ka: 1.6e-10, per: 1 },
  "Zn(CH3COO)2": { kind: "acidic", ka: 1.6e-10, per: 1 },
  FeCl2: { kind: "acidic", ka: 3.2e-10, per: 1 },
  FeSO4: { kind: "acidic", ka: 3.2e-10, per: 1 },
  NiCl2: { kind: "acidic", ka: 1.0e-10, per: 1 },
  NiSO4: { kind: "acidic", ka: 1.0e-10, per: 1 },
  CuSO4: { kind: "acidic", ka: 1.0e-8, per: 1 },
  FeCl3: { kind: "acidic", ka: 6.3e-3, per: 1 },
  "Fe2(SO4)3": { kind: "acidic", ka: 6.3e-3, per: 2 },
  // anion hydrolysis (weak bases)
  NaF: { kind: "basic", kb: 1.5e-10, per: 1 },
  Na3PO4: { kind: "basic", kb: 2.1e-2, per: 1 },
  // amphoterics with the classic (pKa1+pKa2)/2 pH
  NaHCO3: { kind: "amphoteric", pka1: 6.35, pka2: 10.33 },
};
