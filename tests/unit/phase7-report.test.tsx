/**
 * PHASE 7 audit — printable report completeness.
 *
 * Workbench saves must produce a real report. Two regressions covered:
 *   1. New saves store the engine `result` (doSave fix in the lab page is
 *      covered by the integration save journey).
 *   2. Legacy saves without `result` are recomputed from their input by
 *      ReportView instead of rendering "No result stored".
 */
import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { I18nProvider } from "@/i18n/I18nProvider";
import { ReportView } from "@/components/report/ReportView";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import { saveExperiment } from "@/services/storage";
import type { SavedExperiment } from "@/domain/types";

const LEGACY_ID = "ws-legacy-no-result";

function legacySave(): SavedExperiment {
  const now = new Date().toISOString();
  return {
    id: LEGACY_ID,
    name: "Legacy session",
    createdAt: now,
    updatedAt: now,
    input: {
      substances: [
        {
          compoundId: "hcl",
          amount: { value: 0.003, unit: "mol" },
          concentration: { value: 0.1, unit: "M" },
          phase: "aqueous",
        },
      ],
      temperatureC: 25,
      totalVolumeMl: 30,
      modelVersion: "chem-sim/1.0.0",
    },
    notes: [],
    // no `result` — pre-Phase-7 save shape
  };
}

describe("Phase 7 audit: printable report", () => {
  it("recomputes the engine result for legacy saves (never 'No result stored')", async () => {
    await saveExperiment(legacySave());
    render(
      <I18nProvider>
        <ReportView id={LEGACY_ID} />
      </I18nProvider>,
    );
    // Full report: pH of 0.1 M HCl = 1.00, provenance, sections.
    expect((await screen.findAllByText(/1\.00/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/No result stored/)).not.toBeInTheDocument();
    expect(
      (await screen.findAllByText(new RegExp(MODEL_VERSION))).length,
    ).toBeGreaterThan(0);
    cleanup();
  });

  it("shows an honest missing state for unknown report ids", async () => {
    render(
      <I18nProvider>
        <ReportView id="ws-does-not-exist" />
      </I18nProvider>,
    );
    expect(
      await screen.findByText(/was not found in this browser/),
    ).toBeInTheDocument();
    cleanup();
  });
});
