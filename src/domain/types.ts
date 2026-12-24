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

/** One ion species produced by dissociation in water. */
export interface IonSpec {
  /** Element or polyatomic symbol, e.g. "Na", "SO4", "CH3COO". */
  sym: string;
  /** Signed charge: cations positive (Na → +1), anions negative (SO4 → −2). */
  charge: number;
  /** Number of these ions per formula unit (default 1). */
  count?: number;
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
  /** Density in g/cm³ (liquids/solids) where sourced; optional. */
  densityGcm3?: number | null;
  /** Standard physical state at ~25 °C, 1 atm (for pure substance). */
  phase: PhysicalState;
  /** Common color of solid / pure liquid / aqueous solution at room temperature. */
  color?: string;
  /** Hex tint used by the workspace to color a solution containing this substance. */
  colorHex?: string;
  /** Inventory grouping for the chemical panel (search/filters). */
  inventoryCategory?:
    | "acid"
    | "base"
    | "salt"
    | "metal"
    | "indicator"
    | "solvent"
    | "reagent"
    | "oxide"
    | "organic"
    | "other";
  /** Oxides that genuinely react with water (CaO, CO2); SiO2 does not. */
  reactsWithWater?: boolean;
  /** Protons donated per molecule (strong/weak acids); default 1. */
  nProtons?: number;
  /** Hydroxide ions per formula unit for bases (e.g. Ca(OH)2 → 2); default 1. */
  nHydroxides?: number;
  /** Acid–base indicator data (pH range + endpoint colors). */
  indicator?: {
    /** Below this pH the low-pH color dominates. */
    phLow: number;
    /** Above this pH the high-pH color dominates. */
    phHigh: number;
    colorLow: string;
    colorHigh: string;
    /** Optional mid-transition color name (e.g. purple for litmus). */
    colorMid?: string;
  };
  /** True when the substance fully dissociates in water (strong acid/base/salt). */
  strongElectrolyte?: boolean;
  /** Acid/base behavior. */
  acidBase?: "strong-acid" | "weak-acid" | "strong-base" | "weak-base" | "neutral";
  /** Acid dissociation constant (25 °C) for weak acids, when known. */
  ka?: number;
  /** Base dissociation constant (25 °C) for weak bases, when known. */
  kb?: number;
  /**
   * Dissociation products in water — used by the rule engine (precipitation
   * Q>Ksp tests, salt-formula construction, displacement partners).
   */
  ions?: {
    cations?: IonSpec[];
    anions?: IonSpec[];
  };
  /** Metal records: cation formed on oxidation + charge (activity series). */
  metal?: {
    /** Element symbol of the cation (e.g. "Zn", "Fe" → Fe²⁺). */
    cation: string;
    /** Positive charge of the cation. */
    charge: number;
    /** ΔHf° of the aqueous cation at 298 K, kJ/mol (metal–acid enthalpy). */
    deltaHfKJmol?: number;
  };
  /** For molecular bases: the cation formed when protonated (NH3 → NH4+). */
  conjugateCation?: {
    sym: string;
    charge: number;
  };
  /**
   * For salt-like acids (e.g. NH4Cl): the neutral molecule released when the
   * acid reacts with a base (NH4Cl + NaOH → NaCl + H2O + NH3).
   */
  conjugateMolecule?: string;
  /** Oxidizing acids give nitrogen oxides with metals, never H2. */
  oxidizing?: boolean;
  /** GHS-ish pictogram ids for UI: e.g. "corrosive", "flame", "skull". */
  ghsPictograms?: string[];
  safety: SafetyData;
  /** Solubility in water at ~20–25 °C, g per 100 g water; null = not recorded. */
  solubilityG100g?: number | null;
  /** Practically insoluble in water (< 0.01 g per 100 g) although no figure is recorded. */
  insoluble?: boolean;
  /**
   * Strongest aqueous solution available at 25 °C, mol/L: the concentrated
   * reagent for acids and ammonia, saturation at 1 atm for a gas.
   */
  maxMolarity?: number;
  /**
   * Melting and boiling point (°C, 1 atm) of a pure liquid. Only records that
   * carry this range can be poured as a pure ("neat") liquid.
   */
  liquidRangeC?: { min: number; max: number };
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
  /** Strong acid + salt of a weak acid → the weak acid. */
  | "acid-displacement"
  | "precipitation"
  | "metal-acid"
  | "single-displacement"
  | "gas-evolution"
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
    | "precipitate-blue"
    | "precipitate-brown"
    | "precipitate-yellow"
    | "precipitate-green"
    | "gas-evolved"
    | "color-unchanged"
    | "color-change"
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
  /** For precipitation reactions: modeled precipitate + solubility product. */
  precipitates?: PrecipitateModel[];
  /** Product formula that evolves as a gas (e.g. "H2", "CO2"). */
  gasProductFormula?: string;
}

