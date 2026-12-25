/**
 * Showing a reaction happen.
 *
 * The chemistry engine settles a mixture in a single step: products, heat and
 * escaped gas are all decided at once, because it models equilibrium, not time.
 * A bench that jumps straight to the answer hides the reaction itself, so the
 * bench plays the change out over a couple of seconds.
 *
 * What is played is **not new chemistry**. Every frame is a straight line
 * between exactly two engine answers: the mixture that went in (`run.input`,
 * with its own starting temperature) and the mixture that came out
 * (`item.contents`, with the engine's final temperature). No species is
 * invented, no amount lies outside that line, and the last frame is the
 * engine's own result — the same result the store already holds.
 *
 * The pace is a **reading pace, not a rate constant**: a larger change, a cooler
 * mixture and a solid that has to be eaten away take a little longer to watch.
 * This release computes no kinetics, and `RATE_IS_MODELED` says so — the
 * analysis panel repeats it in both languages.
 */
import type { LabContent, LabItem } from "@/domain/types";
import { amountToG, amountToMol, liquidMl, tidy } from "./contents";

/** This release animates the approach to an engine result; it models no rate law. */
export const RATE_IS_MODELED = false;

/** Shortest and longest a reaction is played out (ms). */
export const MIN_DURATION_MS = 900;
export const MAX_DURATION_MS = 4200;
/** A 5 mmol change at 25 °C settles at this pace. */
const BASE_DURATION_MS = 1600;
const BASE_MOLES = 0.005;

const TRACE_MOL = 1e-12;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const clamp01 = (x: number) => clamp(Number.isFinite(x) ? x : 0, 0, 1);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** How a container is matched between the two engine answers. */
const keyOf = (c: LabContent) => `${c.compoundId}|${c.phase}`;

/** A reaction to play out: two engine answers and the window between them. */
export interface ReactionStep {
  /** The mixture before it reacted (the engine's own input). */
  before: LabContent[];
  /** The mixture afterwards (the engine's own output). */
  after: LabContent[];
  beforeTemperatureC: number;
  afterTemperatureC: number;
  /** Moles of the reactant that was used up most (for the pace only). */
  moles: number;
  /** Moles of gas that leave the vessel. */
  gasMoles: number;
  /** A solid product appears (precipitate, freed metal). */
  precipitating: boolean;
  /** A solid reactant is eaten away (metal, carbonate). */
  solidConsumed: boolean;
  /** Wall clock (ms) when this step started playing. */
  startedAt: number;
  /** How long it plays (ms). */
  durationMs: number;
}

/** One frame of the played-out reaction. */
export interface ReactionFrame {
  /** Linear share of the window, 0..1. */
  t: number;
  /** Visible progress: quick at first, slowing as it settles, 0..1. */
  progress: number;
  /** The window has ended; the container shows the engine's result itself. */
  done: boolean;
  /** Interpolated contents (display only — never fed back to the engine). */
  contents: LabContent[];
  temperatureC: number;
  volumeMl: number;
  /** 0..1: how hard the mixture is fizzing (rises, then falls as gas leaves). */
  fizzing: number;
  /** 0..1: how far a solid layer has settled. */
  settling: number;
  /** 0..1: heat/colour glow during the change. */
  glow: number;
}

/* ------------------------------------------------------------------ */
/* Contents between two engine answers                                 */
/* ------------------------------------------------------------------ */

/**
 * The mixture part-way through: every substance present before or after, its
 * amount interpolated. Straight-line, so nothing appears that neither engine
 * answer contains and total amounts at the ends are exactly the endpoints.
 */
