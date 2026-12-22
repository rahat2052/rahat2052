/**
 * Bench visuals derived from REAL engine results — every number the glyphs
 * show (bubble count, precipitate layer height, dissolved solids, colours)
 * comes from the same SimulationResult the analysis panel renders, never
 * from decoration constants.
 */
import { COMPOUND_BY_ID } from "@/data/compounds";
import { contentMoles } from "@/domain/chemical-management";
import { liquidVolumeMl } from "@/state/workspace-store";
import type { LabItem, SimulationResult } from "@/domain/types";

/** Observation key → precipitate colour on the bench. */
export const PRECIPITATE_HEX: Record<string, string> = {
  "precipitate-white": "#f2f2f2",
  "precipitate-blue": "#4aa3c7",
  "precipitate-brown": "#9c6b3f",
  "precipitate-yellow": "#e6c453",
  "precipitate-green": "#74b58a",
};

export interface VesselVisual {
  volumeMl: number;
  color: string;
  solidG: number;
  /** True when the engine reported a gas-evolved observation. */
  bubbling: boolean;
  /** Engine gas moles (observation params) — drives bubble count/rate. */
  gasMoles: number;
  precipitateColor: string | null;
  /** Engine precipitate grams — drives layer height. */
  precipitateG: number;
  /** Engine computed a temperature rise (Heat released / ΔT). */
  exothermic: boolean;
}

const DEFAULT_COLOR = "rgba(148, 197, 233, 0.45)";

/**
 * Bubble count ∝ engine gas moles: 0 → none; ≥ 0.035 mol saturates at 14.
 * (0.001 mol → 3, 0.005 → 5, 0.01 → 7, 0.0153 → 9)
 */
export function bubbleCount(moles: number): number {
  if (!(moles > 0)) return 0;
  return Math.min(14, Math.max(3, Math.round(moles * 400) + 3));
}

/**
 * Precipitate layer height ∝ √grams (sqrt keeps small masses visible):
 * 0.1433 g → 7.4 px, 2.3 g → 17.6 px, ≥ ~4.7 g saturates at 24 px.
 */
export function precipitateHeightPx(g: number): number {
  if (!(g > 0)) return 0;
  return Math.round(Math.min(24, Math.max(4, 4 + Math.sqrt(g) * 9)) * 10) / 10;
}

/** Engine observation params as a number ("" / missing / NaN → 0). */
function num(v: number | string | undefined): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export function deriveVisuals(
  items: LabItem[],
  analyses: Record<string, SimulationResult | null | undefined>,
): Record<string, VesselVisual> {
  const out: Record<string, VesselVisual> = {};
  for (const item of items) {
    const res = analyses[item.instanceId] ?? null;
    const liquid = item.contents.filter((c) => c.phase !== "solid");
    const tinted = liquid
      .map((c) => COMPOUND_BY_ID[c.compoundId]?.colorHex)
      .find((h) => !!h);

    const gasObs = res?.observations.find((o) => o.key === "gas-evolved");
    const precipObs = res?.observations.find((o) =>
      o.key.startsWith("precipitate-"),
    );
    const dissolved = !!res?.observations.some(
      (o) => o.key === "solid-dissolved",
    );

    const precipitateG = precipObs ? num(precipObs.params?.massG) : 0;
    const contentsSolidG = item.contents
      .filter((c) => c.phase === "solid")
      .reduce((a, c) => {
        const rec = COMPOUND_BY_ID[c.compoundId];
        if (!rec?.molarMassGmol) return a;
        const mol = contentMoles(c, rec);
        return a + (mol !== null && Number.isFinite(mol) ? mol * rec.molarMassGmol : 0);
      }, 0);

    const residueG = (item.residue ?? []).reduce((a, r) => a + r.massG, 0);

    out[item.instanceId] = {
      volumeMl: liquidVolumeMl(item),
      color: res?.solutionColor?.hex ?? tinted ?? DEFAULT_COLOR,
      // Engine said the solid dissolved → no pieces on the bench; filtration
      // residue (engine precipitate mass) always stays visible.
      solidG: (dissolved ? 0 : contentsSolidG) + residueG,
      bubbling: !!gasObs,
      gasMoles: gasObs ? num(gasObs.params?.moles) : 0,
      precipitateColor: precipObs ? PRECIPITATE_HEX[precipObs.key] ?? null : null,
      precipitateG,
      exothermic: !!res?.calculated.some(
        (c) => c.label === "Heat released" || c.label === "Temperature rise ΔT",
      ),
    };
  }
  return out;
}
