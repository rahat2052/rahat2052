/**
 * Bench visuals derived from REAL engine results — every number the glyphs
 * show (bubble count, precipitate layer height, dissolved solids, colours)
 * comes from the container's contents and from the same SimulationResult the
 * analysis panel renders, never from decoration constants.
 */
import type { LabItem, SimulationResult } from "@/domain/types";
import { contentGrams, contentMoles } from "@/engines/chemistry/container";
import { KSP_BY_SOLID } from "@/engines/chemistry/rules/data";
import { resolveSpecies } from "@/engines/chemistry/species";
import { liquidVolumeMl } from "@/state/workspace-store";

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

/** Fraction of a solid that the predicted reaction leaves over (1 = untouched). */
function remainingShare(formula: string, moles: number, predicted: SimulationResult | null): number {
  const used = predicted?.consumed?.some((c) => c.formula === formula && c.moles > 0);
  if (!used || !(moles > 0)) return 1;
  const left = predicted?.unreacted.find((u) => u.formula === formula)?.moles ?? 0;
  return Math.min(1, left / moles);
}

export function deriveVisuals(
  items: LabItem[],
  analyses: Record<string, SimulationResult | null | undefined>,
): Record<string, VesselVisual> {
  const out: Record<string, VesselVisual> = {};
  for (const item of items) {
    const res = analyses[item.instanceId] ?? null;
    // Once a reaction has been carried out its products are in the contents;
    // before that (`run` absent) the result says what the mixture will become.
    const carriedOut = item.run !== undefined;
    const settled = item.run?.closed ?? false; // changed since: no longer fizzing
    const tinted = item.contents
      .filter((c) => c.phase !== "solid")
      .map((c) => resolveSpecies(c.compoundId)?.colorHex)
      .find((h) => !!h);

    const reactions = settled || !res ? [] : [res, ...(res.followedBy ?? [])];
    const gasMoles = reactions
      .flatMap((r) => r.observations)
      .filter((o) => o.key === "gas-evolved")
      .reduce((sum, o) => sum + num(o.params?.moles), 0);
    const precipObs = carriedOut
      ? undefined
      : res?.observations.find((o) => o.key.startsWith("precipitate-"));

    // Precipitates lie as a coloured layer, all other solids as pieces.
    let precipitateG = precipObs ? num(precipObs.params?.massG) : 0;
    let precipitateColor = precipObs ? (PRECIPITATE_HEX[precipObs.key] ?? null) : null;
    let heaviest = 0;
    let piecesG = (item.residue ?? []).reduce((a, r) => a + r.massG, 0);
    for (const c of item.contents) {
      if (c.phase !== "solid") continue;
      const formula = resolveSpecies(c.compoundId)?.formula ?? "";
      const grams = contentGrams(c);
      const color = c.precipitate ? KSP_BY_SOLID[formula]?.color : undefined;
      if (color) {
        precipitateG += grams;
        if (grams > heaviest) {
          heaviest = grams;
          precipitateColor = PRECIPITATE_HEX[`precipitate-${color}`] ?? null;
        }
      } else {
        piecesG += grams * remainingShare(formula, contentMoles(c), carriedOut ? null : res);
      }
    }

    out[item.instanceId] = {
      volumeMl: liquidVolumeMl(item),
      color: res?.solutionColor?.hex ?? tinted ?? DEFAULT_COLOR,
      // Leftover solids and filtration residue stay visible as pieces.
      solidG: piecesG,
      bubbling: gasMoles > 0,
      gasMoles,
      precipitateColor,
      precipitateG,
      exothermic: reactions.some((r) =>
        r.calculated.some((c) => c.label === "Heat released" || c.label === "Temperature rise ΔT"),
      ),
    };
  }
  return out;
}
