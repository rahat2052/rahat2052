/**
 * Laboratory operations: add, pour, combine, stir, measure, heat, cool, filter,
 * titrate, empty.
 *
 * `performOperation` takes the bench as it is and one operation, and returns
 * the bench afterwards or a refusal. It is pure: a refused operation leaves the
 * input untouched, and the same operation on the same bench always gives the
 * same result. The store adds undo and the notebook on top.
 *
 * Operations move matter and heat. They do not run reactions: contents stay the
 * substances that were put in, and reaction results are the chemistry engine's
 * reading of them. The one exception predates this module: filtration takes the
 * engine's precipitate out of the liquid.
 */
import type {
  LabContent,
  LabItem,
  LabOperation,
  OperationOutcome,
  SimulationResult,
  TitrationLog,
  TitrationPoint,
} from "@/domain/types";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { isContainer } from "@/data/equipment";
import { ChemistryEngine } from "@/engines/chemistry/chemistry-engine";
import { parseIonCounts } from "@/engines/chemistry/ions";
import { formatC, formatMl } from "./format";
import {
  AMBIENT_C,
  TRACE_ML,
  amountToG,
  amountToMol,
  capacityOf,
  dissolveSolids,
  evaporateContents,
  evenOut,
  exactMassG,
  freeVolumeMl,
  isEmpty,
  isUniform,
  liquidMl,
  liquidVolumeMl,
  massG,
  mergeContents,
  mergeResidue,
  mixTemperatureC,
  solidVolumeMl,
  splitLiquid,
  tidy,
  waterEntry,
} from "./contents";
import {
  checkVolume,
  contentFromShelf,
  isOpenDish,
  readVolume,
  refuse,
  supports,
  temperatureRange,
  type Refusal,
} from "./limits";

/** Liquid an open dish loses per °C of heating applied (teaching rate, not a measured one). */
const EVAPORATION_ML_PER_C = 0.2;

export interface BenchState {
  items: LabItem[];
  titration: Record<string, TitrationLog>;
}

export type OperationResult = { ok: true; state: BenchState; outcome: OperationOutcome } | Refusal;

/* ------------------------------------------------------------------ */
/* Shared steps                                                        */
/* ------------------------------------------------------------------ */

const gone = () => refuse("That container is no longer on the bench.", "পাত্রটি আর বেঞ্চে নেই।");

function findContainer(state: BenchState, id: string): { ok: true; item: LabItem } | Refusal {
  const item = state.items.find((i) => i.instanceId === id);
  if (!item) return gone();
  if (!isContainer(item.equipmentId)) {
    return refuse("This equipment cannot hold substances.", "এই সরঞ্জামে পদার্থ রাখা যায় না।");
  }
  return { ok: true, item };
}

function findPair(
  state: BenchState,
  fromId: string,
  toId: string,
): { ok: true; from: LabItem; to: LabItem } | Refusal {
  if (!fromId || !toId) {
    return refuse("Choose a source and a receiving container.", "উৎস ও গ্রহণকারী পাত্র বেছে নিন।");
  }
  const from = state.items.find((i) => i.instanceId === fromId);
  const to = state.items.find((i) => i.instanceId === toId);
  if (!from || !to) return gone();
  if (fromId === toId) return refuse("Choose two different containers.", "দুটি আলাদা পাত্র বেছে নিন।");
  if (!isContainer(from.equipmentId) || !isContainer(to.equipmentId)) {
    return refuse("Both items must be containers.", "দুটিই তরল রাখার পাত্র হতে হবে।");
  }
  return { ok: true, from, to };
}

interface Change {
  contents: LabContent[];
  residue?: LabItem["residue"];
  temperatureC?: number;
  mixed?: boolean;
}

/** The item with new contents. An emptied vessel is clean and at room temperature. */
function withContents(item: LabItem, change: Change): LabItem {
  const next: LabItem = { ...item, contents: change.contents };
  const residue = "residue" in change ? change.residue : item.residue;
  if (residue?.length) next.residue = residue;
  else delete next.residue;
  next.temperatureC = isEmpty(next) ? AMBIENT_C : (change.temperatureC ?? item.temperatureC);
  if (change.mixed === undefined || isUniform(next.contents)) delete next.mixed;
  else next.mixed = change.mixed;
  return next;
}

