/**
 * Bench visuals derived from REAL engine results — every number the glyphs
 * show (bubble count, precipitate layer height, dissolved solids, colours,
 * pH strip, temperature glow, reaction intensity) comes from the container's
 * contents and from the same SimulationResult the analysis panel renders,
 * never from decoration constants.
 *
 * Phase-6 additions:
 * - pH indicator strip color (from engine pH only)
 * - Reaction glow intensity (from exothermic ΔT / gas / precipitate)
 * - Engine-driven status label
 * - Solution opacity derived from concentration
 */
import { amountToG, amountToMol, liquidVolumeMl } from "@/engines/bench/contents";
import { blendColor, solidGOf, type ReactionFrame } from "@/engines/bench/progress";
import type { LabItem, SimulationResult } from "@/domain/types";
import { KSP_BY_SOLID } from "@/engines/chemistry/rules/data";
import { resolveSpecies } from "@/engines/chemistry/species";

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

/** Fraction of a solid that the predicted reaction leaves over (1 = untouched). */
function remainingShare(formula: string, moles: number, predicted: SimulationResult | null): number {
  const used = predicted?.consumed?.some((c) => c.formula === formula && c.moles > 0);
  if (!used || !(moles > 0)) return 1;
  const left = predicted?.unreacted.find((u) => u.formula === formula)?.moles ?? 0;
  return Math.min(1, left / moles);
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

/**
 * `analyses` holds the report of each container's latest reaction; `readings`
 * the engine's reading of what is in it now. They differ once a container is
 * changed after its reaction, and pH and colour must follow the contents.
 */
export function deriveVisuals(
  items: LabItem[],
  analyses: Record<string, SimulationResult | null | undefined>,
  readings: Record<string, SimulationResult | null | undefined> = analyses,
): Record<string, VesselVisual> {
  const out: Record<string, VesselVisual> = {};
  for (const item of items) {
    const res = analyses[item.instanceId] ?? null;
    const now = readings[item.instanceId] ?? null;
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

    const vol = liquidVolumeMl(item);
    // Under a liquid a precipitate lies as a coloured layer; all other solids,
    // and a filtered precipitate in a dry vessel, are drawn as pieces.
    let precipitateG = precipObs ? num(precipObs.params?.massG) : 0;
    let precipitateColor = precipObs ? (PRECIPITATE_HEX[precipObs.key] ?? null) : null;
    let heaviest = 0;
    let piecesG = (item.residue ?? []).reduce((a, r) => a + r.massG, 0);
    for (const c of item.contents) {
      if (c.phase !== "solid") continue;
      const formula = resolveSpecies(c.compoundId)?.formula ?? "";
      const grams = amountToG(c);
      const color = c.precipitate && vol > 0 ? KSP_BY_SOLID[formula]?.color : undefined;
      if (color) {
        precipitateG += grams;
        if (grams > heaviest) {
          heaviest = grams;
          precipitateColor = PRECIPITATE_HEX[`precipitate-${color}`] ?? null;
        }
      } else {
        piecesG += grams * remainingShare(formula, amountToMol(c), carriedOut ? null : res);
      }
    }

    // pH-derived visuals (Phase-6): only when engine computed pH
    const phValue = now?.ph?.value ?? null;
    const phStripColor = phValue !== null ? phToColor(phValue) : null;

    // Reaction glow (Phase-6): driven by engine exothermic/gas/precipitate
    const reactionGlow = Math.min(1, reactions.reduce((sum, r) => sum + computeReactionGlow(r), 0));

    // Solution opacity (Phase-6): from engine concentration
    const solutionOpacity = computeSolutionOpacity(res, vol);

    out[item.instanceId] = {
      volumeMl: vol,
      color: now?.solutionColor?.hex ?? tinted ?? DEFAULT_COLOR,
      // Leftover solids and filtration residue stay visible as pieces.
      solidG: piecesG,
      bubbling: gasMoles > 0,
      gasMoles,
      precipitateColor,
      precipitateG,
      exothermic: reactions.some((r) =>
        r.calculated.some((c) => c.label === "Heat released" || c.label === "Temperature rise ΔT"),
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

/** Moles of gas the engine says left these results (0 when it says none). */
export function observedGasMoles(
  results: Array<SimulationResult | null | undefined>,
): number {
  let moles = 0;
  for (const res of results) {
    if (!res) continue;
    for (const r of [res, ...(res.followedBy ?? [])]) {
      for (const o of r.observations) {
        if (o.key === "gas-evolved") moles += num(o.params?.moles);
      }
    }
  }
  return moles;
}

/**
 * Visuals while a reaction is being played out (see engines/bench/progress):
 * the fill, colour, bubbles, solid pieces, precipitate layer and glow follow the
 * interpolated frame, so the change is seen instead of only read. The last frame
 * is the engine's own result, which is what the base visuals already show.
 */
export function withReactionFrames(
  visuals: Record<string, VesselVisual>,
  frames: Record<string, ReactionFrame>,
): Record<string, VesselVisual> {
  let out: Record<string, VesselVisual> | null = null;
  for (const [id, frame] of Object.entries(frames)) {
    const base = visuals[id];
    if (!base || frame.done) continue;
    out ??= { ...visuals };
    const tint = frame.contents
      .filter((c) => c.phase !== "solid")
      .map((c) => resolveSpecies(c.compoundId)?.colorHex)
      .find((hex): hex is string => !!hex);
    out[id] = {
      ...base,
      volumeMl: frame.volumeMl,
      // From the reagents' own colour towards the engine's final solution colour.
      color: blendColor(tint ?? base.color, base.color, frame.progress),
      solidG: solidGOf(frame.contents),
      // Bubbles show what is leaving the vessel now, not the total that will.
      gasMoles: base.gasMoles * frame.fizzing,
      bubbling: base.gasMoles > 0 && frame.fizzing > 0.02,
      precipitateG: base.precipitateG * frame.settling,
      reactionGlow: Math.min(1, Math.max(base.reactionGlow, 0.35) * frame.glow),
    };
  }
  return out ?? visuals;
}
