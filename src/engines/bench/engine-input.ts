/**
 * The single bridge from a container to the chemistry engine: its actual
 * contents, liquid volume and temperature. Nothing is interpreted here.
 */
import type { ExperimentInput, LabItem } from "@/domain/types";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import { amountToMol, liquidVolumeMl } from "./contents";

export function buildWorkspaceInput(item: LabItem): ExperimentInput {
  return {
    substances: item.contents
      .filter((c) => amountToMol(c) > 0)
      .map((c) => ({
        compoundId: c.compoundId,
        amount: c.amount,
        concentration: c.concentration,
        phase: c.phase,
      })),
    // The engine prints this number in its labels, so give it thermometer precision.
    temperatureC: Math.round(item.temperatureC * 10) / 10,
    totalVolumeMl: liquidVolumeMl(item),
    modelVersion: MODEL_VERSION,
  };
}
