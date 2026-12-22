/**
 * Bench visuals derived from REAL engine results — every number the glyphs
 * show (bubble count, precipitate layer height, dissolved solids, colours,
 * pH strip, temperature glow, reaction intensity) comes from the same
 * SimulationResult the analysis panel renders, never from decoration
 * constants.
 *
 * Phase-6 additions:
 * - pH indicator strip color (from engine pH only)
 * - Reaction glow intensity (from exothermic ΔT / gas / precipitate)
 * - Engine-driven status label
 * - Solution opacity derived from concentration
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
  /** Engine pH value — drives pH strip color on the vessel (Phase-6). */
  phValue: number | null;
  /** Engine pH strip color (from pH only; null when not modeled). */
  phStripColor: string | null;
  /** Reaction glow intensity 0..1 — from exothermic ΔT + gas + precipitate (Phase-6). */
  reactionGlow: number;
  /** Engine-reported validation status (Phase-6). */
  status: string;
  /** Engine-reported reaction type (Phase-6). */
  reactionType: string | null;
  /** Engine-reported balanced equation (Phase-6). */
  balancedEquation: string | null;
  /** Engine solution opacity hint: higher concentration → more opaque (Phase-6). */
  solutionOpacity: number;
  /** Engine temperature final value (if modeled). */
  engineTempC: number | null;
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

/**
 * pH → hex color for the pH strip visual on the vessel.
 * Uses a simple gradient approximation of the universal indicator.
 * Only shown when the engine actually computed a pH.
 */
export function phToColor(ph: number): string {
  if (!Number.isFinite(ph)) return "#9ca3af";
  if (ph <= 1) return "#ef4444";    // strong acid — red
  if (ph <= 3) return "#f97316";    // acid — orange
  if (ph <= 5) return "#eab308";    // weak acid — yellow
  if (ph <= 7) return "#22c55e";    // neutral — green
  if (ph <= 9) return "#06b6d4";    // weak base — cyan
  if (ph <= 11) return "#3b82f6";   // base — blue
  if (ph <= 13) return "#6366f1";   // strong base — indigo
  return "#a855f7";                  // very strong base — purple
}

/** Engine observation params as a number ("" / missing / NaN → 0). */
function num(v: number | string | undefined): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Reaction glow intensity 0..1 — driven by engine computed values only:
 * - Exothermic ΔT contributes up to 0.4
 * - Gas moles contribute up to 0.3
 * - Precipitate mass contributes up to 0.3
 */
function computeReactionGlow(res: SimulationResult | null | undefined): number {
  if (!res) return 0;
  let glow = 0;

  // Exothermic contribution: from calculated "Temperature rise ΔT"
  const tempRise = res.calculated.find((c) => c.label === "Temperature rise ΔT");
  if (tempRise) {
    const deltaT = tempRise.quantity.value;
    glow += Math.min(0.4, deltaT / 30);
  }

  // Gas contribution
  const gasObs = res.observations.find((o) => o.key === "gas-evolved");
  if (gasObs) {
    const gasMol = num(gasObs.params?.moles);
    glow += Math.min(0.3, gasMol / 0.02);
  }

  // Precipitate contribution
  const precipObs = res.observations.find((o) => o.key.startsWith("precipitate-"));
  if (precipObs) {
    const precipG = num(precipObs.params?.massG);
    glow += Math.min(0.3, precipG / 3);
  }

  return Math.min(1, glow);
}

/**
 * Solution opacity from engine total moles per liter.
 * Higher concentration → more opaque (0.3..0.9).
 * Only applied when the engine computed a solution with species.
 */
function computeSolutionOpacity(res: SimulationResult | null | undefined, volumeMl: number): number {
  if (!res || volumeMl <= 0) return 0.45;

  // Sum total aqueous product moles
  const totalMol = res.products
    .filter((p) => p.phase === "aq")
    .reduce((a, p) => a + p.moles, 0);
  const molarity = totalMol / (volumeMl / 1000);

  // Map molarity to opacity: 0 M → 0.3, 1 M → 0.6, 3+ M → 0.9
  if (molarity <= 0) return 0.3;
  return Math.min(0.9, 0.3 + (molarity / 3) * 0.6);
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
    const vol = liquidVolumeMl(item);

    // pH-derived visuals (Phase-6): only when engine computed pH
    const phValue = res?.ph?.value ?? null;
    const phStripColor = phValue !== null ? phToColor(phValue) : null;

    // Reaction glow (Phase-6): driven by engine exothermic/gas/precipitate
    const reactionGlow = computeReactionGlow(res);

    // Solution opacity (Phase-6): from engine concentration
    const solutionOpacity = computeSolutionOpacity(res, vol);

    out[item.instanceId] = {
      volumeMl: vol,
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
      // Phase-6 additions:
      phValue,
      phStripColor,
      reactionGlow,
      status: res?.validationStatus ?? "not-modeled",
      reactionType: res?.reactionType ?? null,
      balancedEquation: res?.balancedEquation ?? null,
      solutionOpacity,
      engineTempC: res?.temperatureC?.value ?? null,
    };
  }
  return out;
}
