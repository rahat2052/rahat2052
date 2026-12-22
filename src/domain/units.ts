/**
 * Unit-aware quantity helpers. All conversions are explicit; no silent
 * mixing of incompatible units. Temperatures never mix C and K without
 * going through these helpers.
 */
import type { Dimension, Quantity, Unit } from "./types";

const DIMENSIONS: Record<Unit, Dimension> = {
  g: "mass",
  kg: "mass",
  mg: "mass",
  L: "volume",
  mL: "volume",
  mol: "amount",
  mmol: "amount",
  M: "concentration",
  mM: "concentration",
  C: "temperature",
  K: "temperature",
  atm: "pressure",
  kPa: "pressure",
  Pa: "pressure",
  mmHg: "pressure",
  s: "time",
  min: "time",
  h: "time",
  J: "energy",
  kJ: "energy",
  particles: "particles",
};

/** Multiplicative factors to the SI-ish base unit of each dimension. */
const TO_BASE: Partial<Record<Unit, number>> = {
  g: 1,
  kg: 1000,
  mg: 0.001,
  L: 1,
  mL: 0.001,
  mol: 1,
  mmol: 0.001,
  M: 1,
  mM: 0.001,
  atm: 101325,
  kPa: 1000,
  Pa: 1,
  mmHg: 133.322,
  s: 1,
  min: 60,
  h: 3600,
  J: 1,
  kJ: 1000,
};

export function dimensionOf(unit: Unit): Dimension {
  const d = DIMENSIONS[unit];
  if (!d) throw new Error(`Unknown unit: ${unit}`);
  return d;
}

export function isConvertible(from: Unit, to: Unit): boolean {
  if (from === to) return true;
  const d = dimensionOf(from);
  if (d !== dimensionOf(to)) return false;
  if (d === "temperature") return true;
  if (d === "particles") return true;
  return TO_BASE[from] !== undefined && TO_BASE[to] !== undefined;
}

/**
 * Convert a value between units of the same dimension.
 * Temperature conversions are exact (absolute scale).
 */
export function convert(value: number, from: Unit, to: Unit): number {
  if (!Number.isFinite(value)) {
    throw new Error(`Cannot convert a non-finite value (${value}) from ${from} to ${to}`);
  }
  if (from === to) return value;
  if (!isConvertible(from, to)) {
    throw new Error(`Cannot convert ${from} to ${to}: incompatible dimensions`);
  }
  const d = dimensionOf(from);
  if (d === "temperature") {
    if (from === "C" && to === "K") {
      const k = value + 273.15;
      if (k < 0) throw new Error(`Temperature ${value} °C is below absolute zero`);
      return k;
    }
    if (from === "K" && to === "C") {
      if (value < 0) throw new Error(`Temperature ${value} K is below absolute zero`);
      return value - 273.15;
    }
    throw new Error(`Unsupported temperature conversion ${from} → ${to}`);
  }
  if (d === "particles") return value;
  const fFrom = TO_BASE[from]!;
  const fTo = TO_BASE[to]!;
  return (value * fFrom) / fTo;
}

export function convertQuantity(q: Quantity, to: Unit): Quantity {
  const value = convert(q.value, q.unit, to);
  let uncertainty: number | undefined;
  if (q.uncertainty !== undefined) {
    if (!Number.isFinite(q.uncertainty) || q.uncertainty < 0) {
      throw new Error(`Invalid uncertainty ${q.uncertainty} ${q.unit}: must be finite and ≥ 0`);
    }
    // An uncertainty is a temperature *difference*: °C and K increments are
    // equal, so the 273.15 offset must never be applied to it.
    uncertainty =
      dimensionOf(q.unit) === "temperature" && dimensionOf(to) === "temperature"
        ? q.uncertainty
        : convert(q.uncertainty, q.unit, to);
  }
  return { value, unit: to, uncertainty, conditions: q.conditions };
}

/** Avogadro's constant (1/mol) — CODATA 2018 exact value. */
export const AVOGADRO = 6.02214076e23;

/** Ideal gas constant in L·atm/(mol·K) — exact from CODATA. */
export const R_L_ATM = 0.082057366080960;

/** Ideal gas constant in J/(mol·K) — CODATA 2018. */
export const R_J_MOL_K = 8.31446261815324;

/** Water ion product Kw at 25 °C (dimensionless, standard state). */
export const KW_25C = 1.0e-14;
