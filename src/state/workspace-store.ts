/**
 * Open-ended laboratory workspace — centralized state engine.
 *
 * One persistent bench: equipment placement, per-container contents,
 * transfers, heating/cooling, undo/redo, and snapshots for save/load.
 *
 * Whenever substances meet (adding a reagent, pouring, titrating, stirring,
 * filtering) the store calls the one execution function, `ChemistryEngine.execute`
 * (engines/chemistry/execute.ts), and writes its outcome back: products replace
 * reactants, gas leaves, the temperature changes. The results panel reads the
 * same outcome.
 */
import { create } from "zustand";
import type {
  EquipmentId,
  ExperimentInput,
  LabContent,
  LabItem,
  LabWorkspace,
  ReactionRun,
  TitrationLog,
  TitrationPoint,
} from "@/domain/types";
import {
  checkAddRequest,
  concentrationWarning,
  contentMassG,
  quantityToGrams,
  scaledContent,
  tidy,
  type AddRequest,
} from "@/domain/chemical-management";
import { EQUIPMENT_BY_ID, isContainer } from "@/data/equipment";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { ChemistryEngine } from "@/engines/chemistry/chemistry-engine";
import { parseIonCounts } from "@/engines/chemistry/ions";
import { resolveSpecies } from "@/engines/chemistry/species";
import {
  contentGrams,
  contentMoles,
  liquidMl,
  mergeContents,
  mixTemperature,
  splitContents,
} from "@/engines/chemistry/container";
import {
  engineInputFor,
  executeExperimentCached,
  type ExperimentOutcome,
} from "@/engines/chemistry/execute";

const HISTORY_LIMIT = 50;
/** Reagents come from the shelf at room temperature (°C). */
const ROOM_C = 25;
/** Narrow tools that take up liquid only; solids stay behind. */
const LIQUID_ONLY = new Set<EquipmentId>(["pipette", "dropper", "burette"]);

/* ------------------------------------------------------------------ */
/* Pure helpers (deterministic, unit-testable)                         */
/* ------------------------------------------------------------------ */

/** Liquid volume of a container's contents in mL (solids excluded). */
export function liquidVolumeMl(item: LabItem): number {
  return liquidMl(item.contents);
}

/**
 * Total mass in grams: solids via molar mass (any amount unit), neat
 * liquids via recorded density, aqueous solutions at ≈1 g/mL (dilute model).
 */
