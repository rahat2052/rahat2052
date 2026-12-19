/**
 * Core domain types for the Universal Virtual Science Lab.
 * Scientific data never lives in components; engines produce results,
 * visualization components render them.
 */

/* ------------------------------------------------------------------ */
/* Units                                                              */
/* ------------------------------------------------------------------ */

export type MassUnit = "g" | "kg" | "mg";
export type VolumeUnit = "L" | "mL";
export type AmountUnit = "mol" | "mmol";
export type ConcentrationUnit = "M" | "mM";
export type TemperatureUnit = "C" | "K";
export type PressureUnit = "atm" | "kPa" | "Pa" | "mmHg";
export type TimeUnit = "s" | "min" | "h";
export type EnergyUnit = "J" | "kJ";
export type ParticleUnit = "particles";

export type Unit =
  | MassUnit
  | VolumeUnit
  | AmountUnit
  | ConcentrationUnit
  | TemperatureUnit
  | PressureUnit
  | TimeUnit
  | EnergyUnit
  | ParticleUnit;

export type Dimension =
  | "mass"
  | "volume"
  | "amount"
  | "concentration"
  | "temperature"
  | "pressure"
  | "time"
  | "energy"
  | "particles";

export interface Quantity {
  readonly value: number;
  readonly unit: Unit;
  /** Absolute uncertainty in the same unit, when known. */
  readonly uncertainty?: number;
  /** Measurement conditions (e.g. "20 °C", "1 atm"). */
  readonly conditions?: string;
}

/* ------------------------------------------------------------------ */
/* Elements                                                           */
/* ------------------------------------------------------------------ */

export type ElementCategory =
  | "alkali-metal"
  | "alkaline-earth-metal"
  | "transition-metal"
  | "post-transition-metal"
  | "metalloid"
  | "nonmetal"
  | "noble-gas"
  | "lanthanide"
  | "actinide"
  | "unknown";

export type PhysicalState = "solid" | "liquid" | "gas" | "unknown";

export interface ElementRecord {
  /** Atomic number (1–118). Stable ID is `Z`. */
  z: number;
  symbol: string;
  nameEn: string;
  /** null = not provided (never fabricated). */
  nameBn: string | null;
  /** Standard atomic weight (or mass number of most stable isotope for elements without stable isotopes). */
  atomicMass: number | null;
  /** Original display string from the source, e.g. "[98]" style notation preserved. */
  atomicMassDisplay?: string;
  category: ElementCategory;
  group: number | null;
  period: number | null;
  /** Grid position (1-based, lanthanides/actinides on separate rows). */
  xpos: number | null;
  ypos: number | null;
  phase: PhysicalState;
  electronegativity: number | null;
  meltK: number | null;
  boilK: number | null;
  densityGcm3: number | null;
  electronConfiguration: string | null;
  electronConfigurationSemantic: string | null;
  shells: number[] | null;
  cpkHex: string | null;
}

/* ------------------------------------------------------------------ */
/* Compounds / chemicals                                              */
/* ------------------------------------------------------------------ */

export type HazardClass =
  | "corrosive"
  | "toxic"
  | "irritant"
  | "flammable"
  | "oxidizer"
  | "environmental-hazard"
  | "health-hazard"
  | "none-known";

export interface SafetyData {
  hazardClasses: HazardClass[];
  /** Short hazard phrases (GHS-inspired, educational wording). */
  hazardStatements: string[];
  incompatibilities: string[];
  /** True when the item must never be used in a real-world guided procedure. */
  virtualOnly?: boolean;
}

export interface CompoundRecord {
  /** Stable ID, e.g. "hcl", "naoh". */
  id: string;
  name: string;
  nameBn?: string;
  synonyms: string[];
  /** Hill-system style display formula, e.g. "HCl". */
  formula: string;
  /** Molar mass in g/mol; computed from formula by the engine, stored for convenience. */
  molarMassGmol: number | null;
  /** Standard physical state at ~25 °C, 1 atm (for pure substance). */
  phase: PhysicalState;
  /** Common color of solid / pure liquid / aqueous solution at room temperature. */
  color?: string;
  /** True when the substance fully dissociates in water (strong acid/base/salt). */
  strongElectrolyte?: boolean;
  /** Acid/base behavior. */
  acidBase?: "strong-acid" | "weak-acid" | "strong-base" | "weak-base" | "neutral";
  /** Acid dissociation constant (25 °C) for weak acids, when known. */
  ka?: number;
  /** Base dissociation constant (25 °C) for weak bases, when known. */
  kb?: number;
  /** GHS-ish pictogram ids for UI: e.g. "corrosive", "flame", "skull". */
  ghsPictograms?: string[];
  safety: SafetyData;
  /** Solubility in water at ~20–25 °C, g per 100 g water; null = not recorded. */
  solubilityG100g?: number | null;
  /** Data provenance: source ids referencing DATA_SOURCES. */
  sources: string[];
  dataStatus: "sourced" | "approximate" | "unavailable";
  /** Link to experiment template ids where this chemical is used. */
  usedInExperiments: string[];
}

