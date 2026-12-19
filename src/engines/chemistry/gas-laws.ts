/**
 * Ideal gas law calculators with unit handling and stated assumptions.
 * Model: ideal gas (PV = nRT). Validity note: real gases deviate at high
 * pressure / low temperature; the UI surfaces this limitation.
 */
import { convert, R_L_ATM, R_J_MOL_K } from "@/domain/units";

export interface GasLawInput {
  pressure?: { value: number; unit: "atm" | "kPa" | "Pa" | "mmHg" };
  volume?: { value: number; unit: "L" | "mL" };
  moles?: number;
  temperature?: { value: number; unit: "C" | "K" };
}

export interface GasLawResult {
  pressureAtm: number;
  volumeL: number;
  moles: number;
  temperatureK: number;
  method: string;
  assumptions: string[];
}

const GAS_ASSUMPTIONS = [
  "Ideal gas behaviour (PV = nRT)",
  "Gas molecules occupy negligible volume with no intermolecular forces",
  "R = 0.082057 L·atm/(mol·K)",
];

function toAtm(p: GasLawInput["pressure"]): number {
  if (!p) throw new Error("Pressure required");
  switch (p.unit) {
    case "atm":
      return p.value;
    case "kPa":
      return convert(p.value, "kPa", "atm");
    case "Pa":
      return convert(p.value, "Pa", "atm");
    case "mmHg":
      return convert(p.value, "mmHg", "atm");
  }
}
function toL(v: NonNullable<GasLawInput["volume"]>): number {
  return convert(v.value, v.unit, "L");
}
function toK(t: NonNullable<GasLawInput["temperature"]>): number {
  return convert(t.value, t.unit, "K");
}

/**
 * Solve PV = nRT for whichever single variable is missing.
 * Exactly one of P, V, n, T may be absent.
 */
export function solveIdealGasLaw(input: GasLawInput): GasLawResult {
  const known = [
    input.pressure !== undefined,
    input.volume !== undefined,
    input.moles !== undefined,
    input.temperature !== undefined,
  ].filter(Boolean).length;
  if (known !== 3) {
    throw new Error("Provide exactly three of P, V, n, T (ideal gas law solver)");
  }

  if (input.pressure === undefined) {
    const V = toL(input.volume!);
    const n = input.moles!;
    const T = toK(input.temperature!);
    const atm = (n * R_L_ATM * T) / V;
    return {
      pressureAtm: atm,
      volumeL: V,
      moles: n,
      temperatureK: T,
      method: "P = nRT/V",
      assumptions: GAS_ASSUMPTIONS,
    };
  }
  if (input.volume === undefined) {
    const P = toAtm(input.pressure);
    const n = input.moles!;
    const T = toK(input.temperature!);
    const V = (n * R_L_ATM * T) / P;
    return {
      pressureAtm: P,
      volumeL: V,
      moles: n,
      temperatureK: T,
      method: "V = nRT/P",
      assumptions: GAS_ASSUMPTIONS,
    };
  }
  if (input.moles === undefined) {
    const P = toAtm(input.pressure);
    const V = toL(input.volume!);
    const T = toK(input.temperature!);
    const n = (P * V) / (R_L_ATM * T);
    return {
      pressureAtm: P,
      volumeL: V,
      moles: n,
      temperatureK: T,
      method: "n = PV/RT",
      assumptions: GAS_ASSUMPTIONS,
    };
  }
  // temperature missing
  const P = toAtm(input.pressure);
  const V = toL(input.volume!);
  const n = input.moles!;
  const T = (P * V) / (n * R_L_ATM);
  return {
    pressureAtm: P,
    volumeL: V,
    moles: n,
    temperatureK: T,
    method: "T = PV/(nR)",
    assumptions: GAS_ASSUMPTIONS,
  };
}

/** Molar volume of an ideal gas at 0 °C, 1 atm (≈ 22.414 L/mol). */
export function molarVolumeSTPL(): number {
  return (R_L_ATM * 273.15) / 1;
}

/** Convert gas volume at (T, P) to standard conditions (0 °C, 1 atm). */
export function toSTP(volumeL: number, temperatureK: number, pressureAtm: number): number {
  if (temperatureK <= 0) throw new Error("Temperature must be above 0 K");
  if (pressureAtm <= 0) throw new Error("Pressure must be positive");
  return (volumeL * 273.15 * pressureAtm) / (temperatureK * 1);
}

export { R_J_MOL_K, R_L_ATM };
