/**
 * Arithmetic on container contents: amounts, volumes, mixing, splitting,
 * dissolving. Pure and deterministic; no reaction chemistry (see execute.ts).
 *
 * How a solution is stored: a reagent added as a solution carries its own
 * liquid volume. Once a mixture has reacted, one water entry carries the
 * volume and every dissolved species is listed by amount only. Either way the
 * vessel's volume is the sum of `volumeMl` over everything that is not solid.
 */
import type { LabContent } from "@/domain/types";
import { MOLE_EPS, substanceMoles } from "./simulate";
import { resolveSpecies, solubilityLimit } from "./species";

export const WATER_ID = "h2o";
/** g/mol; with 1 g/mL this turns a water volume into moles. */
export const WATER_MOLAR_MASS = 18.015;

/** Strip binary rounding noise without losing real precision. */
export const tidy = (x: number): number => (x === 0 ? 0 : Number(x.toPrecision(12)));

/** Amount of a content in moles (0 when it cannot be expressed in moles). */
export function contentMoles(c: LabContent): number {
  try {
    const moles = substanceMoles(c);
    return Number.isFinite(moles) ? moles : 0;
  } catch {
    return 0;
  }
}

/** Mass of a content in grams, from its amount (not its volume). */
export function contentGrams(c: LabContent): number {
  if (c.amount.unit === "g") return c.amount.value;
  return contentMoles(c) * (resolveSpecies(c.compoundId)?.molarMassGmol ?? 0);
}

/** Total liquid volume in mL. */
export function liquidMl(contents: LabContent[]): number {
  return contents.reduce((sum, c) => sum + (c.phase === "solid" ? 0 : (c.volumeMl ?? 0)), 0);
}

/** A liquid that mixes into the aqueous phase: water, or an acid/base. */
export function isAqueousLiquid(c: LabContent): boolean {
  if (c.phase === "solid") return false;
  if (c.phase !== "liquid" || c.compoundId === WATER_ID) return true;
  const kind = resolveSpecies(c.compoundId)?.acidBase;
  return kind !== undefined && kind !== "neutral";
}

/** Same substance in the same form, so two amounts can be added together. */
function sameForm(a: LabContent, b: LabContent): boolean {
  return (
    a.compoundId === b.compoundId &&
    a.phase === b.phase &&
    !a.precipitate === !b.precipitate &&
    (a.concentration?.value ?? null) === (b.concentration?.value ?? null)
  );
}

/** Contents of `base` after `added` has been put in (nothing reacts yet). */
export function mergeContents(base: LabContent[], added: LabContent[]): LabContent[] {
  const out = [...base];
  for (const c of added) {
    const i = out.findIndex((x) => sameForm(x, c));
    if (i < 0) {
      out.push(c);
      continue;
    }
    const prev = out[i];
    const amount =
      prev.amount.unit === c.amount.unit
        ? { value: tidy(prev.amount.value + c.amount.value), unit: prev.amount.unit }
        : { value: tidy(contentMoles(prev) + contentMoles(c)), unit: "mol" as const };
    const volumeMl = (prev.volumeMl ?? 0) + (c.volumeMl ?? 0);
    out[i] = { ...prev, amount, ...(c.phase === "solid" ? {} : { volumeMl: tidy(volumeMl) }) };
  }
  return out;
}

/**
 * Take a fraction of a container's contents. The mixture counts as evenly
 * stirred, so solids go along unless `solids` is false (drawing clear liquid).
 */
export function splitContents(
  contents: LabContent[],
  fraction: number,
  { solids = true }: { solids?: boolean } = {},
): { taken: LabContent[]; left: LabContent[] } {
  const f = Math.min(1, Math.max(0, fraction));
  const taken: LabContent[] = [];
  const left: LabContent[] = [];
  const part = (c: LabContent, share: number): LabContent => ({
    ...c,
    amount: { ...c.amount, value: tidy(c.amount.value * share) },
    ...(c.volumeMl === undefined ? {} : { volumeMl: tidy(c.volumeMl * share) }),
  });
  const matters = (c: LabContent) => contentMoles(c) > MOLE_EPS || (c.volumeMl ?? 0) > 1e-6;
  for (const c of contents) {
    if (c.phase === "solid" && !solids) {
      left.push(c);
      continue;
    }
    const out = f === 1 ? c : part(c, f);
    const rest = part(c, 1 - f);
    if (matters(out)) taken.push(out);
    if (f < 1 && matters(rest)) left.push(rest);
  }
  return { taken, left };
}

/**
 * Temperature of two combined portions from their heat balance, taking the
 * liquids as water (the assumption the reaction-heat model makes too). A
 * portion without liquid carries no heat capacity in this model.
 */
export function mixTemperature(
  a: { contents: LabContent[]; temperatureC: number },
  b: { contents: LabContent[]; temperatureC: number },
): number {
  const va = liquidMl(a.contents);
  const vb = liquidMl(b.contents);
  if (va + vb <= 0) return a.contents.length > 0 ? a.temperatureC : b.temperatureC;
  const t = (va * a.temperatureC + vb * b.temperatureC) / (va + vb);
  return Math.round(t * 100) / 100;
}

export interface DissolvedAmount {
  compoundId: string;
  moles: number;
}

/**
 * Let soluble solids dissolve in the water of the vessel, up to their recorded
 * solubility (g per 100 g of water). Insoluble solids, metals and precipitates
 * stay where they are; what exceeds the solubility stays solid.
 */
export function dissolveSolids(contents: LabContent[]): {
  contents: LabContent[];
  dissolved: DissolvedAmount[];
} {
  const waterMl = contents.reduce((s, c) => s + (isAqueousLiquid(c) ? (c.volumeMl ?? 0) : 0), 0);
  const dissolved: DissolvedAmount[] = [];
  if (!(waterMl > 0)) return { contents, dissolved };

  let out = [...contents];
  for (const c of contents) {
    if (c.phase !== "solid" || c.precipitate) continue;
    const rec = resolveSpecies(c.compoundId);
    const limit = rec ? solubilityLimit(rec) : 0;
    if (!rec || limit === 0) continue;
    const moles = contentMoles(c);
    const already = out
      .filter((x) => x.phase !== "solid" && x.compoundId === c.compoundId)
      .reduce((s, x) => s + contentMoles(x), 0);
    const room =
      limit === null || !rec.molarMassGmol
        ? moles // no solubility on record: taken to dissolve completely
        : (limit * waterMl) / 100 / rec.molarMassGmol - already;
    const amount = Math.min(moles, Math.max(0, room));
    if (!(amount > MOLE_EPS)) continue;

    dissolved.push({ compoundId: c.compoundId, moles: amount });
    const rest = moles - amount;
    out = out.flatMap((x) =>
      x !== c ? [x] : rest > MOLE_EPS ? [{ ...c, amount: { value: tidy(rest), unit: "mol" } }] : [],
    );
    const solution = out.findIndex((x) => x.phase === "aqueous" && x.compoundId === c.compoundId);
    if (solution >= 0) {
      const prev = out[solution];
      out[solution] = {
        compoundId: prev.compoundId,
        phase: "aqueous",
        amount: { value: tidy(contentMoles(prev) + amount), unit: "mol" },
        volumeMl: prev.volumeMl,
      };
    } else {
      out.push({
        compoundId: c.compoundId,
        phase: "aqueous",
        amount: { value: tidy(amount), unit: "mol" },
        volumeMl: 0,
      });
    }
  }
  return dissolved.length > 0 ? { contents: out, dissolved } : { contents, dissolved };
}
