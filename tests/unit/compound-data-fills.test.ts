/**
 * Data-completeness fills of 2026-12-23 — density and solubility values added
 * for records that previously had none. Every value is sourced (see
 * docs/DATA_SOURCES.md); these pins keep a future edit from silently dropping
 * or altering them. Values are for the anhydrous formula basis of each record.
 */
import { describe, expect, it } from "vitest";
import { COMPOUND_BY_ID } from "@/data/compounds";
import {
  concentrationWarning,
  solubilityMaxMolarity,
} from "@/domain/chemical-management";

describe("recorded densities (2026-12-23 fills)", () => {
  const expected: Record<string, number> = {
    koh: 2.044, // Wikipedia infobox (CRC): solid, 20 °C
    bacl2: 3.856, // Wikipedia infobox: anhydrous
    cuso4: 3.6, // Wikipedia infobox: anhydrous
    fecl3: 2.9, // matmake Density of Halides (Materials Handbook): 2900 kg/m³
    zncl2: 2.907, // CRC via ChemicalBook data sheet
    mgcl2: 2.32, // Wikipedia infobox: anhydrous
    feso4: 3.65, // Wikipedia infobox: anhydrous
    glucose: 1.54, // matmake Density of Carbohydrates (Elsevier): 1.544 @25 °C
    sucrose: 1.587, // Wikipedia infobox
    urea: 1.32, // Wikipedia infobox
  };

  it.each(Object.entries(expected))("%s density is %s g/cm³", (id, density) => {
    expect(COMPOUND_BY_ID[id]?.densityGcm3).toBe(density);
  });

  it("leaves Ba(OH)₂ density unrecorded rather than borrowing the monohydrate value", () => {
    // The commonly listed 3.743 g/cm³ is the monohydrate; the anhydrous figure
    // could not be corroborated beyond a wiki mirror, so it stays null.
    expect(COMPOUND_BY_ID["baoh2"]?.densityGcm3 ?? null).toBeNull();
  });
});

describe("recorded solubilities (2026-12-23 fills)", () => {
  it("NaBr 94.32 g/100 g (Wikipedia: 94.32 g/100 mL at 25 °C)", () => {
    expect(COMPOUND_BY_ID["nabr"]?.solubilityG100g).toBe(94.32);
  });

  it("SnCl₂ 83.9 g/100 g (Wikipedia infobox; hydrolyses in hot water)", () => {
    expect(COMPOUND_BY_ID["sncl2"]?.solubilityG100g).toBe(83.9);
  });

  it("Mg(OH)₂ 0.0009 g/100 g (CRC via PubChem: 0.0009 g/100 mL at 18 °C)", () => {
    expect(COMPOUND_BY_ID["mgoh2"]?.solubilityG100g).toBe(0.0009);
  });

  it("saturated Mg(OH)₂ works out near 1.5×10⁻⁴ mol/L and warns above it", () => {
    const rec = COMPOUND_BY_ID["mgoh2"]!;
    // 0.0009 g per 100 g water → 0.009 g/L ÷ 58.319 g/mol ≈ 1.54×10⁻⁴ M
    expect(solubilityMaxMolarity(rec)).toBeCloseTo(0.000154, 6);
    expect(concentrationWarning(rec, 0.0001)).toBeNull();
    expect(concentrationWarning(rec, 0.001)?.en).toContain("solubility");
  });

  it("saturated NaBr works out near 9.17 mol/L and warns above it", () => {
    const rec = COMPOUND_BY_ID["nabr"]!;
    expect(solubilityMaxMolarity(rec)).toBeCloseTo(9.17, 2);
    expect(concentrationWarning(rec, 9)).toBeNull();
    expect(concentrationWarning(rec, 10)?.en).toContain("solubility");
  });
});
