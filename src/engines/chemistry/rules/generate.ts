/**
 * Rule-based reaction generator — Phase 1 of the reaction-coverage roadmap.
 *
 * When the curated registry (`findReactionsForReactants`) has no match, this
 * module derives a ReactionRecord from explicit, sourced rules:
 *
 *   0. not-modeled guard (alkali metals in water media, oxidising acids)
 *   1. metal + cold water (Na, Ca)
 *   2. carbonate + acid → CO₂            (gas-evolution)
 *   3. precipitation when Q > Ksp        (Ksp table)
 *   4. metal + dilute non-oxidising acid → H₂   (metal-acid, E° < 0)
 *   5. single displacement               (activity series)
 *   6. acid–base neutralisation          (salt formula from ion charges)
 *
 * Every product string is built from ion charges and passed through the
 * existing balancer — nothing is invented. Pairs no rule covers fall
 * through to the engine's honest no-reaction path.
 */
import { COMPOUND_BY_ID, COMPOUNDS } from "@/data/compounds";
import type {
  CompoundRecord,
  ExperimentInput,
  IonSpec,
  ReactionRecord,
  SafetyData,
  Warning,
} from "@/domain/types";
import { balanceEquation, parseEquation } from "../equation";
import { buildSaltFormula } from "./salt";
import {
  ACTIVITY_E0,
  ALKALI,
  DISPLACEMENT_METALS,
  GAS_ACIDS,
  KSP_TABLE,
  METAL_ACID_ACIDS,
  PRECIPITATE_COLOR_HEX,
  WATER_METALS,
} from "./data";

export interface GeneratedMatch {
  reaction: ReactionRecord;
  warnings: Warning[];
}

interface Entry {
  id: string;
  rec: CompoundRecord;
  moles: number;
  phase: string;
}

/* ------------------------------------------------------------------ */
/* small record helpers                                                */
/* ------------------------------------------------------------------ */

function anionOf(rec: CompoundRecord): IonSpec | null {
  return rec.ions?.anions?.[0] ?? null;
}

function cationOf(rec: CompoundRecord): IonSpec | null {
  return rec.ions?.cations?.[0] ?? null;
}

/** A "real" acid: acid-tagged, not a salt like NH4Cl, with a known anion. */
function isRealAcid(rec: CompoundRecord): boolean {
  return (
    (rec.acidBase === "strong-acid" || rec.acidBase === "weak-acid") &&
    rec.inventoryCategory !== "salt" &&
    anionOf(rec) !== null
  );
}

function isCarbonate(rec: CompoundRecord): boolean {
  return (rec.ions?.anions ?? []).some((a) => a.sym === "CO3" || a.sym === "HCO3");
}

interface BaseInfo {
  cation: IonSpec;
  /** Hydroxide ions per formula unit (0 for molecular amines). */
  ohCount: number;
  amine: boolean;
}

/**
 * Base half for neutralisation: either a hydroxide (ohCount > 0) or a
 * molecular amine with a conjugate cation (NH3 → NH4+). Salts like sodium
 * acetate / carbonate are deliberately not bases here — they have neither.
 */
function baseInfo(rec: CompoundRecord): BaseInfo | null {
  if (rec.conjugateCation) {
    return { cation: rec.conjugateCation, ohCount: 0, amine: true };
  }
  const ohIon = rec.ions?.anions?.find((a) => a.sym === "OH");
  const oh = rec.nHydroxides ?? (ohIon ? (ohIon.count ?? 1) : 0);
  const cation = cationOf(rec);
  if (oh > 0 && cation && cation.charge > 0) {
    return { cation, ohCount: oh, amine: false };
  }
  return null;
}

function allColorless(entries: Entry[]): boolean {
  return entries.every((e) => (e.rec.color ?? "").startsWith("colorless"));
}