/* ------------------------------------------------------------------ */
/* Reactions                                                          */
/* ------------------------------------------------------------------ */

export type ReactionType =
  | "acid-base-neutralization"
  | "precipitation"
  | "metal-acid"
  | "single-displacement"
  | "synthesis"
  | "decomposition"
  | "redox";

export type PhaseLabel = "s" | "l" | "g" | "aq";

export interface Species {
  formula: string;
  coefficient: number;
  phase: PhaseLabel;
}

export interface ReactionObservation {
  /** Observation key that the UI resolves to localized text. */
  key:
    | "temperature-rise"
    | "precipitate-white"
    | "gas-evolved"
    | "color-unchanged"
    | "solid-dissolved"
    | "solution-warm";
  /** Parameters for rendering, e.g. precipitate mass, gas volume. */
  params?: Record<string, number | string>;
}

export interface ReactionRecord {
  /** Stable reaction ID. */
  id: string;
  /** Compound ids of the reactants (used for input matching). */
  reactantCompoundIds: string[];
  type: ReactionType;
  /** Balanced equation as display string. */
  equation: string;
  reactants: Species[];
  products: Species[];
  /** Net ionic equation where applicable. */
  netIonicEquation?: string;
  /** Plain-language description of what happens (educational). */
  description: string;
  /** Conditions under which this reaction is considered valid. */
  conditions: string[];
  /** Enthalpy of reaction in kJ per mol of reaction as written (negative = exothermic). */
  enthalpyKJmol?: number | null;
  /** Expected observations (curated, not invented at runtime). */
  expectedObservations: ReactionObservation[];
  /** Model limitations / caveats shown to the user. */
  limitations: string[];
  safety: SafetyData;
  /** true when validated against reference sources listed in `sources`. */
  validated: boolean;
  sources: string[];
  /** Experimental temperature range in °C for which the model is stated valid. */
  validTemperatureC?: { min: number; max: number };
}

/* ------------------------------------------------------------------ */
/* Experiments (library templates)                                    */
/* ------------------------------------------------------------------ */

export type Difficulty = "beginner" | "intermediate" | "advanced";
export type LearningMode = "guided" | "free" | "challenge";

export interface ExperimentStep {
  /** Localized key resolved by i18n; English text is the fallback. */
  instruction: string;
  instructionBn?: string;
  /** Optional expected observation note. */
  expected?: string;
}

export interface QuizQuestion {
  question: string;
  questionBn?: string;
  options: string[];
  optionsBn?: string[];
  /** Index of the correct option. */
  answerIndex: number;
  explanation: string;
  explanationBn?: string;
}

export interface ExperimentTemplate {
  id: string;
  version: number;
  title: string;
  titleBn?: string;
  discipline: "chemistry" | "physics" | "biology";
  learningObjective: string;
  learningObjectiveBn?: string;
  difficulty: Difficulty;
  /** Compound ids required. */
  requiredChemicals: string[];
  /** Equipment ids required. */
  requiredEquipment: string[];
  /** Suggested default amounts keyed by compound id (display values). */
  defaultAmounts: Record<string, { value: number; unit: Unit }>;
  /**
   * Engine-ready starter contents (validated by the experiment test
   * suite). When present, starting the template places these in the
   * main vessel so Run produces a supported, tested result.
   */
  defaultInput?: SimulationSubstance[];
  /** Total solution volume (mL) paired with `defaultInput`. */
  defaultTotalVolumeMl?: number;
  /** Supported conditions, e.g. "25 °C", "aqueous, dilute". */
  supportedConditions: string[];
  /** Guided-mode steps. */
  steps: ExperimentStep[];
  /** Reaction this experiment demonstrates, when deterministic. */
  reactionId?: string;
  expectedObservations: string[];
  expectedObservationsBn?: string[];
  explanation: string;
  explanationBn?: string;
  safetyNote: string;
  safetyNoteBn?: string;
  modelLimitations: string[];
  sources: string[];
  quiz: QuizQuestion[];
}

