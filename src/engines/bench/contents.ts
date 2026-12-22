/**
 * What is in a container, and the arithmetic of handling it: how much it
 * weighs, how much room it takes, and how it splits, merges, dissolves and
 * evaporates.
 *
 * Pure and deterministic. No reaction happens here: entries are the substances
 * that were put in, and reaction results are read from them by the chemistry
 * engine (engine-input.ts).
 *
 * The model (every assumption is listed in docs/LAB_OPERATIONS.md):
 *  - a solution is water plus solute; the solute adds mass but no volume
 *  - water weighs 1 g/mL; pure liquids use their recorded density
 *  - volumes simply add up when liquids are mixed
 */
import type { CompoundRecord, LabContent, LabItem, UndissolvedReason } from "@/domain/types";
import { contentMoles, quantityToGrams } from "@/domain/chemical-management";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { ELEMENT_BY_SYMBOL } from "@/data/elements";
import { EQUIPMENT_BY_ID } from "@/data/equipment";

/** Room temperature: everything from the shelf, and every empty vessel. */
export const AMBIENT_C = 25;
/** Less liquid than this is floating-point dust, not liquid. */
export const TRACE_ML = 1e-6;
const TRACE_MOL = 1e-12;
const TRACE_G = 1e-9;

const WATER_G_PER_ML = 1;
/** Solids without a recorded density count as 1 g/cm³, which overstates their size. */
const FALLBACK_SOLID_G_PER_ML = 1;
/** Pharmacopoeia definition of "practically insoluble": below 0.01 g per 100 g water. */
const INSOLUBLE_BELOW_G100G = 0.01;

/** Drop binary rounding noise (0.30000000000000004 → 0.3) without losing real digits. */
export function tidy(x: number): number {
  return Number(x.toPrecision(12));
}

/* ------------------------------------------------------------------ */
/* One entry                                                           */
/* ------------------------------------------------------------------ */

function molarMassOf(compoundId: string): number {
  return COMPOUND_BY_ID[compoundId]?.molarMassGmol ?? 0;
}

/** Amount of an entry in mol, whatever unit it was entered in (0 when that cannot be worked out). */
export function amountToMol(c: LabContent): number {
  return contentMoles(c, COMPOUND_BY_ID[c.compoundId]) ?? 0;
}

/** Amount of an entry in g, whatever unit it was entered in (0 when that cannot be worked out). */
export function amountToG(c: LabContent): number {
  return quantityToGrams(c.amount, COMPOUND_BY_ID[c.compoundId]) ?? 0;
}

function contentMassG(c: LabContent): number {
  if (c.phase === "solid") return amountToG(c);
  const ml = c.volumeMl ?? 0;
  if (c.phase === "aqueous") return ml * WATER_G_PER_ML + amountToG(c);
  return ml * (COMPOUND_BY_ID[c.compoundId]?.densityGcm3 ?? WATER_G_PER_ML);
}

/** g/mL of a solid; metals fall back to the periodic-table dataset. */
function solidDensity(rec: CompoundRecord | undefined): number {
  const element = rec?.metal ? ELEMENT_BY_SYMBOL[rec.metal.cation]?.densityGcm3 : null;
  return rec?.densityGcm3 ?? element ?? FALLBACK_SOLID_G_PER_ML;
}

/* ------------------------------------------------------------------ */
/* A whole container                                                   */
/* ------------------------------------------------------------------ */

type Holding = Pick<LabItem, "contents" | "residue">;

/** Liquid volume of a list of entries, mL. */
export function liquidMl(contents: LabContent[]): number {
  return tidy(contents.reduce((sum, c) => sum + (c.phase === "solid" ? 0 : (c.volumeMl ?? 0)), 0));
}

/** The part of the liquid that is water or an aqueous solution, mL. */
function aqueousMl(contents: LabContent[]): number {
  return liquidMl(contents.filter((c) => c.phase === "aqueous" || c.compoundId === "h2o"));
}

/** Liquid volume of a container's contents in mL (solids excluded). */
export function liquidVolumeMl(item: LabItem): number {
  return liquidMl(item.contents);
}

