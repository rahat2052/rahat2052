import type { Chemical } from '../types/chemistry';

/**
 * Bench inventory for the validated educational reaction model.
 * Molar masses use CIAAW conventional atomic weights, rounded to 0.001 g/mol.
 * Aqueous densities are approximations for dilute teaching-lab solutions.
 */
export const chemicals: Chemical[] = [
  {
    id: 'h2o', name: 'Water', formula: 'H₂O', molarMass: 18.015, category: 'Solvent', form: 'liquid', state: 'liquid',
    color: '#dff5f4', density: 0.997, solubility: 'Miscible with many polar solvents', defaultAmount: 50,
    description: 'A polar solvent that supports dissolution, ion transport, and acid–base chemistry.',
    uses: 'Solvent, temperature control, and cleaning in teaching laboratories.',
    hazard: 'Generally low hazard. Hot water can cause burns.', hazardLevel: 'low',
  },
  {
    id: 'hcl', name: 'Hydrochloric acid', formula: 'HCl', molarMass: 36.461, category: 'Acid', form: 'solution', state: 'aqueous',
    color: '#e8f4f2', density: 1.01, solubility: 'Fully miscible with water', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 2,
    description: 'A strong monoprotic acid that dissociates completely in dilute aqueous solution.',
    uses: 'pH adjustment, titrations, and qualitative metal–acid reactions.',
    hazard: 'Corrosive and irritating. Virtual use only; real handling requires goggles, gloves, and supervision.', hazardLevel: 'warning',
    acid: { strength: 'strong', equivalents: 1 },
  },
  {
    id: 'h2so4', name: 'Sulfuric acid', formula: 'H₂SO₄', molarMass: 98.079, category: 'Acid', form: 'solution', state: 'aqueous',
    color: '#eef3e8', density: 1.02, solubility: 'Fully miscible with water', defaultAmount: 25, defaultConcentration: 0.25, maxConcentration: 1,
    description: 'A diprotic acid. The first dissociation is strong; the second is incomplete and concentration-dependent.',
    uses: 'Acid–base stoichiometry and introductory thermochemistry.',
    hazard: 'Highly corrosive and dehydrating. Concentrated acid requires specialist controls.', hazardLevel: 'danger',
    acid: { strength: 'strong', equivalents: 2 },
    // The bench uses an introductory complete-neutralization approximation; the UI discloses it.
  },
  {
    id: 'hno3', name: 'Nitric acid', formula: 'HNO₃', molarMass: 63.012, category: 'Acid', form: 'solution', state: 'aqueous',
    color: '#f5f2df', density: 1.02, solubility: 'Fully miscible with water', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 1,
    description: 'A strong monoprotic acid and an oxidizing acid, especially when concentrated.',
    uses: 'Neutralization and quantitative analysis in supervised settings.',
    hazard: 'Corrosive and oxidizing. Concentrated acid can react violently with organics.', hazardLevel: 'danger',
    acid: { strength: 'strong', equivalents: 1 },
  },
  {
    id: 'acetic-acid', name: 'Acetic acid', formula: 'CH₃COOH', molarMass: 60.052, category: 'Organic', form: 'solution', state: 'aqueous',
    color: '#f2f5ec', density: 1.005, solubility: 'Miscible with water', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 2,
    description: 'A weak monoprotic carboxylic acid with Ka ≈ 1.8 × 10⁻⁵ at 25 °C.',
    uses: 'Weak-acid pH, buffer, and neutralization investigations.',
    hazard: 'Irritant; concentrated acetic acid is corrosive and flammable.', hazardLevel: 'caution',
    acid: { strength: 'weak', equivalents: 1, ka: 1.8e-5, pKa: 4.745 },
  },
  {
    id: 'h3po4', name: 'Phosphoric acid', formula: 'H₃PO₄', molarMass: 97.994, category: 'Acid', form: 'solution', state: 'aqueous',
    color: '#edf4f2', density: 1.03, solubility: 'Miscible with water', defaultAmount: 30, defaultConcentration: 0.2, maxConcentration: 1,
    description: 'A triprotic weak acid with three distinct dissociation constants.',
    uses: 'Buffer chemistry and stepwise neutralization demonstrations.',
    hazard: 'Corrosive at higher concentrations; causes eye and skin irritation.', hazardLevel: 'warning',
    acid: { strength: 'weak', equivalents: 3, ka: 7.5e-3, pKa: 2.148 },
  },
  {
    id: 'h2co3', name: 'Carbonic acid', formula: 'H₂CO₃', molarMass: 62.024, category: 'Acid', form: 'solution', state: 'aqueous',
    color: '#eef6f5', density: 1.0, solubility: 'Exists in equilibrium with dissolved CO₂', defaultAmount: 50, defaultConcentration: 0.05, maxConcentration: 0.1,
    description: 'A weak diprotic acid present in carbonated water; closely coupled to dissolved CO₂.',
    uses: 'Carbonate equilibria and environmental chemistry.',
    hazard: 'Dilute solutions have low hazard; released CO₂ needs ventilation in real settings.', hazardLevel: 'low',
    acid: { strength: 'weak', equivalents: 2, ka: 4.3e-7, pKa: 6.352 },
  },
  {
    id: 'naoh', name: 'Sodium hydroxide', formula: 'NaOH', molarMass: 39.997, category: 'Base', form: 'solution', state: 'aqueous',
    color: '#e9f3f5', density: 1.02, solubility: 'Highly soluble in water', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 2,
    description: 'A strong base that dissociates completely in dilute aqueous solution.',
    uses: 'Neutralization, titration, and precipitation reactions.',
    hazard: 'Corrosive. Causes severe skin and eye damage in real handling.', hazardLevel: 'danger',
    base: { strength: 'strong', equivalents: 1 },
  },
  {
    id: 'koh', name: 'Potassium hydroxide', formula: 'KOH', molarMass: 56.106, category: 'Base', form: 'solution', state: 'aqueous',
    color: '#edf4f5', density: 1.02, solubility: 'Highly soluble in water', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 2,
    description: 'A strong, highly water-soluble base.',
    uses: 'Neutralization and preparation of alkaline solutions.',
    hazard: 'Corrosive and harmful if swallowed; requires strict real-world controls.', hazardLevel: 'danger',
    base: { strength: 'strong', equivalents: 1 },
  },
  {
    id: 'ca-oh-2', name: 'Calcium hydroxide', formula: 'Ca(OH)₂', molarMass: 74.093, category: 'Base', form: 'solid', state: 'solid',
    color: '#f4f3ed', density: 2.21, solubility: 'Sparingly soluble; saturated limewater ≈ 0.02 mol/L at 25 °C', defaultAmount: 2,
    description: 'A sparingly soluble base whose saturated solution is called limewater.',
    uses: 'Limewater CO₂ test and acid–base investigations.',
    hazard: 'Corrosive and irritating to skin, eyes, and lungs.', hazardLevel: 'warning',
    base: { strength: 'strong', equivalents: 2 },
  },
  {
    id: 'mg-oh-2', name: 'Magnesium hydroxide', formula: 'Mg(OH)₂', molarMass: 58.320, category: 'Base', form: 'solid', state: 'solid',
    color: '#f5f5f0', density: 2.34, solubility: 'Very sparingly soluble in water', defaultAmount: 2,
    description: 'A weak, sparingly soluble base found in milk of magnesia.',
    uses: 'Solubility and antacid chemistry demonstrations.',
    hazard: 'Low hazard in small quantities; avoid dust inhalation.', hazardLevel: 'low',
    base: { strength: 'weak', equivalents: 2, kb: 1.8e-11 },
  },
  {
    id: 'nh3', name: 'Ammonia solution', formula: 'NH₃', molarMass: 17.031, category: 'Base', form: 'solution', state: 'aqueous',
    color: '#edf5f2', density: 0.99, solubility: 'Highly soluble; establishes NH₃/NH₄⁺ equilibrium', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 1,
    description: 'A weak base with Kb ≈ 1.8 × 10⁻⁵ at 25 °C.',
    uses: 'Weak-base pH, buffers, and ammonium salt formation.',
    hazard: 'Irritating and corrosive; vapour is harmful to eyes and lungs.', hazardLevel: 'warning',
    base: { strength: 'weak', equivalents: 1, kb: 1.8e-5, pKb: 4.745 },
  },
  {
    id: 'nacl', name: 'Sodium chloride', formula: 'NaCl', molarMass: 58.443, category: 'Salt', form: 'solution', state: 'aqueous',
    color: '#e9f4f4', density: 1.01, solubility: 'Soluble; ≈ 6.1 mol/L at 25 °C', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 2,
    description: 'A soluble ionic salt producing Na⁺ and Cl⁻ in water.',
    uses: 'Precipitation, conductivity, and solubility investigations.',
    hazard: 'Low hazard in dilute solution; avoid ingestion of lab materials.', hazardLevel: 'low',
  },
  {
    id: 'kcl', name: 'Potassium chloride', formula: 'KCl', molarMass: 74.551, category: 'Salt', form: 'solid', state: 'solid',
    color: '#f2f3ef', density: 1.984, solubility: 'Soluble in water', defaultAmount: 2,
    description: 'A soluble ionic salt and source of potassium ions.',
    uses: 'Solubility, conductivity, and electrolyte studies.',
    hazard: 'Low hazard in small educational quantities; avoid ingestion.', hazardLevel: 'low',
  },
  {
    id: 'nano3', name: 'Sodium nitrate', formula: 'NaNO₃', molarMass: 84.995, category: 'Salt', form: 'solution', state: 'aqueous',
    color: '#edf4f3', density: 1.01, solubility: 'Highly soluble in water', defaultAmount: 50, defaultConcentration: 0.5, maxConcentration: 2,
    description: 'A soluble nitrate salt; nitrate remains in solution in the precipitation model.',
    uses: 'Spectator-ion and solubility studies.',
    hazard: 'Oxidizing when concentrated or heated; dilute solutions are lower hazard.', hazardLevel: 'caution',
  },
  {
    id: 'agno3', name: 'Silver nitrate', formula: 'AgNO₃', molarMass: 169.873, category: 'Salt', form: 'solution', state: 'aqueous',
    color: '#edf3f2', density: 1.03, solubility: 'Highly soluble in water', defaultAmount: 25, defaultConcentration: 0.2, maxConcentration: 0.5,
    description: 'A soluble silver salt used to demonstrate halide precipitation.',
    uses: 'Chloride detection and precipitation stoichiometry.',
    hazard: 'Corrosive, stains skin, and is hazardous to aquatic life.', hazardLevel: 'warning',
  },
  {
    id: 'cuso4', name: 'Copper(II) sulfate', formula: 'CuSO₄', molarMass: 159.609, category: 'Salt', form: 'solution', state: 'aqueous',
    color: '#68b7d8', density: 1.04, solubility: 'Soluble; blue aqueous Cu²⁺ solution', defaultAmount: 50, defaultConcentration: 0.2, maxConcentration: 1,
    description: 'A blue vitriol salt; the bench concentration refers to anhydrous CuSO₄ equivalents.',
    uses: 'Precipitation, displacement, and transition-metal colour studies.',
    hazard: 'Harmful and hazardous to aquatic life; avoid release to drains.', hazardLevel: 'warning',
  },
  {
    id: 'na2co3', name: 'Sodium carbonate', formula: 'Na₂CO₃', molarMass: 105.989, category: 'Salt', form: 'solution', state: 'aqueous',
    color: '#edf4f2', density: 1.04, solubility: 'Soluble; solution is alkaline due to hydrolysis', defaultAmount: 50, defaultConcentration: 0.25, maxConcentration: 1,
    description: 'The sodium salt of carbonic acid; carbonate acts as a base in water.',
    uses: 'Acid–carbonate reactions and water-chemistry demonstrations.',
    hazard: 'Irritating to eyes and skin; avoid dust and ingestion.', hazardLevel: 'caution',
    base: { strength: 'weak', equivalents: 2, kb: 2.1e-4, pKb: 3.67 },
  },
  {
    id: 'nahco3', name: 'Sodium bicarbonate', formula: 'NaHCO₃', molarMass: 84.007, category: 'Salt', form: 'solid', state: 'solid',
    color: '#f3f3ed', density: 2.2, solubility: 'Soluble; ≈ 1.0 mol/L at 25 °C', defaultAmount: 2,
    description: 'An amphoteric hydrogencarbonate salt that releases CO₂ with acids.',
    uses: 'Gas-forming acid reactions and buffer studies.',
    hazard: 'Low hazard; avoid ingestion of laboratory materials.', hazardLevel: 'low',
  },
  {
    id: 'caco3', name: 'Calcium carbonate', formula: 'CaCO₃', molarMass: 100.087, category: 'Salt', form: 'solid', state: 'solid',
    color: '#f1f0e8', density: 2.71, solubility: 'Very sparingly soluble in water', defaultAmount: 3,
    description: 'A sparingly soluble carbonate found in limestone, chalk, and shells.',
    uses: 'CO₂ preparation and carbonate chemistry demonstrations.',
    hazard: 'Low hazard; avoid dust inhalation.', hazardLevel: 'low',
  },
  {
    id: 'naocl', name: 'Sodium hypochlorite', formula: 'NaOCl', molarMass: 74.442, category: 'Salt', form: 'solution', state: 'aqueous',
    color: '#e8f2d9', density: 1.04, solubility: 'Soluble; alkaline hypochlorite solution', defaultAmount: 20, defaultConcentration: 0.2, maxConcentration: 0.5,
    description: 'An oxidizing hypochlorite salt. Acidification can release hazardous chlorine-containing gases.',
    uses: 'Included only to demonstrate the lab’s incompatibility safety interlock.',
    hazard: 'Corrosive and oxidizing. Never mix with acids or ammonia in a real setting.', hazardLevel: 'danger',
  },
  {
    id: 'zn', name: 'Zinc', formula: 'Zn', molarMass: 65.38, category: 'Element', form: 'solid', state: 'solid',
    color: '#aeb9bd', density: 7.14, specificHeat: 0.39, solubility: 'Insoluble; reacts with suitable acids', defaultAmount: 3,
    description: 'A moderately reactive metal above hydrogen in the activity series.',
    uses: 'Metal–acid gas reactions and displacement investigations.',
    hazard: 'Dust is irritating; real acid reactions require ventilation and supervision.', hazardLevel: 'caution',
  },
  {
    id: 'mg', name: 'Magnesium', formula: 'Mg', molarMass: 24.305, category: 'Element', form: 'solid', state: 'solid',
    color: '#c6ced0', density: 1.738, specificHeat: 1.02, solubility: 'Insoluble; reacts readily with acids', defaultAmount: 1,
    description: 'A reactive alkaline-earth metal above hydrogen in the activity series.',
    uses: 'Metal–acid reaction-rate investigations.',
    hazard: 'Flammable powder and ribbons; acid reaction needs ventilation.', hazardLevel: 'warning',
  },
  {
    id: 'fe', name: 'Iron', formula: 'Fe', molarMass: 55.845, category: 'Element', form: 'solid', state: 'solid',
    color: '#7f898d', density: 7.874, specificHeat: 0.45, solubility: 'Insoluble; displaces less active metals from solution', defaultAmount: 3,
    description: 'A transition metal that can displace copper from copper(II) solutions.',
    uses: 'Metal displacement and redox demonstrations.',
    hazard: 'Fine particles may be irritating; use supervision for acid reactions.', hazardLevel: 'caution',
  },
  {
    id: 'cu', name: 'Copper', formula: 'Cu', molarMass: 63.546, category: 'Element', form: 'solid', state: 'solid',
    color: '#c77b50', density: 8.96, specificHeat: 0.385, solubility: 'Insoluble; below hydrogen in the activity series', defaultAmount: 3,
    description: 'A relatively unreactive metal that does not displace hydrogen from dilute HCl in this model.',
    uses: 'Activity-series comparisons and conductivity demonstrations.',
    hazard: 'Low hazard as bulk metal; copper salts and fumes require greater care.', hazardLevel: 'low',
  },
];