/** Put changed items back. A flask that ends up empty loses its titration log. */
function replace(state: BenchState, ...changed: LabItem[]): BenchState {
  const byId = new Map(changed.map((i) => [i.instanceId, i]));
  let titration = state.titration;
  for (const item of changed) {
    if (!isEmpty(item) || !(item.instanceId in titration)) continue;
    titration = { ...titration };
    delete titration[item.instanceId];
  }
  return { items: state.items.map((i) => byId.get(i.instanceId) ?? i), titration };
}

function reading(item: LabItem): Pick<OperationOutcome, "volumeMl" | "massG" | "temperatureC"> {
  return { volumeMl: liquidVolumeMl(item), massG: massG(item), temperatureC: item.temperatureC };
}

/**
 * Let `portion` run into `to`: contents merge, heat balances, and the result
 * needs stirring unless there is only one thing in the vessel.
 */
function receive(
  to: LabItem,
  portion: { contents: LabContent[]; residue?: LabItem["residue"]; temperatureC: number; mixed?: boolean },
): LabItem {
  const wasEmpty = isEmpty(to);
  return withContents(to, {
    contents: mergeContents(to.contents, portion.contents),
    residue: mergeResidue(to.residue ?? [], portion.residue ?? []),
    temperatureC: mixTemperatureC(to, portion),
    mixed: wasEmpty ? (portion.mixed ?? true) : false,
  });
}

/** Pour an already checked volume from one container into another. */
function pour(from: LabItem, to: LabItem, volumeMl: number): { from: LabItem; to: LabItem; pouredMl: number } {
  const { poured, left, pouredMl } = splitLiquid(from.contents, volumeMl);
  return {
    from: withContents(from, { contents: left, mixed: from.mixed }),
    to: receive(to, { contents: poured, temperatureC: from.temperatureC, mixed: from.mixed }),
    pouredMl,
  };
}

/** What the central chemistry engine makes of a container's actual contents. */
function engineResult(item: LabItem): SimulationResult | null {
  if (item.contents.length === 0) return null;
  try {
    return ChemistryEngine.simulateFromContainer(item);
  } catch {
    return null;
  }
}

/** Engine pH of a container (null when not modeled). */
const enginePh = (item: LabItem): number | null => engineResult(item)?.ph?.value ?? null;

const full = () => refuse("The receiving container is full.", "গ্রহণকারী পাত্রটি পূর্ণ।");

/* ------------------------------------------------------------------ */
/* Operations                                                          */
/* ------------------------------------------------------------------ */

function add(state: BenchState, op: Extract<LabOperation, { kind: "add" }>): OperationResult {
  const found = findContainer(state, op.itemId);
  if (!found.ok) return found;
  const { item } = found;
  if (!op.substance.compoundId) return refuse("Choose a chemical first.", "প্রথমে একটি রাসায়নিক বেছে নিন।");
  const rec = COMPOUND_BY_ID[op.substance.compoundId];
  if (!rec) {
    return refuse(`Unknown chemical: ${op.substance.compoundId}`, `অজানা রাসায়নিক: ${op.substance.compoundId}`);
  }
  const shelf = contentFromShelf(rec, op.substance);
  if (!shelf.ok) return shelf;
  const { content, caution } = shelf;

  if (content.phase === "solid" && !supports(item, "solids")) {
    return refuse(
      "Solids cannot go into this vessel. Dissolve them in a beaker first.",
      "এই পাত্রে কঠিন পদার্থ দেওয়া যায় না। আগে বিকারে দ্রবীভূত করুন।",
    );
  }
  const needs = content.phase === "solid" ? solidVolumeMl({ contents: [content] }) : (content.volumeMl ?? 0);
  const free = freeVolumeMl(item);
  if (needs > free + 1e-9) {
    return refuse(
      `Not enough space: this needs ${formatMl(needs)} mL and ${formatMl(free)} of ${capacityOf(item)} mL is free.`,
      `জায়গা নেই: লাগবে ${formatMl(needs)} mL, খালি আছে ${capacityOf(item)} mL-এর মধ্যে ${formatMl(free)} mL।`,
    );
  }
  const next = receive(item, { contents: [content], temperatureC: AMBIENT_C });
  return {
    ok: true,
    state: replace(state, next),
    outcome: { ...reading(next), ...(caution ? { warning: caution.en, warningBn: caution.bn } : {}) },
  };
}