export function interpolateContents(
  before: LabContent[],
  after: LabContent[],
  share: number,
): LabContent[] {
  const k = clamp01(share);
  const order: string[] = [];
  const sides = new Map<string, { before?: LabContent; after?: LabContent }>();
  const note = (c: LabContent, side: "before" | "after") => {
    const key = keyOf(c);
    const slot = sides.get(key);
    if (!slot) {
      order.push(key);
      sides.set(key, side === "before" ? { before: c } : { after: c });
      return;
    }
    slot[side] = c;
  };
  for (const c of before) note(c, "before");
  for (const c of after) note(c, "after");

  const out: LabContent[] = [];
  for (const key of order) {
    const { before: b, after: a } = sides.get(key)!;
    const mol = lerp(b ? amountToMol(b) : 0, a ? amountToMol(a) : 0, k);
    if (!(mol > TRACE_MOL)) continue;
    const source = a ?? b!;
    const volumeMl = lerp(b?.volumeMl ?? 0, a?.volumeMl ?? 0, k);
    const concentration = (a ?? b)!.concentration;
    const precipitate = a?.precipitate ?? b?.precipitate;
    out.push({
      compoundId: source.compoundId,
      amount: { value: tidy(mol), unit: "mol" },
      phase: source.phase,
      ...(volumeMl > 0 ? { volumeMl: tidy(volumeMl) } : {}),
      ...(concentration ? { concentration } : {}),
      ...(precipitate ? { precipitate: true } : {}),
    });
  }
  return out;
}

/** Grams of ordinary solids (pieces on the bench, not a settled precipitate). */
export function solidGOf(contents: LabContent[]): number {
  let grams = 0;
  for (const c of contents) {
    if (c.phase !== "solid" || c.precipitate) continue;
    grams += amountToG(c);
  }
  return grams;
}

