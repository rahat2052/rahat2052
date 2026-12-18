export type ChemicalCategory = 'Acid' | 'Base' | 'Salt' | 'Element' | 'Oxide' | 'Organic' | 'Solvent' | 'Indicator';
export type HazardLevel = 'low' | 'caution' | 'warning' | 'danger';
export type ChemicalForm = 'solution' | 'solid' | 'liquid';
export type EquipmentId = 'beaker' | 'flask' | 'test-tube' | 'cylinder' | 'dropper' | 'thermometer' | 'ph-meter' | 'balance' | 'burner' | 'stirrer';

export interface Chemical {
  id: string;
  name: string;
  formula: string;
  molarMass: number;
  category: ChemicalCategory;
  form: ChemicalForm;
  state: 'solid' | 'liquid' | 'gas' | 'aqueous';
  color: string;
  density: number;
  solubility?: string;
  description: string;
  uses: string;
  hazard: string;
  hazardLevel: HazardLevel;
  /** Specific heat in J/(g·K); used only for the disclosed adiabatic temperature estimate. */
  specificHeat?: number;
  defaultAmount: number;
  defaultConcentration?: number;
  maxConcentration?: number;
  acid?: { strength: 'strong' | 'weak'; equivalents: number; ka?: number; pKa?: number };
  base?: { strength: 'strong' | 'weak'; equivalents: number; kb?: number; pKb?: number };
}

export interface Reagent {
  uid: string;
  chemicalId: string;
  amount: number;
  unit: 'mL' | 'g';
  concentration: number;
}

export interface SpeciesAmount {
  chemicalId: string;
  moles: number;
  initialMoles: number;
}

export interface ReactionParticipant {
  id: string;
  coefficient: number;
  /** Product phase can differ from the inventory form (for example, solid KCl dissolved as KCl(aq)). */
  state?: Chemical['state'];
}

export interface ReactionRule {
  id: string;
  reactants: ReactionParticipant[];
  products: ReactionParticipant[];
  type: string;
  enthalpyKJ?: number;
  priority?: number;
  /** If this reactant is limiting, the rule's conditions are not met and no products may be generated. */
  nonLimitingReactant?: string;
  limitedConditionNote?: string;
  resultColor?: string;
  precipitateColor?: string;
  depositionColor?: string;
  explanation: string;
  observation: string;
  conditions: string;
  safety: string;
  modelNote?: string;
}

export interface ReactionStep {
  rule: ReactionRule;
  extent: number;
  /** First limiting reagent, retained for compatibility with previously saved reports. */
  limitingReagent: string;
  /** All reagents at the minimum extent; multiple IDs mean an exact stoichiometric tie. */
  limitingReagents?: string[];
  reactantMoles: Record<string, number>;
  productMoles: Record<string, number>;
  energyKJ: number;
}

export interface ProductSummary {
  chemicalId: string;
  moles: number;
  mass: number;
  state: Chemical['state'];
  isPrecipitate: boolean;
  isGas: boolean;
  isDeposition: boolean;
}

export interface SimulationResult {
  steps: ReactionStep[];
  overallEquation: string | null;
  finalSpecies: SpeciesAmount[];
  products: ProductSummary[];
  totalVolumeML: number;
  totalMassG: number;
  temperatureC: number;
  temperatureChangeC: number;
  pH: number | null;
  phModel: string;
  gasMoles: number;
  gasVolumeML: number;
  precipitateMoles: number;
  solutionColor: string;
  hasReaction: boolean;
  warnings: string[];
  message: string;
}

export interface VesselState {
  reagents: Reagent[];
  vessel: EquipmentId;
  initialTemperatureC: number;
  result: SimulationResult | null;
}

export interface SavedExperiment {
  id: string;
  title: string;
  createdAt: string;
  /** Primary vessel fields retained for compatibility with earlier local records and PDF reports. */
  reagents: Reagent[];
  vessel: EquipmentId;
  initialTemperatureC: number;
  result: SimulationResult | null;
  experimentId?: string;
  notes?: string;
  schemaVersion?: 2;
  secondaryVessel?: VesselState;
}

export interface ElementData {
  number: number;
  symbol: string;
  name: string;
  atomicMass: number;
  /** Standard weight, or an isotope/mass-number reference where no standard weight exists. */
  atomicMassBasis: 'standard-weight' | 'isotope-reference';
  electronConfiguration: string | null;
  semanticConfiguration: string | null;
  group: number | null;
  period: number;
  category: string;
  phase: string | null;
  meltingPointC: number | null;
  boilingPointC: number | null;
  density: number | null;
  densityUnit: string | null;
  electronegativity: number | null;
  oxidationStates: number[];
  shells: number[];
  summary: string | null;
  appearance: string | null;
  discoveredBy: string | null;
  source: string | null;
  block: string | null;
  xpos: number;
  ypos: number;
  ionizationEnergies: number[];
  electronAffinity: number | null;
  /** Visible warning for sparse/predicted superheavy physical properties; null otherwise. */
  propertyCaveat: string | null;
}

export interface QuizQuestion {
  question: string;
  questionBn?: string;
  options: string[];
  optionsBn?: string[];
  answer: number;
  explanation: string;
  explanationBn?: string;
}

export interface ExperimentDefinition {
  id: string;
  title: string;
  titleBn: string;
  category: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  duration: string;
  objective: string;
  objectiveBn: string;
  chemicals: string[];
  equipment: string[];
  procedure: string[];
  procedureBn?: string[];
  observation: string;
  explanation: string;
  explanationBn?: string;
  safety: string;
  calculation: string;
  reagents: Array<Omit<Reagent, 'uid'>>;
  initialTemperatureC?: number;
  quiz: QuizQuestion;
  accent: string;
}
