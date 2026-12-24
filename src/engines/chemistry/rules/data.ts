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
export const GAS_ACIDS = new Set([
  "HCl",
  "HBr",
  "H2SO4",
  "HNO3",
  "CH3COOH",
  "HF",
  "H3PO4",
  "HNO2",
  "H2SO3",
]);

/**
 * Weak acids that a strong acid sets free from their salts, keyed by anion.
 * Only monoprotic acids with Ka below 10⁻³, where the transfer is complete.
 */
export const WEAK_ACID_OF: Record<string, string> = { CH3COO: "CH3COOH", F: "HF", NO2: "HNO2" };

/* Known chemistry this release does not calculate. These sets only decide
 * whether the engine says "not modeled" instead of "no reaction". */

/** Metal ions that ammonia precipitates as hydroxide or binds in a complex. */
export const AMMONIA_METALS = new Set([
  "Ag1", "Al3", "Cu2", "Fe2", "Fe3", "Mg2", "Ni2", "Pb2", "Sn2", "Zn2",
]);
/** Metal ions that carbonate or bicarbonate precipitates (partly with CO2). */
export const CARBONATE_METALS = new Set([
  "Ag1", "Al3", "Ba2", "Ca2", "Cu2", "Fe2", "Fe3", "Ni2", "Pb2", "Sn2", "Zn2",
]);
/** Hydroxides that dissolve again in an excess of strong base. */
export const AMPHOTERIC_HYDROXIDES = new Set(["Al(OH)3", "Zn(OH)2", "Pb(OH)2", "Sn(OH)2"]);
/** Metals that strong bases dissolve with release of H2. */
export const BASE_SOLUBLE_METALS = new Set(["Al", "Zn"]);
/** Acids that attack metals too, but are outside METAL_ACID_ACIDS. */
export const OTHER_METAL_ACIDS = new Set(["HF", "H3PO4", "H2SO3", "HNO2"]);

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
  "Pb2|Cl1": { solid: "PbCl2", ksp: 1.7e-5, anExp: 2, color: "white" },
  "Pb2|I1": { solid: "PbI2", ksp: 9.8e-9, anExp: 2, color: "yellow" },
  "Pb2|SO42": { solid: "PbSO4", ksp: 1.6e-8, color: "white" },
  "Pb2|OH1": { solid: "Pb(OH)2", ksp: 1.2e-15, anExp: 2, color: "white" },
  "Ba2|SO42": { solid: "BaSO4", ksp: 1.1e-10, color: "white" },
  "Ba2|CO32": { solid: "BaCO3", ksp: 5.1e-9, color: "white" },
  "Ca2|CO32": { solid: "CaCO3", ksp: 3.3e-9, color: "white" },
  "Ca2|OH1": { solid: "Ca(OH)2", ksp: 5.5e-6, anExp: 2, color: "white" },
  "Mg2|OH1": { solid: "Mg(OH)2", ksp: 1.8e-11, anExp: 2, color: "white" },
  "Al3|OH1": { solid: "Al(OH)3", ksp: 1.3e-33, anExp: 3, color: "white" },
  "Fe3|OH1": { solid: "Fe(OH)3", ksp: 4.0e-38, anExp: 3, color: "brown" },
  "Fe2|OH1": { solid: "Fe(OH)2", ksp: 4.9e-17, anExp: 2, color: "green" },
  "Cu2|OH1": { solid: "Cu(OH)2", ksp: 2.2e-20, anExp: 2, color: "blue" },
  "Ni2|OH1": { solid: "Ni(OH)2", ksp: 5.5e-16, anExp: 2, color: "green" },
};

/** The same table keyed by the solid's formula ("AgCl" → its entry). */
export const KSP_BY_SOLID: Record<string, KspEntry> = Object.fromEntries(
  Object.values(KSP_TABLE).map((e) => [e.solid, e]),
);

/**
 * Below this Ksp a solid counts as insoluble: it stays at the bottom of the
 * vessel and is not treated as dissolved. PbCl2 and Ca(OH)2 are above it —
 * they dissolve noticeably (≈1 and ≈0.2 g per 100 g of water).
 */
export const INSOLUBLE_KSP = 1e-7;

