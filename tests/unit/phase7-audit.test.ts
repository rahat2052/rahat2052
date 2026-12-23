/**
 * PHASE 7 audit — regression tests for defects found during the integration
 * & quality audit. Each `it` reproduces a real bug discovered in Phase 7.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  useWorkspace,
  buildWorkspaceInput,
  massG,
} from "@/state/workspace-store";
import { runSimulation } from "@/engines/chemistry/simulate";

function reset() {
  useWorkspace.setState({
    items: [],
    past: [],
    future: [],
    selectedId: null,
    titration: {},
  });
}

function addSolidTwice(unit: "g" | "mol" | "mmol") {
  reset();
  const id = useWorkspace.getState().addEquipment("beaker");
  const s = useWorkspace.getState();
  const r1 = s.addSubstance(id, {
    compoundId: "nacl",
    mode: "solid",
    solidValue: unit === "g" ? 5 : unit === "mol" ? 0.1 : 100,
    solidUnit: unit,
  });
  expect(r1.ok).toBe(true);
  const r2 = useWorkspace.getState().addSubstance(id, {
    compoundId: "nacl",
    mode: "solid",
    solidValue: unit === "g" ? 3 : unit === "mol" ? 0.05 : 50,
    solidUnit: unit,
  });
  expect(r2.ok).toBe(true);
  return useWorkspace.getState().items.find((i) => i.instanceId === id)!;
}

describe("Phase 7 audit: solid additions merge", () => {
  beforeEach(reset);

  it("BUG-1: adding the same solid twice must not destroy the first amount", () => {
    const item = addSolidTwice("g");
    // 5 g + 3 g = 8 g (molar mass NaCl 58.443 → 0.136887 mol)
    expect(item.contents).toHaveLength(1);
    const c = item.contents[0];
    const grams =
      c.amount.unit === "g"
        ? c.amount.value
        : c.amount.unit === "mol"
          ? c.amount.value * 58.443
          : (c.amount.value / 1000) * 58.443;
    expect(grams).toBeCloseTo(8, 5);
  });

  it("BUG-1b: mol + mol merges", () => {
    const item = addSolidTwice("mol");
    const c = item.contents[0];
    const mol = c.amount.unit === "mol" ? c.amount.value : NaN;
    expect(mol).toBeCloseTo(0.15, 9);
  });

  it("BUG-1c: mmol + mmol merges", () => {
    const item = addSolidTwice("mmol");
    const c = item.contents[0];
    const mol =
      c.amount.unit === "mmol"
        ? c.amount.value / 1000
        : c.amount.unit === "mol"
          ? c.amount.value
          : NaN;
    expect(mol).toBeCloseTo(0.15, 9);
  });

  it("BUG-2: massG reads mmol solids (balance must not show 0 g)", () => {
    reset();
    const id = useWorkspace.getState().addEquipment("beaker");
    useWorkspace.getState().addSubstance(id, {
      compoundId: "zn",
      mode: "solid",
      solidValue: 100, // 100 mmol Zn = 6.538 g
      solidUnit: "mmol",
    });
    const item = useWorkspace.getState().items.find((i) => i.instanceId === id)!;
    expect(massG(item)).toBeCloseTo(6.538, 2);
  });

  it("BUG-4: one drag gesture creates one undo entry (not dozens)", () => {
    reset();
    const id = useWorkspace.getState().addEquipment("beaker");
    expect(useWorkspace.getState().past).toHaveLength(1); // placement
    // Simulate one continuous drag: many moveItem calls in quick succession.
    for (let i = 0; i < 20; i++) {
      useWorkspace.getState().moveItem(id, 10 + i, 40 + i);
    }
    expect(useWorkspace.getState().past).toHaveLength(2); // one entry for the drag
    useWorkspace.getState().undo();
    const afterUndo = useWorkspace.getState().items.find((i) => i.instanceId === id)!;
    expect(afterUndo.x).toBe(12); // back to the placement position, one press
  });

  it("BUG-5: a later, separate drag still gets its own undo entry", () => {
    reset();
    const id = useWorkspace.getState().addEquipment("beaker");
    useWorkspace.getState().moveItem(id, 30, 40);
    // Jump past the 1.5 s coalescing window (new gesture).
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 5000);
    useWorkspace.getState().moveItem(id, 50, 60);
    vi.useRealTimers();
    expect(useWorkspace.getState().past).toHaveLength(3); // place + drag1 + drag2
  });

  it("BUG-3: buildWorkspaceInput must not drop mmol solids", () => {
    reset();
    const id = useWorkspace.getState().addEquipment("beaker");
    useWorkspace.getState().addSubstance(id, {
      compoundId: "zn",
      mode: "solid",
      solidValue: 130, // 130 mmol = 0.13 mol Zn
      solidUnit: "mmol",
    });
    const item = useWorkspace.getState().items.find((i) => i.instanceId === id)!;
    const input = buildWorkspaceInput(item);
    // The substance must reach the engine (previously filtered out), with its
    // unit intact — the engine's substanceMoles() converts mmol → mol.
    expect(input.substances).toHaveLength(1);
    expect(input.substances[0].amount).toEqual({ value: 130, unit: "mmol" });
    const res = runSimulation(input);
    const zn = res.unreacted.find((u) => u.formula === "Zn");
    expect(zn?.moles).toBeCloseTo(0.13, 9);
  });
});
