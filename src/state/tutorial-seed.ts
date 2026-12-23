import type { EquipmentId, ExperimentTemplate, LabContent, LabItem } from "@/domain/types";
import { EQUIPMENT_BY_ID, isContainer } from "@/data/equipment";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { useWorkspace } from "@/state/workspace-store";

const NEXT_LAB_PANEL_KEY = "uvslab:next-lab-panel";
const NEXT_LAB_GUIDE_KEY = "uvslab:next-lab-guide";
type LabPanel = "properties" | "analysis";

/** Carry the selected experiment into the lab so its instructions stay visible. */
export function requestLabGuideOnEntry(templateId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(NEXT_LAB_GUIDE_KEY, templateId);
  } catch {
    // The seeded experiment itself remains available without session storage.
  }
}

export function consumeRequestedLabGuide(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const templateId = window.sessionStorage.getItem(NEXT_LAB_GUIDE_KEY);
    window.sessionStorage.removeItem(NEXT_LAB_GUIDE_KEY);
    return templateId;
  } catch {
    return null;
  }
}

/** Select a useful mobile panel after navigating from an experiment page. */
export function requestLabPanelOnEntry(panel: LabPanel): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(NEXT_LAB_PANEL_KEY, panel);
  } catch {
    // The lab still works if session storage is unavailable.
  }
}

export function consumeRequestedLabPanel(): LabPanel | null {
  if (typeof window === "undefined") return null;
  try {
    const panel = window.sessionStorage.getItem(NEXT_LAB_PANEL_KEY);
    window.sessionStorage.removeItem(NEXT_LAB_PANEL_KEY);
    return panel === "properties" || panel === "analysis" ? panel : null;
  } catch {
    return null;
  }
}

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
    equipmentId: equipmentId as EquipmentId,
    x: 14 + (i % 4) * 22,
    y: 34 + Math.floor(i / 4) * 35,
    contents: i === 0 ? contents : [],
    temperatureC: 25,
    label: EQUIPMENT_BY_ID[equipmentId]?.name ?? equipmentId,
  }));

  const workspace = useWorkspace.getState();
  workspace.loadWorkspace({ version: 1, items });
  workspace.select(items[0]?.instanceId ?? null);
  return true;
}

/**
 * Set up a two-vessel, ready-to-mix reaction using validated tutorial inputs.
 * The first reactant starts in vessel A and the remaining reactants in vessel B;
 * the user still performs the pour, so the engine runs on the actual mixed
 * contents rather than on a precomputed display-only result.
 */
export function seedWorkspaceForMixing(template: ExperimentTemplate): boolean {
  const substances = template.defaultInput;
  if (!substances || substances.length < 2) return false;

  const amountInMoles = (content: (typeof substances)[number]): number => {
    if (content.amount.unit === "mol") return content.amount.value;
    if (content.amount.unit === "mmol") return content.amount.value / 1000;
    if (content.amount.unit === "g") {
      const molarMass = COMPOUND_BY_ID[content.compoundId]?.molarMassGmol;
      return molarMass ? content.amount.value / molarMass : 0;
    }
    return 0;
  };
  const concentrationInMolar = (content: (typeof substances)[number]): number | null => {
    if (content.concentration?.unit === "M") return content.concentration.value;
    if (content.concentration?.unit === "mM") return content.concentration.value / 1000;
    return null;
  };

  const liquidCount = Math.max(1, substances.filter((s) => s.phase !== "solid").length);
  const fallbackVolume = (template.defaultTotalVolumeMl ?? 0) / liquidCount;
  const toLabContent = (substance: (typeof substances)[number]): LabContent => {
    const concentration = concentrationInMolar(substance);
    const moles = amountInMoles(substance);
    const volumeMl =
      substance.phase === "solid" || substance.phase === "gas"
        ? 0
        : concentration && moles > 0
          ? (moles / concentration) * 1000
          : fallbackVolume;

    return {
      compoundId: substance.compoundId,
      amount: { ...substance.amount },
      concentration: substance.concentration,
      phase: substance.phase,
      volumeMl,
    };
  };

  const firstContainer = template.requiredEquipment.find((id) =>
    isContainer(id as EquipmentId),
  );
  const equipmentId = (firstContainer ?? "beaker") as EquipmentId;
  const firstContents = [toLabContent(substances[0])];
  const secondContents = substances.slice(1).map(toLabContent);
  const firstId = `mix-${template.id}-a`;
  const secondId = `mix-${template.id}-b`;
  const vessels: LabItem[] = [
    {
      instanceId: firstId,
      equipmentId,
      x: 31,
      y: 42,
      contents: firstContents,
      temperatureC: 25,
      label: "Beaker A",
    },
    {
      instanceId: secondId,
      equipmentId,
      x: 69,
      y: 42,
      contents: secondContents,
      temperatureC: 25,
      label: "Beaker B",
    },
  ];

  const sourceId = firstContents.some((c) => c.phase !== "solid" && (c.volumeMl ?? 0) > 0)
    ? firstId
    : secondId;
  const workspace = useWorkspace.getState();
  workspace.loadWorkspace({ version: 1, items: vessels });
  workspace.select(sourceId);
  return true;
}