/**
 * Solubility of salts and hydroxides at 25 °C in g per 100 g of water, keyed
 * by cation then anion (source id `s6-solubility-25c`, docs/DATA_SOURCES.md).
 * 0 = poorly soluble (< 0.1 g). A missing entry means "not on record", never
 * "insoluble". Measured at another temperature: Ag acetate, Zn acetate, Pb
 * acetate and Fe2(SO4)3 at 20 °C, SnSO4 at 19 °C, SnCl2 at 10 °C, ammonium
 * acetate at 4 °C, SnBr2 at 0 °C.
 */
export const SOLUBILITY_25C: Record<string, Record<string, number>> = {
  Ag1: { Cl: 0, Br: 0, I: 0, NO3: 234, CH3COO: 1.0, SO3: 0, SO4: 0.8, CO3: 0, PO4: 0, OH: 0 },
  Al3: { Cl: 45.1, NO3: 68.9, SO4: 38.5, PO4: 0, OH: 0 },
  Ba2: { Cl: 37.0, Br: 100, I: 221, NO3: 10.3, CH3COO: 79.2, SO3: 0, SO4: 0, CO3: 0, PO4: 0, OH: 4.9 },
  Ca2: { Cl: 81.3, Br: 156, I: 215, NO3: 144, CH3COO: 34.7, SO3: 0, SO4: 0.2, CO3: 0, PO4: 0, OH: 0.2 },
  Cu2: { Cl: 75.7, Br: 126, NO3: 145, CH3COO: 6.8, SO3: 0, SO4: 22, CO3: 0, PO4: 0, OH: 0 },
  Fe2: { Cl: 65.0, Br: 120, NO3: 87.5, SO3: 0, SO4: 29.5, CO3: 0, PO4: 0, OH: 0 },
  Fe3: { Cl: 91.2, Br: 455, NO3: 87.2, SO4: 440, PO4: 0, OH: 0 },
  K1: { Cl: 35.5, Br: 67.8, I: 148, NO3: 38.3, CH3COO: 269, SO3: 106, SO4: 12.0, CO3: 111, PO4: 106, OH: 121 },
  Mg2: { Cl: 56.0, Br: 102, I: 146, NO3: 71.2, CH3COO: 65.6, SO3: 0.5, SO4: 35.7, CO3: 0, PO4: 0, OH: 0 },
  NH41: { Cl: 39.5, Br: 78.3, I: 178, NO3: 213, CH3COO: 148, SO3: 64.2, SO4: 76.4, PO4: 18.3 },
  Na1: { Cl: 36.0, Br: 94.6, I: 184, NO3: 91.2, CH3COO: 50.4, SO3: 30.7, SO4: 28.1, CO3: 30.7, PO4: 14.4, OH: 100 },
  Pb2: { Cl: 1.1, Br: 1.0, I: 0.1, NO3: 59.7, CH3COO: 44.3, SO3: 0, SO4: 0, CO3: 0, PO4: 0, OH: 0 },
  Sn2: { Cl: 178, Br: 85, I: 0.98, SO4: 18.8, OH: 0 },
  Zn2: { Cl: 408, Br: 488, I: 438, NO3: 120, CH3COO: 30.0, SO3: 0.2, SO4: 57.7, CO3: 0, PO4: 0, OH: 0 },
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
  NaF: { kind: "basic", kb: 1.5e-11, per: 1 }, // Kw / Ka(HF) = 1e-14 / 6.6e-4
  Na3PO4: { kind: "basic", kb: 2.1e-2, per: 1 },
  // amphoterics with the classic (pKa1+pKa2)/2 pH
  NaHCO3: { kind: "amphoteric", pka1: 6.35, pka2: 10.33 },
};

/**
 * Hydrolysis constants per ion, for salts without an entry of their own above
 * (CH3COOK, Cu(NO3)2 …). Kb = Kw / Ka of the acid the anion belongs to; the
 * metal-ion Ka values are the approximate aquo-ion constants used above.
 */
export const ANION_KB: Record<string, number> = {
  CH3COO: 5.6e-10,
  F: 1.5e-11,
  NO2: 2.5e-11,
  SO3: 1.6e-7,
  CO3: 2.1e-4,
  PO4: 2.1e-2,
};
export const CATION_KA: Record<string, number> = {
  NH41: 5.6e-10,
  Al3: 1.4e-5,
  Fe3: 6.3e-3,
  Fe2: 3.2e-10,
  Zn2: 1.6e-10,
  Cu2: 1.0e-8,
  Ni2: 1.0e-10,
};