// Product-only species are kept in the same extensible registry so equations and reports share one source.
export const productChemicals: Chemical[] = [
  { id: 'na2so4', name: 'Sodium sulfate', formula: 'Na₂SO₄', molarMass: 142.042, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f3', density: 1.02, defaultAmount: 0, description: 'Aqueous sodium sulfate.', uses: 'Reaction product.', hazard: 'Low hazard in dilute solution.', hazardLevel: 'low' },
  { id: 'nahso4', name: 'Sodium hydrogen sulfate', formula: 'NaHSO₄', molarMass: 120.056, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f3', density: 1.02, defaultAmount: 0, description: 'Sodium hydrogen sulfate in solution.', uses: 'Stepwise neutralization product.', hazard: 'Acidic and irritating.', hazardLevel: 'warning', acid: { strength: 'weak', equivalents: 1, ka: 1.2e-2, pKa: 1.92 } },
  { id: 'kno3', name: 'Potassium nitrate', formula: 'KNO₃', molarMass: 101.103, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f3', density: 1.01, defaultAmount: 0, description: 'Aqueous potassium nitrate.', uses: 'Reaction product.', hazard: 'Oxidizing when concentrated.', hazardLevel: 'caution' },
  { id: 'k2so4', name: 'Potassium sulfate', formula: 'K₂SO₄', molarMass: 174.259, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f3', density: 1.02, defaultAmount: 0, description: 'Aqueous potassium sulfate.', uses: 'Reaction product.', hazard: 'Low hazard in dilute solution.', hazardLevel: 'low' },
  { id: 'cacl2', name: 'Calcium chloride', formula: 'CaCl₂', molarMass: 110.984, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f3', density: 1.02, defaultAmount: 0, description: 'Aqueous calcium chloride.', uses: 'Reaction product.', hazard: 'Irritating; dissolution can release heat.', hazardLevel: 'caution' },
  { id: 'mgcl2', name: 'Magnesium chloride', formula: 'MgCl₂', molarMass: 95.211, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f3', density: 1.02, defaultAmount: 0, description: 'Aqueous magnesium chloride.', uses: 'Reaction product.', hazard: 'Low hazard in dilute solution.', hazardLevel: 'low' },
  { id: 'zncl2', name: 'Zinc chloride', formula: 'ZnCl₂', molarMass: 136.286, category: 'Salt', form: 'solution', state: 'aqueous', color: '#e8f2f1', density: 1.03, defaultAmount: 0, description: 'Aqueous zinc chloride.', uses: 'Reaction product.', hazard: 'Corrosive and hazardous to aquatic life.', hazardLevel: 'warning' },
  { id: 'fecl2', name: 'Iron(II) chloride', formula: 'FeCl₂', molarMass: 126.751, category: 'Salt', form: 'solution', state: 'aqueous', color: '#b9d7c5', density: 1.03, defaultAmount: 0, description: 'Aqueous iron(II) chloride.', uses: 'Reaction product.', hazard: 'Irritating; avoid environmental release.', hazardLevel: 'warning' },
  { id: 'feso4', name: 'Iron(II) sulfate', formula: 'FeSO₄', molarMass: 151.908, category: 'Salt', form: 'solution', state: 'aqueous', color: '#b9d7c5', density: 1.04, defaultAmount: 0, description: 'Aqueous iron(II) sulfate.', uses: 'Reaction product.', hazard: 'Harmful; avoid environmental release.', hazardLevel: 'warning' },
  { id: 'znso4', name: 'Zinc sulfate', formula: 'ZnSO₄', molarMass: 161.472, category: 'Salt', form: 'solution', state: 'aqueous', color: '#e8f2f1', density: 1.03, defaultAmount: 0, description: 'Aqueous zinc sulfate.', uses: 'Reaction product.', hazard: 'Hazardous to aquatic life.', hazardLevel: 'warning' },
  { id: 'cuoh2', name: 'Copper(II) hydroxide', formula: 'Cu(OH)₂', molarMass: 97.561, category: 'Base', form: 'solid', state: 'solid', color: '#4b9fc4', density: 3.36, defaultAmount: 0, description: 'A blue, insoluble copper(II) hydroxide precipitate.', uses: 'Precipitation product.', hazard: 'Harmful and hazardous to aquatic life.', hazardLevel: 'warning' },
  { id: 'agcl', name: 'Silver chloride', formula: 'AgCl', molarMass: 143.321, category: 'Salt', form: 'solid', state: 'solid', color: '#f4f4ee', density: 5.56, defaultAmount: 0, description: 'A white, insoluble silver chloride precipitate that darkens in light.', uses: 'Precipitation product.', hazard: 'Heavy-metal containing waste; collect for disposal.', hazardLevel: 'warning' },
  { id: 'ch3coona', name: 'Sodium acetate', formula: 'CH₃COONa', molarMass: 82.034, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f2', density: 1.01, defaultAmount: 0, description: 'Aqueous sodium acetate, the conjugate base of acetic acid.', uses: 'Buffer and neutralization product.', hazard: 'Low hazard in dilute solution.', hazardLevel: 'low', base: { strength: 'weak', equivalents: 1, kb: 5.56e-10, pKb: 9.255 } },
  { id: 'nh4cl', name: 'Ammonium chloride', formula: 'NH₄Cl', molarMass: 53.491, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f2', density: 1.01, defaultAmount: 0, description: 'Aqueous ammonium chloride; ammonium is a weak acid.', uses: 'Reaction product and buffer component.', hazard: 'Harmful if swallowed; irritating.', hazardLevel: 'caution', acid: { strength: 'weak', equivalents: 1, ka: 5.56e-10, pKa: 9.255 } },
  { id: 'na3po4', name: 'Sodium phosphate', formula: 'Na₃PO₄', molarMass: 163.940, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f2', density: 1.03, defaultAmount: 0, description: 'Aqueous trisodium phosphate.', uses: 'Complete neutralization product.', hazard: 'Corrosive and irritating.', hazardLevel: 'warning', base: { strength: 'weak', equivalents: 3, kb: 2.1e-2 } },
  { id: 'nah2po4', name: 'Sodium dihydrogen phosphate', formula: 'NaH₂PO₄', molarMass: 119.977, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f2', density: 1.02, defaultAmount: 0, description: 'Aqueous sodium dihydrogen phosphate.', uses: 'Stepwise neutralization product.', hazard: 'Irritating.', hazardLevel: 'caution', acid: { strength: 'weak', equivalents: 2, ka: 7.5e-3, pKa: 2.148 } },
  { id: 'na2hpo4', name: 'Disodium hydrogen phosphate', formula: 'Na₂HPO₄', molarMass: 141.959, category: 'Salt', form: 'solution', state: 'aqueous', color: '#edf4f2', density: 1.02, defaultAmount: 0, description: 'Aqueous disodium hydrogen phosphate.', uses: 'Stepwise neutralization product and buffer component.', hazard: 'Irritating.', hazardLevel: 'caution', base: { strength: 'weak', equivalents: 2, kb: 1.6e-7 } },
  { id: 'h2', name: 'Hydrogen', formula: 'H₂', molarMass: 2.016, category: 'Element', form: 'liquid', state: 'gas', color: '#e8f4f2', density: 0.00008988, defaultAmount: 0, description: 'Hydrogen gas produced by suitable metal–acid reactions.', uses: 'Gas-stoichiometry product.', hazard: 'Flammable and an asphyxiant; real generation needs ventilation and ignition control.', hazardLevel: 'danger' },
  { id: 'co2', name: 'Carbon dioxide', formula: 'CO₂', molarMass: 44.009, category: 'Oxide', form: 'liquid', state: 'gas', color: '#e8f4f2', density: 0.00184, defaultAmount: 0, description: 'Carbon dioxide released from acid–carbonate reactions.', uses: 'Gas-stoichiometry and limewater products.', hazard: 'Asphyxiant in high concentrations; ensure ventilation.', hazardLevel: 'caution' },
];

export const chemicalRegistry: Record<string, Chemical> = Object.fromEntries(
  [...chemicals, ...productChemicals].map((chemical) => [chemical.id, chemical]),
);

export const getChemical = (id: string): Chemical => {
  const chemical = chemicalRegistry[id];
  if (!chemical) throw new Error(`Unknown chemical: ${id}`);
  return chemical;
};
