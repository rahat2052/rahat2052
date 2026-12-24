/**
 * Engine registry — shared contract across disciplines.
 *
 * Chemistry is implemented. Physics and biology engines are planned;
 * their registration entries carry `status: "planned"` and no runnable
 * implementation, so the UI can show honest "coming later" states
 * without dead controls pretending to work.
 */
import type { ExperimentInput, SimulationResult } from "@/domain/types";

export type EngineStatus = "implemented" | "planned" | "experimental";

export interface EngineDescriptor {
  id: string;
  discipline: "chemistry" | "physics" | "biology";
  modelVersion: string;
  supportedExperimentTypes: string[];
  status: EngineStatus;
  /** Short honest description of what the engine does/does not do. */
  notes: string;
}

export interface RunnableEngine {
  descriptor: EngineDescriptor;
  validate(input: ExperimentInput): { ok: boolean; errors: string[] };
  run(input: ExperimentInput): SimulationResult;
}

import { ChemistryEngine } from "../chemistry/chemistry-engine";

const _coreRun = ChemistryEngine.simulate.bind(ChemistryEngine);
const _coreValidate = ChemistryEngine.validateInput.bind(ChemistryEngine);

export const CHEMISTRY_ENGINE: RunnableEngine = {
  descriptor: {
    id: "chemistry",
    discipline: "chemistry",
    modelVersion: ChemistryEngine.version,
    supportedExperimentTypes: [
      "reaction-detection",
      "balanced-equations",
      "stoichiometry",
      "limiting-reagents",
      "concentration",
      "dilution",
      "acid-base-neutralization",
      "acid-displacement",
      "ph",
      "precipitation",
      "solubility",
      "gas-formation",
      "titration",
      "equilibrium-validated",
      // legacy aliases
      "metal-acid",
      "single-displacement",
    ],
    status: "implemented",
    notes:
      `Centralized deterministic engine ${ChemistryEngine.version}: reads actual container contents & quantities, computes from current experimental state via structured validated reaction database (curated 15 reactions + Ksp/Q + activity series + hydrolysis). Unsupported combinations return explicit 'cannot be reliably predicted' — never invented. Covers: reaction detection, balanced equations, stoichiometry, limiting reagents, concentration, dilution, acid-base, pH, precipitation, solubility, gas formation, titration, equilibrium where validated.`,
  },
  validate: _coreValidate,
  run: _coreRun,
};

export const PLANNED_ENGINES: EngineDescriptor[] = [
  {
    id: "physics",
    discipline: "physics",
    modelVersion: "unreleased",
    supportedExperimentTypes: [
      "kinematics",
      "newtonian-mechanics",
      "energy-momentum",
      "collisions",
      "waves-sound",
      "optics",
      "electricity-magnetism",
      "thermodynamics",
      "fluids",
    ],
    status: "planned",
    notes:
      "Planned: discipline-appropriate solvers per topic (not one universal physics engine). No runnable code in this release.",
  },
  {
    id: "biology",
    discipline: "biology",
    modelVersion: "unreleased",
    supportedExperimentTypes: [
      "cell-structure",
      "microscopy",
      "dna-rna",
      "genetics",
      "protein-synthesis",
      "cell-division",
      "human-anatomy",
      "plant-biology",
      "ecology",
    ],
    status: "planned",
    notes:
      "Planned: educational visualizations and stochastic/multiscale models where appropriate. No runnable code in this release.",
  },
];

export const ALL_ENGINES: EngineDescriptor[] = [
  CHEMISTRY_ENGINE.descriptor,
  ...PLANNED_ENGINES,
];
