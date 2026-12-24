/**
 * pH / pOH calculations with explicit assumptions and valid ranges.
 *
 * Models implemented (each reports its method string for transparency):
 *  1. Strong acid / strong base — complete dissociation, activity = 1
 *     approximation. Valid for dilute solutions (≲ 0.1 M) at ~25 °C.
 *  2. Neutralization of strong acid + strong base with excess reagent —
 *     stoichiometric neutralization then model 1 on the excess.
 *  3. Weak acid (Ka) / weak base (kb) — equilibrium expression with the
 *     standard approximations; exact quadratic solved (no "x is small"
 *     shortcut), so results are defensible over a wider range.
 *  4. Salt solutions of strong acid/strong base — neutral (pH 7 at 25 °C).
 *  5. Weak acid + its conjugate base (buffers) — exact charge balance.
 *
 * NOT modeled: mixtures of different weak acids and bases, activity
 * coefficients, temperature dependence of Kw (assumed 25 °C unless stated).
 */
import { KW_25C } from "@/domain/units";

export interface PhResult {
  ph: number;
  poh: number;
  method: string;
  assumptions: string[];
  /** true when the value is outside the model's stated valid range. */
  outOfRange?: boolean;
}

const clampPh = (x: number): number => Math.max(0, Math.min(14, x));

/**
 * [H⁺] (or [OH⁻]) of a strong acid (or base) of concentration C, including the
 * ions water itself supplies: x² − C·x − Kw = 0. Without that term a trace of
 * acid (C < 10⁻⁷ M) would come out as basic. Above 10⁻⁴ M it is immaterial
 * (it would shift the pH by less than 10⁻⁶).
 */
const withWater = (c: number): number =>
  c > 1e-4 ? c : (c + Math.sqrt(c * c + 4 * KW_25C)) / 2;

/** pH of a strong monoprotic acid solution of concentration C (mol/L). */
export function phStrongAcid(concentrationM: number): PhResult {
  if (concentrationM < 0) throw new Error("Concentration cannot be negative");
  if (concentrationM === 0) {
    return {
      ph: 7,
      poh: 7,
      method: "Pure water (pH 7 at 25 °C)",
      assumptions: ["25 °C", "Kw = 1.0×10⁻¹⁴"],
    };
  }
  const outOfRange = concentrationM > 1;
  const ph = -Math.log10(withWater(concentrationM));
  return {
    ph: clampPh(ph),
    poh: 14 - ph,
    method: "Strong acid, complete dissociation: pH = −log₁₀[H⁺]",
    assumptions: [
      "Complete dissociation",
      "Activity = 1 (concentration approximates activity)",
      "25 °C",
      concentrationM > 0.1 ? "Beyond 0.1 M the activity approximation weakens" : "Dilute solution",
    ],
    outOfRange,
  };
}

/** pH of a strong base (monohydroxide) solution of concentration C. */
export function phStrongBase(concentrationM: number): PhResult {
  if (concentrationM < 0) throw new Error("Concentration cannot be negative");
  if (concentrationM === 0) {
    return {
      ph: 7,
      poh: 7,
      method: "Pure water (pH 7 at 25 °C)",
      assumptions: ["25 °C", "Kw = 1.0×10⁻¹⁴"],
    };
  }
  const outOfRange = concentrationM > 1;
  const poh = -Math.log10(withWater(concentrationM));
  const ph = 14 - poh;
  return {
    ph: clampPh(ph),
    poh,
    method: "Strong base, complete dissociation: pOH = −log₁₀[OH⁻], pH = 14 − pOH",
    assumptions: [
      "Complete dissociation",
      "Activity = 1",
      "25 °C (Kw = 1.0×10⁻¹⁴)",
      concentrationM > 0.1 ? "Beyond 0.1 M the activity approximation weakens" : "Dilute solution",
    ],
    outOfRange,
  };
}

/**
 * pH after mixing a strong acid and a strong base (both monoprotic /
 * monobasic for the simple path; sulfuric acid handled via proton
 * equivalents passed in as `acidProtonMoles`).
 *
 * @param acidProtonMoles total moles of ionizable H⁺ added
 * @param baseOHMoles total moles of OH⁻ added
 * @param totalVolumeL final combined volume in litres
 */
