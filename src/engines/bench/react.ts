/**
 * Reactions on the bench. `performOperation` moves matter and heat; this step
 * then lets what has come together in a container react and writes the result
 * back: products instead of reactants, the new temperature, the gas gone. All
 * chemistry comes from `ChemistryEngine.execute`.
 */
import type { LabContent, LabItem, LabOperation, ReactionRun, TitrationLog } from "@/domain/types";
import { ChemistryEngine } from "@/engines/chemistry/chemistry-engine";
import { executeExperimentCached, type ExperimentOutcome } from "@/engines/chemistry/execute";
import { amountToMol, isUniform, mergeContents, mixTemperatureC } from "./contents";
import { reactionStepFor } from "./progress";
import {
  performOperation,
  reading,
  type BenchState,
  type OperationResult,
  type Portion,
} from "./operations";

/** The container in which an operation brings substances together, if any. */
function meetingPlace(op: LabOperation): string | null {
  switch (op.kind) {
    case "add":
    case "stir":
      return op.itemId;
    case "transfer":
    case "combine":
    case "filter":
    case "deliver":
      return op.toId;
    default:
      return null;
  }
}

const reactionIds = (o: ExperimentOutcome) => o.steps.map((s) => s.reactionId).join("|");

/** Same substances in the same amounts, up to rounding? */
function sameComposition(a: LabContent[], b: LabContent[]): boolean {
  const difference = new Map<string, number>();
  const count = (contents: LabContent[], sign: 1 | -1) => {
    for (const c of contents) {
      const key = `${c.compoundId}|${c.phase === "solid"}`;
      difference.set(key, (difference.get(key) ?? 0) + sign * amountToMol(c));
    }
  };
  count(a, 1);
  count(b, -1);
  // Water runs to several moles, so rounding there is larger.
  return [...difference].every(([key, d]) => Math.abs(d) < (key.startsWith("h2o") ? 1e-6 : 1e-9));
}

const close = (run: ReactionRun | undefined): ReactionRun | undefined => run && { ...run, closed: true };

function withRun(item: LabItem, run: ReactionRun | undefined): LabItem {
  const next = { ...item, run };
  if (!run) delete next.run;
  return next;
}

/**
 * Let the contents of a container react. `added` is what has just come in.
 *
 * The report keeps growing while the same reaction continues (a titration, or
 * more of the same reagent), so its amounts cover everything that went in. It
 * starts afresh as soon as the sequence matters, for example when gas has
 * already escaped, because then the earlier mixture cannot be replayed.
 */
function react(item: LabItem, added?: Portion): { item: LabItem; outcome: ExperimentOutcome } {
  const outcome = ChemistryEngine.execute(item.contents, item.temperatureC);
  let state: Pick<ExperimentOutcome, "contents" | "temperatureC"> = outcome;
  let run = item.run;
  if (outcome.steps.length > 0) run = { input: item.contents, startTemperatureC: item.temperatureC };
  else if (added) run = close(run);

  if (added && item.run && !item.run.closed) {
    const earlier = { contents: item.run.input, temperatureC: item.run.startTemperatureC };
    const input = mergeContents(earlier.contents, added.contents);
    const startTemperatureC = mixTemperatureC(earlier, added);
    const whole = executeExperimentCached(input, startTemperatureC);
    if (
      reactionIds(whole) === reactionIds(executeExperimentCached(earlier.contents, earlier.temperatureC)) &&
      sameComposition(whole.contents, outcome.contents)
    ) {
      if (outcome.steps.length > 0) state = whole;
      run = { input, startTemperatureC };
    }
  }
  const next = withRun({ ...item, contents: state.contents, temperatureC: state.temperatureC }, run);
  if (outcome.steps.length > 0) {
    if (isUniform(next.contents)) delete next.mixed;
    else next.mixed = true;
  }
  return { item: next, outcome };
}

const put = (state: BenchState, item: LabItem): BenchState => ({
  ...state,
  items: state.items.map((i) => (i.instanceId === item.instanceId ? item : i)),
});

/** The flask's log with the pH the whole mixture settled at after the last delivery. */
function settledLog(log: TitrationLog, ph: number | undefined): TitrationLog {
  const points = log.points.filter((p, i) => i < log.points.length - 1 || p.volumeMl !== log.deliveredMl);
  return { ...log, points: ph === undefined ? points : [...points, { volumeMl: log.deliveredMl, ph }] };
}

/** Apply one operation, and let whatever it brings together react. */
export function performAndReact(state: BenchState, op: LabOperation): OperationResult {
  // The filter holds back the precipitate, so a mixture that has not reacted yet does so first.
  const source = op.kind === "filter" ? state.items.find((i) => i.instanceId === op.fromId) : undefined;
  const before = source ? put(state, react(source).item) : state;
  const done = performOperation(before, op);
  if (!done.ok) return done;

  // A container that was poured out, heated or filtered keeps its report, but as a past one.
  const meetingId = meetingPlace(op);
  const known = new Set(before.items);
  let next: BenchState = {
    ...done.state,
    items: done.state.items.map((i) =>
      i.run && !i.run.closed && i.instanceId !== meetingId && !known.has(i) ? withRun(i, close(i.run)) : i,
    ),
  };
  const meeting = next.items.find((i) => i.instanceId === meetingId);
  if (!meeting) return { ...done, state: next };

  const { item, outcome } = react(meeting, done.portion);
  next = put(next, item);
  if (outcome.steps.length === 0) {
    return {
      ...done,
      state: next,
      outcome: outcome.status === "not-modeled" ? { ...done.outcome, notModeled: true } : done.outcome,
    };
  }
  const ph = outcome.final?.ph?.value;
  const log = op.kind === "deliver" ? next.titration[item.instanceId] : undefined;
  if (log) {
    next = { ...next, titration: { ...next.titration, [item.instanceId]: settledLog(log, ph) } };
  }
  // Hand the change to the store, which plays it out over a couple of seconds
  // (display only: the contents above are already the engine's answer).
  const gasMoles = outcome.gases.reduce((sum, gas) => sum + gas.moles, 0);
  const step = reactionStepFor(item, Date.now(), gasMoles);
  return {
    ...done,
    state: next,
    reactionStep: step ? { instanceId: item.instanceId, step } : undefined,
    outcome: {
      ...done.outcome,
      ...reading(item),
      ...(log ? { ph } : {}),
      reaction: {
        equations: outcome.steps.flatMap((s) => s.balancedEquation ?? []),
        gases: outcome.gases,
      },
    },
  };
}
