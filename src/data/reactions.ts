import type { ReactionRule } from '../types/chemistry';
import { getChemical } from './chemicals';

const p = (id: string, coefficient = 1, state?: 'solid' | 'liquid' | 'gas' | 'aqueous') => ({ id, coefficient, state });
const strongNeutralization = 'H⁺ and OH⁻ combine to form water. The remaining ions stay dissolved as a salt.';

/** Validated teaching-lab reactions. Products are data, not animation-specific hardcoding. */
export const reactionRules: ReactionRule[] = [
  {
    id: 'hcl-naoh', reactants: [p('hcl'), p('naoh')], products: [p('nacl', 1, 'aqueous'), p('h2o')],
    type: 'Acid–base neutralization', enthalpyKJ: -57.1, priority: 50, resultColor: '#dff2f0',
    explanation: strongNeutralization, observation: 'The solution warms slightly. If equimolar amounts are used, the final pH is near 7.',
    conditions: 'Dilute aqueous solutions near 25 °C.', safety: 'Both reagents can be corrosive; the virtual bench does not replace institutional safety training.',
  },
  {
    id: 'hcl-koh', reactants: [p('hcl'), p('koh')], products: [p('kcl', 1, 'aqueous'), p('h2o')],
    type: 'Acid–base neutralization', enthalpyKJ: -57.1, priority: 50, resultColor: '#dff2f0',
    explanation: strongNeutralization, observation: 'Heat is released and potassium chloride remains in solution.',
    conditions: 'Dilute aqueous solutions near 25 °C.', safety: 'Corrosive reagents; use appropriate supervision in a real laboratory.',
  },
  {
    id: 'hno3-naoh', reactants: [p('hno3'), p('naoh')], products: [p('nano3', 1, 'aqueous'), p('h2o')],
    type: 'Acid–base neutralization', enthalpyKJ: -57.1, priority: 50, resultColor: '#e3f1ef',
    explanation: strongNeutralization, observation: 'A small temperature rise is predicted; sodium nitrate remains dissolved.',
    conditions: 'Dilute aqueous solutions; oxidizing effects of concentrated nitric acid are outside this model.', safety: 'Nitric acid and sodium hydroxide are corrosive and oxidizing hazards require controls.',
  },
  {
    id: 'hno3-koh', reactants: [p('hno3'), p('koh')], products: [p('kno3', 1, 'aqueous'), p('h2o')],
    type: 'Acid–base neutralization', enthalpyKJ: -57.1, priority: 50, resultColor: '#e3f1ef',
    explanation: strongNeutralization, observation: 'Heat is released and potassium nitrate remains dissolved.',
    conditions: 'Dilute aqueous solutions near 25 °C.', safety: 'Corrosive and oxidizing reagents require specialist controls.',
  },
  {
    id: 'h2so4-naoh-step1', reactants: [p('h2so4'), p('naoh')], products: [p('nahso4', 1, 'aqueous'), p('h2o')],
    type: 'Stepwise neutralization · first proton', enthalpyKJ: -57.1, priority: 60, resultColor: '#e5f1ed',
    explanation: 'The first acidic proton of sulfuric acid is neutralized, forming hydrogen sulfate. A second step can occur if more NaOH is available.',
    observation: 'Heat is released. With one equivalent of base, hydrogen sulfate is the principal sulfate species in this stepwise model.',
    conditions: 'Dilute aqueous solution. Activity coefficients and the full HSO₄⁻/SO₄²⁻ equilibrium are not solved.',
    safety: 'Sulfuric acid and sodium hydroxide are highly corrosive.',
    modelNote: 'Stepwise stoichiometry is shown instead of incorrectly applying the 1:2 overall equation when base is insufficient.',
  },
  {
    id: 'h2so4-naoh-step2', reactants: [p('nahso4'), p('naoh')], products: [p('na2so4', 1, 'aqueous'), p('h2o')],
    type: 'Stepwise neutralization · second proton', enthalpyKJ: -34.5, priority: 40, resultColor: '#dff2f0',
    explanation: 'Hydrogen sulfate donates its second proton to hydroxide, forming sulfate and water. Together, the two steps give H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O.',
    observation: 'Further warming occurs as the second neutralization step proceeds.',
    conditions: 'Dilute aqueous solution; the second dissociation is equilibrium-limited in reality.',
    safety: 'Corrosive reagents; the calculated temperature is an adiabatic estimate.',
    modelNote: 'The enthalpy and pH are approximations; full sulfate speciation requires equilibrium calculation.',
  },
  {
    id: 'h3po4-naoh-step1', reactants: [p('h3po4'), p('naoh')], products: [p('nah2po4', 1, 'aqueous'), p('h2o')],
    type: 'Stepwise neutralization · first proton', priority: 60,
    explanation: 'The first phosphoric-acid proton is neutralized to form dihydrogen phosphate.', observation: 'A phosphate buffer region can form as base is added.',
    conditions: 'Aqueous solution near 25 °C.', safety: 'Corrosive at higher concentrations.',
    modelNote: 'Only stoichiometric proton transfer is modeled; full three-constant phosphate equilibrium is not solved.',
  },
  {
    id: 'h3po4-naoh-step2', reactants: [p('nah2po4'), p('naoh')], products: [p('na2hpo4', 1, 'aqueous'), p('h2o')],
    type: 'Stepwise neutralization · second proton', priority: 45,
    explanation: 'Dihydrogen phosphate is converted to hydrogen phosphate by a second equivalent of NaOH.', observation: 'The pH moves into the second phosphate buffer region.',
    conditions: 'Aqueous solution near 25 °C.', safety: 'Corrosive base; avoid skin and eye contact in real handling.',
    modelNote: 'Full phosphate activity and equilibrium speciation are outside this educational model.',
  },
  {
    id: 'h3po4-naoh-step3', reactants: [p('na2hpo4'), p('naoh')], products: [p('na3po4', 1, 'aqueous'), p('h2o')],
    type: 'Stepwise neutralization · third proton', priority: 35,
    explanation: 'A third equivalent of NaOH converts hydrogen phosphate to phosphate.', observation: 'The solution becomes strongly alkaline.',
    conditions: 'Aqueous solution; third dissociation is very weak in reality.', safety: 'Corrosive reagents.',
    modelNote: 'Complete conversion is a stoichiometric simplification, not an exact equilibrium prediction.',
  },
  {
    id: 'acetic-naoh', reactants: [p('acetic-acid'), p('naoh')], products: [p('ch3coona', 1, 'aqueous'), p('h2o')],
    type: 'Weak acid–strong base neutralization', enthalpyKJ: -55.2, priority: 50, resultColor: '#e4f1ed',
    explanation: 'Hydroxide converts acetic acid to its conjugate base, acetate. Equal moles produce a basic acetate solution rather than a neutral one.',
    observation: 'The pH rises and modest heat is released. At equivalence, acetate hydrolysis makes the solution basic.',
    conditions: 'Dilute aqueous solution near 25 °C; Ka(acetic acid) = 1.8 × 10⁻⁵.', safety: 'Sodium hydroxide is corrosive; concentrated acetic acid is also hazardous.',
  },
  {
    id: 'nh3-hcl', reactants: [p('nh3'), p('hcl')], products: [p('nh4cl', 1, 'aqueous')],
    type: 'Acid–base salt formation', enthalpyKJ: -52.2, priority: 50, resultColor: '#e4f1ed',
    explanation: 'Ammonia accepts a proton from hydrochloric acid to form ammonium chloride. No water appears in the net molecular equation.',
    observation: 'Heat is released. Excess ammonia can create an NH₃/NH₄⁺ buffer.',
    conditions: 'Dilute aqueous solutions near 25 °C; Kb(NH₃) = 1.8 × 10⁻⁵.', safety: 'Ammonia vapour and hydrochloric acid are respiratory and eye hazards.',
  },
  {
    id: 'nahco3-hcl', reactants: [p('nahco3'), p('hcl')], products: [p('nacl', 1, 'aqueous'), p('h2o'), p('co2', 1, 'gas')],
    type: 'Acid–carbonate gas formation', priority: 55, resultColor: '#e2f1ef',
    explanation: 'Hydrogen ions react with hydrogencarbonate to form carbonic acid, which decomposes to water and carbon dioxide.',
    observation: 'Carbon dioxide bubbles form and the solid bicarbonate dissolves as reaction proceeds.',
    conditions: 'Aqueous HCl; CO₂ is treated as an ideal gas escaping the liquid.', safety: 'Use ventilation for real gas-generating demonstrations; HCl is corrosive.',
  },
  {
    id: 'na2co3-hcl-step1', reactants: [p('na2co3'), p('hcl')], products: [p('nahco3', 1, 'aqueous'), p('nacl', 1, 'aqueous')],
    type: 'Stepwise acid–carbonate reaction', priority: 58, resultColor: '#e2f1ef',
    explanation: 'One equivalent of acid converts carbonate to hydrogencarbonate. A second equivalent can release CO₂.',
    observation: 'With limited acid, little or no gas is expected in this stepwise stoichiometric model.',
    conditions: 'Aqueous solution; dissolved CO₂/carbonic acid equilibrium is simplified.', safety: 'HCl is corrosive; carbonate solutions can irritate.',
  },
  {
    id: 'caco3-hcl', reactants: [p('caco3'), p('hcl', 2)], products: [p('cacl2', 1, 'aqueous'), p('h2o'), p('co2', 1, 'gas')],
    type: 'Acid–carbonate gas formation', priority: 52, resultColor: '#e2f1ef',
    nonLimitingReactant: 'hcl',
    limitedConditionNote: 'Acid-limited CaCO₃ can form hydrogencarbonate intermediates. The overall CO₂ rule is applied only when HCl is not limiting; no products are invented for the unsupported case.',
    explanation: 'Calcium carbonate reacts with two equivalents of HCl to form soluble calcium chloride, water, and carbon dioxide.',
    observation: 'CO₂ bubbles form while the carbonate solid is consumed.', conditions: 'Aqueous acid with sufficient HCl for the overall reaction.',
    safety: 'Corrosive acid; real gas generation requires ventilation.', modelNote: 'If HCl is limiting, intermediate hydrogencarbonate speciation is not resolved; the model reports the overall reaction only.',
  },
  {
    id: 'mg-oh-2-hcl', reactants: [p('mg-oh-2'), p('hcl', 2)], products: [p('mgcl2', 1, 'aqueous'), p('h2o', 2)],
    type: 'Insoluble base neutralization', priority: 48, resultColor: '#e2f1ef',
    explanation: 'HCl dissolves magnesium hydroxide by converting it to soluble magnesium chloride and water.', observation: 'The white solid diminishes as neutralization proceeds.',
    conditions: 'Aqueous HCl; dissolution kinetics are not simulated.', safety: 'HCl is corrosive and the real reaction may warm the mixture.',
  },
  {
    id: 'ca-oh-2-hcl', reactants: [p('ca-oh-2'), p('hcl', 2)], products: [p('cacl2', 1, 'aqueous'), p('h2o', 2)],
    type: 'Base neutralization', priority: 48, resultColor: '#e2f1ef',
    explanation: 'Two equivalents of HCl neutralize calcium hydroxide to calcium chloride and water.', observation: 'The solid or limewater becomes a calcium chloride solution.',
    conditions: 'Aqueous HCl; solubility and kinetics are simplified.', safety: 'Both calcium hydroxide and HCl can irritate or corrode.',
  },
  {
    id: 'zn-hcl', reactants: [p('zn'), p('hcl', 2)], products: [p('zncl2', 1, 'aqueous'), p('h2', 1, 'gas')],
    type: 'Single displacement · metal–acid', enthalpyKJ: -153.9, priority: 45, resultColor: '#e2f1ef',
    explanation: 'Zinc is above hydrogen in the activity series. It is oxidized to Zn²⁺ while H⁺ is reduced to hydrogen gas.',
    observation: 'Hydrogen bubbles form on the zinc surface and the metal is consumed.', conditions: 'Dilute aqueous HCl; clean zinc surface.',
    safety: 'Hydrogen is flammable. Real generation requires ventilation, ignition control, and supervision.', modelNote: 'Gas volume uses the ideal-gas law; reaction rate and surface-area effects are not simulated.',
  },
  {
    id: 'mg-hcl', reactants: [p('mg'), p('hcl', 2)], products: [p('mgcl2', 1, 'aqueous'), p('h2', 1, 'gas')],
    type: 'Single displacement · metal–acid', enthalpyKJ: -466.85, priority: 45, resultColor: '#e2f1ef',
    explanation: 'Magnesium reduces H⁺ to hydrogen gas and is oxidized to Mg²⁺.', observation: 'Rapid hydrogen bubbling and substantial warming are predicted.',
    conditions: 'Dilute aqueous HCl.', safety: 'Hydrogen is flammable and magnesium reaction can be vigorous; controlled demonstration only.',
    modelNote: 'The adiabatic temperature estimate can overstate the real rise because heat losses and boiling are not modeled.',
  },
  {
    id: 'fe-hcl', reactants: [p('fe'), p('hcl', 2)], products: [p('fecl2', 1, 'aqueous'), p('h2', 1, 'gas')],
    type: 'Single displacement · metal–acid', enthalpyKJ: -89.1, priority: 45, resultColor: '#c4dfd2',
    explanation: 'Iron is oxidized to Fe²⁺ and hydrogen ions are reduced to H₂ in dilute non-oxidizing acid.', observation: 'Hydrogen bubbles form and a pale green iron(II) solution develops.',
    conditions: 'Dilute HCl; oxygen-free conditions favor iron(II).', safety: 'Hydrogen is flammable; HCl is corrosive.',
    modelNote: 'Further oxidation of Fe²⁺ by dissolved oxygen is not modeled.',
  },
  {
    id: 'zn-h2so4', reactants: [p('zn'), p('h2so4')], products: [p('znso4', 1, 'aqueous'), p('h2', 1, 'gas')],
    type: 'Single displacement · metal–acid', enthalpyKJ: -153.9, priority: 44, resultColor: '#e2f1ef',
    explanation: 'In dilute sulfuric acid, zinc displaces hydrogen and forms zinc sulfate.', observation: 'Hydrogen bubbles form on the zinc surface.',
    conditions: 'Dilute sulfuric acid only; concentrated acid has different oxidizing chemistry.', safety: 'Hydrogen and hot corrosive acid present serious real-world hazards.',
  },
  {
    id: 'agno3-nacl', reactants: [p('agno3'), p('nacl')], products: [p('agcl', 1, 'solid'), p('nano3', 1, 'aqueous')],
    type: 'Double displacement · precipitation', enthalpyKJ: -65.5, priority: 70, precipitateColor: '#f3f2e9', resultColor: '#e6efec',
    explanation: 'Ag⁺ and Cl⁻ form solid AgCl because its ion product exceeds the solubility product. Na⁺ and NO₃⁻ are spectator ions.',
    observation: 'A white silver chloride precipitate forms and may slowly darken in light.', conditions: 'Aqueous solutions near 25 °C; Ksp(AgCl) ≈ 1.8 × 10⁻¹⁰.',
    safety: 'Silver salts stain and are hazardous to aquatic life; collect heavy-metal waste.',
    modelNote: 'Precipitation is applied when the mixed ion product exceeds Ksp; extremely dilute unsaturated cases and activity effects are outside the model.',
  },
  {
    id: 'cuso4-naoh', reactants: [p('cuso4'), p('naoh', 2)], products: [p('cuoh2', 1, 'solid'), p('na2so4', 1, 'aqueous')],
    type: 'Double displacement · precipitation', priority: 70, precipitateColor: '#4b9fc4', resultColor: '#dceef0',
    explanation: 'Cu²⁺ and OH⁻ form insoluble blue copper(II) hydroxide. Sodium and sulfate ions remain in solution.',
    observation: 'A blue precipitate forms and the deep-blue solution becomes paler.', conditions: 'Aqueous solutions near 25 °C.',
    safety: 'Copper waste is environmentally hazardous; sodium hydroxide is corrosive.',
  },
  {
    id: 'cuso4-koh', reactants: [p('cuso4'), p('koh', 2)], products: [p('cuoh2', 1, 'solid'), p('k2so4', 1, 'aqueous')],
    type: 'Double displacement · precipitation', priority: 70, precipitateColor: '#4b9fc4', resultColor: '#dceef0',
    explanation: 'Hydroxide precipitates Cu²⁺ as blue copper(II) hydroxide.', observation: 'Blue solid forms while potassium sulfate remains dissolved.',
    conditions: 'Aqueous solutions near 25 °C.', safety: 'Corrosive base and environmentally hazardous copper waste.',
  },
  {
    id: 'fe-cuso4', reactants: [p('fe'), p('cuso4')], products: [p('feso4', 1, 'aqueous'), p('cu', 1, 'solid')],
    type: 'Single displacement · redox', enthalpyKJ: -153.9, priority: 65, resultColor: '#b9d7c5', depositionColor: '#c77b50',
    explanation: 'Iron is more active than copper. Fe is oxidized to Fe²⁺ while Cu²⁺ is reduced and deposited as copper metal.',
    observation: 'The blue colour fades toward pale green and a reddish copper coating forms on iron.', conditions: 'Aqueous CuSO₄ near 25 °C.',
    safety: 'Copper and iron salts require controlled disposal; avoid environmental release.', modelNote: 'Surface area, coating passivation, and reaction kinetics are not simulated.',
  },
  {
    id: 'zn-cuso4', reactants: [p('zn'), p('cuso4')], products: [p('znso4', 1, 'aqueous'), p('cu', 1, 'solid')],
    type: 'Single displacement · redox', enthalpyKJ: -218.7, priority: 65, resultColor: '#e2f1ef', depositionColor: '#c77b50',
    explanation: 'Zinc displaces copper because it is higher in the activity series; Zn²⁺ enters solution and Cu deposits.', observation: 'Blue colour fades and reddish copper forms on zinc.',
    conditions: 'Aqueous CuSO₄ near 25 °C.', safety: 'Avoid environmental release of metal salts.', modelNote: 'Kinetics and surface passivation are not simulated.',
  },
];