/* ------------------------------------------------------------------ */
/* Colour                                                              */
/* ------------------------------------------------------------------ */

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Read `#rgb`, `#rrggbb`, `rgb(...)` or `rgba(...)`; null when it is neither. */
export function parseColor(color: string): Rgba | null {
  const text = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const digits =
      hex[1].length === 3
        ? hex[1]
            .split("")
            .map((d) => d + d)
            .join("")
        : hex[1];
    return {
      r: parseInt(digits.slice(0, 2), 16),
      g: parseInt(digits.slice(2, 4), 16),
      b: parseInt(digits.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(text);
  if (!rgb) return null;
  const parts = [rgb[1], rgb[2], rgb[3], rgb[4] ?? "1"].map(Number);
  if (parts.some((p) => !Number.isFinite(p))) return null;
  return { r: parts[0], g: parts[1], b: parts[2], a: clamp01(parts[3]) };
}

/**
 * A colour part-way between two, so a solution can be seen changing shade.
 * Unknown colours fall back to whichever side is known.
 */
export function blendColor(
  from: string | null | undefined,
  to: string | null | undefined,
  share: number,
): string {
  if (!from && !to) return "rgba(148, 197, 233, 0.45)";
  if (!from) return to!;
  if (!to) return from;
  const a = parseColor(from);
  const b = parseColor(to);
  if (!a) return to;
  if (!b) return from;
  const k = clamp01(share);
  const channel = (x: number, y: number) => Math.round(lerp(x, y, k));
  const alpha = Math.round(lerp(a.a, b.a, k) * 1000) / 1000;
  return `rgba(${channel(a.r, b.r)}, ${channel(a.g, b.g)}, ${channel(a.b, b.b)}, ${alpha})`;
}

/* ------------------------------------------------------------------ */
/* Pace                                                                */
/* ------------------------------------------------------------------ */

export interface PaceInput {
  /** Moles of the reactant that is used up most. */
  moles: number;
  temperatureC: number;
  gasMoles?: number;
  solidConsumed?: boolean;
}

/**
 * How long to play this reaction out. Illustrative only:
 * - more material → longer (√ scaling, so a tenfold change is not tenfold slow)
 * - a colder mixture → slower; a hot one → quicker (both clamped hard)
 * - a solid reactant has to be eaten away → slower
 * - gas escaping gets a little longer so the fizz can be seen
 * Never shorter than {@link MIN_DURATION_MS} nor longer than {@link MAX_DURATION_MS}.
 */
export function reactionDurationMs({
  moles,
  temperatureC,
  gasMoles = 0,
  solidConsumed = false,
}: PaceInput): number {
  const material = clamp(Math.sqrt(Math.max(0, moles) / BASE_MOLES), 0.55, 1.9);
  const warmth = clamp(Math.pow(2, (25 - temperatureC) / 30), 0.55, 1.6);
  const surface = solidConsumed ? 1.35 : 1;
  const fizz = 1 + Math.min(0.35, (Math.max(0, gasMoles) / 0.02) * 0.35);
  return Math.round(clamp(BASE_DURATION_MS * material * warmth * surface * fizz, MIN_DURATION_MS, MAX_DURATION_MS));
}

/* ------------------------------------------------------------------ */
/* From a container to a step                                         */
/* ------------------------------------------------------------------ */

/** Moles of each substance in a mixture, by compound and phase. */
function amountsOf(contents: LabContent[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of contents) {
    const key = keyOf(c);
    out.set(key, (out.get(key) ?? 0) + amountToMol(c));
  }
  return out;
}

/** Solid moles in a mixture, split into precipitated and ordinary solids. */
function solidsOf(contents: LabContent[]): { precipitate: number; ordinary: number } {
  let precipitate = 0;
  let ordinary = 0;
  for (const c of contents) {
    if (c.phase !== "solid") continue;
    if (c.precipitate) precipitate += amountToMol(c);
    else ordinary += amountToMol(c);
  }
  return { precipitate, ordinary };
}

/**
 * Turn a container's latest reaction into something to play out, or null when
 * there is no reaction to show. `startedAt` comes from the clock at the moment
 * the operation landed.
 */
export function reactionStepFor(
  item: LabItem,
  startedAt: number,
  gasMoles = 0,
): ReactionStep | null {
  const run = item.run;
  if (!run) return null;
  const before = run.input;
  const after = item.contents;
  const beforeAmounts = amountsOf(before);
  const afterAmounts = amountsOf(after);

  let used = 0;
  for (const [key, mol] of beforeAmounts) {
    const consumed = mol - (afterAmounts.get(key) ?? 0);
    if (consumed > used) used = consumed;
  }

  const beforeSolids = solidsOf(before);
  const afterSolids = solidsOf(after);
  const precipitating = afterSolids.precipitate > beforeSolids.precipitate + TRACE_MOL;
  const solidConsumed = beforeSolids.ordinary > afterSolids.ordinary + TRACE_MOL;

  const temperatureC = run.startTemperatureC;
  return {
    before,
    after,
    beforeTemperatureC: run.startTemperatureC,
    afterTemperatureC: item.temperatureC,
    moles: used,
    gasMoles,
    precipitating,
    solidConsumed,
    startedAt,
    durationMs: reactionDurationMs({
      moles: used,
      temperatureC,
      gasMoles,
      solidConsumed,
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Frames                                                              */
/* ------------------------------------------------------------------ */

/** Where the reaction has got to at `nowMs`. */
export function progressAt(step: ReactionStep, nowMs: number): ReactionFrame {
  const duration = step.durationMs > 0 ? step.durationMs : 1;
  const t = clamp01((nowMs - step.startedAt) / duration);
  const done = t >= 1;
  // Fast at first, then slowing down: the mixture is mostly changed early on.
  const progress = done ? 1 : 1 - Math.pow(1 - t, 2.4);
  const contents = done
    ? step.after
    : interpolateContents(step.before, step.after, progress);
  const envelope = Math.sin(Math.PI * t);
  return {
    t,
    progress,
    done,
    contents,
    temperatureC: done
      ? step.afterTemperatureC
      : lerp(step.beforeTemperatureC, step.afterTemperatureC, progress),
    volumeMl: liquidMl(contents),
    // Gas is produced through the change and leaves the vessel: strongest mid-way.
    fizzing: step.gasMoles > 0 ? envelope : 0,
    settling: progress,
    glow: envelope,
  };
}