/** Unrounded mass of everything in the container, g. */
export function exactMassG({ contents, residue = [] }: Holding): number {
  return (
    contents.reduce((sum, c) => sum + contentMassG(c), 0) +
    residue.reduce((sum, r) => sum + r.massG, 0)
  );
}

/** Mass of everything in the container to the milligram (vessel tared). */
export function massG(item: Holding): number {
  return Math.round(exactMassG(item) * 1000) / 1000;
}

/** Room taken up by the solids, mL. */
export function solidVolumeMl({ contents, residue = [] }: Holding): number {
  const solids = contents
    .filter((c) => c.phase === "solid")
    .reduce((sum, c) => sum + amountToG(c) / solidDensity(COMPOUND_BY_ID[c.compoundId]), 0);
  const filtered = residue.reduce(
    (sum, r) => sum + r.massG / solidDensity(COMPOUNDS.find((c) => c.formula === r.formula)),
    0,
  );
  return tidy(solids + filtered);
}

/** Capacity of an item in mL (0 for tools). */
export function capacityOf(item: LabItem): number {
  return EQUIPMENT_BY_ID[item.equipmentId]?.capacityMl ?? 0;
}

/** Room left in the container, mL. Solids take up space too. */
export function freeVolumeMl(item: LabItem): number {
  return Math.max(0, tidy(capacityOf(item) - liquidVolumeMl(item) - solidVolumeMl(item)));
}

export function isEmpty({ contents, residue = [] }: Holding): boolean {
  return contents.length === 0 && residue.length === 0;
}

/** True when stirring could not change anything: at most one liquid, no solid in it. */
export function isUniform(contents: LabContent[]): boolean {
  if (liquidMl(contents) <= TRACE_ML) return true;
  return contents.length <= 1;
}

/**
 * Strength of a dissolved substance as it is now, mol/L: all of it in this
 * container over the whole liquid. Null for solids and pure liquids.
 */
export function currentMolarity(contents: LabContent[], entry: LabContent): number | null {
  const ml = liquidMl(contents);
  if (entry.phase !== "aqueous" || ml <= TRACE_ML) return null;
  const mol = contents
    .filter((c) => c.phase === "aqueous" && c.compoundId === entry.compoundId)
    .reduce((sum, c) => sum + amountToMol(c), 0);
  return tidy(mol / (ml / 1000));
}