export function massG(item: LabItem): number {
  let total = 0;
  for (const c of item.contents) {
    const rec = resolveSpecies(c.compoundId);
    if (rec) total += contentMassG(c, rec);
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

/** Engine input for one container, built from its actual contents. */
export function buildWorkspaceInput(item: LabItem): ExperimentInput {
  return engineInputFor(item.contents, item.temperatureC);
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
 * conserved: what leaves the solution appears as solids. The vessel's total
 * liquid counts, since dissolved species may carry no volume of their own.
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
    // Solutes stay behind; a liquid itself (water) boils away with its volume.
    return c.phase === "aqueous"
      ? { ...c, volumeMl: round6((c.volumeMl ?? 0) * scale) }
      : scaledContent(c, resolveSpecies(c.compoundId), scale);
  });
  const waterNow = shrunk.reduce((a, c) => a + (c.phase !== "solid" ? (c.volumeMl ?? 0) : 0), 0);

  const out: LabContent[] = [];
  const crystals: Array<{ compoundId: string; grams: number }> = [];
  for (const c of shrunk) {
    if (c.phase !== "aqueous") {
      if (c.phase !== "solid" && (c.volumeMl ?? 0) <= 1e-6) continue;
      out.push(c);
      continue;
    }
    const rec = resolveSpecies(c.compoundId);
    const mol = contentMoles(c);
    const mm = rec?.molarMassGmol ?? 0;
    const sol = rec?.solubilityG100g ?? null;
    let excessMol = 0;
    if (waterNow <= 1e-6) {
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
    if (waterNow > 1e-6 && remain > 1e-12) {
      out.push({ ...c, amount: { value: round9(remain), unit: "mol" } });
    }
    // else: entry dropped — its solute mass moved into `crystals` (or it was empty)
  }

  for (const cr of crystals) {
    const idx = out.findIndex((x) => x.phase === "solid" && x.compoundId === cr.compoundId);
    if (idx >= 0) {
      const prev = out[idx];
      out[idx] = {
        ...prev,
        amount: { value: round6(contentGrams(prev) + cr.grams), unit: "g" },
      };
    } else {
      out.push({ compoundId: cr.compoundId, amount: { value: cr.grams, unit: "g" }, phase: "solid" });
    }
  }
  return out;
}

export interface AddSubstancePayload extends AddRequest {
  compoundId: string;
}

/** Outcome of a bench action; `error` explains why nothing was changed. */
export interface ActionResult {
  ok: boolean;
  error?: string;
  errorBn?: string;
  /** Non-blocking caution (e.g. concentration above recorded solubility). */
  warning?: string;
  /** What happened when the substances met (absent when nothing was mixed). */
  reaction?: ExperimentOutcome;
}

export interface TransferResult extends ActionResult {
  movedMl?: number;
}

/** Filtration result: liquid moved + insoluble residue left behind (Phase 4). */
export interface FilterResult extends TransferResult {
  residueG?: number;
}

/** Measured burette delivery with the flask's engine pH after the addition. */
export interface DeliverResult extends TransferResult {
  ph?: number;
}

const fail = (error: string, errorBn: string) => ({ ok: false as const, error, errorBn });
const ml = (x: number) => Math.round(x * 10) / 10;

/* ------------------------------------------------------------------ */
/* Mixing                                                              */
/* ------------------------------------------------------------------ */

const reactionIds = (o: ExperimentOutcome) => o.steps.map((s) => s.reactionId).join("|");

/** Same substances in the same amounts (up to rounding)? */
function sameComposition(a: LabContent[], b: LabContent[]): boolean {
  const amounts = new Map<string, number>();
  const add = (list: LabContent[], sign: 1 | -1) => {
    for (const c of list) {
      const key = `${c.compoundId}|${c.phase === "solid"}`;
      amounts.set(key, (amounts.get(key) ?? 0) + sign * contentMoles(c));
    }
  };
  add(a, 1);
  add(b, -1);
  // Water runs to several moles, so rounding there is larger.
  return [...amounts].every(([key, d]) => Math.abs(d) < (key.startsWith("h2o") ? 1e-6 : 1e-9));
}

/**
 * Put `added` into a container, let everything react, and return the updated
 * container together with what happened in this step.
 *
 * The report keeps growing while the same reaction continues (a titration, or
 * more of the same reagent), so its amounts cover everything that went in. It
 * starts afresh as soon as the sequence matters — for example when gas has
 * already escaped — because then the earlier mixture cannot be replayed.
 */
function mixInto(
  item: LabItem,
  added: LabContent[],
  addedTemperatureC: number,
): { item: LabItem; outcome: ExperimentOutcome } {
  const portion = { contents: added, temperatureC: addedTemperatureC };
  const mixture = mergeContents(item.contents, added);
  const startTemperatureC = mixTemperature(item, portion);
  const outcome = ChemistryEngine.execute(mixture, startTemperatureC);

  let state: Pick<LabItem, "contents" | "temperatureC"> = outcome;
  let run: ReactionRun | undefined =
    outcome.steps.length > 0
      ? { input: mixture, startTemperatureC }
      : item.run && { ...item.run, closed: true };

  if (item.run && !item.run.closed) {
    const before = executeExperimentCached(item.run.input, item.run.startTemperatureC);
    const input = mergeContents(item.run.input, added);
    const start = mixTemperature(
      { contents: item.run.input, temperatureC: item.run.startTemperatureC },
      portion,
    );
    const whole = executeExperimentCached(input, start);
    if (
      reactionIds(whole) === reactionIds(before) &&
      sameComposition(whole.contents, outcome.contents)
    ) {
      state = whole;
      run = { input, startTemperatureC: start };
    }
  }
  return {
    item: { ...item, contents: state.contents, temperatureC: state.temperatureC, run },
    outcome,
  };
}

/** Keep the last report, but let the next addition start a new one. */
const closeRun = (run: ReactionRun | undefined): ReactionRun | undefined =>
  run && { ...run, closed: true };

/** An ion of `formula` that more than one dissolved substance supplies. */
function ambiguousIon(contents: LabContent[], formula: string): string | null {
  const ionsOf = (f: string): Record<string, number> => {
    try {
      return parseIonCounts(f);
    } catch {
      return {};
    }
  };
  for (const ion of Object.keys(ionsOf(formula))) {
    const sources = contents.filter(
      (c) =>
        c.phase === "aqueous" && ionsOf(resolveSpecies(c.compoundId)?.formula ?? "")[ion] > 0,
    );
    if (sources.length > 1) return ion;
  }
  return null;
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
  /** With `react` the reagent is stirred in and any reaction carried out. */
  addSubstance: (
    instanceId: string,
    payload: AddSubstancePayload,
    options?: { react?: boolean },
  ) => ActionResult;
  /** Pour into another container (all of it, or `volumeMl`); the mixture reacts. */
  transfer: (fromId: string, toId: string, volumeMl?: number) => TransferResult;
  /** Stir a container: whatever in it can still react or dissolve does so. */
  mix: (instanceId: string) => ActionResult;
  filter: (sourceId: string, targetId: string) => FilterResult;
  deliverTitrant: (fromId: string, toId: string, mL: number) => DeliverResult;
  resetTitration: (flaskId: string) => void;
  setTemperature: (instanceId: string, celsius: number) => void;
  /** `continuing` marks later ticks of one steady heating: one undo step. */
  adjustTemperature: (instanceId: string, deltaC: number, continuing?: boolean) => void;
  clearContents: (instanceId: string) => void;
  clearWorkspace: () => void;
  undo: () => void;
  redo: () => void;
  loadWorkspace: (ws: LabWorkspace) => void;
  tutorialSeed: () => void;
  getSnapshot: () => LabWorkspace;
}

const PHASES = new Set<string>(["solid", "aqueous", "liquid", "gas"]);

/** The rows the engine can read, unchanged; the rest is dropped, never zeroed. */
function readableContents(rows: LabContent[] | undefined): LabContent[] {
  const contents: LabContent[] = [];
  for (const c of rows ?? []) {
    if (!c?.amount || !PHASES.has(c.phase) || !resolveSpecies(c.compoundId)) continue;
    if (!(contentMoles(c) > 0)) continue;
    const positive = (x: number) => Number.isFinite(x) && x > 0;
    const row = { ...c };
    if (row.concentration && !positive(row.concentration.value)) delete row.concentration;
    if (row.volumeMl !== undefined && (row.phase === "solid" || !positive(row.volumeMl))) {
      row.volumeMl = 0;
    }
    contents.push(row);
  }
  return contents;
}

/** The report of the last reaction, if everything that went in is still readable. */
function sanitizeRun(run: ReactionRun | undefined): ReactionRun | undefined {
  if (!run || !Array.isArray(run.input) || !Number.isFinite(run.startTemperatureC)) return undefined;
  const input = readableContents(run.input);
  return input.length > 0 && input.length === run.input.length ? { ...run, input } : undefined;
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
  const items: LabItem[] = [];
  for (const raw of cloneItems(ws.items ?? [])) {
    const equipment = raw && EQUIPMENT_BY_ID[raw.equipmentId];
    if (!equipment) continue;

    let contents = mergeContents([], readableContents(raw.contents));
    // Clamp total liquid volume to the vessel capacity (scale volumes only;
    // amounts — the exact quantities — are preserved).
    const cap = equipment.capacityMl ?? 0;
    const total = liquidMl(contents);
    if (cap > 0 && total > cap) {
      contents = contents.map((c) =>
        c.volumeMl ? { ...c, volumeMl: tidy((c.volumeMl * cap) / total) } : c,
      );
    }
    const residue = (raw.residue ?? []).filter(
      (r) => r && typeof r.formula === "string" && Number.isFinite(r.massG) && r.massG > 0,
    );
    const within = (x: number, min: number, max: number, fallback: number) =>
      Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
    items.push({
      ...raw,
      instanceId:
        typeof raw.instanceId === "string" && raw.instanceId
          ? raw.instanceId
          : `restored-${items.length}`,
      x: within(raw.x, 1, 94, 12),
      y: within(raw.y, 4, 90, 30),
      contents,
      temperatureC: within(raw.temperatureC, -50, 500, ROOM_C),
      residue: residue.length > 0 ? residue : undefined,
      run: contents.length > 0 ? sanitizeRun(raw.run) : undefined,
    });
  }
  return items;
}

/** Keep only finite titration points from restored data. */
function sanitizeTitration(titration: LabWorkspace["titration"]): Record<string, TitrationLog> {
  const out: Record<string, TitrationLog> = {};
  for (const [id, log] of Object.entries(titration ?? {})) {
    const points = (log?.points ?? []).filter(
      (pt) => pt && Number.isFinite(pt.volumeMl) && pt.volumeMl >= 0 && Number.isFinite(pt.ph),
    );
    if (points.length === 0) continue;
    out[id] = {
      points,
      deliveredMl:
        Number.isFinite(log.deliveredMl) && log.deliveredMl >= 0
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

/** A container after some of its contents left it; its last report is closed. */
function poured(item: LabItem, left: LabContent[]): LabItem {
  return { ...item, contents: left, run: left.length > 0 ? closeRun(item.run) : undefined };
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

  /** Undo and redo keep the selection as long as that item is on the bench. */
  const stillThere = (items: LabItem[]) =>
    items.some((i) => i.instanceId === get().selectedId) ? get().selectedId : null;

  /** Replace individual items by id; all others keep their identity. */
  const updateItems = (changes: Record<string, (item: LabItem) => LabItem>) =>
    set({ items: get().items.map((i) => changes[i.instanceId]?.(i) ?? i) });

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
        temperatureC: ROOM_C,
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
      updateItems({
        [instanceId]: (i) => ({
          ...i,
          x: Math.min(94, Math.max(1, x)),
          y: Math.min(90, Math.max(4, y)),
        }),
      });
    },

    select: (instanceId) => set({ selectedId: instanceId }),

    setLabel: (instanceId, label) => {
      commit();
      updateItems({ [instanceId]: (i) => ({ ...i, label }) });
    },

    addSubstance: (instanceId, payload, options) => {
      const item = findItem(instanceId);
      if (!item) return fail("Item not found", "আইটেমটি পাওয়া যায়নি");
      if (!isContainer(item.equipmentId)) {
        return fail("This equipment cannot hold substances", "এই সরঞ্জামে পদার্থ রাখা যায় না");
      }
      const rec = COMPOUND_BY_ID[payload.compoundId];
      if (!rec) {
        return fail(`Unknown chemical: ${payload.compoundId}`, `অজানা রসায়ন: ${payload.compoundId}`);
      }
      const problem = checkAddRequest(rec, payload);
      if (problem) return fail(problem.en, problem.bn);

      const { solidValue = 0, solidUnit = "g", concentrationM = 0, volumeMl = 0 } = payload;
      let content: LabContent;
      let warning: string | undefined;
      if (payload.mode === "solid") {
        content = {
          compoundId: rec.id,
          amount: { value: solidValue, unit: solidUnit },
          phase: "solid",
        };
      } else if (payload.mode === "solution") {
        warning = concentrationWarning(rec, concentrationM)?.en;
        content = {
          compoundId: rec.id,
          amount: { value: tidy((concentrationM * volumeMl) / 1000), unit: "mol" },
          concentration: { value: concentrationM, unit: "M" },
          phase: "aqueous",
          volumeMl,
        };
      } else {
        // Neat liquid: moles from the recorded density (g/mL) and molar mass.
        // Only indicators, trace solutions, fall back to ≈1 g/mL.
        const grams = volumeMl * (rec.densityGcm3 ?? 1);
        content = {
          compoundId: rec.id,
          amount: { value: tidy(rec.molarMassGmol ? grams / rec.molarMassGmol : 0), unit: "mol" },
          phase: "liquid",
          volumeMl,
        };
      }

      const cap = capacityOf(item);
      const solidMl =
        content.phase === "solid" && rec.densityGcm3
          ? (quantityToGrams(content.amount, rec) ?? 0) / rec.densityGcm3
          : 0;
      if (cap > 0 && solidMl > cap + 1e-9) {
        return fail(
          `Not enough space: that much ${rec.name} takes up ${ml(solidMl)} mL, more than the ${cap} mL vessel`,
          `পর্যাপ্ত জায়গা নেই: এতটা ${rec.nameBn ?? rec.name} ${ml(solidMl)} mL জায়গা নেয়, পাত্রটি ${cap} mL-এর`,
        );
      }
      const currentVol = liquidVolumeMl(item);
      const addedVol = content.phase === "solid" ? 0 : (content.volumeMl ?? 0);
      if (cap > 0 && currentVol + addedVol > cap + 1e-9) {
        const free = Math.max(0, ml(cap - currentVol));
        return fail(
          `Not enough space for ${ml(addedVol)} mL: ${free} mL free of ${cap} mL`,
          `${ml(addedVol)} mL-এর জন্য পর্যাপ্ত জায়গা নেই: ${cap} mL-এর মধ্যে ${free} mL খালি`,
        );
      }

      if (!options?.react) {
        commit();
        updateItems({
          [instanceId]: (i) => ({ ...i, contents: mergeContents(i.contents, [content]) }),
        });
        return { ok: true, warning };
      }
      // An empty vessel keeps the temperature the learner gave it.
      const shelfC = item.contents.length === 0 ? item.temperatureC : ROOM_C;
      const mixed = mixInto(item, [content], shelfC);
      commit();
      updateItems({ [instanceId]: () => mixed.item });
      return { ok: true, warning, reaction: mixed.outcome };
    },

    mix: (instanceId) => {
      const item = findItem(instanceId);
      if (!item) return fail("Item not found", "আইটেমটি পাওয়া যায়নি");
      if (!isContainer(item.equipmentId)) {
        return fail("Only containers can be stirred", "কেবল পাত্রের উপাদানই মেশানো যায়");
      }
      if (item.contents.length === 0) {
        return fail("Nothing to mix: the container is empty", "মেশানোর কিছু নেই: পাত্রটি খালি");
      }
      const outcome = ChemistryEngine.execute(item.contents, item.temperatureC);
      if (outcome.contents === item.contents) return { ok: true, reaction: outcome };
      commit();
      updateItems({
        [instanceId]: (i) => ({
          ...i,
          contents: outcome.contents,
          temperatureC: outcome.temperatureC,
          run:
            outcome.steps.length > 0
              ? { input: i.contents, startTemperatureC: i.temperatureC }
              : closeRun(i.run),
        }),
      });
      return { ok: true, reaction: outcome };
    },

    transfer: (fromId, toId, volumeMl) => {
      const from = findItem(fromId);
      const to = findItem(toId);
      if (!from || !to) return fail("Container not found", "পাত্রটি পাওয়া যায়নি");
      if (fromId === toId) {
        return fail("Cannot transfer into the same container", "একই পাত্রে ঢালা যায় না");
      }
      if (!isContainer(from.equipmentId) || !isContainer(to.equipmentId)) {
        return fail("Both items must be containers", "দুটি আইটেমই পাত্র হতে হবে");
      }
      const sourceVol = liquidVolumeMl(from);
      const liquidOnly = LIQUID_ONLY.has(from.equipmentId) || LIQUID_ONLY.has(to.equipmentId);
      if (from.contents.length === 0) {
        return fail("Source container is empty: nothing to pour", "উৎস পাত্রটি খালি: ঢালার কিছু নেই");
      }
      if (sourceVol <= 0 && liquidOnly) {
        return fail("Source container has no liquid to pour", "উৎস পাত্রে ঢালার মতো তরল নেই");
      }
      if (volumeMl !== undefined && sourceVol > 0) {
        if (!(volumeMl > 0) || !Number.isFinite(volumeMl)) {
          return fail("Volume must be greater than zero", "আয়তন শূন্যের বেশি হতে হবে");
        }
        if (volumeMl > sourceVol + 1e-9) {
          return fail(
            `Source holds only ${ml(sourceVol)} mL`,
            `উৎসে আছে মাত্র ${ml(sourceVol)} mL`,
          );
        }
      }
      const free = capacityOf(to) - liquidVolumeMl(to);
      if (sourceVol > 0 && free <= 1e-9) {
        return fail("Receiving container is full", "গ্রহণকারী পাত্রটি পূর্ণ");
      }
      if (volumeMl !== undefined && sourceVol > 0 && volumeMl > free + 1e-9) {
        return fail(
          `Receiving container has only ${ml(free)} mL free`,
          `গ্রহণকারী পাত্রে মাত্র ${ml(free)} mL জায়গা আছে`,
        );
      }

      // Without a volume everything goes, as far as the receiver can take it.
      const moved = Math.min(volumeMl ?? sourceVol, free, sourceVol);
      const fraction = sourceVol > 0 ? moved / sourceVol : 1;
      const { taken, left } = splitContents(from.contents, fraction, { solids: !liquidOnly });
      const mixed = mixInto(to, taken, from.temperatureC);
      commit();
      updateItems({
        [fromId]: (i) => poured(i, left),
        [toId]: () => mixed.item,
      });
      return { ok: true, movedMl: ml(moved), reaction: mixed.outcome };
    },

    setTemperature: (instanceId, celsius) => {
      const item = findItem(instanceId);
      if (!item || !Number.isFinite(celsius)) return;
      const temperatureC = clampTemperature(item, celsius);
      if (temperatureC === item.temperatureC) return;
      commit();
      updateItems({ [instanceId]: (i) => ({ ...i, temperatureC, run: closeRun(i.run) }) });
    },

    adjustTemperature: (instanceId, deltaC, continuing = false) => {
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
      if (!continuing) commit();
      updateItems({
        [instanceId]: (i) => ({ ...i, temperatureC: newT, contents, run: closeRun(i.run) }),
      });
    },

    /**
     * Filtration (Phase 4): solids stay in the source, everything dissolved
     * passes with the liquid. Reagents that have not been mixed yet react
     * first; a precipitate with several possible ion sources is refused with
     * an honest "not modeled" in that case, and nothing changes.
     */
    filter: (sourceId, targetId) => {
      const src = findItem(sourceId);
      const dst = findItem(targetId);
      if (!src || !dst) return fail("Container not found", "পাত্রটি পাওয়া যায়নি");
      if (sourceId === targetId) {
        return fail("Cannot filter into the same container", "একই পাত্রে ছেঁকা যায় না");
      }
      if (!isContainer(src.equipmentId) || !isContainer(dst.equipmentId)) {
        return fail("Both items must be containers", "দুটি আইটেমই পাত্র হতে হবে");
      }
      if (liquidVolumeMl(src) <= 0) {
        return fail("Source container has no liquid to filter", "উৎস পাত্রে ছাঁকার মতো তরল নেই");
      }
      const free = capacityOf(dst) - liquidVolumeMl(dst);
      if (free <= 1e-9) return fail("Receiving container is full", "গ্রহণকারী পাত্রটি পূর্ণ");

      const settled = ChemistryEngine.execute(src.contents, src.temperatureC);
      for (const step of settled.steps) {
        if (step.reactionType !== "precipitation") continue;
        const solid = step.products.find((p) => p.phase === "s")?.formula ?? "";
        const ion = ambiguousIon(src.contents, solid);
        if (ion) {
          return fail(
            `Not modeled: multiple sources of ${ion} — mixed precipitates are not separated automatically. Mix the contents first, then filter.`,
            `মডেল করা হয়নি: ${ion}-এর একাধিক উৎস — মিশ্র অবক্ষেপ স্বয়ংক্রিয়ভাবে আলাদা হয় না। আগে উপাদান মেশান, তারপর ছাঁকুন।`,
          );
        }
      }

      const residue = [...(src.residue ?? [])];
      const suspension: LabContent[] = [];
      for (const c of settled.contents) {
        if (!c.precipitate) {
          suspension.push(c);
          continue;
        }
        const formula = resolveSpecies(c.compoundId)?.formula ?? c.compoundId;
        const grams = Math.round(contentGrams(c) * 1000) / 1000;
        const i = residue.findIndex((r) => r.formula === formula);
        if (i >= 0) residue[i] = { formula, massG: tidy(residue[i].massG + grams) };
        else residue.push({ formula, massG: grams });
      }

      const srcVol = liquidMl(suspension);
      const moved = Math.min(srcVol, free);
      const { taken, left } = splitContents(suspension, moved / srcVol, { solids: false });
      const mixed = mixInto(dst, taken, settled.temperatureC);
      commit();
      updateItems({
        [sourceId]: (i) => ({
          ...poured(i, left),
          temperatureC: settled.temperatureC,
          ...(residue.length > 0 ? { residue } : {}),
        }),
        [targetId]: () => mixed.item,
      });
      return {
        ok: true,
        movedMl: ml(moved),
        residueG: Math.round(residue.reduce((a, r) => a + r.massG, 0) * 1e4) / 1e4,
        reaction: mixed.outcome,
      };
    },

    /**
     * Measured burette delivery (Phase 4): moves exactly `mL` of titrant and
     * records the pH of what is then in the flask as the next curve point.
     */
    deliverTitrant: (fromId, toId, mL) => {
      if (!(mL > 0)) return fail("Volume must be greater than zero", "আয়তন শূন্যের বেশি হতে হবে");
      const from = findItem(fromId);
      const to = findItem(toId);
      if (!from || !to) return fail("Container not found", "পাত্রটি পাওয়া যায়নি");
      if (fromId === toId) {
        return fail("Cannot deliver into the same container", "একই পাত্রে নিঃসরণ করা যায় না");
      }
      if (from.equipmentId !== "burette") {
        return fail("Deliver titrant from a burette.", "টাইট্র্যান্ট ব্যুরেট থেকে দিতে হবে।");
      }
      if (!isContainer(to.equipmentId)) {
        return fail("Receiving item is not a container.", "গ্রহণকারী আইটেমটি পাত্র নয়।");
      }
      const srcVol = liquidVolumeMl(from);
      if (srcVol < mL - 1e-9) {
        return fail(`Burette holds only ${ml(srcVol)} mL`, `ব্যুরেটে আছে মাত্র ${ml(srcVol)} mL`);
      }
      const free = capacityOf(to) - liquidVolumeMl(to);
      if (free < mL - 1e-9) {
        return fail(
          `Receiving vessel has only ${Math.max(0, ml(free))} mL free`,
          `গ্রহণকারী পাত্রে মাত্র ${Math.max(0, ml(free))} mL জায়গা আছে`,
        );
      }

      const prevLog = get().titration[toId];
      const points: TitrationPoint[] = [...(prevLog?.points ?? [])];
      if (points.length === 0) {
        const ph0 = enginePh(to);
        if (ph0 !== null) points.push({ volumeMl: 0, ph: ph0 });
      }

      const { taken, left } = splitContents(from.contents, mL / srcVol, { solids: false });
      const mixed = mixInto(to, taken, from.temperatureC);
      const phAfter = enginePh(mixed.item);
      const deliveredMl = ml((prevLog?.deliveredMl ?? 0) + mL);
      if (phAfter !== null) points.push({ volumeMl: deliveredMl, ph: phAfter });

      commit();
      updateItems({ [fromId]: (i) => poured(i, left), [toId]: () => mixed.item });
      set({ titration: { ...get().titration, [toId]: { points, deliveredMl } } });
      return { ok: true, movedMl: mL, ph: phAfter ?? undefined, reaction: mixed.outcome };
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
      updateItems({
        [instanceId]: (i) => ({
          ...i,
          contents: [],
          temperatureC: ROOM_C,
          residue: undefined,
          run: undefined,
        }),
      });
      get().resetTitration(instanceId);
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
        selectedId: stillThere(prev.items),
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
        selectedId: stillThere(next.items),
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