function safetyFor(entries: Entry[], extra: string): SafetyData {
  const classes = new Set<string>();
  const hazards: string[] = [];
  const incompat: string[] = [];
  for (const e of entries) {
    for (const h of e.rec.safety.hazardClasses) classes.add(h);
    for (const h of e.rec.safety.hazardStatements) if (!hazards.includes(h)) hazards.push(h);
    for (const h of e.rec.safety.incompatibilities) if (!incompat.includes(h)) incompat.push(h);
  }
  hazards.push(extra);
  return {
    hazardClasses: [...classes] as SafetyData["hazardClasses"],
    hazardStatements: hazards,
    incompatibilities: incompat,
    virtualOnly: true,
  };
}

/**
 * Balance a loose equation string and assemble the final record.
 * Returns null when the equation cannot be balanced (defensive — the
 * caller falls through to the next rule / honest fallback).
 */
function finishRecord(
  loose: string,
  base: Omit<ReactionRecord, "equation" | "reactants" | "products">,
): ReactionRecord | null {
  try {
    const b = balanceEquation(loose);
    const parsed = parseEquation(b.equation);
    return { ...base, equation: b.equation, reactants: parsed.reactants, products: parsed.products };
  } catch {
    return null;
  }
}

/** Coefficient of `formula` in the reactants of a balanced equation. */
function reactantCoefficient(b: ReturnType<typeof balanceEquation>, formula: string): number {
  const i = b.parsed.reactants.findIndex((s) => s.formula === formula);
  return i >= 0 ? b.reactantCoefficients[i] : 1;
}

/* ------------------------------------------------------------------ */
/* not-modeled guard                                                   */
/* ------------------------------------------------------------------ */

/**
 * Combinations that DO react in a real lab but whose pathway this release
 * does not model. Returning a reason makes the engine report an explicit
 * "not modeled" instead of a false "no reaction".
 */