export const formatParticipant = (participant: { id: string; coefficient: number; state?: 'solid' | 'liquid' | 'gas' | 'aqueous' }, includeState = true) => {
  const chemical = getChemical(participant.id);
  const coefficient = participant.coefficient === 1 ? '' : participant.coefficient;
  const state = participant.state ?? chemical.state;
  const stateLabel = includeState ? ({ aqueous: '(aq)', solid: '(s)', liquid: '(l)', gas: '(g)' }[state] ?? '') : '';
  return `${coefficient}${chemical.formula}${stateLabel}`;
};

export const formatEquation = (rule: ReactionRule, includeState = true) =>
  `${rule.reactants.map((item) => formatParticipant(item, includeState)).join(' + ')} → ${rule.products.map((item) => formatParticipant(item, includeState)).join(' + ')}`;

export const safetyInterlocks = [
  {
    ids: ['naocl'],
    partners: ['hcl', 'h2so4', 'hno3', 'acetic-acid', 'h3po4'],
    title: 'Acid + hypochlorite interlock',
    message: 'This combination can release toxic chlorine-containing gas. The simulation is blocked and provides no handling or synthesis procedure.',
  },
  {
    ids: ['naocl'],
    partners: ['nh3'],
    title: 'Ammonia + hypochlorite interlock',
    message: 'This combination can form hazardous chloramine compounds. The simulation is blocked for safety.',
  },
];

export function findSafetyInterlock(chemicalIds: string[]) {
  const unique = new Set(chemicalIds);
  return safetyInterlocks.find((rule) => rule.ids.some((id) => unique.has(id)) && rule.partners.some((id) => unique.has(id)));
}
