import type { ExperimentTemplate, LabContent, LabItem } from "@/domain/types";
import { EQUIPMENT_BY_ID } from "@/data/equipment";
import { useWorkspace } from "@/state/workspace-store";

/**
 * Seed the one open workbench from a tutorial's validated engine input.
 * Tutorial templates supply the opening equipment and amounts; all outcomes
 * are then recomputed from the resulting container contents by the engine.
 */
export function seedWorkspaceFromTemplate(template: ExperimentTemplate): boolean {
  if (!template.defaultInput?.length || template.requiredEquipment.length === 0) return false;

  const substances = template.defaultInput;
  const totalMl = template.defaultTotalVolumeMl ?? 0;
  const liquidCount = Math.max(1, substances.filter((s) => s.phase !== "solid").length);
  const contents: LabContent[] = substances.map((s) => {
    const concentration = s.concentration?.unit === "M" ? s.concentration.value : undefined;
    const moles = s.amount.unit === "mol" ? s.amount.value : 0;
    return {
      compoundId: s.compoundId,
      amount: { value: s.amount.value, unit: s.amount.unit },
      concentration: s.concentration,
      phase: s.phase,
      volumeMl:
        s.phase === "solid"
          ? 0
          : concentration && moles > 0
            ? (moles / concentration) * 1000
            : totalMl / liquidCount,
    };
  });
  const items: LabItem[] = template.requiredEquipment.map((equipmentId, i) => ({
    instanceId: `tut-${template.id}-${i}`,
    equipmentId: equipmentId as LabItem["equipmentId"],
    x: 14 + (i % 4) * 22,
    y: 34 + Math.floor(i / 4) * 34,
    contents: i === 0 ? contents : [],
    temperatureC: 25,
    label: EQUIPMENT_BY_ID[equipmentId]?.name ?? equipmentId,
  }));

  const workspace = useWorkspace.getState();
  workspace.loadWorkspace({ version: 1, items });
  workspace.select(items[0]?.instanceId ?? null);
  return true;
}