/* ------------------------------------------------------------------ */
/* Simulation I/O                                                      */
/* ------------------------------------------------------------------ */

export type SubstancePhase = "solid" | "aqueous" | "liquid" | "gas";

export interface SimulationSubstance {
  compoundId: string;
  /** Amount actually present in the vessel. */
  amount: Quantity;
  /** For solutions: concentration of the stock used. */
  concentration?: Quantity;
  phase: SubstancePhase;
}

export interface ExperimentInput {
  /** Template id when started from the library (optional for free mode). */
  templateId?: string;
  substances: SimulationSubstance[];
  /** Initial temperature of the system. */
  temperatureC: number;
  /** Total solution volume in mL (for solution-phase reactions). */
  totalVolumeMl?: number;
  /** Model version used to produce this input. */
  modelVersion: string;
}

export interface CalculatedQuantity {
  label: string;
  labelBn?: string;
  quantity: Quantity;
  /** Formula / derivation shown in analysis view. */
  derivation?: string;
}

export interface GraphSeries {
  id: string;
  label: string;
  points: Array<{ x: number; y: number }>;
  xLabel: string;
  yLabel: string;
  xUnit: string;
  yUnit: string;
}

export interface Warning {
  severity: "info" | "caution" | "danger";
  /** Localized key or plain text (plain text used for engine messages). */
  message: string;
  messageBn?: string;
}

export type ValidationStatus =
  | "validated"
  | "educational-approximation"
  | "not-modeled";

export interface SimulationResult {
  /** Echo of the input snapshot for reproducibility. */
  input: ExperimentInput;
  /** Balanced equation if a supported reaction matched. */
  balancedEquation?: string;
  reactionId?: string;
  reactionType?: ReactionType;
  /** Species present after reaction (products + leftovers). */
  products: Array<{ formula: string; coefficient: number; phase: PhaseLabel; moles: number }>;
  unreacted: Array<{ formula: string; moles: number; phase: PhaseLabel }>;
  limitingReagent?: { formula: string; moles: number };
  calculated: CalculatedQuantity[];
  /** Final pH when modeled; absent means "not modeled". */
  ph?: { value: number; method: string };
  /** Final temperature when modeled. */
  temperatureC?: { value: number; method: string };
  observations: ReactionObservation[];
  graphSeries: GraphSeries[];
  warnings: Warning[];
  /** Explicit statement of what the model does not cover. */
  limitations: string[];
  modelProvenance: {
    engine: string;
    modelVersion: string;
    computedAt: string;
  };
  validationStatus: ValidationStatus;
}

/* ------------------------------------------------------------------ */
/* Laboratory equipment                                                */
/* ------------------------------------------------------------------ */

export type EquipmentId =
  | "beaker"
  | "test-tube"
  | "conical-flask"
  | "measuring-cylinder"
  | "dropper"
  | "stirring-rod"
  | "thermometer"
  | "balance"
  | "funnel";

export interface EquipmentRecord {
  id: EquipmentId;
  name: string;
  nameBn?: string;
  /** Capacity in mL where relevant (null for tools without capacity). */
  capacityMl: number | null;
  /** Measurement range text, e.g. "0–100 °C". */
  measurementRange?: string;
  supportedActions: string[];
  accessibilityLabel: string;
}

/* ------------------------------------------------------------------ */
/* Saved sessions                                                      */
/* ------------------------------------------------------------------ */

export interface SavedExperiment {
  id: string;
  name: string;
  templateId?: string;
  createdAt: string;
  updatedAt: string;
  input: ExperimentInput;
  result?: SimulationResult;
  /** User notes recorded during the session. */
  notes: string[];
}

export interface LabReport {
  id: string;
  experimentId: string;
  title: string;
  generatedAt: string;
  /** Always true — reports are virtual, never real measurements. */
  virtual: true;
  sections: Array<{
    heading: string;
    body: string;
  }>;
}