function transfer(state: BenchState, op: Extract<LabOperation, { kind: "transfer" }>): OperationResult {
  const pair = findPair(state, op.fromId, op.toId);
  if (!pair.ok) return pair;
  const { from, to } = pair;
  const available = liquidVolumeMl(from);
  if (available <= TRACE_ML) {
    return refuse("The source container has no liquid to pour.", "উৎস পাত্রে ঢালার মতো তরল নেই।");
  }
  const free = freeVolumeMl(to);
  if (free <= TRACE_ML) return full();

  let volumeMl = Math.min(available, free);
  if (op.volumeMl !== undefined) {
    const bad = checkVolume(op.volumeMl);
    if (bad) return bad;
    if (op.volumeMl > available + 1e-9) {
      return refuse(
        `Only ${formatMl(available)} mL is available to pour.`,
        `ঢালার মতো আছে মাত্র ${formatMl(available)} mL।`,
      );
    }
    if (op.volumeMl > free + 1e-9) {
      return refuse(
        `Only ${formatMl(free)} mL more fits in the receiving container.`,
        `গ্রহণকারী পাত্রে আর মাত্র ${formatMl(free)} mL ধরবে।`,
      );
    }
    volumeMl = Math.min(op.volumeMl, volumeMl);
  }
  const poured = pour(from, to, volumeMl);
  return {
    ok: true,
    state: replace(state, poured.from, poured.to),
    outcome: { ...reading(poured.to), movedMl: poured.pouredMl },
  };
}

function combine(state: BenchState, op: Extract<LabOperation, { kind: "combine" }>): OperationResult {
  const pair = findPair(state, op.fromId, op.toId);
  if (!pair.ok) return pair;
  const { from, to } = pair;
  if (isEmpty(from)) {
    return refuse("The source container is empty, so there is nothing to combine.", "উৎস পাত্রটি খালি, একত্র করার কিছু নেই।");
  }
  const solids = from.contents.filter((c) => c.phase === "solid");
  const residue = from.residue ?? [];
  if ((solids.length > 0 || residue.length > 0) && !supports(to, "solids")) {
    return refuse(
      "The receiving vessel cannot take solids. Pour only the liquid, or choose a beaker.",
      "গ্রহণকারী পাত্রে কঠিন পদার্থ দেওয়া যায় না। শুধু তরল ঢালুন, অথবা একটি বিকার বেছে নিন।",
    );
  }
  const movedMl = liquidVolumeMl(from);
  const needs = tidy(movedMl + solidVolumeMl(from));
  const free = freeVolumeMl(to);
  if (needs > free + 1e-9) {
    return refuse(
      `Everything together needs ${formatMl(needs)} mL, but only ${formatMl(free)} mL is free. Nothing was moved.`,
      `সব মিলিয়ে ${formatMl(needs)} mL জায়গা লাগবে, কিন্তু খালি আছে মাত্র ${formatMl(free)} mL। কিছুই সরানো হয়নি।`,
    );
  }
  const nextTo = receive(to, from);
  const nextFrom = withContents(from, { contents: [], residue: [] });
  const movedSolidG = tidy(
    solids.reduce((sum, c) => sum + amountToG(c), 0) + residue.reduce((sum, r) => sum + r.massG, 0),
  );
  return {
    ok: true,
    state: replace(state, nextFrom, nextTo),
    outcome: { ...reading(nextTo), movedMl, ...(movedSolidG > 0 ? { movedSolidG } : {}) },
  };
}

function stir(state: BenchState, op: Extract<LabOperation, { kind: "stir" }>): OperationResult {
  const found = findContainer(state, op.itemId);
  if (!found.ok) return found;
  const { item } = found;
  if (!supports(item, "stir")) {
    return refuse(
      "This vessel is too narrow to stir in. Use a beaker, flask or test tube.",
      "এই পাত্রটি নাড়ার জন্য খুব সরু। বিকার, ফ্লাস্ক বা টেস্ট টিউব ব্যবহার করুন।",
    );
  }
  if (liquidVolumeMl(item) <= TRACE_ML) {
    return refuse(
      "There is no liquid to stir. Add water or a solution first.",
      "নাড়ার মতো তরল নেই। আগে পানি বা দ্রবণ যোগ করুন।",
    );
  }
  const { contents, dissolved, undissolved } = dissolveSolids(item.contents);
  const next = withContents(item, { contents, mixed: true });
  return { ok: true, state: replace(state, next), outcome: { ...reading(next), dissolved, undissolved } };
}

