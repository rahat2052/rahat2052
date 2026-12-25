/**
 * Open-ended laboratory workspace: the one persistent bench.
 *
 * The store holds state and history. What an operation does to matter and heat,
 * and what reacts afterwards, is decided by the pure `performAndReact`
 * (engines/bench); the store applies the result, makes it undoable and writes
 * it into the lab notebook.
 */
import { create } from "zustand";
import type {
  AddSubstancePayload,
  EquipmentId,
  LabItem,
  LabOperation,
  LabWorkspace,
  OperationOutcome,
  OperationRecord,
  TitrationLog,
} from "@/domain/types";
import { itemNames, nextLabel } from "@/engines/bench/names";
import { roomiestSpot } from "@/engines/bench/placement";
import { performAndReact } from "@/engines/bench/react";
import type { ReactionStep } from "@/engines/bench/progress";
import { AMBIENT_C, tidy } from "@/engines/bench/contents";
import { refuse } from "@/engines/bench/limits";
import { restoreBench } from "@/engines/bench/restore";

export { capacityOf, evaporateContents, liquidVolumeMl, massG } from "@/engines/bench/contents";
export { buildWorkspaceInput } from "@/engines/bench/engine-input";
export type { AddSubstancePayload } from "@/domain/types";

const HISTORY_LIMIT = 50;
/** Notebook lines kept with the bench; the oldest are dropped first. */
const LOG_LIMIT = 200;

/** Result of an operation: what it did, or why it was refused (nothing changed). */
export interface ActionResult extends OperationOutcome {
  ok: boolean;
  /** Number of the latest notebook line once this was dealt with (0 = empty notebook). */
  line: number;
  /** The notebook line written for this operation. */
  record?: OperationRecord;
  error?: string;
  errorBn?: string;
}

function cloneItems(items: LabItem[]): LabItem[] {
  return JSON.parse(JSON.stringify(items)) as LabItem[];
}

interface WorkspaceState {
  items: LabItem[];
  past: LabWorkspace[];
  future: LabWorkspace[];
  selectedId: string | null;
  /** Titration logs per flask instance (Phase 4). */
  titration: Record<string, TitrationLog>;
  /** Lab notebook: every operation that led to the present bench, oldest first. */
  log: OperationRecord[];
  /**
   * Reactions waiting to be shown on the bench, one per container: the engine
   * has already settled them (the contents are final), and the bench plays the
   * change out for a moment. Display state only — never saved, shared or undone.
   */
  progress: Record<string, ReactionStep>;

  addEquipment: (equipmentId: EquipmentId, x?: number, y?: number) => string;
  removeItem: (instanceId: string) => void;
  moveItem: (instanceId: string, x: number, y: number) => void;
  select: (instanceId: string | null) => void;
  setLabel: (instanceId: string, label: string) => void;

  /**
   * Perform one laboratory operation. Heating steps that share a `session`
   * (a burner left on) become one undo step and one notebook line.
   */
  operate: (op: LabOperation, session?: string) => ActionResult;
  /** Do a notebook operation again, by its number; the latest one by default. */
  repeatOperation: (n?: number) => ActionResult;

  /* Shorthands for the operations scripts and tests use most. */
  addSubstance: (instanceId: string, payload: AddSubstancePayload) => ActionResult;
  transfer: (fromId: string, toId: string, volumeMl?: number) => ActionResult;
  adjustTemperature: (instanceId: string, deltaC: number) => ActionResult;
  filter: (sourceId: string, targetId: string) => ActionResult;
  deliverTitrant: (fromId: string, toId: string, mL: number) => ActionResult;

  resetTitration: (flaskId: string) => void;

  clearWorkspace: () => void;
  undo: () => void;
  redo: () => void;
  loadWorkspace: (ws: LabWorkspace) => void;
  tutorialSeed: () => void;
  getSnapshot: () => LabWorkspace;
}

