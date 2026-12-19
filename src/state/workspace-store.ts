/**
 * Open-ended laboratory workspace — centralized state engine.
 *
 * One persistent bench: equipment placement, per-container contents,
 * transfers, heating/cooling, undo/redo, and snapshots for save/load.
 * All chemistry outcomes come from the chemistry engine applied to
 * actual container contents (see buildWorkspaceInput → runSimulation).
 */
import { create } from "zustand";
import type {
  EquipmentId,
  ExperimentInput,
  LabContent,
  LabItem,
  LabWorkspace,
  SubstancePhase,
} from "@/domain/types";
import { EQUIPMENT_BY_ID, isContainer } from "@/data/equipment";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";

const HISTORY_LIMIT = 50;

/* ------------------------------------------------------------------ */
/* Pure helpers (deterministic, unit-testable)                         */
/* ------------------------------------------------------------------ */

/** Liquid volume of a container's contents in mL (solids excluded). */
export function liquidVolumeMl(item: LabItem): number {
  return item.contents.reduce(
    (acc, c) => acc + (c.phase !== "solid" ? (c.volumeMl ?? 0) : 0),
    0,
  );
}

/** Total mass in grams: solids via molar mass, liquids via density (≈1 g/mL). */
export function massG(item: LabItem): number {
  let total = 0;
  for (const c of item.contents) {
    const rec = COMPOUND_BY_ID[c.compoundId];
    if (!rec) continue;
    const moles =
      c.amount.unit === "mol"
        ? c.amount.value
        : c.amount.unit === "g"
          ? c.amount.value / (rec.molarMassGmol || 1)
          : 0;
    if (c.phase === "solid") {
      total += moles * (rec.molarMassGmol || 0);
    } else {
      total += c.volumeMl ?? 0; // dilute aqueous: density ≈ 1 g/mL
    }
  }
  return Math.round(total * 1000) / 1000;
}

/** Capacity of an item in mL (0 for tools). */
export function capacityOf(item: LabItem): number {
  return EQUIPMENT_BY_ID[item.equipmentId]?.capacityMl ?? 0;
}

/** Fill fraction 0…1 (containers only). */
export function fillFraction(item: LabItem): number {
  const cap = capacityOf(item);
  if (cap <= 0) return 0;
  return Math.min(1, liquidVolumeMl(item) / cap);
}

function cloneItems(items: LabItem[]): LabItem[] {
  return JSON.parse(JSON.stringify(items)) as LabItem[];
}

function snapshot(items: LabItem[]): LabWorkspace {
  return { version: 1, items: cloneItems(items) };
}

function liquidContents(item: LabItem): LabContent[] {
  return item.contents.filter((c) => c.phase !== "solid" && (c.volumeMl ?? 0) > 0);
}

/**
 * Build the engine input for one container from its actual contents.
 * This is the single bridge between workspace state and the chemistry engine.
 */
export function buildWorkspaceInput(item: LabItem): ExperimentInput {
  return {
    substances: item.contents
      .filter((c) => {
        const moles =
          c.amount.unit === "mol"
            ? c.amount.value
            : c.amount.unit === "g"
              ? c.amount.value
              : 0;
        return moles > 0;
      })
      .map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        concentration: c.concentration,
        phase: c.phase as SubstancePhase,
      })),
    temperatureC: item.temperatureC,
    totalVolumeMl: liquidVolumeMl(item),
    modelVersion: MODEL_VERSION,
  };
}

export interface AddSubstancePayload {
  compoundId: string;
  /** solid = weighable; solution = molar stock; liquid = neat liquid (water etc.). */
  mode: "solid" | "solution" | "liquid";
  /** For solids. */
  solidValue?: number;
  solidUnit?: "mol" | "mmol" | "g";
  /** For solutions. */
  concentrationM?: number;
  volumeMl?: number;
}

export interface TransferResult {
  ok: boolean;
  movedMl?: number;
  error?: string;
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

interface WorkspaceState {
  items: LabItem[];
  past: LabWorkspace[];
  future: LabWorkspace[];
  selectedId: string | null;