function measure(state: BenchState, op: Extract<LabOperation, { kind: "measure" }>): OperationResult {
  const found = findContainer(state, op.itemId);
  if (!found.ok) return found;
  const read = readVolume(found.item);
  if (!read.ok) return read;
  return { ok: true, state, outcome: { reading: read.reading } };
}

/** A container whose temperature can be changed, or why it cannot. */
function findHeatable(state: BenchState, itemId: string): { ok: true; item: LabItem } | Refusal {
  const found = findContainer(state, itemId);
  if (!found.ok) return found;
  if (!supports(found.item, "heat")) {
    return refuse(
      "Measuring glassware is not heated or cooled: it would lose its calibration. Pour the liquid into a beaker or flask first.",
      "মাপার কাচপাত্র গরম বা ঠান্ডা করা হয় না, এতে মাপ নষ্ট হয়। আগে তরলটি বিকার বা ফ্লাস্কে ঢালুন।",
    );
  }
  if (isEmpty(found.item)) {
    return refuse(
      "This container is empty. Add something before heating or cooling it.",
      "পাত্রটি খালি। গরম বা ঠান্ডা করার আগে কিছু যোগ করুন।",
    );
  }
  return found;
}

function changeTemperature(state: BenchState, itemId: string, deltaC: number): OperationResult {
  const found = findHeatable(state, itemId);
  if (!found.ok) return found;
  const { item } = found;
  if (!Number.isFinite(deltaC) || deltaC === 0) {
    return refuse("Enter how many degrees to heat or cool by.", "কত ডিগ্রি গরম বা ঠান্ডা করবেন তা লিখুন।");
  }
  const { minC, maxC } = temperatureRange(item.contents);
  const target = tidy(Math.min(maxC, Math.max(minC, item.temperatureC + deltaC)));
  const contents =
    deltaC > 0 && isOpenDish(item)
      ? evaporateContents(item.contents, tidy(deltaC * EVAPORATION_ML_PER_C))
      : item.contents;
  if (target === item.temperatureC && contents === item.contents) {
    return deltaC > 0
      ? refuse(
          `Already at ${formatC(maxC)} °C, the highest temperature this lab supports for these contents.`,
          `ইতিমধ্যে ${formatC(maxC)} °C, এই উপাদানের জন্য এই ল্যাবে সর্বোচ্চ তাপমাত্রা।`,
        )
      : refuse(
          `Already at ${formatC(minC)} °C, the lowest temperature this lab supports for these contents.`,
          `ইতিমধ্যে ${formatC(minC)} °C, এই উপাদানের জন্য এই ল্যাবে সর্বনিম্ন তাপমাত্রা।`,
        );
  }
  const next = withContents(item, { contents, temperatureC: target, mixed: item.mixed });
  const evaporatedMl = tidy(liquidVolumeMl(item) - liquidVolumeMl(next));
  return {
    ok: true,
    state: replace(state, next),
    outcome: {
      ...reading(next),
      ...(evaporatedMl > 0
        ? { evaporatedMl, evaporatedG: tidy(exactMassG(item) - exactMassG(next)) }
        : {}),
    },
  };
}

