/**
 * Species registry — every substance that can sit in a container.
 *
 * The inventory (`COMPOUNDS`) is the shelf a learner picks from. Reactions
 * also form substances that are not on that shelf: AgCl, Cu(OH)2, K2SO4, Ag …
 * They are described here from their formula, so a product can be written back
 * into a container and then be weighed, poured, filtered or react again like
 * any other content.
 *
 * Nothing is guessed: the ions follow from charge balance, the molar mass from
 * the element dataset, the name from the ion names, and solubility comes from
 * the sourced table (`null` = not on record).
 */
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { ELEMENT_BY_SYMBOL } from "@/data/elements";
import type { CompoundRecord, IonSpec, SubstancePhase } from "@/domain/types";
import { parseIonCounts } from "./ions";
import { molarMass } from "./molar-mass";
import { INSOLUBLE_KSP, KSP_BY_SOLID, SOLUBILITY_25C } from "./rules/data";

/** Content ids of species formed by a reaction, e.g. "formed:AgCl". */
const FORMED_PREFIX = "formed:";

interface IonName {
  en: string;
  bn: string;
}

/** Cations that occur in one charge state only. */
const CATIONS: Record<string, IonName & { charge: number }> = {
  H: { charge: 1, en: "Hydrogen", bn: "হাইড্রোজেন" },
  Li: { charge: 1, en: "Lithium", bn: "লিথিয়াম" },
  Na: { charge: 1, en: "Sodium", bn: "সোডিয়াম" },
  K: { charge: 1, en: "Potassium", bn: "পটাশিয়াম" },
  NH4: { charge: 1, en: "Ammonium", bn: "অ্যামোনিয়াম" },
  Ag: { charge: 1, en: "Silver", bn: "সিলভার" },
  Mg: { charge: 2, en: "Magnesium", bn: "ম্যাগনেশিয়াম" },
  Ca: { charge: 2, en: "Calcium", bn: "ক্যালসিয়াম" },
  Ba: { charge: 2, en: "Barium", bn: "বেরিয়াম" },
  Zn: { charge: 2, en: "Zinc", bn: "জিংক" },
  Al: { charge: 3, en: "Aluminium", bn: "অ্যালুমিনিয়াম" },
};

/** Cations whose name carries the charge, e.g. copper(II). */
const VARIABLE_CATIONS: Record<string, IonName> = {
  Fe: { en: "Iron", bn: "আয়রন" },
  Cu: { en: "Copper", bn: "কপার" },
  Ni: { en: "Nickel", bn: "নিকেল" },
  Sn: { en: "Tin", bn: "টিন" },
  Pb: { en: "Lead", bn: "সীসা" },
};

const ANIONS: Record<string, IonName & { charge: number }> = {
  Cl: { charge: 1, en: "chloride", bn: "ক্লোরাইড" },
  Br: { charge: 1, en: "bromide", bn: "ব্রোমাইড" },
  I: { charge: 1, en: "iodide", bn: "আয়োডাইড" },
  F: { charge: 1, en: "fluoride", bn: "ফ্লোরাইড" },
  OH: { charge: 1, en: "hydroxide", bn: "হাইড্রক্সাইড" },
  NO3: { charge: 1, en: "nitrate", bn: "নাইট্রেট" },
  NO2: { charge: 1, en: "nitrite", bn: "নাইট্রাইট" },
  HCO3: { charge: 1, en: "bicarbonate", bn: "বাইকার্বনেট" },
  CH3COO: { charge: 1, en: "acetate", bn: "অ্যাসিটেট" },
  SO4: { charge: 2, en: "sulfate", bn: "সালফেট" },
  SO3: { charge: 2, en: "sulfite", bn: "সালফাইট" },
  CO3: { charge: 2, en: "carbonate", bn: "কার্বনেট" },
  PO4: { charge: 3, en: "phosphate", bn: "ফসফেট" },
};

const ROMAN: Record<number, string> = { 1: "I", 2: "II", 3: "III", 4: "IV" };

interface SaltIons {
  cation: Required<IonSpec>;
  anion: Required<IonSpec>;
  name: IonName;
}

/** Split a salt formula into its two ions, or null when it is not a salt. */
function saltIons(formula: string): SaltIons | null {
  let counts: Record<string, number>;
  try {
    counts = parseIonCounts(formula);
  } catch {
    return null;
  }
  const symbols = Object.keys(counts);
  const an = symbols.find((s) => ANIONS[s]);
  const cat = symbols.find((s) => CATIONS[s] || VARIABLE_CATIONS[s]);
  if (symbols.length !== 2 || !an || !cat) return null;

  // Electroneutrality fixes the cation charge: Fe2(SO4)3 → 3·2/2 = +3.
  const charge = (counts[an] * ANIONS[an].charge) / counts[cat];
  if (!Number.isInteger(charge) || charge < 1) return null;
  const fixed = CATIONS[cat];
  if (fixed && fixed.charge !== charge) return null;

  const stem = fixed ?? {
    en: `${VARIABLE_CATIONS[cat].en}(${ROMAN[charge] ?? charge})`,
    bn: `${VARIABLE_CATIONS[cat].bn}(${ROMAN[charge] ?? charge})`,
  };
  return {
    cation: { sym: cat, charge, count: counts[cat] },
    anion: { sym: an, charge: -ANIONS[an].charge, count: counts[an] },
    name: { en: `${stem.en} ${ANIONS[an].en}`, bn: `${stem.bn} ${ANIONS[an].bn}` },
  };
}

