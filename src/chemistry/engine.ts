import { chemicalRegistry, getChemical } from '../data/chemicals';
import { findSafetyInterlock, formatParticipant, reactionRules } from '../data/reactions';
import type { Chemical, ProductSummary, ReactionRule, ReactionStep, Reagent, SimulationResult, SpeciesAmount } from '../types/chemistry';
import { idealGasVolumeML, KW_25C, massToMoles, solutionMoles, weakAcidHydrogen, weakBaseHydroxide } from './calculations';

const EPSILON = 1e-12;
const clean = (value: number) => Math.abs(value) < EPSILON ? 0 : value;

/** Read new results and legacy saved results without discarding a stoichiometric tie. */
export function limitingReagentIds(step: ReactionStep): string[] {
  return step.limitingReagents?.length ? step.limitingReagents : [step.limitingReagent];
}

export function molesForReagent(reagent: Reagent): number {
  const chemical = getChemical(reagent.chemicalId);
  if (!Number.isFinite(reagent.amount) || reagent.amount < 0) throw new Error('Amount must be a non-negative number.');
  if (chemical.form === 'solution') {
    if (!Number.isFinite(reagent.concentration) || reagent.concentration < 0) throw new Error('Concentration must be non-negative.');
    return solutionMoles(reagent.amount, reagent.concentration);
  }
  if (chemical.form === 'solid') return massToMoles(reagent.amount, chemical.molarMass);
  return massToMoles(reagent.amount * chemical.density, chemical.molarMass);
}

export function volumeForReagent(reagent: Reagent): number {
  const chemical = getChemical(reagent.chemicalId);
  return chemical.form === 'solid' ? reagent.amount / chemical.density : reagent.amount;
}

export function massForReagent(reagent: Reagent): number {
  const chemical = getChemical(reagent.chemicalId);
  return chemical.form === 'solid' ? reagent.amount : reagent.amount * chemical.density;
}

export function mixColors(reagents: Reagent[]): string {
  const liquids = reagents.filter((reagent) => getChemical(reagent.chemicalId).form !== 'solid' && reagent.amount > 0);
  if (!liquids.length) return '#e8f1ef';
  const rgb = liquids.reduce((total, reagent) => {
    const chemical = getChemical(reagent.chemicalId);
    const hex = chemical.color.replace('#', '');
    const weight = reagent.amount;
    return {
      r: total.r + parseInt(hex.slice(0, 2), 16) * weight,
      g: total.g + parseInt(hex.slice(2, 4), 16) * weight,
      b: total.b + parseInt(hex.slice(4, 6), 16) * weight,
      weight: total.weight + weight,
    };
  }, { r: 0, g: 0, b: 0, weight: 0 });
  const channel = (value: number) => Math.round(value / rgb.weight).toString(16).padStart(2, '0');
  return `#${channel(rgb.r)}${channel(rgb.g)}${channel(rgb.b)}`;
}

interface PHResult { value: number | null; model: string; warning?: string }

