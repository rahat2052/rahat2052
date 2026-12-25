/**
 * Rule-based reaction generator — Phase 1 of the reaction-coverage roadmap.
 *
 * When the curated registry (`findReactionsForReactants`) has no match, this
 * module derives a ReactionRecord from explicit, sourced rules:
 *
 *   0. not-modeled guard (alkali metals in water media, oxidising acids)
 *   1. metal + cold water (Na, Ca)
 *   1b. basic oxide + water (CaO → Ca(OH)₂)
 *   1c. CaO + acid → salt + water; CO₂ + hydroxide → carbonate
 *   2. carbonate + acid → CO₂            (gas-evolution)
 *   3. precipitation when Q > Ksp        (Ksp table)
 *   4. metal + dilute non-oxidising acid → H₂   (metal-acid, E° < 0)
 *   5. single displacement               (activity series)
 *   6. acid–base neutralisation          (salt formula from ion charges)
 *   7. strong acid + salt of a weak acid (the weak acid is set free)
 *   8. bicarbonate + strong base         (HCO3⁻ gives its proton to OH⁻)
 *
 * When none applies, `missedReaction` checks whether the mixture is known to
 * react anyway, so that "no reaction" is only said when that is true.
 *
 * Every product string is built from ion charges and passed through the
 * existing balancer — nothing is invented. Pairs no rule covers fall
 * through to the engine's honest no-reaction path.
 *
 * With several candidates of one family the strongest partner reacts first
 * (strong acid before weak, most active metal …), so the outcome does not
 * depend on the order in which the learner added the substances.
 */
