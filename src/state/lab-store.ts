/**
 * Experiment session store (zustand).
 *
 * One store powers all three visualization views. Every mutation bumps
 * `revision`, and results are memoized by revision so the engine runs
 * only when inputs actually change — never per animation frame.
 */
import { create } from "zustand";
import type {
  EquipmentId,
  ExperimentInput,
  ExperimentTemplate,
  SavedExperiment,
  SimulationResult,
  SimulationSubstance,
} from "@/domain/types";
import { MODEL_VERSION, runSimulation } from "@/engines/chemistry/simulate";
import { EXPERIMENT_BY_ID } from "@/data/experiments";
import { EQUIPMENT_BY_ID } from "@/data/equipment";

export type LabView = "laboratory" | "molecular" | "analysis";
export type LearningMode = "guided" | "free" | "challenge";

/** A substance placed inside a vessel on the bench. */
export interface BenchSubstance {
  compoundId: string;
  /** Amount currently in the vessel (engine-compatible units). */
  amount: { value: number; unit: ExperimentInput["substances"][number]["amount"]["unit"] };
  /** For solutions: the concentration used when it was added. */
  concentration?: { value: number; unit: "M" | "mM" };
  phase: "solid" | "aqueous" | "liquid" | "gas";
}

/** A piece of equipment placed on the bench. */
export interface BenchEquipment {
  instanceId: string;
  equipmentId: EquipmentId;
  /** Position on the bench grid (0..n), assigned in placement order. */
  slot: number;
  /** Contents (empty for tools like rod/thermometer/balance). */
  contents: BenchSubstance[];
}

export interface StepLogEntry {
  at: string;
  message: string;
}

export interface LabState {
  /* session */
  templateId: string | null;
  mode: LearningMode;
  revision: number;

  /* bench */
  equipment: BenchEquipment[];
  selectedInstanceId: string | null;

  /* inputs driving the engine */
  temperatureC: number;
  totalVolumeMl: number;

  /* view */
  view: LabView;

  /* derived (memoized by revision) */
  result: SimulationResult | null;
  resultRevision: number;

  /* log */
  log: StepLogEntry[];

  /* challenge-mode answers: quizId -> selected option index */
  quizAnswers: Record<string, number>;

  /* actions */
  startFromTemplate: (templateId: string, mode?: LearningMode) => void;
  resetSession: () => void;
  setMode: (mode: LearningMode) => void;
  setView: (view: LabView) => void;
  addEquipment: (equipmentId: EquipmentId) => void;
  removeEquipment: (instanceId: string) => void;
  selectEquipment: (instanceId: string | null) => void;
  addSubstance: (
    instanceId: string,
    substance: Omit<BenchSubstance, "compoundId"> & { compoundId: string },
  ) => boolean;
  clearContents: (instanceId: string) => void;
  setTemperature: (c: number) => void;
  setTotalVolume: (ml: number) => void;
  /** Edit the amount of one substance inside a vessel. */
  setSubstanceAmount: (instanceId: string, compoundId: string, value: number) => void;
  /** Reopen a saved session (equipment, contents, conditions, result). */
  restoreSession: (saved: SavedExperiment) => void;
  runExperiment: () => SimulationResult | null;
  addLog: (message: string) => void;
  answerQuiz: (questionIndex: number, optionIndex: number) => void;
}

let instanceCounter = 0;
const nextInstanceId = () => `eq-${++instanceCounter}-${Date.now().toString(36)}`;

/** Engine substance → bench substance (same shape, narrower concentration unit). */
function toBenchSubstance(s: SimulationSubstance): BenchSubstance {
  return {
    compoundId: s.compoundId,
    amount: { value: s.amount.value, unit: s.amount.unit },
    concentration: s.concentration
      ? { value: s.concentration.value, unit: s.concentration.unit as "M" | "mM" }
      : undefined,
    phase: s.phase,
  };
}

/** Contents for a template's validated starter input (first vessel holds all). */
function starterContents(template: ExperimentTemplate): BenchSubstance[] {
  return (template.defaultInput ?? []).map(toBenchSubstance);
}

const initialState = {
  templateId: null as string | null,
  mode: "guided" as LearningMode,
  revision: 0,
  equipment: [] as BenchEquipment[],
  selectedInstanceId: null as string | null,
  temperatureC: 25,
  totalVolumeMl: 100,
  view: "laboratory" as LabView,
  result: null as SimulationResult | null,
  resultRevision: -1,
  log: [] as StepLogEntry[],
  quizAnswers: {} as Record<string, number>,
};