/** Ideal-dilute pH model at 25 °C. Unrecognized multi-equilibrium systems return null. */
export function calculateMixturePH(species: Map<string, number>, volumeML: number): PHResult {
  if (volumeML <= 0) return { value: null, model: 'pH requires an aqueous liquid phase.' };
  const volumeL = volumeML / 1000;
  const n = (id: string) => Math.max(0, species.get(id) ?? 0);
  const present = (id: string) => n(id) > EPSILON;

  // H₂SO₄ contributes its strong first proton here; HSO₄⁻ equilibrium is handled separately when present.
  const strongAcid = n('hcl') + n('hno3') + n('h2so4');
  const strongBase = n('naoh') + n('koh');
  const netStrong = strongAcid - strongBase;
  if (Math.abs(netStrong) > 1e-10) {
    const concentration = Math.abs(netStrong) / volumeL;
    if (netStrong > 0) return {
      value: -Math.log10(concentration),
      model: 'Excess strong-acid approximation at 25 °C; activity coefficients and minor equilibria are ignored. For leftover H₂SO₄, only the first proton is included in this estimate.',
    };
    return {
      value: 14 + Math.log10(concentration),
      model: 'Excess strong-base approximation at 25 °C; activity coefficients and minor equilibria are ignored.',
    };
  }

  const buffers = [
    { acid: 'acetic-acid', base: 'ch3coona', pKa: 4.745, name: 'acetic acid/acetate' },
    { acid: 'nh4cl', base: 'nh3', pKa: 9.255, name: 'ammonium/ammonia' },
    { acid: 'nahso4', base: 'na2so4', pKa: 1.92, name: 'hydrogen sulfate/sulfate' },
    { acid: 'h3po4', base: 'nah2po4', pKa: 2.148, name: 'H₃PO₄/H₂PO₄⁻' },
    { acid: 'nah2po4', base: 'na2hpo4', pKa: 7.198, name: 'H₂PO₄⁻/HPO₄²⁻' },
    { acid: 'na2hpo4', base: 'na3po4', pKa: 12.375, name: 'HPO₄²⁻/PO₄³⁻' },
    { acid: 'h2co3', base: 'nahco3', pKa: 6.352, name: 'carbonic acid/hydrogencarbonate' },
    { acid: 'nahco3', base: 'na2co3', pKa: 10.329, name: 'hydrogencarbonate/carbonate' },
  ];
  const buffer = buffers.find((item) => present(item.acid) && present(item.base));
  if (buffer) {
    return {
      value: buffer.pKa + Math.log10(n(buffer.base) / n(buffer.acid)),
      model: `Henderson–Hasselbalch estimate for the ${buffer.name} buffer at 25 °C; concentrations are approximated by mole ratios.`,
    };
  }

  const weakAcids = [
    { id: 'acetic-acid', ka: 1.8e-5, name: 'acetic acid' },
    { id: 'h3po4', ka: 7.5e-3, name: 'phosphoric acid (first dissociation)' },
    { id: 'h2co3', ka: 4.3e-7, name: 'carbonic acid (first dissociation)' },
    { id: 'nahso4', ka: 1.2e-2, name: 'hydrogen sulfate' },
    { id: 'nh4cl', ka: 5.56e-10, name: 'ammonium' },
  ].filter((item) => present(item.id));
  const weakBases = [
    { id: 'nh3', kb: 1.8e-5, name: 'ammonia' },
    { id: 'ch3coona', kb: KW_25C / 1.8e-5, name: 'acetate' },
    { id: 'na2co3', kb: 2.1e-4, name: 'carbonate' },
    { id: 'na3po4', kb: 2.37e-2, name: 'phosphate' },
    { id: 'na2so4', kb: KW_25C / 1.2e-2, name: 'sulfate' },
  ].filter((item) => present(item.id));

  const only = (ids: string[]) => ids.every((id) => !present(id));
  if (present('nahco3') && only(['acetic-acid', 'h3po4', 'h2co3', 'nahso4', 'nh4cl', 'nh3', 'ch3coona', 'na2co3', 'na3po4', 'na2hpo4'])) {
    return { value: 8.34, model: 'Amphoteric hydrogencarbonate approximation: pH ≈ ½(pKa₁ + pKa₂) = 8.34 at 25 °C.' };
  }
  if (present('nah2po4') && only(['acetic-acid', 'h3po4', 'h2co3', 'nahso4', 'nh4cl', 'nh3', 'ch3coona', 'na2co3', 'na3po4', 'na2hpo4'])) {
    return { value: 4.67, model: 'Amphoteric H₂PO₄⁻ approximation: pH ≈ ½(pKa₁ + pKa₂) = 4.67 at 25 °C.' };
  }
  if (present('na2hpo4') && weakAcids.length === 0 && weakBases.filter((item) => item.id !== 'na2so4').length === 0) {
    return { value: 9.79, model: 'Amphoteric HPO₄²⁻ approximation: pH ≈ ½(pKa₂ + pKa₃) = 9.79 at 25 °C.' };
  }

  if (weakAcids.length === 1 && weakBases.length === 0) {
    const acid = weakAcids[0];
    const hydrogen = weakAcidHydrogen(n(acid.id) / volumeL, acid.ka);
    return { value: hydrogen > 0 ? -Math.log10(hydrogen) : 7, model: `Weak-acid quadratic equilibrium for ${acid.name} at 25 °C; activity coefficients are ignored.` };
  }
  if (weakBases.length === 1 && weakAcids.length === 0) {
    const base = weakBases[0];
    const hydroxide = weakBaseHydroxide(n(base.id) / volumeL, base.kb);
    return { value: hydroxide > 0 ? 14 + Math.log10(hydroxide) : 7, model: `Weak-base quadratic equilibrium for ${base.name} at 25 °C; activity coefficients are ignored.` };
  }
  if (weakAcids.length === 0 && weakBases.length === 0) {
    const sparinglySoluble = ['ca-oh-2', 'mg-oh-2', 'caco3'].some(present);
    return sparinglySoluble
      ? { value: null, model: 'pH is not calculated for this sparingly soluble solid system; saturation and dissolution equilibrium are outside the model.', warning: 'Add a validated soluble reagent or use a guided experiment for a quantitative pH estimate.' }
      : { value: 7, model: 'Neutral-salt/ideal-solution approximation at 25 °C. Dissolved CO₂ and activity effects are ignored.' };
  }
  return {
    value: null,
    model: 'This mixture contains multiple interacting weak equilibria that are not solved by the educational model.',
    warning: 'No exact pH is claimed. Use a guided single-equilibrium or buffer experiment for a quantitative estimate.',
  };
}