import type {
  CompoundRecord,
  ExperimentInput,
  IonSpec,
  ReactionRecord,
  SafetyData,
  Warning,
} from "@/domain/types";
import { balanceEquation, parseEquation } from "../equation";
import { isInsoluble, resolveSpecies, solubilityLimit, speciesByFormula } from "../species";
import { buildSaltFormula } from "./salt";
import {
  ACTIVITY_E0,
  ALKALI,
  AMMONIA_METALS,
  AMPHOTERIC_HYDROXIDES,
  BASE_SOLUBLE_METALS,
  CARBONATE_METALS,
  DISPLACEMENT_METALS,
  GAS_ACIDS,
  INSOLUBLE_KSP,
  KSP_BY_SOLID,
  KSP_TABLE,
  type KspEntry,
  METAL_ACID_ACIDS,
  OTHER_METAL_ACIDS,
  PRECIPITATE_COLOR_HEX,
  SOLUBILITY_25C,
  WATER_METALS,
  WEAK_ACID_OF,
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

/** Rank for "who reacts first": strong acids, then weak acids by Ka. */
function acidStrength(rec: CompoundRecord): number {
  return rec.acidBase === "strong-acid" ? 1e3 : (rec.ka ?? 0);
}

/**
 * Strong bases, then dissolved weak bases by Kb, then undissolved hydroxides.
 * Among strong bases the more soluble one supplies the OH⁻ (KOH before Ca(OH)2).
 */
function baseStrength(rec: CompoundRecord): number {
  if (rec.acidBase === "strong-base") return 1e3 + dissolves(rec);
  return isInsoluble(rec) ? 0 : (rec.kb ?? 1e-9);
}

/** Readiness to be in solution, for ranking only (not on record = soluble). */
function dissolves(rec: CompoundRecord): number {
  return solubilityLimit(rec) ?? 100;
}

/** Last resort for equal candidates: never the order in which they were added. */
const byId = (a: Entry, b: Entry): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** CO3²⁻ takes up H⁺ before HCO3⁻ does; undissolved carbonates come last. */
function carbonateRank(rec: CompoundRecord): number {
  if (isInsoluble(rec)) return 0;
  return rec.ions?.anions?.some((a) => a.sym === "CO3") ? 2 : 1;
}

/** Phase of a salt formed in water: a solid when it is insoluble (BaSO4 …). */
function saltPhase(formula: string): "s" | "aq" {
  const rec = speciesByFormula(formula);
  return rec && isInsoluble(rec) ? "s" : "aq";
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
    .map((s) => ({ s, rec: resolveSpecies(s.compoundId) }))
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
      entries.some((x) => x.rec.formula === "H2O") &&
      oxides.some((x) => x.rec.reactsWithWater && x.rec.formula !== "CaO");
    const oxideWithAcidOrBase = entries.some(
      (x) => x.rec.inventoryCategory !== "oxide" && !!x.rec.acidBase && x.rec.acidBase !== "neutral",
    );
    const oxideWithOxide = oxides.length >= 2;
    const caoPlusAcid =
      oxides.some((x) => x.rec.formula === "CaO") && entries.some((x) => isRealAcid(x.rec));
    const co2PlusHydroxide =
      oxides.some((x) => x.rec.formula === "CO2") &&
      entries.some((x) => (baseInfo(x.rec)?.ohCount ?? 0) > 0);
    if (
      (oxideWithWater || oxideWithAcidOrBase || oxideWithOxide) &&
      !caoPlusAcid &&
      !co2PlusHydroxide
    ) {
      return {
        en: "Oxide chemistry is not modeled: remaining acidic/basic oxide paths (e.g. SiO2 + NaOH, CO2 + water) are outside this release — the engine reports that explicitly instead of guessing products.",
        bn: "অক্সাইডরসায়ন মডেল করা হয় না: বাকি অম্লীয়/ক্ষারীয় অক্সাইড পথ (যেমন SiO2 + NaOH, CO2 + পানি) এই রিলিজের বাইরে — ইঞ্জিন অনুমান না করে সেটা স্পষ্ট জানিয়ে দেয়।",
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
  const entries = entriesOf(input, molesById);
  if (entries.length < 2) return null;

  const volumeMl = input.totalVolumeMl ?? 100;
  const hasMedium = volumeMl > 0;
  const volumeL = volumeMl / 1000;

  // A metal takes H⁺ from an acid before it takes it from water.
  const acidForMetal = entries.some((e) => METAL_ACID_ACIDS.has(e.rec.formula));
  return (
    oxideAcid(entries, hasMedium) ??
    carbonDioxideCapture(entries, hasMedium) ??
    oxideHydration(entries, hasMedium) ??
    (acidForMetal ? null : metalWater(entries, hasMedium)) ??
    gasEvolution(entries, hasMedium) ??
    weakAcidRelease(entries, hasMedium) ??
    precipitation(entries, hasMedium, volumeL) ??
    metalAcid(entries, hasMedium) ??
    metalWater(entries, hasMedium) ??
    displacement(entries, hasMedium) ??
    neutralization(entries, hasMedium) ??
    bicarbonateAndBase(entries, hasMedium)
  );
}

function entriesOf(input: ExperimentInput, molesById: Record<string, number>): Entry[] {
  const entries: Entry[] = [];
  for (const s of input.substances) {
    const rec = resolveSpecies(s.compoundId);
    if (!rec) continue;
    const moles = molesById[s.compoundId] ?? 0;
    if (moles <= 0) continue;
    if (entries.some((e) => e.id === s.compoundId)) continue; // dedupe by id
    entries.push({ id: s.compoundId, rec, moles, phase: s.phase });
  }
  return entries;
}

/**
 * The acid and base that neutralise each other first in a larger mixture.
 * H⁺ + OH⁻ is far faster than precipitation, metal–acid or gas reactions, so
 * whatever is left of the two decides what the other substances meet. Returns
 * null for a plain pair (nothing competes) or when either side is missing.
 */
export function leadingAcidBasePair(
  input: ExperimentInput,
  molesById: Record<string, number>,
): [string, string] | null {
  const entries = entriesOf(input, molesById);
  if (entries.length < 3) return null;
  const acid = entries
    .filter((e) => isRealAcid(e.rec))
    .sort((a, b) => acidStrength(b.rec) - acidStrength(a.rec) || byId(a, b))[0];
  const base = entries
    .filter((e) => baseInfo(e.rec) !== null && !isCarbonate(e.rec))
    .sort((a, b) => baseStrength(b.rec) - baseStrength(a.rec) || byId(a, b))[0];
  return acid && base ? [acid.id, base.id] : null;
}

/* ------------------------------------------------------------------ */
/* rule 1: metal + cold water                                          */
/* ------------------------------------------------------------------ */

const CA_CATION: IonSpec = { sym: "Ca", charge: 2 };
const CO3_ANION: IonSpec = { sym: "CO3", charge: -2 };

/**
 * CaO + acid → calcium salt + water. Textbook: CaO + 2HCl → CaCl2 + H2O.
 * ΔHf° path (aqueous CaCl2) ≈ −193.6 kJ per mol CaO for HCl; other acids omit heat.
 */
function oxideAcid(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const lime = entries.find((e) => e.rec.formula === "CaO");
  if (!lime) return null;
  const acids = entries.filter((e) => isRealAcid(e.rec) && anionOf(e.rec));
  if (acids.length === 0) return null;
  acids.sort((a, b) => acidStrength(b.rec) - acidStrength(a.rec) || byId(a, b));
  const acid = acids[0];
  const anion = anionOf(acid.rec)!;
  const salt = buildSaltFormula(CA_CATION, anion);
  if (!salt) return null;
  const rec = finishRecord(`CaO + ${acid.rec.formula} → ${salt.formula} + H2O`, {
    id: `rule-oxide-cao-${acid.id}`,
    reactantCompoundIds: [lime.id, acid.id],
    type: "acid-base-neutralization",
    description: `Rule-based: calcium oxide neutralises ${acid.rec.formula} to ${salt.formula} and water.`,
    conditions: ["aqueous acid", "room temperature"],
    enthalpyKJmol: acid.rec.formula === "HCl" ? -193.6 : null,
    expectedObservations: [{ key: "temperature-rise" }, { key: "color-unchanged" }],
    limitations: [
      "Only CaO among oxides is modeled with acids; SiO2 and CO2 + acid stay not modeled.",
      acid.rec.formula === "HCl"
        ? "Enthalpy from ΔHf° (CRC, aqueous CaCl2 path) ≈ −193.6 kJ per mol CaO."
        : "No enthalpy is claimed for this CaO + acid pair, so no temperature change is reported.",
    ],
    safety: safetyFor(
      entries.filter((e) => e.id === lime.id || e.id === acid.id),
      "Quicklime with acid is strongly exothermic and corrosive — virtual lab only.",
    ),
    validated: true,
    sources: ["rule-engine", "s1-crc-handbook"],
  });
  if (!rec) return null;
  return {
    reaction: rec,
    warnings: [
      {
        severity: "info",
        message: `Reaction derived by rule: CaO + ${acid.rec.formula} → ${salt.formula} + H2O.`,
        messageBn: `রুল থেকে: CaO + ${acid.rec.formula} → ${salt.formula} + H2O।`,
      },
    ],
  };
}

/**
 * CO2 + metal hydroxide → carbonate + water (limewater / soda-lime).
 * Ca(OH)2 gives CaCO3(s); NaOH/KOH give the soluble carbonate.
 */
function carbonDioxideCapture(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const co2 = entries.find((e) => e.rec.formula === "CO2");
  if (!co2) return null;
  const bases = entries.filter((e) => (baseInfo(e.rec)?.ohCount ?? 0) > 0);
  if (bases.length === 0) return null;
  bases.sort((a, b) => baseStrength(b.rec) - baseStrength(a.rec) || byId(a, b));
  const base = bases[0];
  const info = baseInfo(base.rec)!;
  const salt = buildSaltFormula(info.cation, CO3_ANION);
  if (!salt) return null;
  const rec = finishRecord(`CO2 + ${base.rec.formula} → ${salt.formula} + H2O`, {
    id: `rule-co2-${base.id}`,
    reactantCompoundIds: [co2.id, base.id],
    type: salt.formula === "CaCO3" ? "precipitation" : "synthesis",
    description: `Rule-based: carbon dioxide is absorbed by ${base.rec.formula} to ${salt.formula} and water.`,
    conditions: ["aqueous hydroxide", "room temperature"],
    enthalpyKJmol: null,
    expectedObservations:
      salt.formula === "CaCO3"
        ? [{ key: "precipitate-white" }]
        : [{ key: "color-unchanged" }],
    limitations: [
      "Only CO2 + hydroxide is modeled; CO2 + water (carbonic acid) stays not modeled.",
      "Excess CO2 turning carbonate into bicarbonate is not modeled — the normal carbonate is reported.",
      "No enthalpy is claimed, so no temperature change is reported.",
    ],
    safety: safetyFor(
      entries.filter((e) => e.id === co2.id || e.id === base.id),
      "Carbon dioxide in high concentration displaces oxygen — virtual lab only.",
    ),
    validated: true,
    sources: ["rule-engine"],
  });
  if (!rec) return null;
  const reaction = {
    ...rec,
    products: rec.products.map((sp) => {
      const formed = speciesByFormula(sp.formula);
      return sp.formula === "CaCO3" || (formed ? isInsoluble(formed) : false)
        ? { ...sp, phase: "s" as const }
        : sp;
    }),
  };
  return {
    reaction,
    warnings: [
      {
        severity: "info",
        message: `Reaction derived by rule: CO2 + ${base.rec.formula} → ${salt.formula} + H2O.`,
        messageBn: `রুল থেকে: CO2 + ${base.rec.formula} → ${salt.formula} + H2O।`,
      },
    ],
  };
}

/**
 * Quicklime slaking: CaO + H2O → Ca(OH)2. ΔHf° CRC: CaO −635.1, H2O(l) −285.8,
 * Ca(OH)2(s) −986.1 kJ/mol → ΔH = −65.2 kJ/mol. Other oxides stay not-modeled.
 */
function oxideHydration(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const water = entries.find((e) => e.rec.formula === "H2O");
  const lime = entries.find((e) => e.rec.formula === "CaO");
  if (!water || !lime) return null;
  const base: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
    id: "rule-oxide-cao-h2o",
    reactantCompoundIds: [lime.id, water.id],
    type: "synthesis",
    description: "Rule-based: calcium oxide (quicklime) slakes with water to calcium hydroxide.",
    conditions: ["water", "room temperature"],
    enthalpyKJmol: -65.2,
    expectedObservations: [{ key: "temperature-rise" }, { key: "solution-warm" }],
    limitations: [
      "Only CaO + H2O is modeled among oxide hydrations; CO2 + water and other oxides remain not modeled.",
      "The solid product then dissolves up to the recorded solubility of Ca(OH)2.",
      "Enthalpy from ΔHf° (CRC): CaO −635.1, H2O(l) −285.8, Ca(OH)2(s) −986.1 kJ/mol.",
    ],
    safety: safetyFor(
      entries.filter((e) => e.id === lime.id || e.id === water.id),
      "Slaking lime is strongly exothermic and corrosive — virtual lab only.",
    ),
    validated: true,
    sources: ["rule-engine", "s1-crc-handbook"],
  };
  const rec = finishRecord("CaO + H2O → Ca(OH)2", base);
  if (!rec) return null;
  return {
    reaction: rec,
    warnings: [
      {
        severity: "info",
        message: "Reaction derived by rule: CaO + H2O → Ca(OH)2 (quicklime slaking).",
        messageBn: "রুল থেকে: CaO + H2O → Ca(OH)2 (কুইকলাইম পানিতে নেভানো)।",
      },
    ],
  };
}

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
  matches.sort(
    (a, b) =>
      acidStrength(b.acid.rec) - acidStrength(a.acid.rec) ||
      carbonateRank(b.carb.rec) - carbonateRank(a.carb.rec) ||
      byId(a.acid, b.acid) ||
      byId(a.carb, b.carb),
  );
  const { carb, acid, salt } = matches[0];
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple carbonate/acid pairs present — this step covers ${carb.rec.formula} + ${acid.rec.formula} (strongest acid first).`,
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
      phase: sp.formula === "CO2" ? "g" : sp.formula === "H2O" ? "l" : saltPhase(sp.formula),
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

  // Concentration of every dissolved ion, summed over all of its sources.
  const ionKey = (i: IonSpec) => `${i.sym}${Math.abs(i.charge)}`;
  const conc = new Map<string, number>();
  for (const e of entries) {
    if (isInsoluble(e.rec)) continue;
    for (const ion of [...(e.rec.ions?.cations ?? []), ...(e.rec.ions?.anions ?? [])]) {
      const c = (e.moles * (ion.count ?? 1)) / volumeL;
      conc.set(ionKey(ion), (conc.get(ionKey(ion)) ?? 0) + c);
    }
  }

  const consider = (
    catSrc: Entry,
    anSrc: Entry,
    cat: IonSpec,
    an: IonSpec,
  ): void => {
    if (catSrc.id === anSrc.id) return;
    const entry = KSP_TABLE[`${ionKey(cat)}|${ionKey(an)}`];
    if (!entry) return;
    // Already this solid (AgCl with more NaCl): nothing changes.
    if (entry.solid === catSrc.rec.formula || entry.solid === anSrc.rec.formula) return;
    const catExp = entry.catExp ?? 1;
    const anExp = entry.anExp ?? 1;
    const cCat = conc.get(ionKey(cat)) ?? 0;
    const cAn = conc.get(ionKey(an)) ?? 0;

    let ratio: number;
    const catSolid = isInsoluble(catSrc.rec);
    const anSolid = isInsoluble(anSrc.rec);
    if (catSolid || anSolid) {
      // One partner is itself a barely soluble solid (Mg(OH)2 + CuSO4): it can
      // only be converted if the new solid is much less soluble than it is.
      if (catSolid && anSolid) return;
      const source = KSP_BY_SOLID[(catSolid ? catSrc : anSrc).rec.formula];
      if (!source || !(source.ksp < INSOLUBLE_KSP)) return;
      const residual = residualAfterExchange(source, entry, catSolid ? "cat" : "an");
      const available = catSolid ? cAn : cCat;
      if (!(residual < 1e-3) || !(available > residual)) return;
      ratio = available / residual;
    } else {
      const Q = Math.pow(cCat, catExp) * Math.pow(cAn, anExp);
      if (!(Q > entry.ksp)) return;
      ratio = Q / entry.ksp;
    }
    const species = speciesByFormula(entry.solid);
    cands.push({
      ratio,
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

  // Several salts can supply the same ion, which gives the same ratio: take the
  // better dissolved ones first. (Logs, so rounding cannot decide the order.)
  const rank = (c: Cand) => Math.round(Math.log10(c.ratio) * 1e6);
  cands.sort(
    (a, b) =>
      rank(b) - rank(a) ||
      dissolves(b.catSrc.rec) - dissolves(a.catSrc.rec) ||
      dissolves(b.anSrc.rec) - dissolves(a.anSrc.rec) ||
      byId(a.catSrc, b.catSrc) ||
      byId(a.anSrc, b.anSrc),
  );
  const pick = cands[0];
  const warnings: Warning[] = [];
  if (cands.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple precipitates are possible (Q/Ksp ranked); this step covers ${pick.solid}.`,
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
  // The other pair of ions can be insoluble too: CuSO4 + Ba(OH)2 gives blue
  // Cu(OH)2 and white BaSO4 at once.
  const secondSolid = saltPhase(spectator.formula) === "s";
  const second = secondSolid ? KSP_BY_SOLID[spectator.formula] : undefined;

  const base: Omit<ReactionRecord, "equation" | "reactants" | "products"> = {
    id: `rule-ppt-${pick.catSrc.id}-${pick.anSrc.id}-${pick.solid.toLowerCase()}`,
    reactantCompoundIds: [pick.catSrc.id, pick.anSrc.id],
    type: "precipitation",
    description: `Rule-based: ion exchange forms insoluble ${pick.solid}; precipitation occurs because Q > Ksp (${pick.ksp.toExponential(1)} at ~25 °C).`,
    conditions: ["dilute aqueous solution", "Ksp data at ≈25 °C"],
    enthalpyKJmol: null,
    expectedObservations: [
      { key: pick.obsKey },
      ...(second && second.color !== pick.color
        ? [{ key: `precipitate-${second.color}` as Cand["obsKey"] }]
        : []),
    ],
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
  const loose = `${pick.catSrc.rec.formula} + ${pick.anSrc.rec.formula} → ${pick.solid}(s) + ${spectator.formula}${secondSolid ? "(s)" : ""}`;
  const rec = finishRecord(loose, base);
  if (!rec) return null;
  const reaction: ReactionRecord = {
    ...rec,
    products: rec.products.map((sp) => (sp.formula === "H2O" ? { ...sp, phase: "l" } : sp)),
  };
  return { reaction, warnings };
}

/**
 * Tells the learner why a pair that normally precipitates stays clear: the
 * ion product is below Ksp at these concentrations. Null when no pair is.
 */
export function belowKspNote(
  input: ExperimentInput,
  molesById: Record<string, number>,
): Warning | null {
  const volumeL = (input.totalVolumeMl ?? 100) / 1000;
  const entries = entriesOf(input, molesById).filter((e) => !isInsoluble(e.rec));
  for (const a of entries) {
    for (const b of entries) {
      if (a.id === b.id) continue;
      const cat = cationOf(a.rec);
      const an = anionOf(b.rec);
      if (!cat || !an) continue;
      const entry = KSP_TABLE[`${cat.sym}${Math.abs(cat.charge)}|${an.sym}${Math.abs(an.charge)}`];
      if (!entry || entry.solid === a.rec.formula || entry.solid === b.rec.formula) continue;
      const q =
        Math.pow((a.moles * (cat.count ?? 1)) / volumeL, entry.catExp ?? 1) *
        Math.pow((b.moles * (an.count ?? 1)) / volumeL, entry.anExp ?? 1);
      return {
        severity: "info",
        message: `Too dilute for a precipitate: the ion product Q = ${q.toExponential(1)} does not exceed Ksp(${entry.solid}) = ${entry.ksp.toExponential(1)}, so the ions stay dissolved.`,
        messageBn: `অবক্ষেপের জন্য দ্রবণ খুব পাতলা: আয়ন গুণফল Q = ${q.toExponential(1)}, যা Ksp(${entry.solid}) = ${entry.ksp.toExponential(1)} ছাড়ায় না — তাই আয়নগুলো দ্রবীভূত থাকে।`,
      };
    }
  }
  return null;
}

/**
 * Concentration of the target ion left when a barely soluble solid has been
 * converted into another one and 0.1 M of its released ion is in solution.
 * Below 1 mM the exchange counts as complete (AgCl → AgBr, Mg(OH)2 → Cu(OH)2);
 * CaCO3 → BaCO3 or Mg(OH)2 → Ca(OH)2 stay far above and do not go.
 */
function residualAfterExchange(source: KspEntry, target: KspEntry, shared: "cat" | "an"): number {
  const exp = (e: KspEntry, side: "cat" | "an") => (side === "cat" ? e.catExp : e.anExp) ?? 1;
  const other = shared === "cat" ? "an" : "cat";
  const sharedIon = Math.pow(source.ksp / Math.pow(0.1, exp(source, other)), 1 / exp(source, shared));
  return Math.pow(target.ksp / Math.pow(sharedIon, exp(target, shared)), 1 / exp(target, other));
}

/* ------------------------------------------------------------------ */
/* rule 4: metal + dilute non-oxidising acid → H2                      */
/* ------------------------------------------------------------------ */

/** E° of a metal's ion/metal couple (lower = more active). */
function metalE0(rec: CompoundRecord): number {
  return ACTIVITY_E0[`${rec.metal?.cation}${rec.metal?.charge}`] ?? 0;
}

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
  matches.sort(
    (a, b) =>
      metalE0(a.m.rec) - metalE0(b.m.rec) ||
      acidStrength(b.acid.rec) - acidStrength(a.acid.rec) ||
      byId(a.acid, b.acid),
  );
  const { m, acid } = matches[0];
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple metal/acid pairs present — this step covers ${m.rec.formula} + ${acid.rec.formula} (most active metal first).`,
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
  const matches: Array<{ m: Entry; salt: Entry; target: IonSpec; gap: number }> = [];
  for (const m of entries) {
    if (!m.rec.metal || !DISPLACEMENT_METALS.has(m.rec.metal.cation)) continue;
    const eM = ACTIVITY_E0[`${m.rec.metal.cation}${m.rec.metal.charge}`];
    if (eM === undefined) continue;
    for (const salt of entries) {
      if (salt.id === m.id) continue;
      if (salt.rec.metal) continue; // a second metal is not a dissolved salt
      if (isRealAcid(salt.rec)) continue; // acids go through the metal–acid rule
      if (isInsoluble(salt.rec)) continue; // an undissolved salt offers no metal ions
      const target = cationOf(salt.rec);
      if (!target || target.charge <= 0) continue;
      if (ALKALI.has(target.sym) || target.sym === m.rec.metal.cation) continue;
      const eT = ACTIVITY_E0[`${target.sym}${Math.abs(target.charge)}`];
      if (eT === undefined || !(eM < eT)) continue;
      matches.push({ m, salt, target, gap: eT - eM });
    }
  }
  if (matches.length === 0) return null;
  matches.sort((a, b) => b.gap - a.gap || byId(a.m, b.m) || byId(a.salt, b.salt));
  const { m, salt, target } = matches[0];
  const warnings: Warning[] = [];
  if (matches.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple displacement pairs possible — this step covers ${m.rec.formula} + ${salt.rec.formula} (largest E° difference first).`,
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
      sp.formula === target.sym ? { ...sp, phase: "s" } : { ...sp, phase: saltPhase(sp.formula) },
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
  pairs.sort(
    (a, b) =>
      acidStrength(b.acid.rec) - acidStrength(a.acid.rec) ||
      baseStrength(b.base.rec) - baseStrength(a.base.rec) ||
      byId(a.acid, b.acid) ||
      byId(a.base, b.base),
  );
  const { acid, base } = pairs[0];
  const warnings: Warning[] = [];
  if (pairs.length > 1) {
    warnings.push({
      severity: "info",
      message: `Multiple acid/base pairs present — this step covers ${acid.rec.formula} + ${base.rec.formula} (strongest first).`,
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
      phase: sp.formula === "H2O" ? "l" : saltPhase(sp.formula),
    })),
  };
  return { reaction, warnings };
}

