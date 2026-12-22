/**
 * Curated reaction registry for the first release.
 *
 * Every entry is a validated, textbook-level reaction with explicit
 * conditions and limitations. This registry is NOT a general reaction
 * predictor: only reactions listed here are simulated.
 *
 * Sources are recorded per reaction in DATA_SOURCES.md.
 */
import type { ReactionRecord, ReactionType } from "@/domain/types";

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
    precipitates: [
      {
        speciesId: "agcl",
        ksp: 1e-10,
        catReactantId: "agno3",
        anionReactantId: "nacl",
        catIons: 1,
        anionIons: 1,
        observationKey: "precipitate-white",
        colorHex: "#f2f2f2",
      },
    ],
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

  /* ---------------- acid–base neutralizations (new) ---------------- */
  {
    id: "koh-hno3-neutralization",
    reactantCompoundIds: ["koh", "hno3"],
    type: "acid-base-neutralization",
    equation: "KOH + HNO3 → KNO3 + H2O",
    reactants: [
      { formula: "KOH", coefficient: 1, phase: "aq" },
      { formula: "HNO3", coefficient: 1, phase: "aq" },
    ],
    products: [
      { formula: "KNO3", coefficient: 1, phase: "aq" },
      { formula: "H2O", coefficient: 1, phase: "l" },
    ],
    netIonicEquation: "H⁺ + OH⁻ → H2O",
    description:
      "A strong acid neutralizes a strong base exothermically, forming potassium nitrate and water.",
    conditions: ["Aqueous, dilute solutions", "Near-ambient temperature (0–100 °C)"],
    enthalpyKJmol: -57.1,
    expectedObservations: [
      { key: "temperature-rise" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Standard strong acid + strong base enthalpy used; adiabatic temperature rise assumed.",
      "Ionic strength / activity effects ignored above ~0.1 M.",
    ],
    safety: {
      hazardClasses: ["corrosive", "oxidizer"],
      hazardStatements: [
        "HNO3: causes severe skin burns and eye damage; strong oxidizer.",
        "KOH: causes severe skin burns and eye damage.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Bases", "Metals", "Organics"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s2-iupac-goldbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },
  {
    id: "caoh2-hcl-neutralization",
    reactantCompoundIds: ["caoh2", "hcl"],
    type: "acid-base-neutralization",
    equation: "Ca(OH)2 + 2HCl → CaCl2 + 2H2O",
    reactants: [
      { formula: "Ca(OH)2", coefficient: 1, phase: "aq" },
      { formula: "HCl", coefficient: 2, phase: "aq" },
    ],
    products: [
      { formula: "CaCl2", coefficient: 1, phase: "aq" },
      { formula: "H2O", coefficient: 2, phase: "l" },
    ],
    netIonicEquation: "2H⁺ + 2OH⁻ → 2H2O",
    description:
      "Calcium hydroxide (two hydroxides per formula unit) neutralizes two moles of hydrochloric acid.",
    conditions: ["Aqueous, dilute solutions", "Ca(OH)2 used as saturated limewater or dilute suspension"],
    enthalpyKJmol: -114.6,
    expectedObservations: [
      { key: "temperature-rise" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Enthalpy per mole of reaction as written (2 mol water); adiabatic mixing assumed.",
      "Limewater is only slightly soluble — undissolved solid is treated as already dissolved for stoichiometry.",
    ],
    safety: {
      hazardClasses: ["corrosive", "irritant"],
      hazardStatements: [
        "HCl: causes severe skin burns and eye damage.",
        "Ca(OH)2: causes serious eye damage; skin irritation.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Acids", "Aluminium"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },
  {
    id: "nh3-hcl-neutralization",
    reactantCompoundIds: ["nh3", "hcl"],
    type: "acid-base-neutralization",
    equation: "NH3 + HCl → NH4Cl",
    reactants: [
      { formula: "NH3", coefficient: 1, phase: "aq" },
      { formula: "HCl", coefficient: 1, phase: "aq" },
    ],
    products: [{ formula: "NH4Cl", coefficient: 1, phase: "aq" }],
    netIonicEquation: "NH3 + H⁺ → NH4⁺",
    description:
      "Ammonia (a weak base) accepts a proton from hydrochloric acid, forming ammonium chloride.",
    conditions: ["Aqueous solutions", "Near-ambient temperature"],
    enthalpyKJmol: -52.2,
    expectedObservations: [
      { key: "temperature-rise" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Standard enthalpy for NH3(aq) + HCl(aq) used; adiabatic temperature rise assumed.",
      "Weak-base equilibrium details beyond the final pH are not modeled.",
    ],
    safety: {
      hazardClasses: ["corrosive", "irritant"],
      hazardStatements: [
        "HCl: causes severe skin burns and eye damage.",
        "NH3: pungent vapour; causes serious eye irritation (concentrated).",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Acids", "Oxidizers"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },
  {
    id: "ch3cooh-naoh-neutralization",
    reactantCompoundIds: ["ch3cooh", "naoh"],
    type: "acid-base-neutralization",
    equation: "CH3COOH + NaOH → CH3COONa + H2O",
    reactants: [
      { formula: "CH3COOH", coefficient: 1, phase: "aq" },
      { formula: "NaOH", coefficient: 1, phase: "aq" },
    ],
    products: [
      { formula: "CH3COONa", coefficient: 1, phase: "aq" },
      { formula: "H2O", coefficient: 1, phase: "l" },
    ],
    netIonicEquation: "CH3COOH + OH⁻ → CH3COO⁻ + H2O",
    description:
      "Acetic acid (weak acid) is neutralized by sodium hydroxide, forming sodium acetate and water.",
    conditions: ["Aqueous, dilute solutions", "Near-ambient temperature"],
    enthalpyKJmol: null,
    expectedObservations: [{ key: "color-unchanged" }],
    limitations: [
      "No temperature change is modeled for this weak-acid neutralization (no sourced enthalpy used).",
      "Final pH for excess weak acid uses the Ka approximation at 25 °C.",
    ],
    safety: {
      hazardClasses: ["corrosive"],
      hazardStatements: [
        "CH3COOH: causes severe skin burns and eye damage (glacial).",
        "NaOH: causes severe skin burns and eye damage.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Bases", "Oxidizers"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s2-iupac-goldbook"],
    validTemperatureC: { min: 0, max: 100 },
  },

  /* ---------------- gas evolution (new) ---------------- */
  {
    id: "na2co3-hcl-gas",
    reactantCompoundIds: ["na2co3", "hcl"],
    type: "gas-evolution",
    equation: "Na2CO3 + 2HCl → 2NaCl + H2O + CO2",
    reactants: [
      { formula: "Na2CO3", coefficient: 1, phase: "aq" },
      { formula: "HCl", coefficient: 2, phase: "aq" },
    ],
    products: [
      { formula: "NaCl", coefficient: 2, phase: "aq" },
      { formula: "H2O", coefficient: 1, phase: "l" },
      { formula: "CO2", coefficient: 1, phase: "g" },
    ],
    netIonicEquation: "CO3²⁻ + 2H⁺ → H2O + CO2(g)",
    description:
      "Carbonate ions from sodium carbonate react with acid to release carbon dioxide gas — brisk effervescence.",
    conditions: ["Aqueous solutions", "Open vessel (CO2 escapes)"],
    enthalpyKJmol: null,
    gasProductFormula: "CO2",
    expectedObservations: [
      { key: "gas-evolved" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "No temperature change is modeled (no sourced enthalpy used).",
      "CO2 volume is computed with the ideal gas law at the solution temperature and 1 atm — some CO2 stays dissolved in water, so real collected volume is lower.",
      "Final pH when carbonate remains in excess is not modeled (weak-base equilibrium of CO3²⁻).",
    ],
    safety: {
      hazardClasses: ["corrosive", "irritant"],
      hazardStatements: [
        "HCl: causes severe skin burns and eye damage.",
        "CO2 in confined spaces can displace air — ventilate (real lab rule).",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Acids", "Bases"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },
  {
    id: "nahco3-hcl-gas",
    reactantCompoundIds: ["nahco3", "hcl"],
    type: "gas-evolution",
    equation: "NaHCO3 + HCl → NaCl + H2O + CO2",
    reactants: [
      { formula: "NaHCO3", coefficient: 1, phase: "aq" },
      { formula: "HCl", coefficient: 1, phase: "aq" },
    ],
    products: [
      { formula: "NaCl", coefficient: 1, phase: "aq" },
      { formula: "H2O", coefficient: 1, phase: "l" },
      { formula: "CO2", coefficient: 1, phase: "g" },
    ],
    netIonicEquation: "HCO3⁻ + H⁺ → H2O + CO2(g)",
    description:
      "Baking soda (sodium bicarbonate) releases carbon dioxide when treated with hydrochloric acid.",
    conditions: ["Aqueous solutions", "Open vessel (CO2 escapes)"],
    enthalpyKJmol: null,
    gasProductFormula: "CO2",
    expectedObservations: [
      { key: "gas-evolved" },
      { key: "solid-dissolved" },
    ],
    limitations: [
      "No temperature change is modeled (no sourced enthalpy used).",
      "CO2 volume assumes ideal gas at 1 atm; dissolution in water reduces real collected volume.",
    ],
    safety: {
      hazardClasses: ["corrosive"],
      hazardStatements: [
        "HCl: causes severe skin burns and eye damage.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Acids", "Bases"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },
  {
    id: "caco3-hcl-gas",
    reactantCompoundIds: ["caco3", "hcl"],
    type: "gas-evolution",
    equation: "CaCO3 + 2HCl → CaCl2 + H2O + CO2",
    reactants: [
      { formula: "CaCO3", coefficient: 1, phase: "s" },
      { formula: "HCl", coefficient: 2, phase: "aq" },
    ],
    products: [
      { formula: "CaCl2", coefficient: 1, phase: "aq" },
      { formula: "H2O", coefficient: 1, phase: "l" },
      { formula: "CO2", coefficient: 1, phase: "g" },
    ],
    netIonicEquation: "CaCO3(s) + 2H⁺ → Ca²⁺ + H2O + CO2(g)",
    description:
      "Limestone/chalk (calcium carbonate) dissolves in hydrochloric acid with brisk effervescence of CO2.",
    conditions: ["Solid CaCO3 with aqueous HCl", "Open vessel"],
    enthalpyKJmol: null,
    gasProductFormula: "CO2",
    expectedObservations: [
      { key: "gas-evolved" },
      { key: "solid-dissolved" },
    ],
    limitations: [
      "No temperature change is modeled (no sourced enthalpy used).",
      "Reaction rate (surface area of the solid) is not modeled — completion quantities only.",
      "CO2 volume assumes ideal gas at 1 atm; some dissolves in water.",
    ],
    safety: {
      hazardClasses: ["corrosive", "irritant"],
      hazardStatements: [
        "HCl: causes severe skin burns and eye damage.",
        "CaCO3 dust may cause respiratory irritation.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Acids"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 0, max: 100 },
  },

  /* ---------------- precipitation (new) ---------------- */
  {
    id: "bacl2-na2so4-precipitation",
    reactantCompoundIds: ["bacl2", "na2so4"],
    type: "precipitation",
    equation: "BaCl2 + Na2SO4 → BaSO4(s) + 2NaCl",
    reactants: [
      { formula: "BaCl2", coefficient: 1, phase: "aq" },
      { formula: "Na2SO4", coefficient: 1, phase: "aq" },
    ],
    products: [
      { formula: "BaSO4", coefficient: 1, phase: "s" },
      { formula: "NaCl", coefficient: 2, phase: "aq" },
    ],
    netIonicEquation: "Ba²⁺ + SO4²⁻ → BaSO4(s)",
    description:
      "Barium ions and sulfate ions form insoluble barium sulfate — a dense white precipitate used as a sulfate test.",
    conditions: ["Aqueous solutions at ~25 °C", "Dilute solutions (≤ 1 M)"],
    enthalpyKJmol: null,
    precipitates: [
      {
        speciesId: "baso4",
        ksp: 1e-10,
        catReactantId: "bacl2",
        anionReactantId: "na2so4",
        catIons: 1,
        anionIons: 1,
        observationKey: "precipitate-white",
        colorHex: "#f2f2f2",
      },
    ],
    expectedObservations: [
      { key: "precipitate-white" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Precipitate amount is computed from stoichiometry (complete precipitation); residual solubility from Ksp ≈ 1×10⁻¹⁰ is not solved in the visual model.",
      "Settling rate and particle size are not modeled.",
      "No temperature change is modeled.",
    ],
    safety: {
      hazardClasses: ["toxic", "environmental-hazard"],
      hazardStatements: [
        "BaCl2: fatal if swallowed; toxic to aquatic life.",
        "Soluble barium salts are poisonous — virtual demonstration only.",
      ],
      incompatibilities: ["Sulfates", "Strong acids"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s4-solubility-products"],
    validTemperatureC: { min: 10, max: 60 },
  },
  {
    id: "cuso4-naoh-precipitation",
    reactantCompoundIds: ["cuso4", "naoh"],
    type: "precipitation",
    equation: "CuSO4 + 2NaOH → Cu(OH)2(s) + Na2SO4",
    reactants: [
      { formula: "CuSO4", coefficient: 1, phase: "aq" },
      { formula: "NaOH", coefficient: 2, phase: "aq" },
    ],
    products: [
      { formula: "Cu(OH)2", coefficient: 1, phase: "s" },
      { formula: "Na2SO4", coefficient: 1, phase: "aq" },
    ],
    netIonicEquation: "Cu²⁺ + 2OH⁻ → Cu(OH)2(s)",
    description:
      "Copper(II) sulfate reacts with sodium hydroxide to precipitate gelatinous blue copper(II) hydroxide.",
    conditions: ["Aqueous solutions at ~25 °C", "Dilute solutions (≤ 1 M)"],
    enthalpyKJmol: null,
    precipitates: [
      {
        speciesId: "cuoh2",
        ksp: 2.2e-20,
        catReactantId: "cuso4",
        anionReactantId: "naoh",
        catIons: 1,
        anionIons: 1,
        anExp: 2,
        observationKey: "precipitate-blue",
        colorHex: "#4aa3c7",
      },
    ],
    expectedObservations: [
      { key: "precipitate-blue" },
      { key: "color-unchanged" },
    ],
    limitations: [
      "Precipitate amount from stoichiometry (complete precipitation); Ksp ≈ 2.2×10⁻⁰ at 25 °C is used only to decide whether the precipitate forms.",
      "Cu(OH)2 decomposes to black CuO on strong heating — not modeled.",
      "No temperature change is modeled.",
    ],
    safety: {
      hazardClasses: ["toxic", "corrosive", "environmental-hazard"],
      hazardStatements: [
        "CuSO4: very toxic to aquatic life with long-lasting effects.",
        "NaOH: causes severe skin burns and eye damage.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Bases", "Metals"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s4-solubility-products"],
    validTemperatureC: { min: 10, max: 60 },
  },

  /* ---------------- metal reactions (new) ---------------- */
  {
    id: "mg-hcl-metal-acid",
    reactantCompoundIds: ["mg", "hcl"],
    type: "metal-acid",
    equation: "Mg + 2HCl → MgCl2 + H2",
    reactants: [
      { formula: "Mg", coefficient: 1, phase: "s" },
      { formula: "HCl", coefficient: 2, phase: "aq" },
    ],
    products: [
      { formula: "MgCl2", coefficient: 1, phase: "aq" },
      { formula: "H2", coefficient: 1, phase: "g" },
    ],
    netIonicEquation: "Mg + 2H⁺ → Mg²⁺ + H2(g)",
    description:
      "Magnesium ribbon reacts briskly with hydrochloric acid, dissolving with vigorous hydrogen evolution.",
    conditions: [
      "Aqueous HCl, dilute (≤ 2 M recommended)",
      "Magnesium ribbon or granules",
      "Open vessel (H2 must escape; never ignite the gas)",
    ],
    enthalpyKJmol: null,
    gasProductFormula: "H2",
    expectedObservations: [
      { key: "gas-evolved" },
      { key: "solid-dissolved" },
    ],
    limitations: [
      "Reaction rate is NOT modeled — completion quantities only.",
      "No temperature change is modeled (no sourced enthalpy used); in reality this reaction heats noticeably.",
      "H2 volume via ideal gas law at solution temperature, 1 atm.",
    ],
    safety: {
      hazardClasses: ["flammable", "corrosive"],
      hazardStatements: [
        "Mg burns with intense white light — do not stare at burning Mg.",
        "H2: highly flammable gas — never bring near flame.",
        "HCl: causes severe skin burns and eye damage.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Acids", "Oxidizers", "Water (powdered Mg)"],
      virtualOnly: true,
    },
    validated: true,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 5, max: 60 },
  },
  {
    id: "fe-cuso4-displacement",
    reactantCompoundIds: ["fe", "cuso4"],
    type: "single-displacement",
    equation: "Fe + CuSO4 → FeSO4 + Cu",
    reactants: [
      { formula: "Fe", coefficient: 1, phase: "s" },
      { formula: "CuSO4", coefficient: 1, phase: "aq" },
    ],
    products: [
      { formula: "FeSO4", coefficient: 1, phase: "aq" },
      { formula: "Cu", coefficient: 1, phase: "s" },
    ],
    netIonicEquation: "Fe + Cu²⁺ → Fe²⁺ + Cu(s)",
    description:
      "Iron displaces copper from copper(II) sulfate: the blue solution fades and reddish-brown copper deposits on the iron.",
    conditions: ["Aqueous CuSO4, dilute", "Iron nail or filings", "Room temperature"],
    enthalpyKJmol: null,
    expectedObservations: [{ key: "color-change" }],
    limitations: [
      "Completion quantities only — reaction rate and crystal growth of the deposit are not modeled.",
      "Final solution color (pale green Fe²⁺) is not simulated visually in this release.",
      "No temperature change is modeled.",
    ],
    safety: {
      hazardClasses: ["toxic", "environmental-hazard", "irritant"],
      hazardStatements: [
        "CuSO4: very toxic to aquatic life with long-lasting effects.",
        "Fe filings dust may be combustible.",
        "Virtual demonstration only.",
      ],
      incompatibilities: ["Bases", "Oxidizers"],
      virtualOnly: true,
    },
    validated: false,
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    validTemperatureC: { min: 5, max: 60 },
  },
];

export const REACTION_BY_ID: Record<string, ReactionRecord> = Object.fromEntries(
  REACTIONS.map((r) => [r.id, r]),
);

/**
 * Which reaction family goes first when several registered reactions compete
 * for the same reagent: acid and base meet almost instantly, a solid metal
 * reacts slowest.
 */
const FAMILY_ORDER: Record<ReactionType, number> = {
  "acid-base-neutralization": 0,
  "gas-evolution": 1,
  "acid-displacement": 2,
  precipitation: 3,
  "metal-acid": 4,
  "single-displacement": 5,
  redox: 6,
  synthesis: 7,
  decomposition: 8,
};

/**
 * All registered reactions whose reactants are ALL present in the given
 * ids (subset match — extra spectators/products in the container do not
 * block matching). Sorted most-specific-first (most reactants, then reaction
 * family, then id).
 * Returns [] when no supported reaction matches — callers must show
 * "not modeled" rather than inventing an outcome.
 */
export function findReactionsForReactants(
  compoundIds: string[],
): ReactionRecord[] {
  const present = new Set(compoundIds);
  return REACTIONS.filter((r) => {
    const ids = r.reactantCompoundIds;
    if (!ids || ids.length === 0) return false;
    return ids.every((id) => present.has(id));
  }).sort((a, b) => {
    const diff = (b.reactantCompoundIds?.length ?? 0) - (a.reactantCompoundIds?.length ?? 0);
    return diff || FAMILY_ORDER[a.type] - FAMILY_ORDER[b.type] || a.id.localeCompare(b.id);
  });
}

/**
 * Best (most specific) registered reaction whose reactants are all present.
 * Returns null when no supported reaction matches.
 */
export function findReactionForReactants(
  compoundIds: string[],
): ReactionRecord | null {
  return findReactionsForReactants(compoundIds)[0] ?? null;
}