  addEquipment: (equipmentId: EquipmentId, x?: number, y?: number) => string;
  removeItem: (instanceId: string) => void;
  moveItem: (instanceId: string, x: number, y: number) => void;
  select: (instanceId: string | null) => void;
  setLabel: (instanceId: string, label: string) => void;
  addSubstance: (instanceId: string, payload: AddSubstancePayload) => { ok: boolean; error?: string };
  transfer: (fromId: string, toId: string) => TransferResult;
  setTemperature: (instanceId: string, celsius: number) => void;
  adjustTemperature: (instanceId: string, deltaC: number) => void;
  clearContents: (instanceId: string) => void;
  clearWorkspace: () => void;
  undo: () => void;
  redo: () => void;
  loadWorkspace: (ws: LabWorkspace) => void;
  tutorialSeed: () => void;
  getSnapshot: () => LabWorkspace;
}

function clampTemperature(item: LabItem, c: number): number {
  const hasAqueous = item.contents.some((x) => x.phase === "aqueous" || x.phase === "liquid");
  const min = hasAqueous ? 0 : -50;
  const max = hasAqueous ? 100 : 500;
  return Math.min(max, Math.max(min, Math.round(c * 10) / 10));
}

export const useWorkspace = create<WorkspaceState>((set, get) => {
  /** Push current items onto the undo stack before a mutation. */
  const commit = () => {
    const { items, past } = get();
    const nextPast = [...past, snapshot(items)];
    set({
      past: nextPast.slice(-HISTORY_LIMIT),
      future: [],
    });
  };

  const findItem = (id: string) => get().items.find((i) => i.instanceId === id);

  return {
    items: [],
    past: [],
    future: [],
    selectedId: null,

    addEquipment: (equipmentId, x, y) => {
      commit();
      const items = get().items;
      const n = items.length;
      const px = x ?? 12 + (n % 4) * 22;
      const py = y ?? 30 + Math.floor(n / 4) * 32;
      const instanceId = `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const rec = EQUIPMENT_BY_ID[equipmentId];
      const item: LabItem = {
        instanceId,
        equipmentId,
        x: Math.min(92, Math.max(2, px)),
        y: Math.min(88, Math.max(6, py)),
        contents: [],
        temperatureC: 25,
        label: rec?.name,
      };
      set({ items: [...items, item], selectedId: instanceId });
      return instanceId;
    },

    removeItem: (instanceId) => {
      commit();
      set({
        items: get().items.filter((i) => i.instanceId !== instanceId),
        selectedId: get().selectedId === instanceId ? null : get().selectedId,
      });
    },

    moveItem: (instanceId, x, y) => {
      // Dragging is frequent: commit once at drag start via beginMove? For
      // simplicity we coalesce: only commit when position changes > 0.5%.
      const item = findItem(instanceId);
      if (!item) return;
      if (Math.abs(item.x - x) < 0.5 && Math.abs(item.y - y) < 0.5) return;
      commit();
      set({
        items: get().items.map((i) =>
          i.instanceId === instanceId
            ? { ...i, x: Math.min(94, Math.max(1, x)), y: Math.min(90, Math.max(4, y)) }
            : i,
        ),
      });
    },

    select: (instanceId) => set({ selectedId: instanceId }),

    setLabel: (instanceId, label) => {
      commit();
      set({
        items: get().items.map((i) => (i.instanceId === instanceId ? { ...i, label } : i)),
      });
    },

    addSubstance: (instanceId, payload) => {
      const item = findItem(instanceId);
      if (!item) return { ok: false, error: "Item not found" };
      if (!isContainer(item.equipmentId)) return { ok: false, error: "This equipment cannot hold substances" };
      const rec = COMPOUND_BY_ID[payload.compoundId];
      if (!rec) return { ok: false, error: `Unknown chemical: ${payload.compoundId}` };

      let content: LabContent;
      if (payload.mode === "solid") {
        const v = payload.solidValue ?? 0;
        const unit = payload.solidUnit ?? "g";
        if (!(v > 0)) return { ok: false, error: "Amount must be greater than zero" };
        content = {
          compoundId: rec.id,
          amount: { value: v, unit },
          phase: "solid",
        };
      } else if (payload.mode === "solution") {
        const m = payload.concentrationM ?? 0;
        const vol = payload.volumeMl ?? 0;
        if (!(m > 0) || !(vol > 0)) {
          return { ok: false, error: "Concentration and volume must be greater than zero" };
        }
        content = {
          compoundId: rec.id,
          amount: { value: m * (vol / 1000), unit: "mol" },
          concentration: { value: m, unit: "M" },
          phase: "aqueous",
          volumeMl: vol,
        };
      } else {
        const vol = payload.volumeMl ?? 0;
        if (!(vol > 0)) return { ok: false, error: "Volume must be greater than zero" };
        // Neat liquid: moles from density (g/mL) and molar mass.
        const density = rec.densityGcm3 ?? 1;
        const grams = vol * density;
        const moles = rec.molarMassGmol ? grams / rec.molarMassGmol : 0;
        content = {
          compoundId: rec.id,
          amount: { value: Math.round(moles * 1e6) / 1e6, unit: "mol" },
          phase: rec.phase === "solid" ? "aqueous" : "liquid",
          volumeMl: vol,
        };
      }

      const cap = capacityOf(item);
      const currentVol = liquidVolumeMl(item);
      const addedVol = content.phase !== "solid" ? (content.volumeMl ?? 0) : 0;
      if (cap > 0 && currentVol + addedVol > cap + 1e-9) {
        return {
          ok: false,
          error: `Not enough space: ${Math.round((cap - currentVol) * 10) / 10} mL free of ${cap} mL`,
        };
      }

      commit();
      set({
        items: get().items.map((i) => {
          if (i.instanceId !== instanceId) return i;
          const contents = [...i.contents];
          const idx = contents.findIndex(
            (c) =>
              c.compoundId === content.compoundId &&
              c.phase === content.phase &&
              (c.concentration?.value ?? -1) === (content.concentration?.value ?? -1),
          );
          if (idx >= 0) {
            const prev = contents[idx];
            const prevMol = prev.amount.unit === "mol" ? prev.amount.value : 0;
            const addMol = content.amount.unit === "mol" ? content.amount.value : 0;
            contents[idx] = {
              ...prev,
              amount: { value: prevMol + addMol, unit: "mol" },
              volumeMl: (prev.volumeMl ?? 0) + (content.volumeMl ?? 0),
            };
          } else {
            contents.push(content);
          }
          return { ...i, contents };
        }),
      });
      return { ok: true };
    },

    transfer: (fromId, toId) => {
      const from = findItem(fromId);
      const to = findItem(toId);
      if (!from || !to) return { ok: false, error: "Container not found" };
      if (fromId === toId) return { ok: false, error: "Cannot transfer into the same container" };
      if (!isContainer(from.equipmentId) || !isContainer(to.equipmentId)) {
        return { ok: false, error: "Both items must be containers" };
      }
      const liquids = liquidContents(from);
      const sourceVol = liquids.reduce((a, c) => a + (c.volumeMl ?? 0), 0);
      if (sourceVol <= 0) return { ok: false, error: "Source container has no liquid to pour" };
      const toCap = capacityOf(to);
      const free = toCap - liquidVolumeMl(to);
      if (free <= 0) return { ok: false, error: "Receiving container is full" };

      const moved = Math.min(sourceVol, free);
      const fraction = moved / sourceVol;
      commit();
      set({
        items: get().items.map((i) => {
          if (i.instanceId === fromId) {
            const contents = i.contents
              .map((c) => {
                if (c.phase === "solid" || (c.volumeMl ?? 0) <= 0) return c;
                const moveVol = (c.volumeMl ?? 0) * fraction;
                const mol = c.amount.unit === "mol" ? c.amount.value : 0;
                const moveMol = mol * fraction;
                return {
                  ...c,
                  amount: { value: Math.round((mol - moveMol) * 1e9) / 1e9, unit: "mol" as const },
                  volumeMl: Math.round(((c.volumeMl ?? 0) - moveVol) * 1e6) / 1e6,
                };
              })
              .filter((c) => c.phase === "solid" || (c.volumeMl ?? 0) > 1e-6);
            return { ...i, contents };
          }
          if (i.instanceId === toId) {
            const contents = [...i.contents];
            for (const c of liquids) {
              const moveVol = (c.volumeMl ?? 0) * fraction;
              const mol = c.amount.unit === "mol" ? c.amount.value : 0;
              const moveMol = mol * fraction;
              const idx = contents.findIndex(
                (x) =>
                  x.compoundId === c.compoundId &&
                  x.phase === c.phase &&
                  (x.concentration?.value ?? -1) === (c.concentration?.value ?? -1),
              );
              if (idx >= 0) {
                const prev = contents[idx];
                const prevMol = prev.amount.unit === "mol" ? prev.amount.value : 0;
                contents[idx] = {
                  ...prev,
                  amount: { value: prevMol + moveMol, unit: "mol" },
                  volumeMl: (prev.volumeMl ?? 0) + moveVol,
                };
              } else {
                contents.push({
                  compoundId: c.compoundId,
                  amount: { value: moveMol, unit: "mol" },
                  concentration: c.concentration,
                  phase: c.phase,
                  volumeMl: moveVol,
                });
              }
            }
            // Heat transfer: receiving contents adopt the warmer of the two.
            const temperatureC = Math.max(i.temperatureC, from.temperatureC);
            return { ...i, contents, temperatureC };
          }
          return i;
        }),
      });
      return { ok: true, movedMl: Math.round(moved * 10) / 10 };
    },

    setTemperature: (instanceId, celsius) => {
      const item = findItem(instanceId);
      if (!item) return;
      commit();
      set({
        items: get().items.map((i) =>
          i.instanceId === instanceId ? { ...i, temperatureC: clampTemperature(i, celsius) } : i,
        ),
      });
    },

    adjustTemperature: (instanceId, deltaC) => {
      const item = findItem(instanceId);
      if (!item) return;
      get().setTemperature(instanceId, item.temperatureC + deltaC);
    },

    clearContents: (instanceId) => {
      const item = findItem(instanceId);
      if (!item) return;
      commit();
      set({
        items: get().items.map((i) =>
          i.instanceId === instanceId
            ? { ...i, contents: [], temperatureC: 25 }
            : i,
        ),
      });
    },

    clearWorkspace: () => {
      commit();
      set({ items: [], selectedId: null });
    },

    undo: () => {
      const { past, future, items } = get();
      if (past.length === 0) return;
      const prev = past[past.length - 1];
      set({
        past: past.slice(0, -1),
        future: [...future, snapshot(items)].slice(-HISTORY_LIMIT),
        items: prev.items,
        selectedId: null,
      });
    },

    redo: () => {
      const { past, future, items } = get();
      if (future.length === 0) return;
      const next = future[future.length - 1];
      set({
        future: future.slice(0, -1),
        past: [...past, snapshot(items)].slice(-HISTORY_LIMIT),
        items: next.items,
        selectedId: null,
      });
    },

    loadWorkspace: (ws) => {
      const restored = cloneItems(ws.items ?? []);
      commit();
      set({
        items: restored,
        selectedId: restored[0]?.instanceId ?? null,
        past: get().past.slice(-1),
        future: [],
      });
    },

    tutorialSeed: () => {
      commit();
      const items: LabItem[] = [
        {
          instanceId: "seed-beaker-a",
          equipmentId: "beaker",
          x: 24,
          y: 42,
          contents: [],
          temperatureC: 25,
          label: "Beaker A",
        },
        {
          instanceId: "seed-beaker-b",
          equipmentId: "beaker",
          x: 64,
          y: 42,
          contents: [],
          temperatureC: 25,
          label: "Beaker B",
        },
      ];
      set({ items, selectedId: "seed-beaker-a", past: [], future: [] });
    },

    getSnapshot: () => snapshot(get().items),
  };
});