/** Model describing one precipitate formed by a registered reaction. */
export interface PrecipitateModel {
  /** Compound id of the solid product (must exist in COMPOUNDS for mass calc). */
  speciesId: string;
  /** Solubility product at ~25 °C. */
  ksp: number;
  /** Reactant compound id providing the cation. */
  catReactantId: string;
  /** Reactant compound id providing the anion/counter-ion. */
  anionReactantId: string;
  /** Number of cation ions per formula unit of the cation reactant. */
  catIons: number;
  /** Number of anion ions per formula unit of the anion reactant. */
  anionIons: number;
  /** Exponent of the cation in the Ksp expression (default 1; PbI₂ → 1). */
  catExp?: number;
  /** Exponent of the anion in the Ksp expression (default 1; PbI₂ → 2). */
  anExp?: number;
  /** Observation key for the visual. */
  observationKey: ReactionObservation["key"];
  /** Color of the precipitate for the visual model. */
  colorHex: string;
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
  /** `label` names the bar in a chart over species. */
  points: Array<{ x: number; y: number; label?: string }>;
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
  | "no-reaction"
  | "not-modeled";

export interface SimulationResult {
  /** Echo of the input snapshot for reproducibility. */
  input: ExperimentInput;
  /** Balanced equation if a supported reaction matched. */
  balancedEquation?: string;
  reactionId?: string;
  reactionType?: ReactionType;
  /** Species present after reaction (products + leftovers). */
  products: Array<{
    formula: string;
    coefficient: number;
    phase: PhaseLabel;
    moles: number;
    /** True when the equation wrote the phase explicitly, e.g. "NH3(aq)". */
    phaseExplicit?: boolean;
  }>;
  unreacted: Array<{ formula: string; moles: number; phase: PhaseLabel }>;
  limitingReagent?: { formula: string; moles: number };
  /** Moles of each reactant used up (drives the container update). */
  consumed?: Array<{ formula: string; moles: number }>;
  /**
   * Reactions that followed this one in the same mixture, in order. Products,
   * leftovers and the graph of the leading result then describe the end state.
   */
  followedBy?: SimulationResult[];
  calculated: CalculatedQuantity[];
  /** Final pH when modeled; absent means "not modeled". */
  ph?: { value: number; method: string };
  /** Final temperature when modeled. */
  temperatureC?: { value: number; method: string };
  /** Solution color after reaction/mixing when supported by data. */
  solutionColor?: { hex: string; name: string; method: string };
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
  | "pipette"
  | "funnel"
  | "watch-glass"
  | "evaporating-dish"
  | "burette"
  | "stirring-rod"
  | "thermometer"
  | "balance"
  | "burner"
  | "stirrer";

/**
 * What a container physically allows. Pouring and emptying work for every
 * container; reading a volume needs a scale (`graduationStepMl`).
 */
export type ContainerAction = "heat" | "stir" | "solids";

export interface EquipmentRecord {
  id: EquipmentId;
  name: string;
  nameBn?: string;
  /** Capacity in mL where relevant (null for tools without capacity). */
  capacityMl: number | null;
  /** Smallest scale division in mL; omitted when the vessel has no scale. */
  graduationStepMl?: number;
  /** Container (holds contents) vs tool. */
  category: "container" | "tool";
  /** Short description shown in the properties panel. */
  description?: string;
  /** Safe-use guidance shown in the properties panel. */
  instructions?: string;
  /** Measurement range text, e.g. "0–100 °C". */
  measurementRange?: string;
  /** Containers only: heating/cooling, stirring, and holding solids. */
  supportedActions?: ContainerAction[];
  accessibilityLabel?: string;
}

/* ------------------------------------------------------------------ */
/* Saved sessions                                                      */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Open-ended laboratory workspace                                     */
/* ------------------------------------------------------------------ */

/** One substance inside a workspace container. */
export interface LabContent {
  compoundId: string;
  amount: Quantity;
  /** For solutions: the stock concentration used when it was added. */
  concentration?: Quantity;
  phase: SubstancePhase;
  /**
   * Liquid volume carried by this content (mL; solids = 0/undefined). After a
   * reaction the water carries the volume and dissolved species have none.
   */
  volumeMl?: number;
  /** Solid formed by a reaction in the vessel (a precipitate or freed metal). */
  precipitate?: boolean;
}

/**
 * The latest reaction carried out in a container. Only its starting point is
 * kept: the engine is deterministic, so the report is recomputed from it.
 */
export interface ReactionRun {
  /** Everything that went in, before any of the reported reactions. */
  input: LabContent[];
  /** Temperature of that mixture before it reacted. */
  startTemperatureC: number;
  /**
   * Set once the container is changed by something other than adding reagents
   * (poured out, filtered, heated): the next addition then starts a new run.
   */
  closed?: boolean;
}

/** A piece of equipment placed on the persistent workbench. */
export interface LabItem {
  instanceId: string;
  equipmentId: EquipmentId;
  /** Position on the bench as percent of workspace width/height (0–100). */
  x: number;
  y: number;
  /** Contents (containers only; empty for tools). */
  contents: LabContent[];
  /** Current temperature of the contents (containers only). */
  temperatureC: number;
  /** Optional user label. */
  label?: string;
  /**
   * Insoluble residue left behind by filtration (Phase 4): engine-computed
   * precipitate mass materialised as bench matter. Not fed back into the
   * engine (the product ions were deducted from the liquid contents).
   */
  residue?: Array<{ formula: string; massG: number }>;
  /**
   * false: something was added or poured in and has not been stirred yet.
   * true: stirred since then. Absent: nothing to mix (empty, or one liquid).
   */
  mixed?: boolean;
  /** Latest reaction in this container (its products are in `contents`). */
  run?: ReactionRun;
}

/* ------------------------------------------------------------------ */
/* Laboratory operations                                               */
/* ------------------------------------------------------------------ */

/** solid = weighed; solution = molar stock; liquid = pure liquid or indicator drops. */
export type DispenseMode = "solid" | "solution" | "liquid";

/** A portion of one chemical taken from the shelf (always at 25 °C). */
export type SolidUnit = "g" | "mg" | "kg" | "mol" | "mmol";

export interface AddSubstancePayload {
  compoundId: string;
  mode: DispenseMode;
  /** For solids. */
  solidValue?: number;
  solidUnit?: SolidUnit;
  /** For solutions. */
  concentrationM?: number;
  /** For solutions and liquids. */
  volumeMl?: number;
}

/**
 * One laboratory operation, as plain data. The same value is validated,
 * applied, written to the notebook, and replayed by "repeat".
 */
export type LabOperation =
  | { kind: "add"; itemId: string; substance: AddSubstancePayload }
  /** Pours liquid; undissolved solids stay behind. No volume = all that fits. */
  | { kind: "transfer"; fromId: string; toId: string; volumeMl?: number }
  /** Tips in everything, solids included. */
  | { kind: "combine"; fromId: string; toId: string }
  | { kind: "stir"; itemId: string }
  | { kind: "measure"; itemId: string }
  /** Positive heats, negative cools. */
  | { kind: "heat"; itemId: string; deltaC: number }
  | { kind: "set-temperature"; itemId: string; celsius: number }
  | { kind: "filter"; fromId: string; toId: string }
  | { kind: "deliver"; fromId: string; toId: string; volumeMl: number }
  | { kind: "empty"; itemId: string };

/** A volume read off a vessel's scale. The true volume lies within ± uncertaintyMl. */
export interface VolumeReading {
  valueMl: number;
  uncertaintyMl: number;
  divisionMl: number;
  /** Burettes are numbered from the top: the figure printed on the scale. */
  scaleMl?: number;
}

export type UndissolvedReason = "saturated" | "insoluble" | "no-data" | "no-water";

/** What an operation did. Volume, mass and temperature describe the (receiving) container afterwards. */
export interface OperationOutcome {
  volumeMl?: number;
  massG?: number;
  temperatureC?: number;
  /** Liquid moved between containers. */
  movedMl?: number;
  /** Solids moved by a combine. */
  movedSolidG?: number;
  /** Residue from saves in which reactions were not carried out yet. */
  residueG?: number;
  /** Solids the filter held back in the source: undissolved ones and precipitates. */
  retainedSolidG?: number;
  /** Flask pH after a titration delivery (from the chemistry engine). */
  ph?: number;
  dissolved?: Array<{ compoundId: string; massG: number }>;
  undissolved?: Array<{ compoundId: string; massG: number; reason: UndissolvedReason }>;
  reading?: VolumeReading;
  /** Liquid lost from an open dish while heating. */
  evaporatedMl?: number;
  evaporatedG?: number;
  /** What an "empty" threw away. */
  discardedMl?: number;
  discardedG?: number;
  /** Reactions that took place in the (receiving) container, in order. */
  reaction?: { equations: string[]; gases: Array<{ formula: string; moles: number }> };
  /** Its contents react in reality, but this release does not calculate it. */
  notModeled?: boolean;
  /** Done, but unusual in a real laboratory. */
  warning?: string;
  warningBn?: string;
}

/** A line in the lab notebook. Names are stored because containers can be removed later. */
export interface OperationRecord {
  n: number;
  op: LabOperation;
  outcome: OperationOutcome;
  /** The container worked on, or the source of a pour. */
  item: { en: string; bn: string };
  /** The receiving container, for operations that have one. */
  target?: { en: string; bn: string };
}

/** One recorded point of a titration curve (volume delivered vs engine pH). */
export interface TitrationPoint {
  volumeMl: number;
  ph: number;
}

/** Titration log for one flask: engine pH sampled after each delivery. */
export interface TitrationLog {
  points: TitrationPoint[];
  deliveredMl: number;
}

/** Serialisable snapshot of the whole workspace (save/undo). */
export interface LabWorkspace {
  version: 1;
  items: LabItem[];
  /** Titration logs by flask instance (survives save/undo; Phase 4). */
  titration?: Record<string, TitrationLog>;
  /** Lab notebook: the operations that led to this bench. Absent in older saves. */
  log?: OperationRecord[];
}

export interface SavedExperiment {
  id: string;
  name: string;
  templateId?: string;
  createdAt: string;
  updatedAt: string;
  input: ExperimentInput;
  result?: SimulationResult;
  /** Full open-ended workspace snapshot (preferred over input-only restore). */
  workspace?: LabWorkspace;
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
