import { describe, expect, it } from "vitest";
import {
  phStrongAcid,
  phStrongBase,
  phConjugatePair,
  phNeutralization,
  phWeakAcid,
  phWeakBase,
  pohFromPh,
  phFromPoh,
  hConcentrationFromPh,
} from "@/engines/chemistry/ph";
import {
  solveIdealGasLaw,
  molarVolumeSTPL,
  toSTP,
} from "@/engines/chemistry/gas-laws";

describe("strong acid/base pH", () => {
  it("0.1 M HCl → pH 1", () => {
    const r = phStrongAcid(0.1);
    expect(r.ph).toBeCloseTo(1, 8);
    expect(r.poh).toBeCloseTo(13, 8);
    expect(r.method).toMatch(/strong acid/i);
  });

  it("0.01 M HCl → pH 2", () => {
    expect(phStrongAcid(0.01).ph).toBeCloseTo(2, 8);
  });

  it("0.1 M NaOH → pH 13", () => {
    const r = phStrongBase(0.1);
    expect(r.ph).toBeCloseTo(13, 8);
    expect(r.poh).toBeCloseTo(1, 8);
  });

  it("pure water → pH 7", () => {
    expect(phStrongAcid(0).ph).toBe(7);
    expect(phStrongBase(0).ph).toBe(7);
  });

  it("rejects negative concentration", () => {
    expect(() => phStrongAcid(-1)).toThrow();
  });

  it("flags out-of-range beyond 1 M", () => {
    expect(phStrongAcid(2).outOfRange).toBe(true);
    expect(phStrongAcid(0.1).outOfRange).toBeFalsy();
  });
});

describe("neutralization pH", () => {
  it("equal moles strong acid + strong base → pH 7", () => {
    const r = phNeutralization(0.005, 0.005, 0.1);
    expect(r.ph).toBe(7);
  });

  it("excess acid → acidic pH", () => {
    // 50 mL 0.1 M HCl + 40 mL 0.1 M NaOH: excess 0.001 mol in 90 mL
    const r = phNeutralization(0.005, 0.004, 0.09);
    expect(r.ph).toBeCloseTo(-Math.log10(0.001 / 0.09), 6);
    expect(r.ph).toBeCloseTo(1.954, 2);
  });

  it("excess base → basic pH", () => {
    const r = phNeutralization(0.004, 0.005, 0.09);
    expect(r.ph).toBeCloseTo(14 + Math.log10(0.001 / 0.09), 6);
    expect(r.ph).toBeCloseTo(12.046, 2);
  });

  it("rejects zero volume", () => {
    expect(() => phNeutralization(1, 1, 0)).toThrow();
  });
});

describe("weak acid/base equilibrium (exact quadratic)", () => {
  it("0.1 M acetic acid (Ka = 1.8e-5) → pH ≈ 2.87", () => {
    // x = (−Ka + sqrt(Ka² + 4KaC))/2 = 1.342e-3 → pH = 2.872
    const r = phWeakAcid(0.1, 1.8e-5);
    expect(r.ph).toBeCloseTo(2.87, 1);
    expect(r.method).toMatch(/exact quadratic/i);
  });

  it("0.1 M ammonia (Kb = 1.8e-5) → pOH ≈ 2.87, pH ≈ 11.13", () => {
    const r = phWeakBase(0.1, 1.8e-5);
    expect(r.poh).toBeCloseTo(2.87, 1);
    expect(r.ph).toBeCloseTo(11.13, 1);
  });

  it("exact quadratic beats the small-x approximation for stronger Ka", () => {
    // Ka = 1e-3, C = 0.01: exact x solves x² + Ka x − Ka C = 0
    const r = phWeakAcid(0.01, 1e-3);
    const ka = 1e-3;
    const exact = (-ka + Math.sqrt(ka * ka + 4 * ka * 0.01)) / 2;
    expect(r.ph).toBeCloseTo(-Math.log10(exact), 8);
    // small-x approximation would give sqrt(1e-5) = 3.16e-3 vs exact 2.70e-3
    const approx = Math.sqrt(ka * 0.01);
    expect(Math.abs(exact - approx) / exact).toBeGreaterThan(0.05);
  });

  it("rejects non-positive Ka", () => {
    expect(() => phWeakAcid(0.1, 0)).toThrow();
  });
});