/* ------------------------------------------------------------------ */
/* rule 7: strong acid + salt of a weak acid                           */
/* ------------------------------------------------------------------ */

function weakAcidRelease(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const acid = entries
    .filter((e) => isRealAcid(e.rec) && e.rec.acidBase === "strong-acid")
    .sort(byId)[0];
  const salt = entries
    .filter((e) => WEAK_ACID_OF[anionOf(e.rec)?.sym ?? ""] && !isRealAcid(e.rec) && !isInsoluble(e.rec))
    .sort(byId)[0];
  if (!acid || !salt) return null;
  const cation = cationOf(salt.rec);
  const newSalt = cation && buildSaltFormula(cation, anionOf(acid.rec)!);
  if (!newSalt) return null;
  const weak = WEAK_ACID_OF[anionOf(salt.rec)!.sym];

  const rec = finishRecord(`${salt.rec.formula} + ${acid.rec.formula} → ${weak} + ${newSalt.formula}`, {
    id: `rule-release-${salt.id}-${acid.id}`,
    reactantCompoundIds: [salt.id, acid.id],
    type: "acid-displacement",
    description: `Rule-based: ${acid.rec.formula} is a much stronger acid than ${weak}, so it protonates the anion and sets ${weak} free.`,
    conditions: ["aqueous solution", "room temperature"],
    enthalpyKJmol: null,
    expectedObservations: [],
    limitations: [
      `The proton transfer is taken as complete (Ka of ${weak} is below 10⁻³).`,
      "No reaction enthalpy is claimed, so no temperature change is reported.",
    ],
    safety: safetyFor([salt, acid], `${weak} vapour can irritate — work in a fume hood (real lab rule).`),
    validated: true,
    sources: ["rule-engine"],
  });
  if (!rec) return null;
  return {
    reaction: {
      ...rec,
      products: rec.products.map((sp) => ({
        ...sp,
        phase: sp.formula === weak ? "aq" : saltPhase(sp.formula),
      })),
    },
    warnings: [],
  };
}