/** Solution tint of an inventory salt that carries the same cation (Cu²⁺ blue …). */
function tintOfCation(cation: IonSpec): Pick<CompoundRecord, "color" | "colorHex"> {
  const donor = COMPOUNDS.find(
    (c) =>
      c.colorHex &&
      c.ions?.cations?.some((k) => k.sym === cation.sym && k.charge === cation.charge),
  );
  return donor ? { color: donor.color, colorHex: donor.colorHex } : {};
}

function describeFormula(formula: string): CompoundRecord | undefined {
  let molarMassGmol: number;
  try {
    molarMassGmol = Math.round(molarMass(formula).molarMassGmol * 1000) / 1000;
  } catch {
    return undefined; // not a formula the element dataset can resolve
  }
  const base = {
    id: `${FORMED_PREFIX}${formula}`,
    formula,
    synonyms: [],
    molarMassGmol,
    safety: { hazardClasses: [], hazardStatements: [], incompatibilities: [], virtualOnly: true },
    sources: ["rule-engine"],
    dataStatus: "approximate" as const,
    usedInExperiments: [],
  };

  // A free metal released by displacement (Ag from AgNO3).
  const element = ELEMENT_BY_SYMBOL[formula];
  if (element) {
    const ion = CATIONS[formula];
    return {
      ...base,
      name: element.nameEn,
      nameBn: element.nameBn ?? undefined,
      phase: element.phase,
      inventoryCategory: ion ? "metal" : "other",
      acidBase: "neutral",
      ...(ion ? { metal: { cation: formula, charge: ion.charge } } : {}),
    };
  }

  const salt = saltIons(formula);
  if (!salt) return { ...base, name: formula, phase: "unknown" };

  const hydroxide = salt.anion.sym === "OH";
  const solubility = SOLUBILITY_25C[`${salt.cation.sym}${salt.cation.charge}`]?.[salt.anion.sym];
  return {
    ...base,
    name: salt.name.en,
    nameBn: salt.name.bn,
    phase: "solid",
    inventoryCategory: hydroxide ? "base" : "salt",
    acidBase: "neutral",
    strongElectrolyte: true,
    ...(hydroxide ? { nHydroxides: salt.anion.count } : {}),
    ions: { cations: [salt.cation], anions: [salt.anion] },
    solubilityG100g: solubility ?? null,
    ...tintOfCation(salt.cation),
  };
}

const INVENTORY_BY_FORMULA = new Map<string, CompoundRecord>();
for (const c of COMPOUNDS) {
  if (!INVENTORY_BY_FORMULA.has(c.formula)) INVENTORY_BY_FORMULA.set(c.formula, c);
}
const formedCache = new Map<string, CompoundRecord | undefined>();

/** Record for a formula: the inventory chemical, else one derived from its ions. */
export function speciesByFormula(formula: string): CompoundRecord | undefined {
  const known = INVENTORY_BY_FORMULA.get(formula);
  if (known) return known;
  if (!formedCache.has(formula)) formedCache.set(formula, describeFormula(formula));
  return formedCache.get(formula);
}

/** Record for a container content id ("hcl", or "formed:AgCl" for a product). */
export function resolveSpecies(id: string): CompoundRecord | undefined {
  if (id.startsWith(FORMED_PREFIX)) return speciesByFormula(id.slice(FORMED_PREFIX.length));
  return COMPOUND_BY_ID[id];
}

/* ------------------------------------------------------------------ */
/* solubility                                                          */
/* ------------------------------------------------------------------ */

/**
 * Grams that dissolve per 100 g of water: 0 for metals, oxides and insoluble
 * salts, the recorded value where there is one, and null when none is on record.
 */
export function solubilityLimit(rec: CompoundRecord): number | null {
  if (rec.metal || rec.inventoryCategory === "oxide") return 0;
  const ksp = KSP_BY_SOLID[rec.formula]?.ksp;
  if (ksp !== undefined && ksp < INSOLUBLE_KSP) return 0;
  const g = rec.solubilityG100g ?? null;
  return g !== null && g < 0.1 ? 0 : g;
}

/** True when the substance stays a solid in water (AgCl, CaCO3, Zn …). */
export function isInsoluble(rec: CompoundRecord): boolean {
  return solubilityLimit(rec) === 0;
}

/**
 * Moles of a substance that are in solution. A solid counts only as far as its
 * recorded solubility allows; anything already dissolved counts in full. With
 * no solubility on record the solid is taken to dissolve completely, which is
 * the assumption the precipitation rule already states to the user.
 */
export function dissolvedMoles(
  rec: CompoundRecord,
  phase: SubstancePhase | string,
  moles: number,
  waterMl: number,
): number {
  if (phase !== "solid" && phase !== "s") return moles;
  if (!(waterMl > 0)) return 0;
  const limit = solubilityLimit(rec);
  if (limit === null || !rec.molarMassGmol) return moles;
  return Math.min(moles, (limit * waterMl) / 100 / rec.molarMassGmol);
}
