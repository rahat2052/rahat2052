import { describe, expect, it } from "vitest";
import { engineLabelBn, limitationBn, reactionTypeBn, validationStatusBn } from "@/i18n/engine-text";

describe("engine text in Bangla", () => {
  it("maps analysis labels", () => {
    expect(engineLabelBn("Limiting reagent")).toBe("সীমিত বিকারক");
    expect(engineLabelBn("Initial HCl")).toBe("প্রাথমিক HCl");
  });

  it("maps status and reaction type", () => {
    expect(validationStatusBn("validated")).toBe("যাচাইকৃত");
    expect(reactionTypeBn("precipitation")).toBe("অবক্ষেপণ");
  });

  it("maps known limitations and leaves unknown English", () => {
    expect(limitationBn("Oxide pathways are not implemented in this release.")).toContain("অক্সাইড");
    expect(limitationBn("A brand-new note")).toBe("A brand-new note");
  });
});