/** One line for two consecutive steps of the same burner session. */
function continueHeating(last: OperationRecord, next: OperationRecord): OperationRecord {
  if (last.op.kind !== "heat" || next.op.kind !== "heat") return next;
  const evaporatedMl = tidy((last.outcome.evaporatedMl ?? 0) + (next.outcome.evaporatedMl ?? 0));
  const evaporatedG = tidy((last.outcome.evaporatedG ?? 0) + (next.outcome.evaporatedG ?? 0));
  return {
    ...next,
    n: last.n,
    op: { ...next.op, deltaC: tidy(last.op.deltaC + next.op.deltaC) },
    outcome: { ...next.outcome, ...(evaporatedMl > 0 ? { evaporatedMl, evaporatedG } : {}) },
  };
}

export const useWorkspace = create<WorkspaceState>((set, get) => {
  const snapshot = (): LabWorkspace => {
    const { items, titration, log } = get();
    return { version: 1, items: cloneItems(items), titration: structuredClone(titration), log };
  };

  /**
   * Push the present bench onto the undo stack before a change. Consecutive
   * changes with the same tag (one drag, one burner session) share one step.
   */
  let lastTag: string | null = null;
  const commit = (tag: string | null = null): { continued: boolean } => {
    if (tag !== null && tag === lastTag) return { continued: true };
    lastTag = tag;
    set({ past: [...get().past, snapshot()].slice(-HISTORY_LIMIT), future: [] });
    return { continued: false };
  };

  /** Show a bench from the history; the selected item stays selected if it is there. */
  const restore = (ws: LabWorkspace) => {
    lastTag = null;
    const { selectedId } = get();
    return {
      items: ws.items,
      titration: ws.titration ?? {},
      log: ws.log ?? [],
      // A bench from the history or a save shows its result, it is not replayed.
      progress: {},
      selectedId: ws.items.some((i) => i.instanceId === selectedId) ? selectedId : null,
    };
  };

  const operate = (op: LabOperation, session?: string): ActionResult => {
    const { items, titration, log } = get();
    const last = log.at(-1);
    const result = performAndReact({ items, titration }, op);
    if (!result.ok) return { ...result, line: last?.n ?? 0 };

    const nameOf = (id: string) => itemNames(items.find((i) => i.instanceId === id)!);
    let record: OperationRecord = {
      n: (last?.n ?? 0) + 1,
      op,
      outcome: result.outcome,
      ...("fromId" in op
        ? { item: nameOf(op.fromId), target: nameOf(op.toId) }
        : { item: nameOf(op.itemId) }),
    };
    const { continued } = commit(
      session !== undefined && op.kind === "heat" ? `heat:${session}:${op.itemId}` : null,
    );
    const earlier = continued && last ? log.slice(0, -1) : log;
    if (continued && last) record = continueHeating(last, record);
    const progress = get().progress;
    set({
      items: result.state.items,
      titration: result.state.titration,
      log: [...earlier, record].slice(-LOG_LIMIT),
      // A fresh reaction replaces whatever this container was still showing.
      ...(result.reactionStep
        ? { progress: { ...progress, [result.reactionStep.instanceId]: result.reactionStep.step } }
        : {}),
    });
    return { ok: true, line: record.n, record, ...record.outcome };
  };

  return {
    items: [],
    past: [],
    future: [],
    selectedId: null,
    titration: {},
    log: [],
    progress: {},

    addEquipment: (equipmentId, x, y) => {
      commit();
      const items = get().items;
      const spot = roomiestSpot(items);
      const instanceId = `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const item: LabItem = {
        instanceId,
        equipmentId,
        x: Math.min(92, Math.max(2, x ?? spot.x)),
        y: Math.min(88, Math.max(6, y ?? spot.y)),
        contents: [],
        temperatureC: AMBIENT_C,
        label: nextLabel(items, equipmentId),
      };
      set({ items: [...items, item], selectedId: instanceId });
      return instanceId;
    },

    removeItem: (instanceId) => {
      commit();
      const titration = { ...get().titration };
      delete titration[instanceId];
      const progress = { ...get().progress };
      delete progress[instanceId];
      set({
        items: get().items.filter((i) => i.instanceId !== instanceId),
        selectedId: get().selectedId === instanceId ? null : get().selectedId,
        titration,
        progress,
      });
    },

    moveItem: (instanceId, x, y) => {
      const item = get().items.find((i) => i.instanceId === instanceId);
      if (!item) return;
      if (Math.abs(item.x - x) < 0.5 && Math.abs(item.y - y) < 0.5) return;
      // A drag fires many moves; together they are one undo step.
      commit(`move:${instanceId}`);
      set({
        items: get().items.map((i) =>
          i.instanceId === instanceId
            ? { ...i, x: Math.min(94, Math.max(1, x)), y: Math.min(90, Math.max(4, y)) }
            : i,
        ),
      });
    },

    select: (instanceId) => {
      lastTag = null; // a new drag or burner session starts a new undo step
      set({ selectedId: instanceId });
    },

    setLabel: (instanceId, label) => {
      commit();
      set({
        items: get().items.map((i) => (i.instanceId === instanceId ? { ...i, label } : i)),
      });
    },

    operate,

    repeatOperation: (n) => {
      const { log } = get();
      const record = n === undefined ? log.at(-1) : log.find((r) => r.n === n);
      if (!record) {
        return {
          ...refuse("There is no operation to repeat yet.", "পুনরায় করার মতো কোনো কাজ এখনো নেই।"),
          line: log.at(-1)?.n ?? 0,
        };
      }
      return operate(record.op);
    },

    addSubstance: (itemId, substance) => operate({ kind: "add", itemId, substance }),
    transfer: (fromId, toId, volumeMl) =>
      operate({ kind: "transfer", fromId, toId, ...(volumeMl === undefined ? {} : { volumeMl }) }),
    adjustTemperature: (itemId, deltaC) => operate({ kind: "heat", itemId, deltaC }),
    filter: (fromId, toId) => operate({ kind: "filter", fromId, toId }),
    deliverTitrant: (fromId, toId, volumeMl) => operate({ kind: "deliver", fromId, toId, volumeMl }),

    resetTitration: (flaskId) => {
      const titration = { ...get().titration };
      delete titration[flaskId];
      set({ titration });
    },

    clearWorkspace: () => {
      commit();
      set({ items: [], selectedId: null, titration: {}, log: [], progress: {} });
    },

    undo: () => {
      const { past, future } = get();
      const previous = past.at(-1);
      if (!previous) return;
      const present = snapshot();
      set({
        ...restore(previous),
        past: past.slice(0, -1),
        future: [...future, present].slice(-HISTORY_LIMIT),
      });
    },

    redo: () => {
      const { past, future } = get();
      const next = future.at(-1);
      if (!next) return;
      const present = snapshot();
      set({
        ...restore(next),
        future: future.slice(0, -1),
        past: [...past, present].slice(-HISTORY_LIMIT),
      });
    },

    loadWorkspace: (ws) => {
      const bench = restoreBench(ws);
      commit();
      set({
        ...bench,
        selectedId: bench.items[0]?.instanceId ?? null,
        past: get().past.slice(-1),
        future: [],
      });
    },

    tutorialSeed: () => {
      commit();
      const beaker = (letter: "A" | "B", x: number): LabItem => ({
        instanceId: `seed-beaker-${letter.toLowerCase()}`,
        equipmentId: "beaker",
        x,
        y: 42,
        contents: [],
        temperatureC: AMBIENT_C,
        label: `Beaker ${letter}`,
      });
      set({
        items: [beaker("A", 24), beaker("B", 64)],
        selectedId: "seed-beaker-a",
        log: [],
        progress: {},
        past: [],
        future: [],
      });
    },

    getSnapshot: snapshot,
  };
});
