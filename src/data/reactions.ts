/**
 * Curated reaction registry for the first release.
 *
 * Every entry is a validated, textbook-level reaction with explicit
 * conditions and limitations. This registry is NOT a general reaction
 * predictor: only reactions listed here are simulated.
 *
 * Sources are recorded per reaction in DATA_SOURCES.md.
 */
import type { ReactionRecord } from "@/domain/types";

export const REACTIONS: ReactionRecord[] = [
  {
    id: "hcl-naoh-neutralization",
    reactantCompoundIds: ["hcl","naoh"],
    type: "acid-base-neutralization",
    equation: "HCl + NaOH → NaCl + H2O",
    reactants: [
      { formula: "HCl", coefficient: 1, phase: "aq" },
      { formula: "NaOH", coefficient: 1, phase: "aq" },
    ],
    products: [
      { formula: "NaCl", coefficient: 1, phase: "aq" },
      { formula: "H2O", coefficient: 1, phase: "l" },
    ],
    netIonicEquation: "H⁺ + OH⁻ → H2O",
    description:
      "A strong acid reacts with a strong base in an exothermic neutralization, producing water and a dissolved salt (sodium chloride).",
    conditions: [
      "Aqueous, dilute solutions",
      "Near-ambient temperature (0–100 °C)",
      "Stoichiometric or excess reagent both supported",
    ],
    enthalpyKJmol: -57.1,
    expectedObservations: [
      { key: "temperature-rise" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Enthalpy per mole of water formed is the standard value for strong acid + strong base neutralization; heat loss to surroundings is not modeled (temperature rise assumes adiabatic mixing).",
      "Reaction speed is not modeled — neutralization is effectively instantaneous but the model does not compute kinetics.",
      "Ionic strength / activity effects are ignored at concentrations above ~0.1 M.",
    ],
    safety: {
      hazardClasses: ["corrosive"],
      hazardStatements: [
        "HCl: causes severe skin burns and eye damage (concentrated solutions).",
        "NaOH: causes severe skin burns and eye damage.",
        "Virtual demonstration only — do not attempt without proper lab training and PPE.",
      ],
      incompatibilities: ["Acids + bases stored separately in real labs", "Metals (HCl)"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s2-iupac-goldbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },
  {
    id: "h2so4-naoh-neutralization",
    reactantCompoundIds: ["h2so4","naoh"],
    type: "acid-base-neutralization",
    equation: "H2SO4 + 2NaOH → Na2SO4 + 2H2O",
    reactants: [
      { formula: "H2SO4", coefficient: 1, phase: "aq" },
      { formula: "NaOH", coefficient: 2, phase: "aq" },
    ],
    products: [
      { formula: "Na2SO4", coefficient: 1, phase: "aq" },
      { formula: "H2O", coefficient: 2, phase: "l" },
    ],
    netIonicEquation: "2OH⁻ + 2H⁺ → 2H2O",
    description:
      "Sulfuric acid is diprotic: two moles of sodium hydroxide neutralize one mole of sulfuric acid, producing sodium sulfate and two moles of water.",
    conditions: [
      "Aqueous, dilute solutions",
      "Near-ambient temperature (0–100 °C)",
      "Stoichiometric or excess reagent both supported",
    ],
    enthalpyKJmol: -114.6,
    expectedObservations: [
      { key: "temperature-rise" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Enthalpy is per mole of reaction as written (2 mol water); adiabatic mixing assumed for temperature rise.",
      "Both dissociation steps of H2SO4 are treated as complete (true for dilute solutions).",
      "Activity effects ignored above ~0.1 M.",
    ],
    safety: {
      hazardClasses: ["corrosive"],
      hazardStatements: [
        "H2SO4: causes severe skin burns and eye damage; reacts violently with water when concentrated.",
        "NaOH: causes severe skin burns and eye damage.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Water added to acid, never acid to water (real lab rule)", "Bases"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s2-iupac-goldbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },
  {
    id: "agno3-nacl-precipitation",
    reactantCompoundIds: ["agno3","nacl"],
    type: "precipitation",
    equation: "AgNO3 + NaCl → AgCl(s) + NaNO3",
    reactants: [
      { formula: "AgNO3", coefficient: 1, phase: "aq" },
      { formula: "NaCl", coefficient: 1, phase: "aq" },
    ],
    products: [
      { formula: "AgCl", coefficient: 1, phase: "s" },
      { formula: "NaNO3", coefficient: 1, phase: "aq" },
    ],
    netIonicEquation: "Ag⁺ + Cl⁻ → AgCl(s)",
    description:
      "Mixing aqueous silver nitrate and sodium chloride produces insoluble silver chloride, which appears as a white curdy precipitate, plus dissolved sodium nitrate.",
    conditions: [
      "Aqueous solutions at ~25 °C",
      "Both reactant solutions dilute (≤ 1 M recommended for visualization)",
    ],
    enthalpyKJmol: -65.5,
    expectedObservations: [
      { key: "precipitate-white" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Precipitate amount is computed from stoichiometry (complete precipitation); the tiny residual solubility of AgCl (Ksp ≈ 1.8×10⁻¹⁰ at 25 °C) is not solved in the visual model.",
      "Precipitate particle size, settling rate, and filterability are not modeled.",
      "Photodecomposition of AgCl (darkening in light) is not modeled.",
    ],
    safety: {
      hazardClasses: ["toxic", "irritant", "environmental-hazard"],
      hazardStatements: [
        "AgNO3: may cause skin sensitization; stains skin black on exposure to light.",
        "NaCl: low hazard (table salt) at educational concentrations.",
        "Silver salts are toxic to aquatic organisms — virtual demonstration only.",
      ],
      incompatibilities: ["Strong acids", "Bases", "Halide salts of other metals"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s4-solubility-products", "s3-rsc-chemedu"],
    validTemperatureC: { min: 10, max: 60 },
  },
  {
    id: "zn-hcl-metal-acid",
    reactantCompoundIds: ["zn","hcl"],
    type: "metal-acid",
    equation: "Zn + 2HCl → ZnCl2 + H2",
    reactants: [
      { formula: "Zn", coefficient: 1, phase: "s" },
      { formula: "HCl", coefficient: 2, phase: "aq" },
    ],
    products: [
      { formula: "ZnCl2", coefficient: 1, phase: "aq" },
      { formula: "H2", coefficient: 1, phase: "g" },
    ],
    netIonicEquation: "Zn + 2H⁺ → Zn²⁺ + H2(g)",
    description:
      "Zinc metal dissolves in hydrochloric acid, releasing hydrogen gas and forming zinc chloride solution. This is a single-displacement (redox) reaction.",
    conditions: [
      "Aqueous HCl, dilute (≤ 2 M recommended)",
      "Zinc as granules or powder",
      "Open vessel (H2 gas must escape; never ignite the gas)",
      "25 °C ± 20 °C for the stated observation set",
    ],
    enthalpyKJmol: -153.9,
    expectedObservations: [
      { key: "gas-evolved" },
      { key: "solid-dissolved" },
      { key: "solution-warm" },
    ],
    limitations: [
      "Reaction rate is NOT modeled: surface area, particle size, and passivation effects are ignored. The model reports completion quantities only.",
      "Temperature rise uses the standard enthalpy of reaction assuming adiabatic conditions; real beakers lose heat.",
      "Hydrogen gas volume is computed with the ideal gas law at the stated final temperature and 1 atm; gas collection efficiency is not modeled.",
      "Concentrated HCl fumes and Zn dust hazards are not simulated.",
    ],
    safety: {
      hazardClasses: ["corrosive", "flammable"],
      hazardStatements: [
        "HCl: causes severe skin burns and eye damage.",
        "H2: highly flammable gas — never bring near flame (real lab rule).",
        "Zn powder can form explosive mixtures with air when dispersed.",
        "Virtual demonstration only — no real procedure is provided.",
      ],
      incompatibilities: ["Oxidizers", "Bases", "Ignition sources near H2"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu", "s5-nist-webbook"],
    validTemperatureC: { min: 5, max: 60 },
  },
];

export const REACTION_BY_ID: Record<string, ReactionRecord> = Object.fromEntries(
  REACTIONS.map((r) => [r.id, r]),
);

/**
 * Find a registered reaction whose reactant compound-id set matches the
 * given ids (order-independent, coefficients ignored for matching).
 * Returns null when no supported reaction matches — callers must show
 * "not modeled" rather than inventing an outcome.
 */
export function findReactionForReactants(
  compoundIds: string[],
): ReactionRecord | null {
  const wanted = [...compoundIds].sort().join("|");
  for (const r of REACTIONS) {
    const ids = r.reactantCompoundIds;
    if (!ids) continue;
    if ([...ids].sort().join("|") === wanted) return r;
  }
  return null;
}