/** How much of each compound the container holds, dissolved and undissolved together. */
export function compoundTotals(contents: LabContent[]): Array<{ compoundId: string; mol: number; massG: number }> {
  return [...new Set(contents.map((c) => c.compoundId))].map((compoundId) => {
    const entries = contents.filter((c) => c.compoundId === compoundId);
    return {
      compoundId,
      mol: entries.reduce((sum, c) => sum + amountToMol(c), 0),
      massG: entries.reduce((sum, c) => sum + amountToG(c), 0),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Merging and splitting                                               */
/* ------------------------------------------------------------------ */

/** Strength of the bottle an entry came from, mol/L. Null: a solid, a pure liquid, or mixed since. */
export function stockMolarity({ concentration }: LabContent): number | null {
  if (concentration?.unit === "M") return concentration.value;
  if (concentration?.unit === "mM") return concentration.value / 1000;
  return null;
}

/** False for an amount that cannot be turned into moles. It is kept apart, never counted as nothing. */
const countable = (c: LabContent) => contentMoles(c, COMPOUND_BY_ID[c.compoundId]) !== null;

function mergeEntry(a: LabContent, b: LabContent): LabContent {
  if (a.phase === "solid") {
    if (a.amount.unit === b.amount.unit) {
      return { ...a, amount: { value: tidy(a.amount.value + b.amount.value), unit: a.amount.unit } };
    }
    return { ...a, amount: { value: tidy(amountToG(a) + amountToG(b)), unit: "g" } };
  }
  const merged: LabContent = {
    compoundId: a.compoundId,
    amount: { value: tidy(amountToMol(a) + amountToMol(b)), unit: "mol" },
    phase: a.phase,
    volumeMl: tidy((a.volumeMl ?? 0) + (b.volumeMl ?? 0)),
  };
  // Two different stocks no longer share one stock strength.
  if (a.concentration && stockMolarity(a) === stockMolarity(b)) merged.concentration = a.concentration;
  return merged;
}

function mergeInto(base: LabContent[], incoming: LabContent[], anyStock: boolean): LabContent[] {
  const out = [...base];
  for (const c of incoming) {
    const at = out.findIndex(
      (x) =>
        x.compoundId === c.compoundId &&
        x.phase === c.phase &&
        (anyStock || stockMolarity(x) === stockMolarity(c)) &&
        countable(x) &&
        countable(c),
    );
    if (at < 0) out.push(c);
    else out[at] = mergeEntry(out[at], c);
  }
  return out;
}

/**
 * Add entries to a container's contents. The same chemical from bottles of
 * different strength stays on separate lines until the liquid is stirred.
 */
export function mergeContents(base: LabContent[], incoming: LabContent[]): LabContent[] {
  return mergeInto(base, incoming, false);
}

/** One even liquid: a single entry per compound and phase, whichever bottle it came from. */
export function evenOut(contents: LabContent[]): LabContent[] {
  return mergeInto([], contents, true);
}

/** Add filtration residue to residue, one line per formula. */
export function mergeResidue(
  base: NonNullable<LabItem["residue"]>,
  incoming: NonNullable<LabItem["residue"]>,
): NonNullable<LabItem["residue"]> {
  const out = [...base];
  for (const r of incoming) {
    const at = out.findIndex((x) => x.formula === r.formula);
    if (at < 0) out.push(r);
    else out[at] = { ...r, massG: Math.round((out[at].massG + r.massG) * 1e4) / 1e4 };
  }
  return out;
}

/**
 * Pour `volumeMl` off the liquid. Every dissolved or liquid entry leaves in
 * the same proportion; solids stay. The two halves add up to the original.
 */
export function splitLiquid(
  contents: LabContent[],
  volumeMl: number,
): { poured: LabContent[]; left: LabContent[]; pouredMl: number } {
  const total = liquidMl(contents);
  const all = total - volumeMl <= TRACE_ML;
  const share = all ? 1 : volumeMl / total;
  const poured: LabContent[] = [];
  const left: LabContent[] = [];
  for (const c of contents) {
    if (c.phase === "solid") {
      left.push(c);
    } else if (all) {
      poured.push(c);
    } else {
      const mol = amountToMol(c);
      const ml = c.volumeMl ?? 0;
      const outMol = tidy(mol * share);
      const outMl = tidy(ml * share);
      poured.push({ ...c, amount: { value: outMol, unit: "mol" }, volumeMl: outMl });
      left.push({ ...c, amount: { value: tidy(mol - outMol), unit: "mol" }, volumeMl: tidy(ml - outMl) });
    }
  }
  return { poured, left, pouredMl: all ? total : volumeMl };
}

/**
 * Temperature after two portions meet, with no heat lost: the average weighted
 * by liquid volume (1 g/mL, same heat capacity for every liquid, as in the
 * chemistry engine). Solids count only when there is no liquid at all.
 */
export function mixTemperatureC(
  a: { contents: LabContent[]; temperatureC: number },
  b: { contents: LabContent[]; temperatureC: number },
): number {
  let wa = liquidMl(a.contents);
  let wb = liquidMl(b.contents);
  if (wa + wb <= TRACE_ML) {
    wa = exactMassG(a);
    wb = exactMassG(b);
  }
  if (wa + wb <= 0) return AMBIENT_C;
  return tidy((wa * a.temperatureC + wb * b.temperatureC) / (wa + wb));
}

/* ------------------------------------------------------------------ */
/* Dissolving                                                          */
/* ------------------------------------------------------------------ */

/** g per 100 g water; 0 = practically insoluble; null = not on record. */
export function solubilityOf(rec: CompoundRecord): number | null {
  if (rec.metal || rec.insoluble) return 0;
  const s = rec.solubilityG100g ?? null;
  return s !== null && s < INSOLUBLE_BELOW_G100G ? 0 : s;
}

export interface DissolveResult {
  contents: LabContent[];
  dissolved: Array<{ compoundId: string; massG: number }>;
  undissolved: Array<{ compoundId: string; massG: number; reason: UndissolvedReason }>;
}

/**
 * Stir: even out the liquid and dissolve what can dissolve. Each solid goes
 * into the water present until its recorded solubility is reached. Without a
 * recorded figure nothing dissolves, because the amount would be a guess.
 */
export function dissolveSolids(unstirred: LabContent[]): DissolveResult {
  const contents = evenOut(unstirred);
  const waterMl = aqueousMl(contents);
  const dissolved: DissolveResult["dissolved"] = [];
  const undissolved: DissolveResult["undissolved"] = [];
  let out = contents;

  for (const solid of contents.filter((c) => c.phase === "solid")) {
    const rec = COMPOUND_BY_ID[solid.compoundId];
    const grams = amountToG(solid);
    const solubility = rec ? solubilityOf(rec) : null;
    const blocked: UndissolvedReason | null =
      solubility === 0 ? "insoluble" : solubility === null ? "no-data" : waterMl <= TRACE_ML ? "no-water" : null;
    if (!rec || blocked) {
      undissolved.push({ compoundId: solid.compoundId, massG: grams, reason: blocked ?? "no-data" });
      continue;
    }
    // Everything of this formula already in solution uses up the same capacity.
    const alreadyG = out
      .filter((c) => c.phase === "aqueous" && COMPOUND_BY_ID[c.compoundId]?.formula === rec.formula)
      .reduce((sum, c) => sum + amountToG(c), 0);
    const room = Math.max(0, (solubility! * waterMl * WATER_G_PER_ML) / 100 - alreadyG);
    const goes = room >= grams - TRACE_G ? grams : room;
    const stays = grams - goes;
    if (goes > TRACE_G) {
      dissolved.push({ compoundId: solid.compoundId, massG: tidy(goes) });
      out = out.flatMap((c) => {
        if (c !== solid) return [c];
        return stays > TRACE_G ? [{ ...c, amount: { value: tidy(stays), unit: "g" as const } }] : [];
      });
      out = evenOut([
        ...out,
        {
          compoundId: solid.compoundId,
          amount: { value: tidy(goes / rec.molarMassGmol!), unit: "mol" },
          phase: "aqueous",
          volumeMl: 0, // the solute adds mass, not volume
        },
      ]);
    }
    if (stays > TRACE_G) {
      undissolved.push({ compoundId: solid.compoundId, massG: tidy(stays), reason: "saturated" });
    }
  }
  return { contents: out, dissolved, undissolved };
}

/* ------------------------------------------------------------------ */
/* Evaporation                                                         */
/* ------------------------------------------------------------------ */

/** Acids that stay behind as liquid when their water boils off. */
const NON_VOLATILE_ACIDS = new Set(["h2so4", "h3po4"]);

type SoluteFate = "crystallises" | "leaves-with-water" | "stays-liquid";

/** What a dissolved substance does once there is too little water for it. */
function soluteFate(rec: CompoundRecord): SoluteFate {
  if (NON_VOLATILE_ACIDS.has(rec.id)) return "stays-liquid";
  if (rec.phase === "solid" || rec.indicator || solidFormOf(rec) !== rec) return "crystallises";
  return "leaves-with-water";
}

/**
 * The solid behind a ready-made solution: "sodium chloride solution" is dissolved
 * sodium chloride, and dries to it. Other chemicals are returned unchanged.
 */
export function solidFormOf(rec: CompoundRecord): CompoundRecord {
  if (rec.phase === "solid") return rec;
  return COMPOUNDS.find((c) => c.phase === "solid" && c.formula === rec.formula) ?? rec;
}

/** Smallest volume the liquid can be reduced to: concentrated sulfuric or phosphoric acid. */
function unevaporableMl(contents: LabContent[]): number {
  return contents.reduce((sum, c) => {
    const max = COMPOUND_BY_ID[c.compoundId]?.maxMolarity;
    if (c.phase === "solid" || !NON_VOLATILE_ACIDS.has(c.compoundId) || !max) return sum;
    return sum + (amountToMol(c) / max) * 1000;
  }, 0);
}

/**
 * Boil `evapMl` off an open dish. Volumes shrink in proportion; the solutes
 * stay until the remaining water cannot hold them:
 *  - solids crystallise beyond their recorded solubility, and completely once
 *    the dish is dry (no figure needed for that)
 *  - gases and volatile liquids (HCl, NH3, acetic acid…) leave as vapour beyond
 *    their strongest solution, and completely once the dish is dry
 *  - sulfuric and phosphoric acid stay behind as concentrated acid
 */
export function evaporateContents(unboiled: LabContent[], evapMl: number): LabContent[] {
  const before = liquidMl(unboiled);
  if (!(evapMl > 0) || before <= TRACE_ML) return unboiled;
  const removable = Math.max(0, before - unevaporableMl(unboiled));
  if (removable <= TRACE_ML) return unboiled;
  const contents = evenOut(unboiled); // boiling mixes the liquid
  const scale = (before - Math.min(evapMl, removable)) / before;
  const dry = before * scale <= TRACE_ML;

  const wet: LabContent[] = [];
  for (const c of contents) {
    if (c.phase === "solid") wet.push(c);
    else if (c.phase === "aqueous") wet.push({ ...c, volumeMl: dry ? 0 : tidy((c.volumeMl ?? 0) * scale) });
    else if (!dry) {
      wet.push({
        ...c,
        amount: { value: tidy(amountToMol(c) * scale), unit: "mol" },
        volumeMl: tidy((c.volumeMl ?? 0) * scale),
      });
    }
  }

  const waterMl = aqueousMl(wet);
  const totalMl = liquidMl(wet);
  const out: LabContent[] = [];
  const crystals: LabContent[] = [];
  const usedG: Record<string, number> = {};
  for (const c of wet) {
    const rec = COMPOUND_BY_ID[c.compoundId];
    const mol = amountToMol(c);
    if (c.phase !== "aqueous" || !rec) {
      out.push(c);
      continue;
    }
    const fate = soluteFate(rec);
    const molarMass = rec.molarMassGmol ?? 0;
    let staysMol = mol;
    if (fate === "crystallises") {
      if (dry) staysMol = 0;
      else if (molarMass > 0 && rec.solubilityG100g != null) {
        const room = (rec.solubilityG100g * waterMl) / 100 - (usedG[rec.formula] ?? 0);
        staysMol = Math.min(mol, Math.max(0, room) / molarMass);
        usedG[rec.formula] = (usedG[rec.formula] ?? 0) + staysMol * molarMass;
      }
    } else if (fate === "leaves-with-water") {
      if (dry) staysMol = 0;
      else if (rec.maxMolarity) staysMol = Math.min(mol, (rec.maxMolarity * totalMl) / 1000);
    }
    if (fate === "crystallises" && mol - staysMol > TRACE_MOL && molarMass > 0) {
      crystals.push({
        compoundId: solidFormOf(rec).id,
        amount: { value: tidy((mol - staysMol) * molarMass), unit: "g" },
        phase: "solid",
      });
    }
    // Water without its solute is still water; keep the volume that belongs to this entry.
    if (staysMol > TRACE_MOL) out.push({ ...c, amount: { value: tidy(staysMol), unit: "mol" } });
    else if ((c.volumeMl ?? 0) > TRACE_ML) out.push(waterEntry(c.volumeMl!));
  }
  return mergeContents(mergeContents([], out), crystals);
}

/** Plain water of a given volume. */
export function waterEntry(volumeMl: number): LabContent {
  return {
    compoundId: "h2o",
    amount: { value: tidy((volumeMl * WATER_G_PER_ML) / molarMassOf("h2o")), unit: "mol" },
    phase: "liquid",
    volumeMl: tidy(volumeMl),
  };
}