function setTemperature(
  state: BenchState,
  op: Extract<LabOperation, { kind: "set-temperature" }>,
): OperationResult {
  const found = findHeatable(state, op.itemId);
  if (!found.ok) return found;
  const { item } = found;
  if (!Number.isFinite(op.celsius)) {
    return refuse("Enter the temperature as a number of °C.", "তাপমাত্রা °C-এ একটি সংখ্যা হিসেবে লিখুন।");
  }
  const { minC, maxC } = temperatureRange(item.contents);
  if (op.celsius < minC || op.celsius > maxC) {
    return refuse(
      `Choose a temperature from ${formatC(minC)} to ${formatC(maxC)} °C for these contents.`,
      `এই উপাদানের জন্য ${formatC(minC)} থেকে ${formatC(maxC)} °C-এর মধ্যে তাপমাত্রা দিন।`,
    );
  }
  if (op.celsius === item.temperatureC) {
    return refuse(
      `The contents are already at ${formatC(op.celsius)} °C.`,
      `উপাদান ইতিমধ্যে ${formatC(op.celsius)} °C-এ আছে।`,
    );
  }
  // Heating or cooling by the difference, so an open dish loses the same liquid either way.
  return changeTemperature(state, op.itemId, op.celsius - item.temperatureC);
}

/** Take the precipitate's ions out of the liquid, each from its only source. */
function removePrecipitate(
  contents: LabContent[],
  formula: string,
  precipitateMol: number,
): { ok: true; contents: LabContent[] } | Refusal {
  let ions: Record<string, number>;
  try {
    ions = parseIonCounts(formula);
  } catch {
    return refuse(`Not modeled: cannot parse precipitate ${formula}.`, `মডেল করা হয়নি: ${formula} অবক্ষেপ বিশ্লেষণ করা যায়নি।`);
  }
  const taken = new Map<number, number>();
  for (const [ion, count] of Object.entries(ions)) {
    const sources = contents.flatMap((c, index) => {
      const rec = c.phase === "aqueous" ? COMPOUND_BY_ID[c.compoundId] : undefined;
      if (!rec) return [];
      try {
        const per = parseIonCounts(rec.formula)[ion] ?? 0;
        return per > 0 ? [{ index, per }] : [];
      } catch {
        return [];
      }
    });
    if (sources.length === 0) {
      return refuse(`Not modeled: no source of ${ion} in the vessel.`, `মডেল করা হয়নি: পাত্রে ${ion}-এর কোনো উৎস নেই।`);
    }
    if (sources.length > 1) {
      return refuse(
        `Not modeled: multiple sources of ${ion} — mixed precipitates are not separated automatically.`,
        `মডেল করা হয়নি: ${ion}-এর একাধিক উৎস আছে, মিশ্র অবক্ষেপ স্বয়ংক্রিয়ভাবে আলাদা করা হয় না।`,
      );
    }
    const { index, per } = sources[0];
    const take = (precipitateMol * count) / per;
    if (amountToMol(contents[index]) < take - 1e-9) {
      return refuse(
        "Not modeled: contents changed since the reaction ran.",
        "মডেল করা হয়নি: বিক্রিয়ার পর উপাদান বদলে গেছে।",
      );
    }
    taken.set(index, (taken.get(index) ?? 0) + take);
  }
  const left = contents.flatMap((c, index) => {
    const take = taken.get(index);
    if (!take) return [c];
    const remains = tidy(amountToMol(c) - take);
    if (remains > 1e-9) return [{ ...c, amount: { value: remains, unit: "mol" as const } }];
    // Solute used up: the water it came in stays and passes on.
    return (c.volumeMl ?? 0) > TRACE_ML ? [waterEntry(c.volumeMl!)] : [];
  });
  return { ok: true, contents: mergeContents([], left) };
}