/** Build the engine input from the current bench state. */
export function buildInput(state: LabState): ExperimentInput {
  const substances: ExperimentInput["substances"] = [];
  for (const eq of state.equipment) {
    for (const c of eq.contents) {
      const concentration = c.concentration
        ? { value: c.concentration.value, unit: c.concentration.unit }
        : undefined;
      substances.push({
        compoundId: c.compoundId,
        amount: c.amount,
        concentration,
        phase: c.phase,
      });
    }
  }
  return {
    templateId: state.templateId ?? undefined,
    substances,
    temperatureC: state.temperatureC,
    totalVolumeMl: state.totalVolumeMl,
    modelVersion: MODEL_VERSION,
  };
}

export const useLabStore = create<LabState>((set, get) => ({
  ...initialState,

  startFromTemplate: (templateId, mode) => {
    const template: ExperimentTemplate | undefined = EXPERIMENT_BY_ID[templateId];
    if (!template) return;
    instanceCounter = 0;
    const contents = starterContents(template);
    const equipment: BenchEquipment[] = template.requiredEquipment.map((equipmentId, i) => ({
      instanceId: nextInstanceId(),
      equipmentId: equipmentId as EquipmentId,
      slot: i,
      // The validated starter input goes into the first (main) vessel.
      contents: i === 0 ? contents : [],
    }));
    set({
      ...initialState,
      templateId,
      mode: mode ?? "guided",
      equipment,
      totalVolumeMl: template.defaultTotalVolumeMl ?? initialState.totalVolumeMl,
      log: [
        {
          at: new Date().toISOString(),
          message: `Started "${template.title}" in ${mode ?? "guided"} mode.`,
        },
      ],
      revision: 1,
    });
    // Recompute in the same tick so the result exists immediately.
    queueMicrotask(() => get().runExperiment());
  },

  resetSession: () => {
    const { templateId, mode } = get();
    instanceCounter = 0;
    const template = templateId ? EXPERIMENT_BY_ID[templateId] : undefined;
    const contents = template ? starterContents(template) : [];
    const equipment: BenchEquipment[] = template
      ? template.requiredEquipment.map((equipmentId, i) => ({
          instanceId: nextInstanceId(),
          equipmentId: equipmentId as EquipmentId,
          slot: i,
          contents: i === 0 ? contents : [],
        }))
      : [];
    set({
      ...initialState,
      templateId,
      mode,
      equipment,
      totalVolumeMl: template?.defaultTotalVolumeMl ?? initialState.totalVolumeMl,
      log: [{ at: new Date().toISOString(), message: "Session reset." }],
      revision: get().revision + 1,
    });
    queueMicrotask(() => get().runExperiment());
  },

  setMode: (mode) => set((s) => ({ mode, revision: s.revision + 1 })),

  setView: (view) => set({ view }),

  addEquipment: (equipmentId) =>
    set((s) => {
      const inst: BenchEquipment = {
        instanceId: nextInstanceId(),
        equipmentId,
        slot: s.equipment.length,
        contents: [],
      };
      return {
        equipment: [...s.equipment, inst],
        selectedInstanceId: inst.instanceId,
        revision: s.revision + 1,
        log: [...s.log, { at: new Date().toISOString(), message: `Placed ${equipmentId}.` }],
      };
    }),

  removeEquipment: (instanceId) =>
    set((s) => ({
      equipment: s.equipment.filter((e) => e.instanceId !== instanceId),
      selectedInstanceId:
        s.selectedInstanceId === instanceId ? null : s.selectedInstanceId,
      revision: s.revision + 1,
      log: [...s.log, { at: new Date().toISOString(), message: `Removed ${instanceId}.` }],
    })),

  selectEquipment: (instanceId) => set({ selectedInstanceId: instanceId }),

  addSubstance: (instanceId, substance) => {
    const s = get();
    const target = s.equipment.find((e) => e.instanceId === instanceId);
    if (!target) return false;
    // Capacity check for vessels (skip tools with null capacity)
    const record = EQUIPMENT_BY_ID[target.equipmentId];
    if (record && record.capacityMl !== null) {
      const currentVolume = target.contents
        .filter((c) => c.phase !== "solid")
        .reduce((acc, c) => acc + (c.phase === "aqueous" || c.phase === "liquid" ? amountToMl(c) : 0), 0);
      const incoming = amountToMl(substance as BenchSubstance);
      if (currentVolume + incoming > record.capacityMl + 1e-9) {
        set({
          log: [
            ...s.log,
            {
              at: new Date().toISOString(),
              message: `Cannot add: would exceed ${record.capacityMl} mL capacity of ${record.name}.`,
            },
          ],
        });
        return false;
      }
    }
    set({
      equipment: s.equipment.map((e) =>
        e.instanceId === instanceId
          ? { ...e, contents: [...e.contents, substance as BenchSubstance] }
          : e,
      ),
      revision: s.revision + 1,
      log: [
        ...s.log,
        { at: new Date().toISOString(), message: `Added ${substance.compoundId} to ${target.equipmentId}.` },
      ],
    });
    return true;
  },

  clearContents: (instanceId) =>
    set((s) => ({
      equipment: s.equipment.map((e) =>
        e.instanceId === instanceId ? { ...e, contents: [] } : e,
      ),
      revision: s.revision + 1,
      log: [
        ...s.log,
        { at: new Date().toISOString(), message: `Emptied ${instanceId}.` },
      ],
    })),

  setTemperature: (c) => set((s) => ({ temperatureC: c, revision: s.revision + 1 })),
  setTotalVolume: (ml) => set((s) => ({ totalVolumeMl: ml, revision: s.revision + 1 })),

  setSubstanceAmount: (instanceId, compoundId, value) =>
    set((s) => ({
      equipment: s.equipment.map((e) =>
        e.instanceId === instanceId
          ? {
              ...e,
              contents: e.contents.map((c) =>
                c.compoundId === compoundId ? { ...c, amount: { ...c.amount, value } } : c,
              ),
            }
          : e,
      ),
      revision: s.revision + 1,
      log: [
        ...s.log,
        {
          at: new Date().toISOString(),
          message: `Set ${compoundId} amount to ${value} in ${instanceId}.`,
        },
      ],
    })),

  restoreSession: (saved) => {
    const template = saved.templateId ? EXPERIMENT_BY_ID[saved.templateId] : undefined;
    instanceCounter = 0;
    const vesselIds = template?.requiredEquipment ?? ["beaker"];
    const contents = saved.input.substances.map(toBenchSubstance);
    const equipment: BenchEquipment[] = vesselIds.map((equipmentId, i) => ({
      instanceId: nextInstanceId(),
      equipmentId: equipmentId as EquipmentId,
      slot: i,
      contents: i === 0 ? contents : [],
    }));
    set({
      ...initialState,
      templateId: saved.templateId ?? null,
      equipment,
      temperatureC: saved.input.temperatureC,
      totalVolumeMl: saved.input.totalVolumeMl ?? initialState.totalVolumeMl,
      result: saved.result ?? null,
      resultRevision: 1,
      revision: 1,
      log: [
        {
          at: new Date().toISOString(),
          message: `Opened saved session "${saved.name}".`,
        },
      ],
    });
    queueMicrotask(() => get().runExperiment());
  },

  runExperiment: () => {
    const state = get();
    const input = buildInput(state);
    const result = runSimulation(input);
    set({
      result,
      resultRevision: state.revision,
      log: [
        ...state.log,
        {
          at: new Date().toISOString(),
          message:
            result.validationStatus === "not-modeled"
              ? "Run: no supported reaction matched (see warnings)."
              : `Run: ${result.balancedEquation}`,
        },
      ],
    });
    return result;
  },

  addLog: (message) =>
    set((s) => ({ log: [...s.log, { at: new Date().toISOString(), message }] })),

  answerQuiz: (questionIndex, optionIndex) =>
    set((s) => ({
      quizAnswers: { ...s.quizAnswers, [String(questionIndex)]: optionIndex },
    })),
}));

/** Approximate volume in mL for capacity checks. */
function amountToMl(sub: Pick<BenchSubstance, "amount" | "phase">): number {
  if (sub.phase === "solid" || sub.phase === "gas") return 0;
  if (sub.amount.unit === "mL") return sub.amount.value;
  if (sub.amount.unit === "L") return sub.amount.value * 1000;
  // mol/mmol amounts treated as solution volume only when concentration known —
  // capacity check falls back to 0 (engine uses moles directly).
  return 0;
}

/**
 * Return the result if it is current for the given revision; otherwise
 * recompute. UI components call this via a memoized selector so engine
 * runs happen only on real input changes.
 */
export function getResultIfFresh(state: LabState): SimulationResult | null {
  if (state.result && state.resultRevision === state.revision) return state.result;
  const input = buildInput(state);
  if (input.substances.length === 0) return state.result;
  return runSimulation(input);
}