export function phNeutralization(
  acidProtonMoles: number,
  baseOHMoles: number,
  totalVolumeL: number,
): PhResult {
  if (totalVolumeL <= 0) throw new Error("Total volume must be positive");
  if (acidProtonMoles < 0 || baseOHMoles < 0) throw new Error("Moles cannot be negative");

  const excess = acidProtonMoles - baseOHMoles;
  const assumptions = [
    "Complete dissociation of strong acid and strong base",
    "Reaction goes to completion (H⁺ + OH⁻ → H₂O)",
    "25 °C, Kw = 1.0×10⁻¹⁴",
    "Volumes are additive",
    "Activity = 1",
  ];

  if (Math.abs(excess) < 1e-12) {
    return {
      ph: 7,
      poh: 7,
      method: "Exact neutralization of strong acid and strong base → pH 7 at 25 °C",
      assumptions,
    };
  }

  if (excess > 0) {
    const c = excess / totalVolumeL;
    const h = withWater(c);
    const ph = -Math.log10(h);
    return {
      ph: clampPh(ph),
      poh: 14 - ph,
      method: `Excess strong acid: [H⁺] = ${h.toExponential(3)} M → pH = −log₁₀[H⁺]`,
      assumptions: [...assumptions, "Excess reagent determines pH"],
      outOfRange: c > 1,
    };
  }

  const c = -excess / totalVolumeL;
  const oh = withWater(c);
  const poh = -Math.log10(oh);
  const ph = 14 - poh;
  return {
    ph: clampPh(ph),
    poh,
    method: `Excess strong base: [OH⁻] = ${oh.toExponential(3)} M → pOH = −log₁₀[OH⁻]`,
    assumptions: [...assumptions, "Excess reagent determines pH"],
    outOfRange: c > 1,
  };
}

/**
 * pH of a weak acid solution (exact quadratic on the Ka expression):
 *   Ka = x² / (C − x)  →  x² + Ka·x − Ka·C = 0
 */
export function phWeakAcid(concentrationM: number, ka: number): PhResult {
  if (concentrationM < 0) throw new Error("Concentration cannot be negative");
  if (!(ka > 0)) throw new Error("Ka must be positive");
  if (concentrationM === 0) {
    return { ph: 7, poh: 7, method: "Pure water", assumptions: ["25 °C"] };
  }
  // Solve x² + Ka·x − Ka·C = 0 for [H+]
  const h = (-ka + Math.sqrt(ka * ka + 4 * ka * concentrationM)) / 2;
  const ph = -Math.log10(h);
  return {
    ph: clampPh(ph),
    poh: 14 - ph,
    method: `Weak acid equilibrium (exact quadratic), Ka = ${ka.toExponential(2)}`,
    assumptions: [
      "Single equilibrium HA ⇌ H⁺ + A⁻",
      "Activity = 1",
      "25 °C",
      "No common-ion / salt effects",
    ],
    outOfRange: concentrationM > 1,
  };
}

/** pH of a weak base solution via Kb: OH⁻ concentration from exact quadratic. */
export function phWeakBase(concentrationM: number, kb: number): PhResult {
  if (concentrationM < 0) throw new Error("Concentration cannot be negative");
  if (!(kb > 0)) throw new Error("Kb must be positive");
  if (concentrationM === 0) {
    return { ph: 7, poh: 7, method: "Pure water", assumptions: ["25 °C"] };
  }
  const oh = (-kb + Math.sqrt(kb * kb + 4 * kb * concentrationM)) / 2;
  const poh = -Math.log10(oh);
  const ph = 14 - poh;
  return {
    ph: clampPh(ph),
    poh,
    method: `Weak base equilibrium (exact quadratic), Kb = ${kb.toExponential(2)}`,
    assumptions: [
      "Single equilibrium B + H₂O ⇌ BH⁺ + OH⁻",
      "Activity = 1",
      "25 °C, Kw = 1.0×10⁻¹⁴",
    ],
    outOfRange: concentrationM > 1,
  };
}

/**
 * pH of a weak acid HA together with its conjugate base A⁻ (a buffer, or any
 * point of a weak acid–strong base titration). Solves the charge balance
 *   [H⁺] + C_base = (C_acid + C_base)·Ka/(Ka + [H⁺]) + Kw/[H⁺]
 * by bisection, so it also holds where Henderson–Hasselbalch does not: with
 * only the acid or only its salt present it equals the two models above.
 */
export function phConjugatePair(acidM: number, baseM: number, ka: number): PhResult {
  if (acidM < 0 || baseM < 0) throw new Error("Concentration cannot be negative");
  if (!(ka > 0)) throw new Error("Ka must be positive");
  const total = acidM + baseM;
  let low = 0;
  let high = 14;
  for (let i = 0; i < 60; i++) {
    const ph = (low + high) / 2;
    const h = Math.pow(10, -ph);
    const excess = h + baseM - (total * ka) / (ka + h) - KW_25C / h;
    if (excess > 0) low = ph;
    else high = ph;
  }
  const ph = (low + high) / 2;
  return {
    ph,
    poh: 14 - ph,
    method: `Weak acid with its conjugate base (exact charge balance), pKa = ${(-Math.log10(ka)).toFixed(2)}`,
    assumptions: ["Single equilibrium HA ⇌ H⁺ + A⁻", "Activity = 1", "25 °C, Kw = 1.0×10⁻¹⁴"],
    outOfRange: total > 1,
  };
}

/** pOH from pH (25 °C). */
export function pohFromPh(ph: number): number {
  return 14 - ph;
}

/** pH from pOH (25 °C). */
export function phFromPoh(poh: number): number {
  return 14 - poh;
}

/** Hydrogen ion concentration from pH. */
export function hConcentrationFromPh(ph: number): number {
  return Math.pow(10, -ph);
}

export { KW_25C };
