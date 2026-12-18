/**
 * Curated chemical inventory for the first release.
 *
 * Every record lists its sources (ids into DATA_SOURCES.md). Missing
 * values are null/unavailable — never zero, never guessed.
 * Hazards follow GHS-inspired educational wording; this is a virtual lab.
 */
import type { CompoundRecord } from "@/domain/types";

export const COMPOUNDS: CompoundRecord[] = [
  {
    id: "hcl",
    name: "Hydrochloric acid",
    nameBn: "হাইড্রোক্লোরিক অ্যাসিড",
    synonyms: ["muriatic acid", "hydrogen chloride solution"],
    formula: "HCl",
    molarMassGmol: 36.46,
    phase: "gas",
    color: "colorless",
    strongElectrolyte: true,
    acidBase: "strong-acid",
    ghsPictograms: ["corrosive"],
    safety: {
      hazardClasses: ["corrosive"],
      hazardStatements: [
        "Causes severe skin burns and eye damage.",
        "Harmful if inhaled (concentrated vapour).",
        "Virtual use only in this application.",
      ],
      incompatibilities: ["Bases", "Metals (produces H2)", "Oxidizers"],
      virtualOnly: true,
    },
    solubilityG100g: null,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    dataStatus: "sourced",
    usedInExperiments: ["exp-hcl-naoh", "exp-zn-hcl"],
  },
  {
    id: "naoh",
    name: "Sodium hydroxide",
    nameBn: "সোডিয়াম হাইড্রক্সাইড",
    synonyms: ["caustic soda", "lye"],
    formula: "NaOH",
    molarMassGmol: 40.0,
    phase: "solid",
    color: "colorless (white pellets)",
    strongElectrolyte: true,
    acidBase: "strong-base",
    ghsPictograms: ["corrosive"],
    safety: {
      hazardClasses: ["corrosive"],
      hazardStatements: [
        "Causes severe skin burns and eye damage.",
        "Contact with water generates heat (for concentrated solutions).",
        "Virtual use only in this application.",
      ],
      incompatibilities: ["Acids", "Aluminium", "Zinc", "Sugars (exothermic dissolution)"],
      virtualOnly: true,
    },
    solubilityG100g: 111,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    dataStatus: "sourced",
    usedInExperiments: ["exp-hcl-naoh", "exp-h2so4-naoh"],
  },
  {
    id: "h2so4",
    name: "Sulfuric acid",
    nameBn: "সালফিউরিক অ্যাসিড",
    synonyms: ["oil of vitriol"],
    formula: "H2SO4",
    molarMassGmol: 98.079,
    phase: "liquid",
    color: "colorless (oily)",
    strongElectrolyte: true,
    acidBase: "strong-acid",
    ghsPictograms: ["corrosive"],
    safety: {
      hazardClasses: ["corrosive"],
      hazardStatements: [
        "Causes severe skin burns and eye damage.",
        "Reacts violently with water when concentrated — always add acid to water (real lab rule).",
        "Virtual use only in this application.",
      ],
      incompatibilities: ["Water (when concentrated)", "Bases", "Metals", "Organic materials"],
      virtualOnly: true,
    },
    solubilityG100g: null,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    dataStatus: "sourced",
    usedInExperiments: ["exp-h2so4-naoh"],
  },
  {
    id: "nacl",
    name: "Sodium chloride",
    nameBn: "সোডিয়াম ক্লোরাইড",
    synonyms: ["table salt", "halite"],
    formula: "NaCl",
    molarMassGmol: 58.443,
    phase: "solid",
    color: "colorless/white",
    strongElectrolyte: true,
    acidBase: "neutral",
    ghsPictograms: [],
    safety: {
      hazardClasses: ["none-known"],
      hazardStatements: ["Low hazard at educational concentrations."],
      incompatibilities: [],
    },
    solubilityG100g: 36.0,
    sources: ["s1-crc-handbook", "s4-solubility-products"],
    dataStatus: "sourced",
    usedInExperiments: ["exp-agno3-nacl"],
  },
  {
    id: "agno3",
    name: "Silver nitrate",
    nameBn: "সিলভার নাইট্রেট",
    synonyms: ["lunar caustic"],
    formula: "AgNO3",
    molarMassGmol: 169.87,
    phase: "solid",
    color: "colorless (white crystals)",
    strongElectrolyte: true,
    acidBase: "neutral",
    ghsPictograms: ["corrosive", "health-hazard"],
    safety: {
      hazardClasses: ["corrosive", "toxic", "environmental-hazard"],
      hazardStatements: [
        "Causes skin burns and eye damage.",
        "May cause allergic skin reactions; stains skin and clothing black on light exposure.",
        "Very toxic to aquatic life with long-lasting effects.",
        "Virtual use only in this application.",
      ],
      incompatibilities: ["Halides (forms precipitates)", "Bases", "Reducing agents", "Organic materials"],
      virtualOnly: true,
    },
    solubilityG100g: 122,
    sources: ["s1-crc-handbook", "s4-solubility-products"],
    dataStatus: "sourced",
    usedInExperiments: ["exp-agno3-nacl"],
  },
  {
    id: "zn",
    name: "Zinc",
    nameBn: "জিংক",
    synonyms: ["zinc granules"],
    formula: "Zn",
    molarMassGmol: 65.38,
    phase: "solid",
    color: "silvery-gray",
    strongElectrolyte: false,
    acidBase: "neutral",
    ghsPictograms: [],
    safety: {
      hazardClasses: ["none-known"],
      hazardStatements: [
        "Dust may cause respiratory irritation (powder form).",
        "Virtual use only in this application.",
      ],
      incompatibilities: ["Strong acids (evolves H2)", "Strong bases"],
    },
    solubilityG100g: null,
    sources: ["s1-crc-handbook"],
    dataStatus: "sourced",
    usedInExperiments: ["exp-zn-hcl"],
  },
  {
    id: "h2o",
    name: "Water",
    nameBn: "পানি",
    synonyms: ["dihydrogen monoxide", "oxidane"],
    formula: "H2O",
    molarMassGmol: 18.015,
    phase: "liquid",
    color: "colorless",
    strongElectrolyte: false,
    acidBase: "neutral",
    ghsPictograms: [],
    safety: {
      hazardClasses: ["none-known"],
      hazardStatements: ["Not hazardous at ordinary conditions (virtually always present as solvent)."],
      incompatibilities: [],
    },
    solubilityG100g: null,
    sources: ["s1-crc-handbook", "s2-iupac-goldbook"],
    dataStatus: "sourced",
    usedInExperiments: [],
  },
  {
    id: "nacl-aq",
    name: "Sodium chloride solution",
    nameBn: "সোডিয়াম ক্লোরাইড দ্রবণ",
    synonyms: ["brine (dilute)"],
    formula: "NaCl",
    molarMassGmol: 58.443,
    phase: "liquid",
    color: "colorless",
    strongElectrolyte: true,
    acidBase: "neutral",
    ghsPictograms: [],
    safety: {
      hazardClasses: ["none-known"],
      hazardStatements: ["Low hazard at educational concentrations."],
      incompatibilities: [],
    },
    solubilityG100g: 36.0,
    sources: ["s1-crc-handbook"],
    dataStatus: "sourced",
    usedInExperiments: [],
  },
];

export const COMPOUND_BY_ID: Record<string, CompoundRecord> = Object.fromEntries(
  COMPOUNDS.map((c) => [c.id, c]),
);

/** Search compounds by name, synonym, or formula (case-insensitive). */
export function searchCompounds(query: string): CompoundRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return COMPOUNDS;
  return COMPOUNDS.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.formula.toLowerCase().includes(q) ||
      c.synonyms.some((s) => s.toLowerCase().includes(q)) ||
      (c.nameBn?.includes(query.trim()) ?? false),
  );
}