export function notModeledReason(input: ExperimentInput): {
  en: string;
  bn: string;
  /** Optional honest limitation override (English; engine limitations are EN data). */
  limitationEn?: string;
} | null {
  const entries = input.substances
    .map((s) => ({ s, rec: COMPOUND_BY_ID[s.compoundId] }))
    .filter((x): x is { s: (typeof input.substances)[number]; rec: CompoundRecord } => !!x.rec);

  const metals = entries.filter((x) => x.rec.metal);
  for (const m of metals) {
    const sym = m.rec.metal!.cation;
    if (ALKALI.has(sym)) {
      const medium = entries.some(
        (x) =>
          x.rec !== m.rec &&
          x.rec.formula !== "H2O" &&
          (x.s.phase === "aqueous" ||
            x.rec.acidBase === "strong-acid" ||
            x.rec.acidBase === "weak-acid" ||
            x.rec.acidBase === "strong-base" ||
            x.rec.acidBase === "weak-base" ||
            (x.rec.inventoryCategory === "salt" && x.s.phase !== "solid")),
      );
      if (medium) {
        return {
          en: "Alkali-metal chemistry is not modeled: sodium reacts violently with water and aqueous solutions, so this engine will not invent a product set for that pathway.",
          bn: "অ্যালকালি ধাতুর রসায়ন এখানে মডেল করা হয় না: সোডিয়াম পানি ও জলীয় দ্রবণের সঙ্গে তীব্র বিক্রিয়া করে — ইঞ্জিন সেই পথের ফল অনুমান করবে না।",
        };
      }
    }
  }

  const oxidising = entries.find((x) => x.rec.oxidizing);
  if (oxidising && metals.length > 0) {
    return {
      en: "Oxidising-acid chemistry is not modeled: nitric acid reduces to nitrogen oxides (never H2) with metals — that redox pathway is outside this release.",
      bn: "জারক অ্যাসিডের রসায়ন মডেল করা হয় না: নাইট্রিক অ্যাসিড ধাতুর সঙ্গে বিক্রিয়া করে নাইট্রোজেন অক্সাইড দেয় (H₂ নয়) — সেই রডক্স পথ এই রিলিজের বাইরে।",
    };
  }

  /* Phase-5 honest guard: oxide chemistry (Phase-5 palette category).
     Acidic/basic oxides with water (when the oxide really reacts), acids,
     bases, or another oxide are known pathways this release does not model —
     say so instead of reporting a wrong "no reaction". Oxide + inert partner
     (e.g. SiO2 + NaCl) stays an honest no-reaction. */
  const oxides = entries.filter((x) => x.rec.inventoryCategory === "oxide");
  if (oxides.length > 0) {
    const oxideWithWater =
      entries.some((x) => x.rec.formula === "H2O") && oxides.some((x) => x.rec.reactsWithWater);
    const oxideWithAcidOrBase = entries.some(
      (x) => x.rec.inventoryCategory !== "oxide" && !!x.rec.acidBase && x.rec.acidBase !== "neutral",
    );
    const oxideWithOxide = oxides.length >= 2;
    if (oxideWithWater || oxideWithAcidOrBase || oxideWithOxide) {
      return {
        en: "Oxide chemistry is not modeled: reactions of acidic/basic oxides with water, acids, or bases (e.g. CaO + H2O, CO2 + NaOH) are outside this release — the engine reports that explicitly instead of guessing products.",
        bn: "অক্সাইডরসায়ন মডেল করা হয় না: অম্লীয়/ক্ষারীয় অক্সাইডের পানি, অ্যাসিড বা ভিত্তির সঙ্গে বিক্রিয়া (যেমন CaO + H2O, CO2 + NaOH) এই রিলিজের বাইরে — ইঞ্জিন অনুমান না করে সেটা স্পষ্ট জানিয়ে দেয়।",
        limitationEn:
          "Oxide pathways are not implemented in this release; the engine reports not-modeled rather than guessing whether (or how) this pair reacts.",
      };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* main entry                                                          */
/* ------------------------------------------------------------------ */

/**
 * Derive a reaction record from the rule set, or null when no rule applies.
 * `molesById` maps compound id → moles present (from the input amounts).
 */
export function generateReaction(
  input: ExperimentInput,
  molesById: Record<string, number>,
): GeneratedMatch | null {
  const entries: Entry[] = [];
  for (const s of input.substances) {
    const rec = COMPOUND_BY_ID[s.compoundId];
    if (!rec) continue;
    const moles = molesById[s.compoundId] ?? 0;
    if (moles <= 0) continue;
    if (entries.some((e) => e.id === s.compoundId)) continue; // dedupe by id
    entries.push({ id: s.compoundId, rec, moles, phase: s.phase });
  }
  if (entries.length < 2) return null;

  const volumeMl = input.totalVolumeMl ?? 100;
  const hasMedium = volumeMl > 0;
  const volumeL = volumeMl / 1000;

  return (
    metalWater(entries, hasMedium) ??
    gasEvolution(entries, hasMedium) ??
    precipitation(entries, hasMedium, volumeL) ??
    metalAcid(entries, hasMedium) ??
    displacement(entries, hasMedium) ??
    neutralization(entries, hasMedium)
  );
}

/* ------------------------------------------------------------------ */
/* rule 1: metal + cold water                                          */
/* ------------------------------------------------------------------ */

function metalWater(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const water = entries.find((e) => e.rec.formula === "H2O");
  if (!water) return null;

  for (const m of entries) {
    if (!m.rec.metal || !WATER_METALS.has(m.rec.metal.cation)) continue;
    const sym = m.rec.metal.cation;
    const base: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
      id: `rule-water-${m.id}`,
      reactantCompoundIds: [m.id, water.id],
      type: "metal-acid",
      description: `Rule-based: ${sym} displaces hydrogen from cold water, forming the metal hydroxide and H2 gas.`,
      conditions: ["cold water", "room temperature"],
      enthalpyKJmol: sym === "Na" ? -183.3 * 2 : null, // ΔHf°(NaOH aq) route, per 2Na event
      expectedObservations: [
        { key: "gas-evolved" },
        ...(sym === "Na" ? [{ key: "temperature-rise" as const }] : []),
      ],
      limitations:
        sym === "Na"
          ? [
              "Only sodium and calcium are modeled with cold water; other metals need steam or are protected by oxide layers.",
              "Real alkali-metal reactions are violently exothermic and dangerous — virtual lab only.",
              "Enthalpy from ΔHf°(NaOH aq) = −469.2 kJ/mol (standard thermochemistry).",
            ]
          : [
              "Only sodium and calcium are modeled with cold water; calcium reacts slowly in reality.",
              "Real Group-2 metal–water reactions are exothermic and produce flammable H2 — virtual lab only.",
              "No enthalpy data is claimed for calcium + water, so no temperature change is reported.",
            ],
      safety: safetyFor(
        entries.filter((e) => e.id === m.id || e.id === water.id),
        "Hydrogen gas is produced — flammable; keep away from flame (real lab rule).",
      ),
      validated: true,
      sources: ["rule-engine"],
      gasProductFormula: "H2",
    };
    const loose = `${m.rec.formula} + H2O → ${sym === "Na" ? "NaOH" : "Ca(OH)2"} + H2`;
    const rec = finishRecord(loose, base);
    if (rec) {
      const reaction: ReactionRecord = {
        ...rec,
        products: rec.products.map((sp) =>
          sp.formula === "H2" ? { ...sp, phase: "g" } : sp,
        ),
      };
      return {
        reaction,
        warnings: [
          {
            severity: "info",
            message: "Reaction derived by rule: metal + cold water (activity-series family).",
          },
        ],
      };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* rule 2: carbonate + acid → CO2                                      */
/* ------------------------------------------------------------------ */

function gasEvolution(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const matches: Array<{ carb: Entry; acid: Entry; salt: string }> = [];
  for (const carb of entries) {
    if (!isCarbonate(carb.rec)) continue;
    const carbCation = cationOf(carb.rec);
    if (!carbCation) continue;
    for (const acid of entries) {
      if (acid.id === carb.id || !isRealAcid(acid.rec)) continue;
      if (!GAS_ACIDS.has(acid.rec.formula)) continue;
      const anion = anionOf(acid.rec);
      if (!anion) continue;
      const salt = buildSaltFormula(carbCation, anion);
      if (!salt) continue;
      matches.push({ carb, acid, salt: salt.formula });
    }
  }
  if (matches.length === 0) return null;
  const { carb, acid, salt } = matches[0];
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple carbonate/acid pairs present — modeled ${carb.rec.formula} + ${acid.rec.formula} (first in container order).`,
    });
  }
  const base: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
    id: `rule-gas-${carb.id}-${acid.id}`,
    reactantCompoundIds: [carb.id, acid.id],
    type: "gas-evolution",
    description:
      "Rule-based: an acid stronger than carbonic acid protonates the carbonate/bicarbonate, releasing CO2 gas.",
    conditions: ["aqueous solution", "room temperature"],
    enthalpyKJmol: null,
    expectedObservations: [
      { key: "gas-evolved" },
      ...(allColorless([carb, acid]) ? [{ key: "color-unchanged" as const }] : []),
    ],
    limitations: [
      "Carbonate + acid → CO2 is modeled to completion; dissolved CO2 acidity is not counted in the pH model.",
      "Insoluble salt formation alongside the gas (e.g. CaSO4) is not checked in this pathway.",
      "No reaction enthalpy is claimed for carbonate decomposition, so no temperature change is reported.",
    ],
    safety: safetyFor(
      [carb, acid],
      "CO2 can asphyxiate in confined spaces — ventilate (real lab rule).",
    ),
    validated: true,
    sources: ["rule-engine"],
    gasProductFormula: "CO2",
  };
  const loose = `${carb.rec.formula} + ${acid.rec.formula} → ${salt} + H2O + CO2`;
  const rec = finishRecord(loose, base);
  if (!rec) return null;
  const reaction: ReactionRecord = {
    ...rec,
    products: rec.products.map((sp) => ({
      ...sp,
      phase: sp.formula === "CO2" ? "g" : sp.formula === "H2O" ? "l" : "aq",
    })),
  };
  return { reaction, warnings };
}

/* ------------------------------------------------------------------ */
/* rule 3: precipitation (Q > Ksp)                                     */
/* ------------------------------------------------------------------ */

function precipitation(
  entries: Entry[],
  hasMedium: boolean,
  volumeL: number,
): GeneratedMatch | null {
  if (!hasMedium || volumeL <= 0) return null;

  interface Cand {
    ratio: number;
    catSrc: Entry;
    anSrc: Entry;
    cat: IonSpec;
    an: IonSpec;
    solid: string;
    ksp: number;
    catExp: number;
    anExp: number;
    color: keyof typeof PRECIPITATE_COLOR_HEX;
    obsKey: "precipitate-white" | "precipitate-blue" | "precipitate-brown" | "precipitate-yellow" | "precipitate-green";
    speciesId: string;
  }
  const cands: Cand[] = [];

  const consider = (
    catSrc: Entry,
    anSrc: Entry,
    cat: IonSpec,
    an: IonSpec,
  ): void => {
    if (catSrc.id === anSrc.id) return;
    const key = `${cat.sym}${Math.abs(cat.charge)}|${an.sym}${Math.abs(an.charge)}`;
    const entry = KSP_TABLE[key];
    if (!entry) return;
    const catExp = entry.catExp ?? 1;
    const anExp = entry.anExp ?? 1;
    const cCat = (catSrc.moles * (cat.count ?? 1)) / volumeL;
    const cAn = (anSrc.moles * (an.count ?? 1)) / volumeL;
    const Q = Math.pow(cCat, catExp) * Math.pow(cAn, anExp);
    if (!(Q > entry.ksp)) return;
    const species = COMPOUNDS.find((c) => c.formula === entry.solid);
    cands.push({
      ratio: Q / entry.ksp,
      catSrc,
      anSrc,
      cat,
      an,
      solid: entry.solid,
      ksp: entry.ksp,
      catExp,
      anExp,
      color: entry.color,
      obsKey: `precipitate-${entry.color}` as Cand["obsKey"],
      speciesId: species?.id ?? entry.solid.toLowerCase(),
    });
  };

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const A = entries[i];
      const B = entries[j];
      for (const cat of A.rec.ions?.cations ?? []) {
        for (const an of B.rec.ions?.anions ?? []) consider(A, B, cat, an);
      }
      for (const cat of B.rec.ions?.cations ?? []) {
        for (const an of A.rec.ions?.anions ?? []) consider(B, A, cat, an);
      }
    }
  }
  if (cands.length === 0) return null;

  cands.sort((a, b) => b.ratio - a.ratio);
  const pick = cands[0];
  const warnings: Warning[] = [];
  if (cands.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple precipitates are possible (Q/Ksp ranked); modeled ${pick.solid} — others may form simultaneously and are not quantified here.`,
    });
  }
  // simultaneous neutralisation note (e.g. Ba(OH)2 + H2SO4)
  const acidPresent = entries.some((e) => isRealAcid(e.rec));
  const basePresent = entries.some((e) => baseInfo(e.rec) !== null);
  if (acidPresent && basePresent) {
    warnings.push({
      severity: "info",
      message:
        "An acid–base neutralisation can occur alongside this precipitation — heat/pH effects of that pathway are not modeled in the precipitate record.",
    });
  }

  const spectatorCat = cationOf(pick.anSrc.rec);
  const spectatorAn = anionOf(pick.catSrc.rec);
  if (!spectatorCat || !spectatorAn) return null;
  const spectator = buildSaltFormula(spectatorCat, spectatorAn);
  if (!spectator) return null;

  const base: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
    id: `rule-ppt-${pick.catSrc.id}-${pick.anSrc.id}-${pick.solid.toLowerCase()}`,
    reactantCompoundIds: [pick.catSrc.id, pick.anSrc.id],
    type: "precipitation",
    description: `Rule-based: ion exchange forms insoluble ${pick.solid}; precipitation occurs because Q > Ksp (${pick.ksp.toExponential(1)} at ~25 °C).`,
    conditions: ["dilute aqueous solution", "Ksp data at ≈25 °C"],
    enthalpyKJmol: null,
    expectedObservations: [{ key: pick.obsKey }],
    limitations: [
      "Ksp values are for ~25 °C in ideal solution (activities = 1); real solubility shifts with temperature and ionic strength.",
      "Complete dissolution of the soluble reactants is assumed before the Q > Ksp test.",
      "Precipitation enthalpy is not modeled, so no temperature change is reported.",
      "Literature Ksp values differ in the last digit for several hydroxides — treat masses as educational estimates.",
    ],
    safety: safetyFor(
      [pick.catSrc, pick.anSrc],
      "Precipitates can be harmful if ingested — handle suspensions with care (virtual lab only).",
    ),
    validated: true,
    sources: ["rule-engine"],
    validTemperatureC: { min: 15, max: 35 },
    precipitates: [
      {
        speciesId: pick.speciesId,
        ksp: pick.ksp,
        catReactantId: pick.catSrc.id,
        anionReactantId: pick.anSrc.id,
        catIons: pick.cat.count ?? 1,
        anionIons: pick.an.count ?? 1,
        catExp: pick.catExp,
        anExp: pick.anExp,
        observationKey: pick.obsKey,
        colorHex: PRECIPITATE_COLOR_HEX[pick.color],
      },
    ],
  };
  const loose = `${pick.catSrc.rec.formula} + ${pick.anSrc.rec.formula} → ${pick.solid}(s) + ${spectator.formula}`;
  const rec = finishRecord(loose, base);
  return rec ? { reaction: rec, warnings } : null;
}

/* ------------------------------------------------------------------ */
/* rule 4: metal + dilute non-oxidising acid → H2                      */
/* ------------------------------------------------------------------ */

function metalAcid(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const matches: Array<{ m: Entry; acid: Entry }> = [];
  for (const m of entries) {
    if (!m.rec.metal) continue;
    const eM = ACTIVITY_E0[`${m.rec.metal.cation}${m.rec.metal.charge}`];
    if (eM === undefined || !(eM < 0) || ALKALI.has(m.rec.metal.cation)) continue;
    for (const acid of entries) {
      if (acid.id === m.id || !isRealAcid(acid.rec)) continue;
      if (!METAL_ACID_ACIDS.has(acid.rec.formula) || acid.rec.oxidizing) continue;
      matches.push({ m, acid });
    }
  }
  if (matches.length === 0) return null;
  const { m, acid } = matches[0];
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple metal/acid pairs present — modeled ${m.rec.formula} + ${acid.rec.formula} (first in container order).`,
    });
  }

  const anion = anionOf(acid.rec)!;
  const salt = buildSaltFormula({ sym: m.rec.metal!.cation, charge: m.rec.metal!.charge }, anion);
  if (!salt) return null;

  const loose = `${m.rec.formula} + ${acid.rec.formula} → ${salt.formula} + H2`;
  let balanced: ReturnType<typeof balanceEquation>;
  try {
    balanced = balanceEquation(loose);
  } catch {
    return null;
  }
  const coef = reactantCoefficient(balanced, m.rec.formula);
  const dHf = m.rec.metal!.deltaHfKJmol;
  const enthalpy = dHf !== undefined && dHf !== null ? dHf * coef : null;

  const base: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
    id: `rule-metal-${m.id}-${acid.id}`,
    reactantCompoundIds: [m.id, acid.id],
    type: "metal-acid",
    description: `Rule-based: ${m.rec.formula} lies below hydrogen in the activity series and reduces H+ to H2 gas.`,
    conditions: ["dilute acid", "room temperature"],
    enthalpyKJmol: enthalpy,
    expectedObservations: [
      { key: "gas-evolved" },
      ...(enthalpy !== null ? [{ key: "temperature-rise" as const }] : []),
      ...(allColorless([m, acid]) ? [{ key: "color-unchanged" as const }] : []),
    ],
    limitations: [
      "Dilute non-oxidising acids only — concentrated H2SO4 and all HNO3 reactions are excluded (oxidising acids give NOx, not H2).",
      "Reaction kinetics, passivation layers, and surface area are not modeled — completion quantities only.",
      "Enthalpy from ΔHf° of the aqueous metal ion (exact for strong acids; approximate for weak acids).",
      "Product-salt acidity (e.g. Zn2+ hydrolysis) uses approximate aquo-ion pKa values where modeled.",
    ],
    safety: safetyFor(
      [m, acid],
      "Hydrogen gas is produced — flammable; keep away from flame (real lab rule).",
    ),
    validated: true,
    sources: ["rule-engine"],
    gasProductFormula: "H2",
  };
  const rec = finishRecord(loose, base);
  if (!rec) return null;
  const reaction: ReactionRecord = {
    ...rec,
    products: rec.products.map((sp) =>
      sp.formula === "H2" ? { ...sp, phase: "g" } : sp,
    ),
  };
  return { reaction, warnings };
}

/* ------------------------------------------------------------------ */
/* rule 5: single displacement (activity series)                       */
/* ------------------------------------------------------------------ */

function displacement(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const matches: Array<{ m: Entry; salt: Entry; target: IonSpec }> = [];
  for (const m of entries) {
    if (!m.rec.metal || !DISPLACEMENT_METALS.has(m.rec.metal.cation)) continue;
    const eM = ACTIVITY_E0[`${m.rec.metal.cation}${m.rec.metal.charge}`];
    if (eM === undefined) continue;
    for (const salt of entries) {
      if (salt.id === m.id) continue;
      if (salt.rec.metal) continue; // a second metal is not a dissolved salt
      if (isRealAcid(salt.rec)) continue; // acids go through the metal–acid rule
      const target = cationOf(salt.rec);
      if (!target || target.charge <= 0) continue;
      if (ALKALI.has(target.sym) || target.sym === m.rec.metal.cation) continue;
      const eT = ACTIVITY_E0[`${target.sym}${Math.abs(target.charge)}`];
      if (eT === undefined || !(eM < eT)) continue;
      matches.push({ m, salt, target });
    }
  }
  if (matches.length === 0) return null;
  const { m, salt, target } = matches[0];
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple displacement pairs possible — modeled ${m.rec.formula} + ${salt.rec.formula} (first in container order).`,
    });
  }

  const anion = anionOf(salt.rec);
  if (!anion) return null;
  const newSalt = buildSaltFormula({ sym: m.rec.metal!.cation, charge: m.rec.metal!.charge }, anion);
  if (!newSalt) return null;

  const loose = `${m.rec.formula} + ${salt.rec.formula} → ${newSalt.formula} + ${target.sym}`;
  const base: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
    id: `rule-disp-${m.id}-${salt.id}`,
    reactantCompoundIds: [m.id, salt.id],
    type: "single-displacement",
    description: `Rule-based: ${m.rec.formula} is more active than ${target.sym} (activity series), so it displaces ${target.sym} from solution.`,
    conditions: ["aqueous solution", "standard conditions (1 M, 25 °C)"],
    enthalpyKJmol: null,
    expectedObservations: [],
    limitations: [
      "Activity series from standard reduction potentials (1 M, 25 °C); kinetics, overpotential, and complexation are ignored.",
      "No reaction enthalpy is modeled for displacement, so no temperature change is reported.",
      "Final solution pH and color after displacement are not modeled in this release.",
    ],
    safety: safetyFor(
      [m, salt],
      "Metal salt solutions may be toxic — see the chemical safety cards (virtual lab only).",
    ),
    validated: false,
    sources: ["rule-engine"],
  };
  const rec = finishRecord(loose, base);
  if (!rec) return null;
  // Equations in this rule family omit physical-state suffixes for the
  // display string; retain the sourced input/product phases as engine data.
  const reaction: ReactionRecord = {
    ...rec,
    reactants: rec.reactants.map((sp) =>
      sp.formula === m.rec.formula ? { ...sp, phase: "s" } : { ...sp, phase: "aq" },
    ),
    products: rec.products.map((sp) =>
      sp.formula === target.sym ? { ...sp, phase: "s" } : { ...sp, phase: "aq" },
    ),
  };
  return { reaction, warnings };
}