describe("pH ↔ pOH helpers", () => {
  it("round-trips", () => {
    expect(pohFromPh(3)).toBeCloseTo(11, 10);
    expect(phFromPoh(11)).toBeCloseTo(3, 10);
    expect(hConcentrationFromPh(1)).toBeCloseTo(0.1, 10);
    expect(-Math.log10(hConcentrationFromPh(4.5))).toBeCloseTo(4.5, 10);
  });
});

describe("ideal gas law", () => {
  it("solves for V: 1 mol at 0 °C, 1 atm → 22.414 L", () => {
    const r = solveIdealGasLaw({
      pressure: { value: 1, unit: "atm" },
      moles: 1,
      temperature: { value: 0, unit: "C" },
    });
    expect(r.volumeL).toBeCloseTo(22.414, 2);
  });

  it("solves for n", () => {
    const r = solveIdealGasLaw({
      pressure: { value: 1, unit: "atm" },
      volume: { value: 22.414, unit: "L" },
      temperature: { value: 0, unit: "C" },
    });
    expect(r.moles).toBeCloseTo(1, 3);
  });

  it("solves for P", () => {
    const r = solveIdealGasLaw({
      volume: { value: 2, unit: "L" },
      moles: 1,
      temperature: { value: 25, unit: "C" },
    });
    expect(r.pressureAtm).toBeCloseTo(12.24, 1);
  });

  it("converts kPa and mL inputs", () => {
    const r = solveIdealGasLaw({
      pressure: { value: 101.325, unit: "kPa" },
      volume: { value: 1000, unit: "mL" },
      temperature: { value: 298.15, unit: "K" },
    });
    expect(r.pressureAtm).toBeCloseTo(1, 6);
    expect(r.volumeL).toBeCloseTo(1, 10);
    expect(r.moles).toBeCloseTo(0.0409, 2);
  });

  it("requires exactly three knowns", () => {
    expect(() =>
      solveIdealGasLaw({ moles: 1, temperature: { value: 25, unit: "C" } }),
    ).toThrow(/exactly three/);
  });

  it("molar volume at STP ≈ 22.414 L", () => {
    expect(molarVolumeSTPL()).toBeCloseTo(22.414, 2);
  });

  it("converts to STP", () => {
    // 22.414 L at 273.15 K, 1 atm → 22.414 L at STP
    expect(toSTP(22.414, 273.15, 1)).toBeCloseTo(22.414, 6);
    // double the temperature halves the volume
    expect(toSTP(22.414, 546.3, 1)).toBeCloseTo(11.207, 3);
  });

  it("rejects invalid temperature/pressure in toSTP", () => {
    expect(() => toSTP(1, 0, 1)).toThrow();
    expect(() => toSTP(1, 298, 0)).toThrow();
  });
});

describe("pH near neutrality and of buffers", () => {
  it("a trace of strong acid never makes water basic", () => {
    // 1e-8 M HCl: [H⁺] = (1e-8 + √(1e-16 + 4e-14)) / 2 = 1.05e-7 → pH 6.98
    expect(phStrongAcid(1e-8).ph).toBeCloseTo(6.98, 2);
    expect(phStrongBase(1e-8).ph).toBeCloseTo(7.02, 2);
    const trace = phNeutralization(1e-9, 0, 0.1);
    expect(trace.ph).toBeCloseTo(6.98, 2);
    expect(trace.method).toContain("[H⁺] = 1.051e-7 M"); // the value the pH comes from
  });

  it("a half-neutralised weak acid has pH = pKa", () => {
    expect(phConjugatePair(0.05, 0.05, 1.8e-5).ph).toBeCloseTo(4.745, 2);
    // 10 : 1 shifts it by one unit
    expect(phConjugatePair(0.01, 0.1, 1.8e-5).ph).toBeCloseTo(5.745, 2);
  });

  it("agrees with the single-species models at both ends", () => {
    expect(phConjugatePair(0.1, 0, 1.8e-5).ph).toBeCloseTo(phWeakAcid(0.1, 1.8e-5).ph, 4);
    expect(phConjugatePair(0, 0.1, 1.8e-5).ph).toBeCloseTo(phWeakBase(0.1, 1e-14 / 1.8e-5).ph, 4);
  });
});