function buildOverallEquation(steps: ReactionStep[]): string | null {
  if (steps.length < 2 || steps[0].extent <= 0) return null;
  const basis = steps[0].extent;
  const left = new Map<string, { coefficient: number; state?: Chemical['state'] }>();
  const right = new Map<string, { coefficient: number; state?: Chemical['state'] }>();
  const add = (map: Map<string, { coefficient: number; state?: Chemical['state'] }>, id: string, coefficient: number, state?: Chemical['state']) => {
    const current = map.get(id) ?? { coefficient: 0, state };
    current.coefficient += coefficient;
    map.set(id, current);
  };
  steps.forEach((step) => {
    const scale = step.extent / basis;
    step.rule.reactants.forEach((item) => add(left, item.id, item.coefficient * scale, item.state ?? getChemical(item.id).state));
    step.rule.products.forEach((item) => add(right, item.id, item.coefficient * scale, item.state ?? getChemical(item.id).state));
  });
  const ids = [...new Set([...left.keys(), ...right.keys()])];
  const remaining = ids.map((id) => {
    const l = left.get(id)?.coefficient ?? 0;
    const r = right.get(id)?.coefficient ?? 0;
    const cancelled = Math.min(l, r);
    return { id, left: clean(l - cancelled), right: clean(r - cancelled), state: left.get(id)?.state ?? right.get(id)?.state };
  }).filter((item) => item.left > EPSILON || item.right > EPSILON);
  const values = remaining.flatMap((item) => [item.left, item.right]).filter((value) => value > EPSILON);
  let multiplier = 1;
  let integral = false;
  for (let candidate = 1; candidate <= 24; candidate += 1) {
    if (values.every((value) => Math.abs(value * candidate - Math.round(value * candidate)) < 1e-7)) { multiplier = candidate; integral = true; break; }
  }
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
  let divisor = 1;
  if (integral) divisor = remaining.flatMap((item) => [item.left, item.right]).filter((value) => value > EPSILON)
    .map((value) => Math.round(value * multiplier)).reduce(gcd, 0) || 1;
  const coefficient = (value: number) => integral ? Math.round(value * multiplier) / divisor : Math.round(value * 1000) / 1000;
  const side = (key: 'left' | 'right') => remaining.filter((item) => item[key] > EPSILON).map((item) =>
    formatParticipant({ id: item.id, coefficient: coefficient(item[key]), state: item.state })).join(' + ');
  return `${side('left')} → ${side('right')}`;
}