/* ------------------------------------------------------------------ */
/* rule 6: acid–base neutralisation                                    */
/* ------------------------------------------------------------------ */

function neutralization(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;

  const acids = entries.filter((e) => {
    if (isRealAcid(e.rec)) return true;
    // salt-like acid (NH4Cl) with a conjugate molecule released on neutralisation
    return (
      (e.rec.acidBase === "strong-acid" || e.rec.acidBase === "weak-acid") &&
      e.rec.inventoryCategory === "salt" &&
      !!e.rec.conjugateMolecule &&
      anionOf(e.rec) !== null
    );
  });
  const bases = entries.filter(
    (e) => baseInfo(e.rec) !== null && !isCarbonate(e.rec),
  );

  const pairs: Array<{ acid: Entry; base: Entry }> = [];
  for (const acid of acids) {
    for (const base of bases) {
      if (acid.id === base.id) continue;
      const a = baseInfo(base.rec)!;
      const saltAcid = acid.rec.inventoryCategory === "salt";
      if (saltAcid && a.ohCount === 0) continue; // NH4Cl + NH3: no net reaction
      if (a.amine && saltAcid) continue;
      pairs.push({ acid, base });
    }
  }
  if (pairs.length === 0) return null;
  const { acid, base } = pairs[0];
  const warnings: Warning[] = [];
  if (pairs.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple acid/base pairs present — modeled ${acid.rec.formula} + ${base.rec.formula} (first in container order).`,
    });
  }

  const b = baseInfo(base.rec)!;
  const anion = anionOf(acid.rec);
  if (!anion) return null;
  const salt = buildSaltFormula(b.cation, anion);
  if (!salt) return null;

  const nProtons = acid.rec.nProtons ?? 1;
  const waterCount = b.ohCount > 0 ? salt.nAn * nProtons : 0;
  const parts = [salt.formula];
  if (waterCount > 0) parts.push("H2O");
  // Released amine stays dissolved: NH3(aq) keeps it in the pH model.
  if (acid.rec.conjugateMolecule) parts.push(`${acid.rec.conjugateMolecule}(aq)`);

  const strongPair =
    acid.rec.acidBase === "strong-acid" &&
    base.rec.acidBase === "strong-base" &&
    waterCount > 0;
  const enthalpy = strongPair ? -57.1 * waterCount : null;

  const baseRec: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
    id: `rule-neut-${acid.id}-${base.id}`,
    reactantCompoundIds: [acid.id, base.id],
    type: "acid-base-neutralization",
    description: `Rule-based: ${acid.rec.formula} neutralises ${base.rec.formula} to ${salt.formula}${waterCount > 0 ? " and water" : ""}.`,
    conditions: ["dilute aqueous solution", "near room temperature"],
    enthalpyKJmol: enthalpy,
    expectedObservations: [
      ...(enthalpy !== null ? [{ key: "temperature-rise" as const }] : []),
      ...(allColorless([acid, base]) ? [{ key: "color-unchanged" as const }] : []),
    ],
    limitations: [
      "Salt formula built from ion charges (charge LCM) — complete neutralisation to the normal salt is assumed.",
      strongPair
        ? "Neutralisation enthalpy assumed −57.1 kJ per mol H2O formed (strong acid × strong base)."
        : "No enthalpy data is claimed for this weak/amine pair, so no temperature change is reported.",
      "Product-salt hydrolysis affects pH only where a sourced Ka/Kb or hydrolysis constant exists (see pH assumptions).",
      "Insoluble salt formation (fluorides, phosphates of Ca/Ba/Pb) is not checked in this pathway.",
    ],
    safety: safetyFor(
      [acid, base],
      "Neutralisation releases heat — add acid to water, never the reverse (real lab rule).",
    ),
    validated: true,
    sources: ["rule-engine"],
  };
  const loose = `${acid.rec.formula} + ${base.rec.formula} → ${parts.join(" + ")}`;
  const rec = finishRecord(loose, baseRec);
  if (!rec) return null;
  const reaction: ReactionRecord = {
    ...rec,
    products: rec.products.map((sp) => ({
      ...sp,
      phase: sp.formula === "H2O" ? "l" : "aq",
    })),
  };
  return { reaction, warnings };
}
