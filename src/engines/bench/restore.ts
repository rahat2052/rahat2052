/**
 * Reading a saved bench. A save can be old, edited by hand or damaged, so
 * whatever this lab cannot represent is dropped or brought back within its
 * limits. An intact save comes back unchanged.
 */
import type {
  LabContent,
  LabItem,
  LabWorkspace,
  OperationRecord,
  ReactionRun,
  TitrationLog,
} from "@/domain/types";
import { contentMoles } from "@/domain/chemical-management";
import { EQUIPMENT_BY_ID } from "@/data/equipment";
import { resolveSpecies } from "@/engines/chemistry/species";
import { AMBIENT_C, capacityOf, isEmpty, isUniform, liquidMl, mergeContents, stockMolarity, tidy } from "./contents";
import { describeOperation } from "./describe";
import { temperatureRange } from "./limits";

const PHASES: ReadonlySet<string> = new Set(["solid", "liquid", "aqueous", "gas"]);

const isPositive = (x: number | null | undefined): x is number => Number.isFinite(x) && x! > 0;
const isVolume = (x: number | undefined): x is number => x === 0 || isPositive(x);
const within = (x: number, min: number, max: number, fallback: number) =>
  Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;

/** One entry, or nothing when it is not a positive amount of a known chemical. */
function restoreEntry(saved: LabContent): LabContent[] {
  const rec = typeof saved?.compoundId === "string" ? resolveSpecies(saved.compoundId) : undefined;
  if (!rec || !saved.amount || !PHASES.has(saved.phase)) return [];
  const mol = contentMoles(saved, rec);
  if (!isPositive(mol)) return [];
  const entry = { ...saved };
  // "0.1 M in 50 mL" is an amount only together with its volume, so store the amount itself.
  if (entry.amount.unit === "M") entry.amount = { value: tidy(mol), unit: "mol" };
  if (!isPositive(stockMolarity(entry))) delete entry.concentration;
  if (!isVolume(entry.volumeMl)) delete entry.volumeMl;
  return [entry];
}

/** The latest reaction, if everything that went into it can still be read. */
function restoreRun(saved: ReactionRun | undefined): ReactionRun | undefined {
  const input = (saved?.input ?? []).flatMap(restoreEntry);
  if (!saved || input.length === 0 || input.length !== saved.input.length) return undefined;
  const start = saved.startTemperatureC;
  return Number.isFinite(start) && start >= 0 && start <= 100 ? { ...saved, input } : undefined;
}

/** More liquid than the vessel holds cannot be there. The amounts of substance are kept. */
function fitVolumes(contents: LabContent[], capacityMl: number): LabContent[] {
  const total = liquidMl(contents);
  if (total <= capacityMl) return contents;
  return contents.map((c) =>
    c.phase === "solid" ? c : { ...c, volumeMl: tidy(((c.volumeMl ?? 0) * capacityMl) / total) },
  );
}

function restoreItem(saved: LabItem, index: number): LabItem[] {
  if (!saved || !EQUIPMENT_BY_ID[saved.equipmentId]) return [];
  const entries = (saved.contents ?? []).flatMap(restoreEntry);
  const contents = fitVolumes(mergeContents([], entries), capacityOf(saved));
  const residue = (saved.residue ?? []).filter((r) => typeof r?.formula === "string" && isPositive(r.massG));
  const { minC, maxC } = temperatureRange(contents);
  const item: LabItem = {
    ...saved,
    instanceId: saved.instanceId || `restored-${index}`,
    x: within(saved.x, 1, 94, 12),
    y: within(saved.y, 4, 90, 30),
    contents,
    temperatureC: isEmpty({ contents, residue }) ? AMBIENT_C : within(saved.temperatureC, minC, maxC, AMBIENT_C),
  };
  if (residue.length > 0) item.residue = residue;
  else delete item.residue;
  if (isUniform(contents)) delete item.mixed;
  const run = contents.length > 0 ? restoreRun(saved.run) : undefined;
  if (run) item.run = run;
  else delete item.run;
  return [item];
}

function restoreTitration(saved: TitrationLog): TitrationLog | null {
  const points = (saved?.points ?? []).filter((p) => isVolume(p?.volumeMl) && Number.isFinite(p.ph));
  if (points.length === 0) return null;
  return { points, deliveredMl: isVolume(saved.deliveredMl) ? saved.deliveredMl : points.at(-1)!.volumeMl };
}

/** A notebook line is kept if it can still be read out. */
function isReadable(line: OperationRecord): boolean {
  try {
    return Number.isInteger(line.n) && Boolean(describeOperation(line, "en"));
  } catch {
    return false;
  }
}

export function restoreBench(saved: LabWorkspace): {
  items: LabItem[];
  titration: Record<string, TitrationLog>;
  log: OperationRecord[];
} {
  const ws = structuredClone(saved);
  const titration: Record<string, TitrationLog> = {};
  for (const [id, log] of Object.entries(ws.titration ?? {})) {
    const restored = restoreTitration(log);
    if (restored) titration[id] = restored;
  }
  return {
    items: (ws.items ?? []).flatMap(restoreItem),
    titration,
    log: (ws.log ?? []).filter(isReadable),
  };
}