function emptyResult(reagents: Reagent[], initialTemperatureC: number): SimulationResult {
  return {
    steps: [], overallEquation: null, finalSpecies: [], products: [], totalVolumeML: 0, totalMassG: 0,
    temperatureC: initialTemperatureC, temperatureChangeC: 0, pH: null, phModel: 'No aqueous sample.',
    gasMoles: 0, gasVolumeML: 0, precipitateMoles: 0, solutionColor: mixColors(reagents), hasReaction: false,
    warnings: [], message: 'Add reagents to begin.',
  };
}

export function simulateReaction(reagents: Reagent[], initialTemperatureC = 25, pressureKPA = 101.325): SimulationResult {
  const active = reagents.filter((reagent) => reagent.amount > 0);
  if (!active.length) return emptyResult(reagents, initialTemperatureC);
  const initial = new Map<string, number>();
  let totalVolumeML = 0;
  let liquidVolumeML = 0;
  let totalMassG = 0;
  let heatCapacityJK = 0;
  active.forEach((reagent) => {
    const chemical = getChemical(reagent.chemicalId);
    const moles = molesForReagent(reagent);
    initial.set(reagent.chemicalId, (initial.get(reagent.chemicalId) ?? 0) + moles);
    const volume = volumeForReagent(reagent);
    const mass = massForReagent(reagent);
    totalVolumeML += volume;
    if (chemical.form !== 'solid') liquidVolumeML += reagent.amount;
    totalMassG += mass;
    heatCapacityJK += mass * (chemical.specificHeat ?? (chemical.form === 'solid' ? 0.8 : 4.18));
  });
  const working = new Map(initial);
  const produced = new Map<string, number>();
  const productStates = new Map<string, Chemical['state']>();
  const depositions = new Set<string>();
  const precipitates = new Set<string>();
  const steps: ReactionStep[] = [];
  const deferredNotes = new Set<string>();
  const warnings = [
    'Ideal-dilute solution, additive volumes, and full availability of measured solid reagent are assumed.',
    'Temperature is an adiabatic estimate with no heat loss, phase change, or reaction kinetics.',
  ];
  let solutionColor = mixColors(active);
  const baseResult = emptyResult(active, initialTemperatureC);
  const interlock = findSafetyInterlock(active.map((reagent) => reagent.chemicalId));
  if (interlock) {
    return {
      ...baseResult, finalSpecies: [...initial].map(([chemicalId, moles]) => ({ chemicalId, moles, initialMoles: moles })),
      totalVolumeML, totalMassG, solutionColor, warnings: [interlock.message], message: `${interlock.title}: simulation blocked.`,
      phModel: 'pH is not calculated for a blocked unsafe mixture.',
    };
  }

  for (let iteration = 0; iteration < 12; iteration += 1) {
    const candidates = reactionRules.flatMap((rule) => {
      if (!rule.reactants.every((item) => (working.get(item.id) ?? 0) > EPSILON)) return [];
      const limits = rule.reactants.map((item) => ({
        id: item.id,
        extent: (working.get(item.id) ?? 0) / item.coefficient,
      }));
      const extent = Math.min(...limits.map((item) => item.extent));
      if (extent <= EPSILON) return [];
      const limitingReagents = limits.filter((item) => Math.abs(item.extent - extent) < 1e-10).map((item) => item.id);
      const limitingReagent = limitingReagents[0] ?? limits[0].id;
      // A condition that requires excess of one reactant does not apply when it
      // is solely limiting. At an exact tie, the overall stoichiometry is valid.
      if (rule.nonLimitingReactant && limitingReagents.length === 1 && limitingReagents.includes(rule.nonLimitingReactant)) {
        if (rule.limitedConditionNote) deferredNotes.add(rule.limitedConditionNote);
        return [];
      }
      return [{ rule, extent, limitingReagent, limitingReagents }];
    }).sort((a, b) => (b.rule.priority ?? 0) - (a.rule.priority ?? 0) || b.extent - a.extent || a.rule.id.localeCompare(b.rule.id));
    if (!candidates.length) break;
    const { rule, extent, limitingReagent, limitingReagents } = candidates[0];
    const reactantMoles: Record<string, number> = {};
    const productMoles: Record<string, number> = {};
    rule.reactants.forEach((item) => {
      const consumed = item.coefficient * extent;
      reactantMoles[item.id] = consumed;
      working.set(item.id, clean((working.get(item.id) ?? 0) - consumed));
    });
    rule.products.forEach((item) => {
      const formed = item.coefficient * extent;
      productMoles[item.id] = formed;
      working.set(item.id, clean((working.get(item.id) ?? 0) + formed));
      produced.set(item.id, (produced.get(item.id) ?? 0) + formed);
      const state = item.state ?? getChemical(item.id).state;
      productStates.set(item.id, state);
      if (state === 'solid') {
        if (rule.depositionColor) depositions.add(item.id); else precipitates.add(item.id);
      }
    });
    const energyKJ = (rule.enthalpyKJ ?? 0) * extent;
    steps.push({ rule, extent, limitingReagent, limitingReagents, reactantMoles, productMoles, energyKJ });
    if (rule.resultColor) solutionColor = rule.resultColor;
    if (rule.modelNote) warnings.push(rule.modelNote);
  }

  deferredNotes.forEach((note) => warnings.push(note));
  const totalEnergyKJ = steps.reduce((sum, step) => sum + step.energyKJ, 0);
  const temperatureChangeC = heatCapacityJK > 0 ? clean(-totalEnergyKJ * 1000 / heatCapacityJK) : 0;
  const temperatureC = initialTemperatureC + temperatureChangeC;
  if (temperatureC > 100) warnings.push('The adiabatic estimate exceeds 100 °C; boiling, heat losses, and gas cooling are not modeled, so this is not a safe-operating prediction.');
  const finalSpecies: SpeciesAmount[] = [...working].filter(([, moles]) => moles > EPSILON).map(([chemicalId, moles]) => ({
    chemicalId, moles, initialMoles: initial.get(chemicalId) ?? 0,
  }));
  const products: ProductSummary[] = [...produced].filter(([, moles]) => moles > EPSILON).map(([chemicalId, moles]) => {
    const chemical = getChemical(chemicalId);
    const state = productStates.get(chemicalId) ?? chemical.state;
    return {
      chemicalId, moles, mass: moles * chemical.molarMass, state,
      isGas: state === 'gas', isPrecipitate: precipitates.has(chemicalId), isDeposition: depositions.has(chemicalId),
    };
  });
  const gasMoles = products.filter((product) => product.isGas).reduce((sum, product) => sum + product.moles, 0);
  const precipitateMoles = products.filter((product) => product.isPrecipitate || product.isDeposition).reduce((sum, product) => sum + product.moles, 0);
  const ph = calculateMixturePH(working, liquidVolumeML);
  if (ph.warning) warnings.push(ph.warning);
  const message = steps.length
    ? `${steps.length} validated reaction ${steps.length === 1 ? 'step' : 'steps'} completed using limiting-reagent stoichiometry.`
    : active.length === 1
      ? 'Single-substance baseline calculated. Add a second reagent to test a reaction.'
      : deferredNotes.size
        ? 'A reaction is expected, but this limiting-reagent condition is outside the validated model. No products have been invented.'
        : 'No validated reaction rule matches this mixture. Substances are left unreacted; this does not prove that no reaction can occur.';

  return {
    steps, overallEquation: buildOverallEquation(steps), finalSpecies, products, totalVolumeML, totalMassG,
    temperatureC, temperatureChangeC, pH: ph.value, phModel: ph.model, gasMoles,
    gasVolumeML: idealGasVolumeML(gasMoles, temperatureC, pressureKPA), precipitateMoles, solutionColor,
    hasReaction: steps.length > 0, warnings: [...new Set(warnings)], message,
  };
}

export const getRuleById = (id: string): ReactionRule | undefined => reactionRules.find((rule) => rule.id === id);
export const isRegistryChemical = (id: string) => Boolean(chemicalRegistry[id]);