/* ------------------------------------------------------------------ */
/* rule 8: bicarbonate + strong base → carbonate                       */
/* ------------------------------------------------------------------ */

function bicarbonateAndBase(entries: Entry[], hasMedium: boolean): GeneratedMatch | null {
  if (!hasMedium) return null;
  const salt = entries.filter((e) => anionOf(e.rec)?.sym === "HCO3").sort(byId)[0];
  // Ca(OH)2 and Ba(OH)2 would precipitate their carbonate: see missedReaction.
  const base = entries
    .filter((e) => e.rec.acidBase === "strong-base" && cationOf(e.rec)?.charge === 1)
    .sort(byId)[0];
  const saltCation = salt && cationOf(salt.rec);
  const baseCation = base && cationOf(base.rec);
  if (!saltCation || !baseCation) return null;
  const carbonates = new Set([`${saltCation.sym}2CO3`, `${baseCation.sym}2CO3`]);
  const rec = finishRecord(
    `${salt.rec.formula} + ${base.rec.formula} → ${[...carbonates].join(" + ")} + H2O`,
    {
      id: `rule-bicarbonate-${salt.id}-${base.id}`,
      reactantCompoundIds: [salt.id, base.id],
      type: "acid-base-neutralization",
      description: "Rule-based: HCO3⁻ is a weak acid (pKa 10.3) and gives its proton to OH⁻.",
      conditions: ["dilute aqueous solution", "room temperature"],
      enthalpyKJmol: null,
      expectedObservations: [{ key: "color-unchanged" }],
      limitations: [
        "The proton transfer is taken as complete.",
        "No reaction enthalpy is claimed, so no temperature change is reported.",
      ],
      safety: safetyFor([salt, base], "Strong bases burn skin and eyes — wear goggles (real lab rule)."),
      validated: true,
      sources: ["rule-engine"],
    },
  );
  if (!rec) return null;
  return {
    reaction: {
      ...rec,
      products: rec.products.map((sp) => ({ ...sp, phase: sp.formula === "H2O" ? "l" : "aq" })),
    },
    warnings: [],
  };
}

