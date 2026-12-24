/**
 * What the results panel, the properties panel and the bench glyph show for
 * one container. Everything is recomputed from the container's own state; the
 * engine is deterministic and cached, so nothing can go stale.
 */
import type { LabItem, SimulationResult } from "@/domain/types";
import { runSimulationCached } from "@/engines/chemistry/memo";
import { buildWorkspaceInput } from "@/engines/bench/engine-input";
import { executeExperimentCached } from "@/engines/chemistry/execute";
import { MOLE_EPS } from "@/engines/chemistry/simulate";

export interface ContainerView {
  /** Headline: the latest reaction here, or the properties of the contents. */
  result: SimulationResult;
  /** The engine's reading of what is in the container right now. */
  live: SimulationResult;
  /** The container was changed (poured out, heated …) since that reaction. */
  changedSince: boolean;
  /**
   * The reagents are together but not mixed yet: `result` is what will happen.
   * Occurs for tutorial and saved set-ups; adding or pouring mixes at once.
   */
  unmixed: boolean;
}

/** View of a container, or null when it holds nothing the engine can read. */
export function containerView(item: LabItem): ContainerView | null {
  const input = buildWorkspaceInput(item);
  if (input.substances.length === 0) return null;
  const live = runSimulationCached(input);

  if (item.run) {
    const { result } = executeExperimentCached(item.run.input, item.run.startTemperatureC);
    if (result) {
      return {
        result,
        live,
        changedSince: item.run.closed ?? false,
        unmixed: false,
      };
    }
  }
  return {
    result: live,
    live,
    changedSince: false,
    unmixed: live.consumed?.some((c) => c.moles > MOLE_EPS) ?? false,
  };
}
