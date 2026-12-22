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
  SimulationResult,
  SubstancePhase,
  TitrationLog,
  TitrationPoint,
} from "@/domain/types";
import { EQUIPMENT_BY_ID, isContainer } from "@/data/equipment";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import { ChemistryEngine } from "@/engines/chemistry/chemistry-engine";
import { parseIonCounts } from "@/engines/chemistry/ions";
import {
  allowedModes,
  concentrationWarning,
  contentMassG,
  contentMoles,
  isPositiveFinite,
  MAX_CONCENTRATION_M,
  MAX_MOLES,
  MAX_SOLID_GRAMS,
  MAX_VOLUME_ML,
  mergeContent,
  quantityToGrams,
  quantityToMoles,
  scaledContent,
  type SolidUnit,
} from "@/domain/chemical-management";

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

/**
 * Total mass in grams: solids via molar mass (any amount unit), neat
 * liquids via recorded density, aqueous stocks at ≈1 g/mL (dilute model).
 */
export function massG(item: LabItem): number {
  let total = 0;
  for (const c of item.contents) {
    const rec = COMPOUND_BY_ID[c.compoundId];
    if (!rec) continue;
    total += contentMassG(c, rec);
  }
  for (const r of item.residue ?? []) total += r.massG;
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

function snapshot(items: LabItem[], titration: Record<string, TitrationLog>): LabWorkspace {
  return { version: 1, items: cloneItems(items), titration: structuredClone(titration) };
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
        const rec = COMPOUND_BY_ID[c.compoundId];
        if (!rec) return false;
        const moles = contentMoles(c, rec);
        return moles !== null && Number.isFinite(moles) && moles > 0;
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

/** Content amount → moles (mol / mmol / g / mg / kg via the shared converter). */
function amountToMol(c: LabContent): number {
  return contentMoles(c, COMPOUND_BY_ID[c.compoundId]) ?? 0;
}

/** Engine pH for one item's current contents (null when not modeled). */
function enginePh(item: LabItem): number | null {
  try {
    // Centralized engine reads actual container contents — never hardcoded scripts
    if (item.contents.length === 0) return null;
    return ChemistryEngine.simulateFromContainer(item).ph?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * Evaporate `evapMl` from an open vessel's liquids (Phase 4): all liquid
 * volumes scale down proportionally (idealised water≈ aqueous volume), then
 * aqueous solutes beyond their sourced solubility (g/100 g water) — or ALL of
 * it once the solvent is gone — crystallise into solid contents. Mass is
 * conserved: what leaves the solution appears as solids.
 */
export function evaporateContents(contents: LabContent[], evapMl: number): LabContent[] {
  if (!(evapMl > 0)) return contents;
  const oldVol = contents.reduce((a, c) => a + (c.phase !== "solid" ? (c.volumeMl ?? 0) : 0), 0);
  if (oldVol <= 1e-9) return contents;
  const removed = Math.min(evapMl, oldVol);
  const scale = (oldVol - removed) / oldVol;
  const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
  const round9 = (x: number) => Math.round(x * 1e9) / 1e9;

  const shrunk = contents.map((c) => {
    if (c.phase === "solid") return c;
    if (c.phase === "aqueous") {
      // Solute moles stay: only the solvent leaves (crystallisation below
      // moves any excess into solids, conserving mass).
      return { ...c, volumeMl: round6((c.volumeMl ?? 0) * scale) };
    }
    // Neat liquids/gases: the substance itself evaporates, so its amount
    // scales down together with its volume.
    return scaledContent(c, COMPOUND_BY_ID[c.compoundId], scale);
  });
  const waterNow = shrunk.reduce((a, c) => a + (c.phase !== "solid" ? (c.volumeMl ?? 0) : 0), 0);

  const out: LabContent[] = [];
  const crystals: Array<{ compoundId: string; grams: number }> = [];
  for (const c of shrunk) {
    if (c.phase !== "aqueous") {
      if (!(c.phase === "solid") && (c.volumeMl ?? 0) <= 1e-6 && amountToMol(c) <= 1e-12) continue;
      out.push(c);
      continue;
    }
    const rec = COMPOUND_BY_ID[c.compoundId];
    const vol = c.volumeMl ?? 0;
    const mol = amountToMol(c);
    const mm = rec?.molarMassGmol ?? 0;
    const sol = rec?.solubilityG100g ?? null;
    let excessMol = 0;
    if (vol <= 1e-6) {
      excessMol = mol; // no solvent left → everything solidifies (no data needed)
    } else if (sol !== null && mm > 0) {
      const maxG = (sol * waterNow) / 100;
      const dissolvedG = mol * mm;
      if (dissolvedG > maxG + 1e-9) excessMol = (dissolvedG - maxG) / mm;
    }
    const remain = mol - excessMol;
    if (excessMol > 1e-12 && mm > 0) {
      crystals.push({ compoundId: c.compoundId, grams: round6(excessMol * mm) });
    }
    if (vol > 1e-6 && remain > 1e-12) {
      out.push({ ...c, amount: { value: round9(remain), unit: "mol" } });
    }
    // else: entry dropped — its solute mass moved into `crystals` (or it was empty)
  }

  for (const cr of crystals) {
    const idx = out.findIndex((x) => x.phase === "solid" && x.compoundId === cr.compoundId);
    if (idx >= 0) {
      const prev = out[idx];
      const prevG =
        prev.amount.unit === "g"
          ? prev.amount.value
          : prev.amount.unit === "mol"
            ? prev.amount.value * (COMPOUND_BY_ID[prev.compoundId]?.molarMassGmol ?? 0)
            : (prev.amount.value / 1000) * (COMPOUND_BY_ID[prev.compoundId]?.molarMassGmol ?? 0);
      out[idx] = { ...prev, amount: { value: round6(prevG + cr.grams), unit: "g" } };
    } else {
      out.push({ compoundId: cr.compoundId, amount: { value: cr.grams, unit: "g" }, phase: "solid" });
    }
  }
  return out;
}

export interface AddSubstancePayload {
  compoundId: string;
  /** solid = weighable; solution = molar stock; liquid = neat liquid (water etc.). */
  mode: "solid" | "solution" | "liquid";
  /** For solids. */
  solidValue?: number;
  solidUnit?: SolidUnit;
  /** For solutions. */
  concentrationM?: number;
  volumeMl?: number;
}

export interface AddSubstanceResult {
  ok: boolean;
  error?: string;
  /** Non-blocking caution (e.g. concentration above recorded solubility). */
  warning?: string;
}

export interface TransferResult {
  ok: boolean;
  movedMl?: number;
  error?: string;
}

/** Filtration result: liquid moved + insoluble residue left behind (Phase 4). */
export interface FilterResult extends TransferResult {
  residueG?: number;
}

/** Measured burette delivery with the flask's engine pH after the addition. */
export interface DeliverResult {
  ok: boolean;
  movedMl?: number;
  ph?: number;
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
  /** Titration logs per flask instance (Phase 4). */
  titration: Record<string, TitrationLog>;

  addEquipment: (equipmentId: EquipmentId, x?: number, y?: number) => string;
  removeItem: (instanceId: string) => void;
  moveItem: (instanceId: string, x: number, y: number) => void;
  select: (instanceId: string | null) => void;
  setLabel: (instanceId: string, label: string) => void;
  addSubstance: (instanceId: string, payload: AddSubstancePayload) => AddSubstanceResult;
  transfer: (fromId: string, toId: string) => TransferResult;
  filter: (sourceId: string, targetId: string) => FilterResult;
  deliverTitrant: (fromId: string, toId: string, mL: number) => DeliverResult;
  resetTitration: (flaskId: string) => void;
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

/**
 * Restoration hygiene (Phase 3): a saved workspace may be old, hand-edited
 * or corrupt. Unknown compounds, non-finite/non-positive amounts and
 * unresolvable quantities are dropped (never silently zeroed into the
 * engine), volumes are clamped to vessel capacity, and duplicate slots
 * are merged through the shared mole-conserving merge. Valid workspaces
 * (tutorial seeds, current saves) pass through unchanged.
 */
function sanitizeWorkspace(ws: LabWorkspace): LabItem[] {
  const validPhases = new Set(["solid", "aqueous", "liquid", "gas"]);
  const items: LabItem[] = [];
  for (const raw of ws.items ?? []) {
    if (!raw || typeof raw !== "object") continue;
    if (!EQUIPMENT_BY_ID[raw.equipmentId]) continue;
    let contents: LabContent[] = [];
    for (const c of raw.contents ?? []) {
      const rec = COMPOUND_BY_ID[c?.compoundId];
      if (!rec || !c?.amount || !validPhases.has(c.phase)) continue;
      if (!Number.isFinite(c.amount.value) || c.amount.value <= 0) continue;
      if (contentMoles(c, rec) === null) continue;
      const concentration =
        c.concentration &&
        Number.isFinite(c.concentration.value) &&
        c.concentration.value > 0 &&
        (c.concentration.unit === "M" || c.concentration.unit === "mM")
          ? c.concentration
          : undefined;
      const volumeMl =
        c.phase === "solid"
          ? 0
          : Number.isFinite(c.volumeMl) && (c.volumeMl ?? 0) > 0
            ? (c.volumeMl as number)
            : 0;
      contents = mergeContent(
        contents,
        {
          compoundId: rec.id,
          amount: c.amount,
          concentration,
          phase: c.phase,
          volumeMl: volumeMl > 0 ? volumeMl : undefined,
        },
        (id) => COMPOUND_BY_ID[id] ?? null,
      );
    }
    // Clamp total liquid volume to the vessel capacity (scale volumes only;
    // amounts — the exact quantities — are preserved).
    const cap = EQUIPMENT_BY_ID[raw.equipmentId]?.capacityMl ?? 0;
    const totalVol = contents.reduce(
      (a, c) => a + (c.phase !== "solid" ? (c.volumeMl ?? 0) : 0),
      0,
    );
    if (cap > 0 && totalVol > cap) {
      const f = cap / totalVol;
      contents = contents.map((c) =>
        c.phase === "solid"
          ? c
          : { ...c, volumeMl: Math.round((c.volumeMl ?? 0) * f * 1e6) / 1e6 },
      );
    }
    const residue = (raw.residue ?? [])
      .filter((r) => r && typeof r.formula === "string" && Number.isFinite(r.massG) && r.massG > 0)
      .map((r) => ({ formula: r.formula, massG: Math.round(r.massG * 1e4) / 1e4 }));
    items.push({
      instanceId: typeof raw.instanceId === "string" && raw.instanceId ? raw.instanceId : `restored-${items.length}`,
      equipmentId: raw.equipmentId,
      x: Number.isFinite(raw.x) ? Math.min(94, Math.max(1, raw.x)) : 12,
      y: Number.isFinite(raw.y) ? Math.min(90, Math.max(4, raw.y)) : 30,
      contents,
      temperatureC: Number.isFinite(raw.temperatureC)
        ? Math.min(500, Math.max(-50, raw.temperatureC))
        : 25,
      label: raw.label,
      residue: residue.length > 0 ? residue : undefined,
    });
  }
  return items;
}

/** Keep only finite titration points from restored data. */
function sanitizeTitration(
  titration: LabWorkspace["titration"],
): Record<string, TitrationLog> {
  const out: Record<string, TitrationLog> = {};
  for (const [id, log] of Object.entries(titration ?? {})) {
    const points = (log?.points ?? []).filter(
      (pt) => pt && Number.isFinite(pt.volumeMl) && pt.volumeMl >= 0 && Number.isFinite(pt.ph),
    );
    if (points.length === 0) continue;
    out[id] = {
      points,
      deliveredMl: Number.isFinite(log.deliveredMl) && log.deliveredMl >= 0
        ? log.deliveredMl
        : points[points.length - 1].volumeMl,
    };
  }
  return out;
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
    lastMoveGesture = { id: "", at: 0 };
    const { items, past, titration } = get();
    const nextPast = [...past, snapshot(items, titration)];
    set({
      past: nextPast.slice(-HISTORY_LIMIT),
      future: [],
    });
  };

  /**
   * Phase-7 audit fix: a single drag fires moveItem many times; without
   * coalescing each step pushed its own undo entry (dozens per gesture).
   * One gesture = one undo entry; any other mutation or undo/redo resets it.
   */
  let lastMoveGesture = { id: "", at: 0 };
  const resetMoveGesture = () => {
    lastMoveGesture = { id: "", at: 0 };
  };

  const findItem = (id: string) => get().items.find((i) => i.instanceId === id);

  return {
    items: [],
    past: [],
    future: [],
    selectedId: null,
    titration: {},

    addEquipment: (equipmentId, x, y) => {
      commit();
      const items = get().items;
      const n = items.length;
      const px = x ?? 12 + (n % 4) * 22;
      const py = y ?? 30 + Math.floor(n / 4) * 32;
      const instanceId = `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const rec = EQUIPMENT_BY_ID[equipmentId];
      // Phase-7 audit fix: a second beaker must not be labelled exactly like
      // the first — transfer/tool dropdowns would show duplicate names.
      let label = rec?.name;
      if (label) {
        const taken = new Set(items.map((i) => i.label));
        if (taken.has(label)) {
          let n = 2;
          while (taken.has(`${label} ${n}`)) n++;
          label = `${label} ${n}`;
        }
      }
      const item: LabItem = {
        instanceId,
        equipmentId,
        x: Math.min(92, Math.max(2, px)),
        y: Math.min(88, Math.max(6, py)),
        contents: [],
        temperatureC: 25,
        label,
      };
      set({ items: [...items, item], selectedId: instanceId });
      return instanceId;
    },

    removeItem: (instanceId) => {
      commit();
      const titration = { ...get().titration };
      delete titration[instanceId];
      set({
        items: get().items.filter((i) => i.instanceId !== instanceId),
        selectedId: get().selectedId === instanceId ? null : get().selectedId,
        titration,
      });
    },

    moveItem: (instanceId, x, y) => {
      // Dragging is frequent: commit once per gesture (Phase-7 audit fix).
      const item = findItem(instanceId);
      if (!item) return;
      if (Math.abs(item.x - x) < 0.5 && Math.abs(item.y - y) < 0.5) return;
      const now = Date.now();
      const continuation =
        lastMoveGesture.id === instanceId && now - lastMoveGesture.at < 1500;
      if (continuation) {
        // Same drag continuing: keep the single undo entry, drop redo branch.
        set({ future: [] });
      } else {
        commit();
      }
      lastMoveGesture = { id: instanceId, at: now };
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
      if (!allowedModes(rec).includes(payload.mode)) {
        return {
          ok: false,
          error: `${rec.name} cannot be added as a ${payload.mode} — pick a mode that suits this chemical.`,
        };
      }

      let content: LabContent;
      let warning: string | undefined;
      if (payload.mode === "solid") {
        const v = payload.solidValue ?? 0;
        const unit = payload.solidUnit ?? "g";
        if (!isPositiveFinite(v)) return { ok: false, error: "Amount must be greater than zero" };
        const grams = quantityToGrams({ value: v, unit }, rec);
        const moles = quantityToMoles({ value: v, unit }, rec);
        if (grams === null || moles === null) {
          return { ok: false, error: `Cannot convert ${v} ${unit} of ${rec.name}: molar mass unavailable` };
        }
        if (grams > MAX_SOLID_GRAMS || moles > MAX_MOLES) {
          return { ok: false, error: "Amount is implausibly large for a bench vessel" };
        }
        const cap0 = capacityOf(item);
        if (rec.densityGcm3 && cap0 > 0 && grams / rec.densityGcm3 > cap0 + 1e-9) {
          return {
            ok: false,
            error: `Not enough space: that much ${rec.name} would exceed the ${cap0} mL vessel at its recorded density`,
          };
        }
        content = {
          compoundId: rec.id,
          amount: { value: v, unit },
          phase: "solid",
        };
      } else if (payload.mode === "solution") {
        const m = payload.concentrationM ?? 0;
        const vol = payload.volumeMl ?? 0;
        if (!isPositiveFinite(m) || !isPositiveFinite(vol)) {
          return { ok: false, error: "Concentration and volume must be greater than zero" };
        }
        if (m > MAX_CONCENTRATION_M) {
          return {
            ok: false,
            error: `Concentration ${m} M is not physically attainable (limit ${MAX_CONCENTRATION_M} M)`,
          };
        }
        if (vol > MAX_VOLUME_ML || m * (vol / 1000) > MAX_MOLES) {
          return { ok: false, error: "Amount is implausibly large for a bench vessel" };
        }
        warning = concentrationWarning(rec, m) ?? undefined;
        content = {
          compoundId: rec.id,
          amount: { value: m * (vol / 1000), unit: "mol" },
          concentration: { value: m, unit: "M" },
          phase: "aqueous",
          volumeMl: vol,
        };
      } else {
        const vol = payload.volumeMl ?? 0;
        if (!isPositiveFinite(vol)) return { ok: false, error: "Volume must be greater than zero" };
        if (vol > MAX_VOLUME_ML) return { ok: false, error: "Volume is implausibly large for a bench vessel" };
        // Neat liquid: moles from the recorded density (g/mL) and molar
        // mass. Indicators are trace solutions, so only they may fall
        // back to ≈1 g/mL (their mole count is presentational).
        const density = rec.densityGcm3 ?? (rec.indicator ? 1 : null);
        if (density === null) {
          return { ok: false, error: `No recorded density for ${rec.name} — add it as a solution instead` };
        }
        if (!rec.molarMassGmol) {
          return { ok: false, error: `Molar mass unavailable for ${rec.name}` };
        }
        const moles = (vol * density) / rec.molarMassGmol;
        if (moles > MAX_MOLES) return { ok: false, error: "Amount is implausibly large for a bench vessel" };
        content = {
          compoundId: rec.id,
          amount: { value: Math.round(moles * 1e6) / 1e6, unit: "mol" },
          phase: "liquid",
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
        items: get().items.map((i) =>
          i.instanceId !== instanceId
            ? i
            : {
                ...i,
                contents: mergeContent(i.contents, content, (id) => COMPOUND_BY_ID[id] ?? null),
              },
        ),
      });
      return warning ? { ok: true, warning } : { ok: true };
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
              .map((c) =>
                c.phase === "solid" || (c.volumeMl ?? 0) <= 0
                  ? c
                  : scaledContent(c, COMPOUND_BY_ID[c.compoundId], 1 - fraction),
              )
              .filter((c) => c.phase === "solid" || (c.volumeMl ?? 0) > 1e-6);
            return { ...i, contents };
          }
          if (i.instanceId === toId) {
            let contents = i.contents;
            for (const c of liquids) {
              contents = mergeContent(
                contents,
                scaledContent(c, COMPOUND_BY_ID[c.compoundId], fraction),
                (id) => COMPOUND_BY_ID[id] ?? null,
              );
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
      const newT = clampTemperature(item, item.temperatureC + deltaC);
      // Open evaporation surfaces boil off while heated (Phase 4): modelled
      // rate ≈ 0.2 mL per °C applied; saturation crystallises the solute.
      const openVessel =
        item.equipmentId === "evaporating-dish" || item.equipmentId === "watch-glass";
      const evapMl =
        deltaC > 0 && openVessel
          ? Math.min(liquidVolumeMl(item), Math.round(deltaC * 0.2 * 100) / 100)
          : 0;
      const contents = evapMl > 0 ? evaporateContents(item.contents, evapMl) : item.contents;
      if (newT === item.temperatureC && contents === item.contents) return;
      commit();
      set({
        items: get().items.map((i) =>
          i.instanceId === instanceId ? { ...i, temperatureC: newT, contents } : i,
        ),
      });
    },

    /**
     * Filtration (Phase 4): the engine's precipitate is deducted ion-by-ion
     * from the source solution (unique source required — otherwise an honest
     * "not modeled" error), materialised as residue on the source, and the
     * clear liquid passes to the receiving vessel. Solids never move.
     */
    filter: (sourceId, targetId) => {
      const src = findItem(sourceId);
      const dst = findItem(targetId);
      if (!src || !dst) return { ok: false, error: "Container not found" };
      if (sourceId === targetId) return { ok: false, error: "Cannot filter into the same container" };
      if (!isContainer(src.equipmentId) || !isContainer(dst.equipmentId)) {
        return { ok: false, error: "Both items must be containers" };
      }
      const srcVol0 = liquidContents(src).reduce((a, c) => a + (c.volumeMl ?? 0), 0);
      if (srcVol0 <= 0) return { ok: false, error: "Source container has no liquid to filter" };
      const free = capacityOf(dst) - liquidVolumeMl(dst);
      if (free <= 0) return { ok: false, error: "Receiving container is full" };

      // Centralized engine reads actual container contents — same result the panel shows.
      let res: SimulationResult | null = null;
      try {
        if (src.contents.length > 0) res = ChemistryEngine.simulateFromContainer(src);
      } catch {
        res = null;
      }
      const precip = res?.observations.find((o) => o.key.startsWith("precipitate-"));

      let contents = src.contents;
      let residue = [...(src.residue ?? [])];
      let precipG = 0;

      if (precip) {
        const formula = String(precip.params?.formula ?? "");
        const precipMol = Number(precip.params?.moles);
        precipG = Number(precip.params?.massG);
        if (!formula || !(precipMol > 0) || !(precipG > 0)) {
          return { ok: false, error: "Precipitate amount is not modeled — nothing was changed." };
        }
        let pIons: Record<string, number>;
        try {
          pIons = parseIonCounts(formula);
        } catch {
          return { ok: false, error: `Not modeled: cannot parse precipitate ${formula}.` };
        }
        const plan = new Map<number, number>();
        for (const [ion, cnt] of Object.entries(pIons)) {
          const need = precipMol * cnt;
          const cands: Array<{ idx: number; per: number }> = [];
          contents.forEach((c, idx) => {
            if (c.phase !== "aqueous") return;
            const rec = COMPOUND_BY_ID[c.compoundId];
            if (!rec) return;
            let ic: Record<string, number>;
            try {
              ic = parseIonCounts(rec.formula);
            } catch {
              return;
            }
            const per = ic[ion] ?? 0;
            if (per > 0) cands.push({ idx, per });
          });
          if (cands.length === 0) {
            return { ok: false, error: `Not modeled: no source of ${ion} in the vessel.` };
          }
          if (cands.length > 1) {
            return {
              ok: false,
              error: `Not modeled: multiple sources of ${ion} — mixed precipitates are not separated automatically.`,
            };
          }
          const { idx, per } = cands[0];
          const avail = amountToMol(contents[idx]);
          const take = need / per;
          if (avail < take - 1e-9) {
            return { ok: false, error: "Not modeled: contents changed since the reaction ran." };
          }
          plan.set(idx, (plan.get(idx) ?? 0) + take);
        }
        contents = contents
          .map((c, idx) => {
            const take = plan.get(idx);
            if (!take) return c;
            const mol = amountToMol(c);
            const remain = Math.round((mol - take) * 1e9) / 1e9;
            const vol = c.volumeMl ?? 0;
            if (remain > 1e-9) return { ...c, amount: { value: remain, unit: "mol" as const } };
            if (vol > 1e-6) {
              // Solute fully precipitated: the solvent water stays and passes on.
              return {
                compoundId: "h2o",
                amount: {
                  // vol is mL of water (≈ grams): moles = grams / M(H2O).
                  value: Math.round((vol / (COMPOUND_BY_ID.h2o?.molarMassGmol ?? 18.01528)) * 1e9) / 1e9,
                  unit: "mol" as const,
                },
                phase: "liquid" as const,
                volumeMl: vol,
              };
            }
            return null;
          })
          .filter((c): c is LabContent => c !== null);
        const rIdx = residue.findIndex((r) => r.formula === formula);
        if (rIdx >= 0) {
          residue = residue.map((r, i) =>
            i === rIdx ? { ...r, massG: Math.round((r.massG + precipG) * 1e4) / 1e4 } : r,
          );
        } else {
          residue = [...residue, { formula, massG: precipG }];
        }
      }

      // Move the filtrate (liquid) over; solids and residue stay in the source.
      const liquids = contents.filter((c) => c.phase !== "solid" && (c.volumeMl ?? 0) > 0);
      const srcVol = liquids.reduce((a, c) => a + (c.volumeMl ?? 0), 0);
      const moved = Math.min(srcVol, free);
      const fraction = srcVol > 0 ? moved / srcVol : 0;

      commit();
      set({
        items: get().items.map((i) => {
          if (i.instanceId === sourceId) {
            const nextContents = contents
              .map((c) =>
                c.phase === "solid" || (c.volumeMl ?? 0) <= 0
                  ? c
                  : scaledContent(c, COMPOUND_BY_ID[c.compoundId], 1 - fraction),
              )
              .filter((c) => c.phase === "solid" || (c.volumeMl ?? 0) > 1e-6);
            return { ...i, contents: nextContents, residue };
          }
          if (i.instanceId === targetId) {
            let dstContents = i.contents;
            for (const c of liquids) {
              const slice = scaledContent(c, COMPOUND_BY_ID[c.compoundId], fraction);
              if ((slice.volumeMl ?? 0) <= 1e-9 && amountToMol(slice) <= 1e-12) continue;
              dstContents = mergeContent(dstContents, slice, (id) => COMPOUND_BY_ID[id] ?? null);
            }
            return { ...i, contents: dstContents, temperatureC: Math.max(i.temperatureC, src.temperatureC) };
          }
          return i;
        }),
      });
      return {
        ok: true,
        movedMl: Math.round(moved * 10) / 10,
        residueG: Math.round(residue.reduce((a, r) => a + r.massG, 0) * 1e4) / 1e4,
      };
    },

    /**
     * Measured burette delivery (Phase 4): moves exactly `mL` of titrant,
     * records the flask's engine pH as the next titration-curve point.
     */
    deliverTitrant: (fromId, toId, mL) => {
      if (!(mL > 0)) return { ok: false, error: "Volume must be greater than zero" };
      const from = findItem(fromId);
      const to = findItem(toId);
      if (!from || !to) return { ok: false, error: "Container not found" };
      if (fromId === toId) return { ok: false, error: "Cannot deliver into the same container" };
      if (from.equipmentId !== "burette") {
        return { ok: false, error: "Deliver titrant from a burette." };
      }
      if (!isContainer(to.equipmentId)) {
        return { ok: false, error: "Receiving item is not a container." };
      }
      const liquids = liquidContents(from);
      const srcVol = liquids.reduce((a, c) => a + (c.volumeMl ?? 0), 0);
      if (srcVol < mL - 1e-9) {
        return { ok: false, error: `Burette holds only ${Math.round(srcVol * 10) / 10} mL` };
      }
      const free = capacityOf(to) - liquidVolumeMl(to);
      if (free < mL - 1e-9) {
        return {
          ok: false,
          error: `Receiving vessel has only ${Math.max(0, Math.round(free * 10) / 10)} mL free`,
        };
      }

      const prevLog = get().titration[toId];
      const points: TitrationPoint[] = [...(prevLog?.points ?? [])];
      if (points.length === 0) {
        const ph0 = enginePh(to);
        if (ph0 !== null) points.push({ volumeMl: 0, ph: ph0 });
      }

      const fraction = mL / srcVol;
      const fromContents = from.contents.map((c) =>
        c.phase === "solid" || (c.volumeMl ?? 0) <= 0
          ? c
          : scaledContent(c, COMPOUND_BY_ID[c.compoundId], 1 - fraction),
      ).filter((c) => c.phase === "solid" || (c.volumeMl ?? 0) > 1e-6);

      let toContents = to.contents;
      for (const c of liquids) {
        const slice = scaledContent(c, COMPOUND_BY_ID[c.compoundId], fraction);
        if ((slice.volumeMl ?? 0) <= 1e-9 && amountToMol(slice) <= 1e-12) continue;
        toContents = mergeContent(toContents, slice, (id) => COMPOUND_BY_ID[id] ?? null);
      }
      const newTo: LabItem = {
        ...to,
        contents: toContents,
        temperatureC: Math.max(to.temperatureC, from.temperatureC),
      };
      const phAfter = enginePh(newTo);
      const deliveredMl = Math.round(((prevLog?.deliveredMl ?? 0) + mL) * 10) / 10;
      if (phAfter !== null) points.push({ volumeMl: deliveredMl, ph: phAfter });

      commit();
      set({
        items: get().items.map((i) =>
          i.instanceId === fromId
            ? { ...i, contents: fromContents }
            : i.instanceId === toId
              ? newTo
              : i,
        ),
        titration: { ...get().titration, [toId]: { points, deliveredMl } },
      });
      return { ok: true, movedMl: mL, ph: phAfter ?? undefined };
    },

    resetTitration: (flaskId) => {
      const titration = { ...get().titration };
      delete titration[flaskId];
      set({ titration });
    },

    clearContents: (instanceId) => {
      const item = findItem(instanceId);
      if (!item) return;
      commit();
      const titration = { ...get().titration };
      delete titration[instanceId];
      set({
        items: get().items.map((i) =>
          i.instanceId === instanceId
            ? { ...i, contents: [], residue: undefined, temperatureC: 25 }
            : i,
        ),
        titration,
      });
    },

    clearWorkspace: () => {
      commit();
      set({ items: [], selectedId: null, titration: {} });
    },

    undo: () => {
      const { past, future, items, titration } = get();
      if (past.length === 0) return;
      resetMoveGesture();
      const prev = past[past.length - 1];
      set({
        past: past.slice(0, -1),
        future: [...future, snapshot(items, titration)].slice(-HISTORY_LIMIT),
        items: prev.items,
        titration: prev.titration ?? {},
        selectedId: null,
      });
    },

    redo: () => {
      const { past, future, items, titration } = get();
      if (future.length === 0) return;
      resetMoveGesture();
      const next = future[future.length - 1];
      set({
        future: future.slice(0, -1),
        past: [...past, snapshot(items, titration)].slice(-HISTORY_LIMIT),
        items: next.items,
        titration: next.titration ?? {},
        selectedId: null,
      });
    },

    loadWorkspace: (ws) => {
      const restored = sanitizeWorkspace(ws);
      commit();
      set({
        items: restored,
        titration: sanitizeTitration(ws.titration),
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

    getSnapshot: () => snapshot(get().items, get().titration),
  };
});
