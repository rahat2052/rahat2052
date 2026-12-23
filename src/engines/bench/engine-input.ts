/**
 * The single bridge from a container to the chemistry engine: its actual
 * contents, liquid volume and temperature. Nothing is interpreted here.
 */
import type { ExperimentInput, LabItem } from "@/domain/types";
import { engineInputFor } from "@/engines/chemistry/execute";

export function buildWorkspaceInput(item: LabItem): ExperimentInput {
  // The engine prints the temperature in its labels, so give it thermometer precision.
  return engineInputFor(item.contents, Math.round(item.temperatureC * 10) / 10);
}