function filter(state: BenchState, op: Extract<LabOperation, { kind: "filter" }>): OperationResult {
  const pair = findPair(state, op.fromId, op.toId);
  if (!pair.ok) return pair;
  const { from, to } = pair;
  if (liquidVolumeMl(from) <= TRACE_ML) {
    return refuse("The source container has no liquid to filter.", "উৎস পাত্রে ছাঁকার মতো তরল নেই।");
  }
  const free = freeVolumeMl(to);
  if (free <= TRACE_ML) return full();

  // The same result the analysis panel shows for this container right now.
  const precipitate = engineResult(from)?.observations.find((o) => o.key.startsWith("precipitate-"));

  let source = from;
  if (precipitate) {
    const formula = String(precipitate.params?.formula ?? "");
    const mol = Number(precipitate.params?.moles);
    const grams = Number(precipitate.params?.massG);
    if (!formula || !(mol > 0) || !(grams > 0)) {
      return refuse(
        "Precipitate amount is not modeled. Nothing was changed.",
        "অবক্ষেপের পরিমাণ মডেল করা হয়নি। কিছুই বদলানো হয়নি।",
      );
    }
    const cleared = removePrecipitate(evenOut(from.contents), formula, mol);
    if (!cleared.ok) return cleared;
    source = {
      ...from,
      contents: cleared.contents,
      residue: mergeResidue(from.residue ?? [], [{ formula, massG: grams }]),
    };
  }

  const poured = pour(source, to, Math.min(liquidVolumeMl(source), free));
  const residueG = (poured.from.residue ?? []).reduce((sum, r) => sum + r.massG, 0);
  const retainedSolidG = tidy(
    poured.from.contents.reduce((sum, c) => sum + (c.phase === "solid" ? amountToG(c) : 0), 0),
  );
  return {
    ok: true,
    state: replace(state, poured.from, poured.to),
    outcome: {
      ...reading(poured.to),
      movedMl: poured.pouredMl,
      residueG: Math.round(residueG * 1e4) / 1e4,
      ...(retainedSolidG > 0 ? { retainedSolidG } : {}),
    },
  };
}

function deliver(state: BenchState, op: Extract<LabOperation, { kind: "deliver" }>): OperationResult {
  const bad = checkVolume(op.volumeMl);
  if (bad) return bad;
  const pair = findPair(state, op.fromId, op.toId);
  if (!pair.ok) return pair;
  const { from, to } = pair;
  if (from.equipmentId !== "burette") {
    return refuse("Deliver titrant from a burette.", "ব্যুরেট থেকে টাইট্রেন্ট দিন।");
  }
  const available = liquidVolumeMl(from);
  if (available < op.volumeMl - 1e-9) {
    return refuse(`Burette holds only ${formatMl(available)} mL.`, `ব্যুরেটে আছে মাত্র ${formatMl(available)} mL।`);
  }
  const free = freeVolumeMl(to);
  if (free < op.volumeMl - 1e-9) {
    return refuse(
      `The receiving vessel has only ${formatMl(free)} mL free.`,
      `গ্রহণকারী পাত্রে খালি আছে মাত্র ${formatMl(free)} mL।`,
    );
  }

  const log = state.titration[to.instanceId];
  const points: TitrationPoint[] = [...(log?.points ?? [])];
  if (points.length === 0) {
    const start = enginePh(to);
    if (start !== null) points.push({ volumeMl: 0, ph: start });
  }
  const poured = pour(from, to, op.volumeMl);
  const deliveredMl = tidy((log?.deliveredMl ?? 0) + op.volumeMl);
  const ph = enginePh(poured.to);
  if (ph !== null) points.push({ volumeMl: deliveredMl, ph });

  const next = replace(state, poured.from, poured.to);
  return {
    ok: true,
    state: { ...next, titration: { ...next.titration, [to.instanceId]: { points, deliveredMl } } },
    outcome: { ...reading(poured.to), movedMl: poured.pouredMl, ...(ph !== null ? { ph } : {}) },
  };
}

function empty(state: BenchState, op: Extract<LabOperation, { kind: "empty" }>): OperationResult {
  const found = findContainer(state, op.itemId);
  if (!found.ok) return found;
  const { item } = found;
  if (isEmpty(item)) return refuse("This container is already empty.", "পাত্রটি আগে থেকেই খালি।");
  const next = withContents(item, { contents: [], residue: [] });
  return {
    ok: true,
    state: replace(state, next),
    outcome: { ...reading(next), discardedMl: liquidMl(item.contents), discardedG: massG(item) },
  };
}

/** Apply one operation to the bench. Refusals leave the bench exactly as it was. */
export function performOperation(state: BenchState, op: LabOperation): OperationResult {
  switch (op.kind) {
    case "add":
      return add(state, op);
    case "transfer":
      return transfer(state, op);
    case "combine":
      return combine(state, op);
    case "stir":
      return stir(state, op);
    case "measure":
      return measure(state, op);
    case "heat":
      return changeTemperature(state, op.itemId, op.deltaC);
    case "set-temperature":
      return setTemperature(state, op);
    case "filter":
      return filter(state, op);
    case "deliver":
      return deliver(state, op);
    case "empty":
      return empty(state, op);
  }
}