/* ------------------------------------------------------------------ */
/* known, but not modeled                                              */
/* ------------------------------------------------------------------ */

/**
 * Why a mixture that no rule covers does react in a real lab, or null when
 * nothing is expected to happen. Saying "no reaction" about Cu²⁺ and ammonia
 * would be wrong; saying that it is not calculated here is correct.
 */
export function missedReaction(
  input: ExperimentInput,
  molesById: Record<string, number>,
): { en: string; bn: string } | null {
  const volumeMl = input.totalVolumeMl ?? 100;
  if (!(volumeMl > 0)) return null;
  const entries = entriesOf(input, molesById);
  const dissolved = entries.filter((e) => !isInsoluble(e.rec));
  const metals = entries.filter((e) => e.rec.metal);
  const key = (i: IonSpec) => `${i.sym}${Math.abs(i.charge)}`;
  const cations = new Set(dissolved.flatMap((e) => (e.rec.ions?.cations ?? []).map(key)));
  const anions = new Set(dissolved.flatMap((e) => (e.rec.ions?.anions ?? []).map((i) => i.sym)));
  const isMetalIon = (set: Set<string>) => [...cations].some((c) => set.has(c));
  const strongBase = entries.some((e) => e.rec.acidBase === "strong-base" && dissolves(e.rec) >= 1);

  // 1. A salt that should precipitate, but has no Ksp on record.
  for (const a of dissolved) {
    for (const b of dissolved) {
      const cat = cationOf(a.rec);
      const an = anionOf(b.rec);
      if (a.id === b.id || !cat || !an || cat.sym === "H") continue;
      if (b.rec.acidBase === "weak-acid" && isRealAcid(b.rec)) continue; // anion bound to H⁺
      if (KSP_TABLE[`${key(cat)}|${key(an)}`]) continue; // decided by Ksp already
      const limit = SOLUBILITY_25C[key(cat)]?.[an.sym];
      const salt = buildSaltFormula(cat, an);
      const molarMass = salt && speciesByFormula(salt.formula)?.molarMassGmol;
      if (limit === undefined || !salt || !molarMass) continue;
      const moles = Math.min(
        (a.moles * (cat.count ?? 1)) / salt.nCat,
        (b.moles * (an.count ?? 1)) / salt.nAn,
      );
      const grams = moles * molarMass;
      if (limit === 0 && grams > 0.001) {
        return {
          en: `${salt.formula} is poorly soluble, so a precipitate forms in a real lab. No solubility product for ${salt.formula} is on record here, so its amount is not calculated.`,
          bn: `${salt.formula} পানিতে প্রায় অদ্রবণীয়, তাই বাস্তব ল্যাবে অবক্ষেপ পড়ে। এখানে ${salt.formula}-এর দ্রাব্যতা গুণফল নথিভুক্ত নেই, তাই পরিমাণ গণনা করা হয় না।`,
        };
      }
      if (limit > 0 && limit < 2 && grams > (limit * volumeMl) / 100) {
        return {
          en: `More ${salt.formula} would form than dissolves (about ${limit} g per 100 g of water), so part of it precipitates in a real lab. That partial precipitation is not modeled.`,
          bn: `যতটা ${salt.formula} দ্রবীভূত হতে পারে (প্রতি ১০০ g পানিতে প্রায় ${limit} g) তার বেশি তৈরি হবে, তাই বাস্তব ল্যাবে কিছুটা অবক্ষেপ পড়ে। এই আংশিক অবক্ষেপ মডেল করা হয় না।`,
        };
      }
    }
  }
  // 2. Ammonia with metal ions.
  if (dissolved.some((e) => e.rec.conjugateCation) && isMetalIon(AMMONIA_METALS)) {
    return {
      en: "Ammonia turns this metal ion into its hydroxide or a complex (deep blue with Cu²⁺). That chemistry is not modeled.",
      bn: "অ্যামোনিয়া এই ধাতব আয়নকে হাইড্রক্সাইড বা জটিল যৌগে পরিণত করে (Cu²⁺-এর সঙ্গে গাঢ় নীল)। এই রসায়ন মডেল করা হয় না।",
    };
  }
  // 3. Carbonate or bicarbonate with metal ions.
  if ((anions.has("CO3") || anions.has("HCO3")) && isMetalIon(CARBONATE_METALS)) {
    return {
      en: "Carbonate and bicarbonate precipitate this metal ion, partly with release of CO₂. That pathway is not modeled.",
      bn: "কার্বনেট ও বাইকার্বনেট এই ধাতব আয়নকে অবক্ষেপ হিসেবে ফেলে, আংশিকভাবে CO₂ বের করে। এই পথটি মডেল করা হয় না।",
    };
  }
  // 4. Redox with iron(III) or copper(II).
  if (anions.has("I") && (cations.has("Fe3") || cations.has("Cu2"))) {
    return {
      en: "Iodide is oxidised to iodine by this metal ion in a real lab. That redox reaction is not modeled.",
      bn: "বাস্তব ল্যাবে এই ধাতব আয়ন আয়োডাইডকে জারিত করে আয়োডিন তৈরি করে। এই রেডক্স বিক্রিয়া মডেল করা হয় না।",
    };
  }
  if (cations.has("Fe3") && metals.some((m) => metalE0(m.rec) < 0.77)) {
    return {
      en: "Iron(III) is reduced to iron(II) by the metal in a real lab. That redox reaction is not modeled.",
      bn: "বাস্তব ল্যাবে ধাতুটি আয়রন(III)-কে বিজারিত করে আয়রন(II) তৈরি করে। এই রেডক্স বিক্রিয়া মডেল করা হয় না।",
    };
  }
  // 5. Amphoteric metals and hydroxides in strong base.
  if (strongBase && metals.some((m) => BASE_SOLUBLE_METALS.has(m.rec.metal!.cation))) {
    return {
      en: "Aluminium and zinc dissolve in strong bases with release of H₂. That reaction is not modeled.",
      bn: "অ্যালুমিনিয়াম ও জিংক তীব্র ক্ষারে দ্রবীভূত হয়ে H₂ গ্যাস দেয়। এই বিক্রিয়া মডেল করা হয় না।",
    };
  }
  const amphoteric = strongBase && entries.find((e) => AMPHOTERIC_HYDROXIDES.has(e.rec.formula));
  if (amphoteric) {
    return {
      en: `${amphoteric.rec.formula} dissolves again in an excess of strong base. That step is not modeled.`,
      bn: `অতিরিক্ত তীব্র ক্ষারে ${amphoteric.rec.formula} আবার দ্রবীভূত হয়। এই ধাপটি মডেল করা হয় না।`,
    };
  }
  // 6. Metals with acids outside the metal–acid rule.
  if (
    metals.some((m) => metalE0(m.rec) < 0) &&
    dissolved.some((e) => OTHER_METAL_ACIDS.has(e.rec.formula))
  ) {
    return {
      en: "This acid attacks the metal too, but metal reactions are modeled only for HCl, HBr, H₂SO₄ and CH₃COOH.",
      bn: "এই অ্যাসিডও ধাতুটিকে আক্রমণ করে, তবে ধাতুর বিক্রিয়া কেবল HCl, HBr, H₂SO₄ ও CH₃COOH-এর জন্য মডেল করা হয়।",
    };
  }
  // 7. Strong acid on salts of polyprotic weak acids.
  if (
    dissolved.some((e) => e.rec.acidBase === "strong-acid") &&
    (anions.has("SO3") || anions.has("PO4")) &&
    dissolved.some((e) => ["SO3", "PO4"].includes(anionOf(e.rec)?.sym ?? "") && !isRealAcid(e.rec))
  ) {
    return {
      en: "A strong acid turns this salt back into its weak acid step by step. That is not modeled.",
      bn: "তীব্র অ্যাসিড এই লবণকে ধাপে ধাপে আবার দুর্বল অ্যাসিডে পরিণত করে। এটি মডেল করা হয় না।",
    };
  }
  return null;
}
