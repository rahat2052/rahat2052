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

import { MODEL_VERSION, runSimulation, validateInput } from "../chemistry/simulate";

export const CHEMISTRY_ENGINE: RunnableEngine = {
  descriptor: {
    id: "chemistry",
    discipline: "chemistry",
    modelVersion: MODEL_VERSION,
    supportedExperimentTypes: [
      "acid-base-neutralization",
      "acid-displacement",
      "precipitation",
      "metal-acid",
      "single-displacement",
      "synthesis",
      "decomposition",
      "redox",
    ],
    status: "implemented",
    notes:
      "Deterministic stoichiometric simulation over a curated reaction registry. pH, temperature and gas volume are modeled only where stated; everything else is explicitly not modeled.",
  },
  validate: validateInput,
  run: runSimulation,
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
