/**
 * Phase-5 performance: content-addressed memo for runSimulation.
 *
 * The lab page recomputes every container's analysis whenever ANY bench item
 * changes (including pure drag moves). Identical inputs → identical engine
 * results (the engine is deterministic), so a small hash-keyed cache removes
 * the repeat work without changing a single number.
 */
import type { ExperimentInput, SimulationResult } from "@/domain/types";
import { MODEL_VERSION, runSimulation } from "./simulate";

const CACHE_LIMIT = 512;
const cache = new Map<string, SimulationResult>();

/** Deterministic key: model version + the input exactly as built. */
function keyOf(input: ExperimentInput): string {
  return `${MODEL_VERSION}|${JSON.stringify(input)}`;
}

/** Cached run — same input returns the SAME result object (identity fast-path). */
export function runSimulationCached(input: ExperimentInput): SimulationResult {
  const key = keyOf(input);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const result = runSimulation(input);
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, result);
  return result;
}

/** Test hook — drop the cache between suites. */
export function clearSimulationCache(): void {
  cache.clear();
}
