import { describe, it, expect } from "vitest";
import { COMPOUNDS } from "@/data/compounds";
import { molarMassValue } from "@/engines/chemistry/molar-mass";

describe("dataset molar masses match the engine", () => {
  it.each(COMPOUNDS.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    const engine = molarMassValue(c.formula);
    expect(engine).not.toBeNull();
    expect(Math.abs((engine as number) - (c.molarMassGmol ?? Number.NaN))).toBeLessThan(0.011);
  });
});
